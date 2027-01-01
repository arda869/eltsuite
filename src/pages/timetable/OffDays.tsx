import { createContext, useContext, useState, type CSSProperties } from 'react';
import { DateField } from '../../components/DateField';
import { MultiSelect } from '../../components/Select';
import { Window } from '../../components/Window';
import type { ClassDoc } from '../../lib/classes';
import { cancelledBy, coveredBy, dayOf, daysText, type Holiday } from '../../lib/holidays';
import type { Session } from '../../lib/sessions';
import { addDays } from './dates';

/** What a day without lessons is called, in the head of every view; nothing for the others. */
export const OffDay = createContext<(day: number) => string>(() => '');
/** In the narrow week of a phone it is written once, over the days of that week that have it (--days). */
export function OffName({ day }: { day: number }) {
  const on = useContext(OffDay), name = on(day);
  if (!name) return null;
  const first = new Date(day).getDay() === 1 || on(addDays(day, -1)) !== name;
  let days = 1;
  while (first && new Date(addDays(day, days)).getDay() !== 1 && on(addDays(day, days)) === name) days++;
  return <small className={'ttb-off-name' + (first ? ' is-first' : '')} title={name} style={{ ['--days' as string]: days } as CSSProperties}>{name}</small>;
}

const lessons = (n: number) => `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
type New = Omit<Holiday, 'id' | 'at'>;
/** Days without lessons: the ones there are, and a form for more. It says how many lessons they cancel before they are saved. */
export function OffDays({ day, list, classes, sessions, onAdd, onRemove, onClose }: { /** The day looked at. */ day: number; list: Holiday[]; classes: ClassDoc[]; sessions: Session[]; onAdd: (h: New) => Promise<boolean>; onRemove: (h: Holiday) => Promise<boolean>; onClose: () => void }) {
  const first = dayOf(day), [name, setName] = useState(''), [from, setFrom] = useState(first), [to, setTo] = useState(first), [who, setWho] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const h: New = { name: name.trim(), from, to, classes: who.length && who.length < classes.length ? who : 'all' };
  const right = !!from && !!to && to >= from, ok = right && !!h.name && !busy;
  const counts = new Map<string, number>();
  for (const { s, weeks } of right ? coveredBy(h, sessions) : []) counts.set(s.classId!, (counts.get(s.classId!) ?? 0) + weeks.length);
  const total = [...counts.values()].reduce((a, b) => a + b, 0), each = classes.filter((c) => counts.has(c.id)).map((c) => `${c.name} ${counts.get(c.id)}`).join(', ');
  const coming = list.filter((x) => x.to >= dayOf(Date.now())), over = list.filter((x) => !coming.includes(x));
  const run = async (f: () => Promise<boolean>) => { setBusy(true); if (!(await f())) setBusy(false); };
  return (
    <Window title="Days without lessons" size="sm" className="ttb-offdays" onClose={onClose} closeDisabled={busy} onSubmit={() => ok && void run(() => onAdd(h))}
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Close</button>
        <button type="submit" className="btn primary" disabled={!ok}>{busy ? 'Saving…' : 'Save'}</button>
      </>}>
      {[...coming, ...over].length > 0 && <ul className="ttb-off-list" aria-label="Days you have set">
        {[...coming, ...over].map((x) => {
          const n = cancelledBy(x, sessions).reduce((a, t) => a + t.weeks.length, 0), some = x.classes === 'all' ? 'All my classes' : classes.filter((c) => x.classes.includes(c.id)).map((c) => c.name).join(', ');
          return <li key={x.id}><span><b>{x.name}</b><span className="hint">{[daysText(x), some, n ? `${lessons(n)} cancelled` : ''].filter(Boolean).join(' · ')}</span></span>
            <button type="button" className="btn small-btn" disabled={busy} aria-label={`Remove ${x.name}`} onClick={() => void run(() => onRemove(x))}>Remove</button></li>;
        })}
      </ul>}
      <label className="field">
        <span>Name</span>
        <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example: Spring holiday" autoFocus />
      </label>
      <div className="ttb-two">
        <label className="field"><span>First day</span><DateField label="First day" value={from} onChange={(d) => { setFrom(d); if (d && (!to || to < d)) setTo(d); }} required /></label>
        <label className="field"><span>Last day</span><DateField label="Last day" value={to} min={from || undefined} onChange={setTo} required /></label>
      </div>
      {classes.length > 1 && <div className="field"><span>Classes</span><MultiSelect label="Classes" value={who} options={classes.map((c) => ({ v: c.id, label: c.name }))} onChange={setWho} all="All my classes" foot="Without a tick, it is for all your classes." /></div>}
      <p className="hint" role="status">{!right ? 'Choose the first and the last day.' : total ? `This cancels ${lessons(total)}${counts.size > 1 || classes.length > 1 ? ` (${each})` : ''}. Meetings stay. You can take the days out again, and the lessons come back.` : 'No lessons to come on these days. The name still shows in your calendar.'}</p>
    </Window>
  );
}
