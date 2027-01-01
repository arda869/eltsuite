import { createContext, useContext, useState, type CSSProperties, type MouseEvent } from 'react';
import { DateField } from '../../components/DateField';
import { MultiSelect } from '../../components/Select';
import { UiIcon } from '../../components/UiIcon';
import { Window } from '../../components/Window';
import type { ClassDoc } from '../../lib/classes';
import { cancelledBy, changesOf, changeText, countOf, coveredBy, dayOf, daysText, type Holiday, type New } from '../../lib/holidays';
import type { Session } from '../../lib/sessions';
import { addDays } from './dates';
import { PublicDays } from './publicDays';

/** What a day without lessons is called, in the head of every view; nothing for the others. */
export const OffDay = createContext<(day: number) => string>(() => '');
/** Opens Days without lessons on what that day is. */
export const OpenOff = createContext<(day: number) => void>(() => {});
/** That name, and the public holiday's. */
export function useDayName() {
  const off = useContext(OffDay), pub = useContext(PublicDays);
  return (day: number) => { const own = off(day), name = pub.on(day); return !name || own.split(', ').includes(name) ? own : [own, name].filter(Boolean).join(' · '); };
}
/** In the narrow week of a phone it is written once, over the days of that week that have it (--days). */
export function OffName({ day, inside }: { day: number; /** It stands in the day's own button, where a press with the keyboard opens the day. */ inside?: boolean }) {
  const on = useDayName(), pub = useContext(PublicDays), openOff = useContext(OpenOff), own = !!useContext(OffDay)(day), name = on(day);
  if (!name) return null;
  const first = new Date(day).getDay() === 1 || on(addDays(day, -1)) !== name;
  let days = 1;
  while (first && new Date(addDays(day, days)).getDay() !== 1 && on(addDays(day, days)) === name) days++;
  // The teacher's own days open Days without lessons, also when the day is a public holiday too. The others open the public holidays.
  const runs = own ? (first ? ' is-first' : '') : ' is-public' + (!inside || (first && days === 1) ? '' : first ? ' is-run is-first' : ' is-run');
  const look = { className: 'ttb-off-name' + runs, title: name, style: { ['--days' as string]: days } as CSSProperties, onClick: (e: MouseEvent) => { e.stopPropagation(); (own ? openOff : pub.open)(day); } };
  return inside ? <small {...look}>{name}</small> : <button type="button" aria-label={`${name}. Open ${own ? 'Days without lessons' : 'the public holidays'}`} {...look}>{name}</button>;
}

const lessons = (n: number) => `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
/** Days without lessons: the ones there are, and one form for more and for changing one. It says what happens to the lessons before it is saved. */
export function OffDays({ day, start, list, classes, sessions, onAdd, onEdit, onRemove, onPublic, onClose }: { /** The day looked at. */ day: number; /** Opened from its name in the calendar. */ start?: Holiday; list: Holiday[]; classes: ClassDoc[]; sessions: Session[]; onAdd: (h: New) => Promise<boolean>; onEdit: (h: Holiday, next: New) => Promise<boolean>; onRemove: (h: Holiday) => Promise<boolean>; /** Opens the public holidays. */ onPublic: () => void; onClose: () => void }) {
  const first = dayOf(day), [name, setName] = useState(start?.name ?? ''), [from, setFrom] = useState(start?.from ?? first), [to, setTo] = useState(start?.to ?? first), [who, setWho] = useState<string[]>(!start || start.classes === 'all' ? [] : start.classes), [busy, setBusy] = useState(false);
  // The last day goes with the first one until the teacher sets it.
  const [ends, setEnds] = useState(!!start);
  const [edits, setEdits] = useState<Holiday | null>(start ?? null), whoOf = (x: Holiday | null) => (!x || x.classes === 'all' ? [] : x.classes);
  /** The form, filled in with these days or empty for new ones. */
  const fill = (x: Holiday | null) => { setEdits(x); setName(x?.name ?? ''); setFrom(x?.from ?? first); setTo(x?.to ?? first); setWho(whoOf(x)); setEnds(!!x); };
  // Classes the list doesn't offer (one that has ended) stay with the days that have them.
  const same = !!edits && [...who].sort().join() === [...whoOf(edits)].sort().join();
  const h: New = { name: name.trim(), from, to, classes: same ? edits.classes : who.length && !classes.every((c) => who.includes(c.id)) ? who : 'all' };
  const right = !!from && !!to && to >= from, changed = !edits || !same || h.name !== edits.name || from !== edits.from || to !== edits.to, ok = right && !!h.name && changed && !busy;
  const counts = new Map<string, number>();
  for (const { s, weeks } of right && !edits ? coveredBy(h, sessions) : []) counts.set(s.classId!, (counts.get(s.classId!) ?? 0) + weeks.length);
  const total = [...counts.values()].reduce((a, b) => a + b, 0), each = classes.filter((c) => counts.has(c.id)).map((c) => `${counts.get(c.id)} in ${c.name}`).join(', ');
  const coming = list.filter((x) => x.to >= dayOf(Date.now())), over = list.filter((x) => !coming.includes(x));
  const run = async (f: () => Promise<boolean>) => { setBusy(true); if (!(await f())) setBusy(false); };
  return (
    <Window title={edits ? `Edit “${edits.name}”` : 'Days without lessons'} size="sm" className="ttb-offdays" onClose={onClose} closeDisabled={busy} onSubmit={() => ok && void run(() => (edits ? onEdit(edits, h) : onAdd(h)))}
      actions={<>
        <button type="button" className="btn" onClick={edits ? () => fill(null) : onClose} disabled={busy}>{edits ? 'Back' : 'Close'}</button>
        <button type="submit" className="btn primary" disabled={!ok}>{busy ? 'Saving…' : 'Save'}</button>
      </>}>
      {!edits && list.length > 0 && <ul className="ttb-off-list" aria-label="Days you have set">
        {[...coming, ...over].map((x) => {
          const n = countOf(cancelledBy(x, sessions)), some = x.classes === 'all' ? 'All my classes' : classes.filter((c) => x.classes.includes(c.id)).map((c) => c.name).join(', ');
          return <li key={x.id}><span><b>{x.name}</b><span className="hint">{[daysText(x), some, n ? `${lessons(n)} cancelled` : ''].filter(Boolean).join(' · ')}</span></span>
            <button type="button" className="btn small-btn" disabled={busy} aria-label={`Edit ${x.name}`} onClick={() => fill(x)}>Edit</button>
            <button type="button" className="btn small-btn" disabled={busy} aria-label={`Remove ${x.name}`} onClick={() => void run(() => onRemove(x))}>Remove</button></li>;
        })}
      </ul>}
      {!edits && <button type="button" className="ttb-callbox" disabled={busy} onClick={onPublic}><UiIcon name="calendar" size={15} />Add public holidays</button>}
      <label className="field" key={edits?.id ?? 'new'}>
        <span>Name</span>
        <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example: Spring holiday" autoFocus data-autofocus="" />
      </label>
      <div className="ttb-two">
        <label className="field"><span>First day</span><DateField label="First day" value={from} onChange={(d) => { setFrom(d); if (d && (!ends || !to || to < d)) setTo(d); }} required /></label>
        <label className="field"><span>Last day</span><DateField label="Last day" value={to} min={from || undefined} onChange={(d) => { setTo(d); setEnds(!!d); }} required /></label>
      </div>
      {classes.length > 1 && <div className="field"><span>Classes</span><MultiSelect label="Classes" value={who} options={classes.map((c) => ({ v: c.id, label: c.name }))} onChange={(v) => setWho(v.length ? [...v, ...who.filter((id) => !classes.some((c) => c.id === id))] : [])} all="All my classes" foot="Without a tick, it is for all your classes." /></div>}
      <p className="hint" role="status">{!right ? 'Choose the first and the last day.'
        : edits ? (changed ? changeText(changesOf(edits, h, sessions, list)) : 'Change the name, the days or the classes. This line then says what happens to your lessons.')
        : total ? `This cancels ${lessons(total)}${counts.size > 1 || classes.length > 1 ? `: ${each}` : ''}. Meetings stay. You can change the days or take them out later.` : 'No lessons to come on these days. The name still shows in your calendar.'}</p>
    </Window>
  );
}
