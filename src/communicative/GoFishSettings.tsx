import { usePrepare, WRITING } from '../lib/aiVoice';
import { linesToSay } from '../lib/sayAloud';
import { NSelect } from '../components/Select';
import { MINI_LOOKS } from '../minigames/model';
import { COMPUTERS, computerCount } from './computerPlayer';
import { FISH_EXAMPLES } from './examples';
import { FISH_COMPUTERS, FISH_FORMS, FISH_SETS, fishForm, fishPlease, fishQuestion, fishSpoken, fullSets } from './goFish';
import type { ActivityConfig, ActivitySettings } from './model';
import { SpeakingNote } from './SpeakingNote';
import './goFishSettings.css';

// Go fish in the right-hand pane: what learners say, what they play against on their own, and its voices.

type Update = (patch: Partial<ActivitySettings>) => void;

export function GoFishSettings({ config: c, update, onExample }: { config: ActivityConfig; update: Update; onExample?: (id: string) => void }) {
  const s = c.settings, form = fishForm(c), first = fullSets(c.items)[0]?.cards[0];
  return <>
    <label className="ca-setting">What learners ask<NSelect value={form} onChange={e => update({ fishForm: e.target.value as 'do' | 'got' })}>{Object.entries(FISH_FORMS).map(([key, x]) => <option key={key} value={key}>{x.label}</option>)}</NSelect>
      {first && <small>“{fishQuestion(c, first)}” “{FISH_FORMS[form].yes}” “{fishPlease(first)}”</small>}</label>
    <label className="ca-setting">Look<NSelect aria-label="Look" value={s.look ?? ''} onChange={e => update({ look: (e.target.value || undefined) as ActivitySettings['look'] })}><option value="">The same as the class</option>{MINI_LOOKS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</NSelect></label>
    <label className="ca-switch"><input type="checkbox" checked={s.fishLook === true} onChange={e => update({ fishLook: e.target.checked })} />Look at the pictures before the first game</label>
    <label className="ca-switch"><input type="checkbox" checked={s.fishLabels === true} onChange={e => update({ fishLabels: e.target.checked })} />Show the words on the cards</label>
    {onExample && <label className="ca-setting">Use a ready set<NSelect aria-label="Use a ready set" value="" onChange={e => { if (e.target.value) onExample(e.target.value); }}><option value="">Choose one</option>{FISH_EXAMPLES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</NSelect><small>The example replaces your families. You can undo this.</small></label>}
  </>;
}

/** Everyone on their own: how many computer players, whether learners can speak, and the voices. */
export function GoFishComputer({ config: c, update }: { config: ActivityConfig; update: Update }) {
  const s = c.settings, count = computerCount(s.computers ?? FISH_COMPUTERS);
  // What they say is fetched while the teacher sets the game up, so it is there when learners play.
  usePrepare(fullSets(c.items).length >= FISH_SETS.min ? linesToSay(s.sounds, fishSpoken(c), count) : [], { wait: WRITING });
  return <div className="gf-computer" role="group" aria-label="On their own">
    <p className="gfq-head">On their own, learners play the computer</p>
    <label className="ca-setting">Computer players<NSelect value={String(count)} onChange={e => update({ computers: Number(e.target.value) })}>{Array.from({ length: COMPUTERS.max }, (_, n) => <option key={n} value={n + 1}>{['One', 'Two', 'Three'][n]}</option>)}</NSelect></label>
    <label className="ca-switch"><input type="checkbox" checked={s.speaking !== false} onChange={e => update({ speaking: e.target.checked })} />Learners can ask by speaking</label>
    {s.speaking !== false && <SpeakingNote />}
  </div>;
}
