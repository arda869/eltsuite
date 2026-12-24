import { useEffect, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import { useEditorClass } from '../editor/context';
import { COMPUTERS, computerCount } from './computerPlayer';
import { FISH_EXAMPLES } from './examples';
import { FISH_COMPUTERS, FISH_FORMS, FISH_SETS, fishForm, fishPlease, fishQuestion, fishSpoken, fullSets } from './goFish';
import { makeSpoken } from '../lib/makeSpoken';
import { keepLines, unrecorded } from '../lib/spokenLines';
import type { ActivityConfig, ActivitySettings } from './model';
import './goFishSettings.css';

// Go fish in the right-hand pane: what learners say, what they play against on their own, and its voices.

type Update = (patch: Partial<ActivitySettings>) => void;

export function GoFishSettings({ config: c, update, onExample }: { config: ActivityConfig; update: Update; onExample?: (id: string) => void }) {
  const s = c.settings, form = fishForm(c), first = fullSets(c.items)[0]?.cards[0];
  return <>
    <label className="ca-setting">What learners ask<NSelect value={form} onChange={e => update({ fishForm: e.target.value as 'do' | 'got' })}>{Object.entries(FISH_FORMS).map(([key, x]) => <option key={key} value={key}>{x.label}</option>)}</NSelect>
      {first && <small>“{fishQuestion(c, first)}” “{FISH_FORMS[form].yes}” “{fishPlease(first)}”</small>}</label>
    <label className="ca-setting">Look<NSelect aria-label="Look" value={s.look ?? ''} onChange={e => update({ look: (e.target.value || undefined) as ActivitySettings['look'] })}><option value="">The same as the class</option><option value="young">Young learner</option><option value="adult">Adult</option></NSelect></label>
    <label className="ca-switch"><input type="checkbox" checked={s.fishLook === true} onChange={e => update({ fishLook: e.target.checked })} />Look at the pictures before the first game</label>
    <label className="ca-switch"><input type="checkbox" checked={s.fishLabels === true} onChange={e => update({ fishLabels: e.target.checked })} />Show the words on the cards</label>
    {onExample && <label className="ca-setting">Use a ready set<NSelect aria-label="Use a ready set" value="" onChange={e => { if (e.target.value) onExample(e.target.value); }}><option value="">Choose one</option>{FISH_EXAMPLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</NSelect><small>It takes the place of your families. You can undo it.</small></label>}
  </>;
}

/** Everyone on their own: how many computer players, whether learners can speak, and the voices. */
export function GoFishComputer({ config: c, update }: { config: ActivityConfig; update: Update }) {
  const { classId } = useEditorClass(), s = c.settings, count = computerCount(s.computers ?? FISH_COMPUTERS), texts = fishSpoken(c), ready = fullSets(c.items).length >= FISH_SETS.min;
  const missing = unrecorded(s.sounds, texts, count).length, whole = texts.length * count;
  const [busy, setBusy] = useState(false), [left, setLeft] = useState(0), [note, setNote] = useState(''), stop = useRef(false), latest = useRef(update);
  latest.current = update;
  useEffect(() => { stop.current = false; return () => { stop.current = true; }; }, []);
  const make = async () => {
    setBusy(true); setNote(''); setLeft(missing); stop.current = false;
    try { await makeSpoken({ space: classId, texts, voices: count, have: s.sounds, stopped: () => stop.current, onMade: (sounds, more) => { latest.current({ sounds: keepLines(sounds, texts, count) }); setLeft(more); } }); setNote(''); }
    catch (e) { setNote(`${(e as Error).message || 'We couldn’t make the voices just now.'} What’s made so far is kept.`); }
    finally { setBusy(false); }
  };
  return <div className="gf-computer" role="group" aria-label="On their own">
    <p className="gfq-head">On their own, learners play the computer</p>
    <label className="ca-setting">Computer players<NSelect value={String(count)} onChange={e => update({ computers: Number(e.target.value) })}>{Array.from({ length: COMPUTERS.max }, (_, n) => <option key={n} value={n + 1}>{['One', 'Two', 'Three'][n]}</option>)}</NSelect></label>
    <label className="ca-switch"><input type="checkbox" checked={s.speaking !== false} onChange={e => update({ speaking: e.target.checked })} />Learners can ask by speaking</label>
    <div className="gf-voices">
      <p>{!missing ? `The computer players speak with recorded voices. ${whole} sentences are ready.` : missing < whole ? `${missing} of ${whole} sentences need a recording.` : 'Make natural voices for the computer players. Until then each device uses its own voice.'}</p>
      {missing > 0 && (busy ? <p role="status">Making the voices… {left} to go. <button type="button" className="btn small-btn" onClick={() => { stop.current = true; }}>Stop</button></p>
        : <button type="button" className="btn small-btn" disabled={!classId || !ready} onClick={() => void make()}>{missing < whole ? 'Make the missing voices' : 'Make the voices'}</button>)}
      {!classId && missing > 0 && <small>Save the lesson in a class first.</small>}
      {note && <p className="error small" role="alert">{note}</p>}
    </div>
  </div>;
}
