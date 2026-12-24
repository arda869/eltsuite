import { useEffect, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import { useEditorClass } from '../editor/context';
import { COMPUTERS, computerCount } from './computerPlayer';
import { FISH_EXAMPLES } from './examples';
import { FISH_PIECES, FISH_WORDS, fishQuestion, fishSpoken, fullSets } from './goFish';
import { makeSpoken } from '../lib/makeSpoken';
import { keepLines, unrecorded } from '../lib/spokenLines';
import type { ActivityConfig, ActivitySettings } from './model';
import './goFishSettings.css';

// Go fish in the right-hand pane: what learners say, what they play against on their own, and its voices.

type Update = (patch: Partial<ActivitySettings>) => void;
const LABEL: Record<string, string> = Object.fromEntries(FISH_PIECES.map(p => [p.key, p.label]));
const chip = (key: string) => `<span class="gfq-piece" contenteditable="false" data-piece="${key}">${LABEL[key]}</span>`;
const esc = (t: string) => t.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]!));
const toHtml = (text: string) => esc(text).replace(/\{(set|card|name)\}/g, (_, key: string) => chip(key));
function toText(el: HTMLElement): string {
  let out = '';
  for (const n of el.childNodes) out += n instanceof HTMLElement && n.dataset.piece ? `{${n.dataset.piece}}` : n instanceof HTMLElement ? toText(n) : n.textContent ?? '';
  return out.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
}

/** The question, as a line of words with its pieces as chips: no signs or code to learn. */
function QuestionField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const box = useRef<HTMLDivElement>(null), at = useRef<Range | null>(null);
  useEffect(() => { const el = box.current; if (el && el.ownerDocument.activeElement !== el && toText(el).trim() !== value) el.innerHTML = toHtml(value); }, [value]);
  const save = () => { if (box.current) onChange(toText(box.current).trim().slice(0, 160)); };
  const keep = () => { const sel = window.getSelection(); if (sel?.rangeCount && box.current?.contains(sel.anchorNode)) at.current = sel.getRangeAt(0).cloneRange(); };
  const add = (key: string) => {
    const el = box.current; if (!el) return;
    const old = el.querySelector(`[data-piece="${key}"]`); if (old) { old.remove(); save(); return; }
    const piece = document.createRange().createContextualFragment(chip(key)).firstChild as HTMLElement;
    let range = at.current && el.contains(at.current.startContainer) ? at.current : null;
    if (!range) { range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const last = el.lastChild; if (last?.nodeType === 3 && /[?.!]\s*$/.test(last.textContent ?? '')) { range.setStart(last, (last.textContent ?? '').search(/[?.!]\s*$/)); range.collapse(true); } }
    range.deleteContents(); range.insertNode(piece);
    if (!/\s$/.test(piece.previousSibling?.textContent ?? ' ')) piece.before(' ');
    if (/^[\p{L}]/u.test(piece.nextSibling?.textContent ?? '')) piece.after(' ');
    at.current = null; save();
  };
  return <div className="gfq">
    <div ref={box} className="gfq-line" role="textbox" aria-multiline="false" aria-label="The question" contentEditable suppressContentEditableWarning spellCheck onInput={save} onKeyUp={keep} onMouseUp={keep} onBlur={keep}
      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.preventDefault(); }} onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); }} />
    <span className="gfq-add" role="group" aria-label="Pieces of the question">{FISH_PIECES.map(p => { const on = value.includes(`{${p.key}}`); return <button type="button" key={p.key} className="btn small-btn" aria-pressed={on} title={on ? `Take ${p.label} out of the question` : `Put ${p.label} in the question`} onMouseDown={e => e.preventDefault()} onClick={() => add(p.key)}>{p.label}</button>; })}</span>
  </div>;
}

export function GoFishSettings({ config: c, update, onExample }: { config: ActivityConfig; update: Update; onExample?: (id: string) => void }) {
  const s = c.settings, ask = s.fishAsk ?? FISH_WORDS.ask, first = fullSets(c.items)[0]?.cards[0];
  return <>
    <div className="ca-setting gfq-field"><span>What learners ask</span><QuestionField value={ask} onChange={fishAsk => update({ fishAsk })} />
      {first && <small>For example: {fishQuestion(c, first, 'Leo')}</small>}</div>
    <label className="ca-setting">When they have the card<input value={s.fishYes ?? FISH_WORDS.yes} maxLength={80} onChange={e => update({ fishYes: e.target.value })} /></label>
    <label className="ca-setting">When they don’t<input value={s.fishNo ?? FISH_WORDS.no} maxLength={80} onChange={e => update({ fishNo: e.target.value })} /></label>
    {onExample && <label className="ca-setting">Start from an example<NSelect aria-label="Start from an example" value="" onChange={e => { if (e.target.value) onExample(e.target.value); }}><option value="">Choose one</option>{FISH_EXAMPLES.map(x => <option key={x.id} value={x.id}>{x.name} ({x.about})</option>)}</NSelect><small>It takes the place of your sets. You can undo it.</small></label>}
  </>;
}

/** Everyone on their own: how many computer players, whether learners can speak, and the voices. */
export function GoFishComputer({ config: c, update }: { config: ActivityConfig; update: Update }) {
  const { classId } = useEditorClass(), s = c.settings, count = computerCount(s.computers), texts = fishSpoken(c), ready = fullSets(c.items).length >= 3;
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
