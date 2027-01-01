import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { tell } from '../lib/ask';
import type { ClassTime } from '../lib/classNews';
import { hasTimes, inWeek, keepTimes, seriesOf, sessionsFor, slotOf, startTimes, type ClassTimes } from '../lib/classTimes';
import type { ClassDoc, Item } from '../lib/classes';
import { newClassId } from '../lib/classes';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { localDay } from '../lib/days';
import { useVideoPrefs } from '../lib/meetings';
import { useHolidays, withHolidays } from '../lib/holidays';
import { isSeries, lastStart, repeatOf, repeatText } from '../lib/repeat';
import { datedText } from '../lib/scopeWords';
import { addSessions, cutAt, endSessions, movedByHand, newTimes, occurrences, useClassSessionsState, zoneOf, type Occurrence, type Session } from '../lib/sessions';
import { fromFields, localZone, sameClock, toFields, wallOf } from '../lib/tz';
import { ClassTimesFields, timesFault, videosFor } from '../pages/timetable/ClassTimes';
import { clockRange, shortDay } from '../pages/timetable/dates';
import { changeAndTell, offerToTell, timesNow } from '../pages/timetable/tellHost';
import { showUndo } from './UndoToast';
import { Window } from './Window';

const ChangeTimes = lazy(() => import('../pages/timetable/ChangeTimes').then((m) => ({ default: m.ChangeTimes })));
const AHEAD = 400 * 864e5;

/** The class's times in its settings: what the calendar has from now on. A change or a removal is the calendar's “This one and
 *  the ones after”, from the next lesson on, so what was taught stays. Each is saved at once, apart from the settings' own Save.
 *  `windows` stands beside the settings' window, as a form can't hold another one. */
export function useClassTimes(c: ClassDoc) {
  const { user } = useAuth(), list = useClassSessionsState(c.id), [adding, setAdding] = useState(false), [busy, setBusy] = useState('');
  const [changing, setChanging] = useState<{ o: Occurrence; first: boolean; items: Item[]; /** The calendar's own form, with everything in it. */ all?: boolean } | null>(null), me = { uid: user?.uid ?? '', name: user?.displayName || 'Teacher' };
  const rows = useMemo(() => (list ?? []).filter(isSeries).flatMap((s) => {
    const now = Date.now(), next = occurrences([s], now, now + AHEAD).find((o) => o.start > now);
    return next ? [{ o: next, first: !occurrences([s], s.start, next.start - 1).length }] : [];
  }).sort((a, b) => a.o.start - b.o.start), [list]);
  const itemsNow = () => getDocs(collection(db, 'classes', c.id, 'items')).then((s) => s.docs.map((d) => ({ ...(d.data() as Item), id: d.id })));
  const cut = (o: Occurrence, items: Item[]) => cutAt(o.s, o.week, items.find((i) => i.id === o.s.itemId), c.name);
  const before = useRef<ClassTime[]>([]); // what the class knew when its times were opened
  const change = async (r: (typeof rows)[number]) => {
    setBusy(r.o.s.id);
    try { before.current = await timesNow(c); setChanging({ ...r, items: await itemsNow() }); } catch { void tell('We couldn’t open these times. Check your connection and try again.'); }
    setBusy('');
  };
  const remove = async ({ o }: (typeof rows)[number]) => {
    setBusy(o.s.id);
    try {
      const items = await itemsNow(), moved = movedByHand(o.s, list ?? []);
      await changeAndTell(c, me, () => endSessions([o.s, ...moved], (s) => items.find((i) => i.id === s.itemId), c.name), (undo) => `Removed the lessons from ${shortDay(o.start)} on${moved.length ? `, with ${movedText(moved)}` : ''}.${datedText(undo)}`);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t remove the lessons. Check your connection and try again.');
    }
    setBusy('');
  };
  const panel = <>
    <h3 className="cs-sec">Class times</h3>
    {list === null ? <span className="hint">One moment…</span> : rows.length ? <ul className="clt-list">{rows.map((r) => {
      const { s, start, end } = r.o, what = repeatText(s, zoneOf(s));
      return <li key={s.id}><span><b>{what}, {clockRange(start, end)}</b><span className="hint">{s.online ? 'Online' : s.place?.trim() || 'In person'} · Next: {shortDay(start)}</span></span>
        <button type="button" className="btn small-btn" disabled={!!busy} aria-label={`Change ${what}`} onClick={() => void change(r)}>Change</button>
        <button type="button" className="btn small-btn" disabled={!!busy} aria-label={`Remove ${what}`} onClick={() => void remove(r)}>Remove</button></li>;
    })}</ul> : <span className="hint">No class times yet. Add the days and times, and the lessons appear in your calendar.</span>}
    <button type="button" className="btn clt-add" onClick={() => setAdding(true)}>Add class times</button>
    {rows.length > 0 && <span className="hint">A change or a removal starts with the next lesson. Lessons you’ve taught stay. To change one lesson only, open it in Calendar.</span>}
  </>;
  const windows = <>
    {adding && user && <AddTimes c={c} me={me} onClose={() => setAdding(false)} />}
    {changing && user && (!changing.all && simple(changing.o.s)
      ? <AddTimes c={c} me={me} of={{ ...changing, list: list ?? [] }} onMore={() => setChanging({ ...changing, all: true })} onClose={() => setChanging(null)} />
      : <Suspense fallback={null}><ChangeTimes c={c} o={changing.o} items={changing.items} cut={changing.first ? undefined : cut(changing.o, changing.items)} me={me} onSaved={(undo) => offerToTell(c, me, before.current, undo, `Changed the lessons from ${shortDay(changing.o.start)} on.${datedText(undo)}`)} onClose={() => setChanging(null)} /></Suspense>)}
  </>;
  return { panel, windows };
}

const and = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
/** “the lesson you moved to Wed 27 January”. */
const movedText = (moved: Session[]) => `the ${moved.length === 1 ? 'lesson' : `${moved.length} lessons`} you moved to ${and(moved.map((s) => shortDay(s.start)))}`;
/** The small window can say it: every week, on this clock. */
const simple = (s: Session) => { const r = repeatOf(s); return r?.freq === 'week' && (r.every || 1) === 1 && sameClock(zoneOf(s), localZone(), s.start); };
/** The times a series has, as the small window asks for them. */
const timesIn = (s: Session): ClassTimes => { const r = repeatOf(s)!, w = wallOf(s.start, zoneOf(s)); return { days: inWeek(r.days?.length ? r.days : [new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay()]), time: toFields(s.start, zoneOf(s)).time, mins: s.mins, each: null, online: !!s.online, place: s.place ?? '' }; };
const endOf = (s: Session) => { const last = lastStart(s, zoneOf(s)); return last === null ? '' : repeatOf(s)?.until ?? toFields(last, zoneOf(s)).date; };

/** Adds class times, or changes a series (`of`) from a day on. */
function AddTimes({ c, me, of, onMore, onClose }: { c: ClassDoc; me: { uid: string; name: string }; of?: { o: Occurrence; items: Item[]; list: Session[] }; onMore?: () => void; onClose: () => void }) {
  const today = localDay(), [had] = useState(() => of && { times: timesIn(of.o.s), from: toFields(of.o.start, localZone()).date, until: endOf(of.o.s) });
  const [times, setTimes] = useState(() => had?.times ?? startTimes()), [from, setFrom] = useState(had?.from ?? (c.dates?.start && c.dates.start > today ? c.dates.start : '')), [until, setUntil] = useState(had?.until ?? (c.dates?.end && c.dates.end > today ? c.dates.end : ''));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [id] = useState(newClassId), prefs = useVideoPrefs(me.uid), holidays = useHolidays(of ? me.uid : undefined);
  useEffect(() => setError(''), [times, from, until]);
  const ready = times.days.length > 0 && hasTimes(times);
  // Changing: from now on, or from a later day. The lessons moved by hand since then go when the days or the hours are others now.
  const day = from > today ? from : '', at = day ? fromFields(day, '00:00', localZone()) : Date.now(), plan = (x: ClassTimes) => JSON.stringify(x.days.map((d) => [d, slotOf(x, d)]));
  const other = !!had && (plan(times) !== plan(had.times) || until !== had.until), changed = !had || other || from !== had.from || times.online !== had.times.online || times.place.trim() !== had.times.place;
  const moved = of && plan(times) !== plan(had!.times) ? movedByHand(of.o.s, of.list, at) : [], own = of?.items.find((i) => i.id === of.o.s.itemId);
  const save = async () => {
    const fault = timesFault(times, day, until);
    if (fault) return setError(fault);
    setBusy(true);
    try {
      const series = seriesOf(times, { from: of ? day : from, until, tz: localZone() }), videos = times.online && !(of?.o.s.online) ? await videosFor(series, prefs, me.uid, c.name) : [];
      if (of) await changeAndTell(c, me, () => newTimes(of.o.s, at, series, { online: times.online, place: times.online ? of.o.s.place : times.place.trim(), ...(times.online && !of.o.s.online ? { video: videos[0] ?? null } : {}) }, moved, own, c.name, (s) => withHolidays(s, holidays)),
        (undo) => `Changed the class times from ${shortDay(Math.min(...series.map((s) => s.start)))} on.${datedText(undo)}`);
      else showUndo('Added the class times to your calendar', await addSessions(sessionsFor(series, c, me, times, videos).map((s, i): Session => ({ ...s, id: `${id}-${i}` }))));
      keepTimes(times);
      onClose();
    } catch (e) {
      console.error(e);
      setError(of ? 'We couldn’t change the class times. Check your connection and try again. Your class still has the old times.' : 'We couldn’t add the class times. Check your connection and try again.');
      setBusy(false);
    }
  };
  // What is changed isn't in its own way: only its lessons before that day are.
  const without = of && ((all: Session[]) => all.flatMap((s) => (moved.some((m) => m.id === s.id) ? [] : s.id !== of.o.s.id ? [s] : [])));
  return (
    <Window title={of ? 'Change class times' : 'Add class times'} size="sm" steady className={of ? 'clt-window is-change' : 'clt-window'} onClose={onClose} closeDisabled={busy} onSubmit={() => ready && changed && void save()}
      note={error ? <span className="error" role="alert">{error}</span> : times.days.length && !ready ? 'Still needed: a start time' : undefined}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="btn primary" disabled={busy || !ready || !changed}>{busy ? (of ? 'Saving…' : 'Adding…') : of ? 'Save' : 'Add'}</button></>}>
      <ClassTimesFields classId={c.id} title="Days" hint="Choose the days this class meets." value={times} onChange={setTimes} uid={me.uid} from={from} until={until} setFrom={setFrom} setUntil={setUntil} without={without} days={of ? 'Your class isn’t on those days.' : undefined} min={of ? today : undefined} />
      {of && times.days.length > 0 && <p className="hint" role="status">{changed ? `The lessons before ${shortDay(day ? at : of.o.start)} stay as they are.${moved.length ? ` ${movedText(moved).replace(/^t/, 'T')} ${moved.length === 1 ? 'goes' : 'go'} with the old times.` : ''}` : 'Change the days, the time or the place. Lessons you’ve taught stay.'}</p>}
      {onMore && <button type="button" className="btn link small" onClick={onMore}>More options</button>}
    </Window>
  );
}
