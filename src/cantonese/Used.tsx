import { useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { dayDiff } from '../lib/days';
import { change, type Phrase } from './data';

// That a phrase was said to a real person: a quiet tick, with its day and, if the owner likes, a line on how it went. It is a
// memory of it, and changes nothing about when the phrase comes back.

export const onDay = (at: number) => { const d = dayDiff(at, Date.now()); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d > 300 ? { year: 'numeric' } : {}) })}`; };
export const timesUsed = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export function Used({ uid, p }: { uid: string; p: Phrase }) {
  const all = [...(p.used ?? [])].sort((a, b) => b.at - a.at), last = all[0], today = last && dayDiff(last.at, Date.now()) === 0, [typed, setTyped] = useState<string | null>(null), [problem, setProblem] = useState(false);
  const keep = (used: NonNullable<Phrase['used']>) => { setProblem(false); change(uid, p.id, { used: used.slice(0, 200) }).catch((e) => { console.error(e); setProblem(true); }); };
  const save = () => { if (last) keep([{ ...last, note: (typed ?? '').replace(/\s+/g, ' ').trim() }, ...all.slice(1)]); setTyped(null); };
  return (
    <div className="cy-used">
      <button type="button" className="cy-link" onClick={() => { keep([{ at: Date.now(), note: '' }, ...all]); setTyped(null); }}><UiIcon name="check" size={18} />I used this with someone</button>
      {last && <span role="status">{timesUsed(all.length).replace(/^./, (c) => c.toUpperCase())}, {all.length > 1 ? 'last ' : ''}{onDay(last.at)}{last.note && typed === null ? `. ${last.note}` : ''}</span>}
      {today && typed === null && <><button type="button" className="cy-link" onClick={() => setTyped(last.note)}><UiIcon name="edit" size={18} />{last.note ? 'Change the line' : 'How did it go?'}</button><button type="button" className="cy-link" onClick={() => keep(all.slice(1))}><UiIcon name="undo" size={18} />Undo</button></>}
      {typed !== null && <form onSubmit={(e) => { e.preventDefault(); save(); }}><input autoFocus value={typed} maxLength={160} aria-label="How it went" placeholder="A short line, if you like" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setTyped(null); } }} /><button type="submit" className="btn">Save</button></form>}
      {problem && <p role="alert">We couldn’t save that just now. Check your connection and try again.</p>}
    </div>
  );
}
