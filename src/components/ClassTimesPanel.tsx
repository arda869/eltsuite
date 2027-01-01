import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { tell } from '../lib/ask';
import { hasTimes, keepTimes, seriesOf, sessionsFor, startTimes } from '../lib/classTimes';
import type { ClassDoc, Item } from '../lib/classes';
import { newClassId } from '../lib/classes';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { localDay } from '../lib/days';
import { useVideoPrefs } from '../lib/meetings';
import { isSeries, repeatText } from '../lib/repeat';
import { addSessions, changeFrom, cutAt, occurrences, removeSession, useClassSessionsState, zoneOf, type Occurrence, type Session } from '../lib/sessions';
import { localZone } from '../lib/tz';
import { ClassTimesFields, timesFault, videosFor } from '../pages/timetable/ClassTimes';
import { clockRange, shortDay } from '../pages/timetable/dates';
import { showUndo } from './UndoToast';
import { Window } from './Window';

const ChangeTimes = lazy(() => import('../pages/timetable/ChangeTimes').then((m) => ({ default: m.ChangeTimes })));
const AHEAD = 400 * 864e5;

/** The class's times in its settings: what the calendar has from now on. A change or a removal is the calendar's “This one and
 *  the ones after”, from the next lesson on, so what was taught stays. Each is saved at once, apart from the settings' own Save.
 *  `windows` stands beside the settings' window, as a form can't hold another one. */
export function useClassTimes(c: ClassDoc) {
  const { user } = useAuth(), list = useClassSessionsState(c.id), [adding, setAdding] = useState(false), [busy, setBusy] = useState('');
  const [changing, setChanging] = useState<{ o: Occurrence; first: boolean; items: Item[] } | null>(null);
  const rows = useMemo(() => (list ?? []).filter(isSeries).flatMap((s) => {
    const now = Date.now(), next = occurrences([s], now, now + AHEAD).find((o) => o.start > now);
    return next ? [{ o: next, first: !occurrences([s], s.start, next.start - 1).length }] : [];
  }).sort((a, b) => a.o.start - b.o.start), [list]);
  const itemsNow = () => getDocs(collection(db, 'classes', c.id, 'items')).then((s) => s.docs.map((d) => ({ ...(d.data() as Item), id: d.id })));
  const cut = (o: Occurrence, items: Item[]) => cutAt(o.s, o.week, items.find((i) => i.id === o.s.itemId), c.name);
  const change = async (r: (typeof rows)[number]) => {
    setBusy(r.o.s.id);
    try { setChanging({ ...r, items: await itemsNow() }); } catch { void tell('We couldn’t open these times. Check your connection and try again.'); }
    setBusy('');
  };
  const remove = async ({ o, first }: (typeof rows)[number]) => {
    setBusy(o.s.id);
    try {
      const undo = first ? await removeSession(o.s) : (await changeFrom(o.s, cut(o, await itemsNow()), null)).undo;
      showUndo(`Removed the lessons from ${shortDay(o.start)} on`, undo);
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
    {adding && user && <AddTimes c={c} me={{ uid: user.uid, name: user.displayName || 'Teacher' }} onClose={() => setAdding(false)} />}
    {changing && user && <Suspense fallback={null}><ChangeTimes c={c} o={changing.o} items={changing.items} cut={changing.first ? undefined : cut(changing.o, changing.items)} me={{ uid: user.uid, name: user.displayName || 'Teacher' }} onClose={() => setChanging(null)} /></Suspense>}
  </>;
  return { panel, windows };
}

function AddTimes({ c, me, onClose }: { c: ClassDoc; me: { uid: string; name: string }; onClose: () => void }) {
  const today = localDay(), [times, setTimes] = useState(startTimes), [from, setFrom] = useState(c.dates?.start && c.dates.start > today ? c.dates.start : ''), [until, setUntil] = useState(c.dates?.end && c.dates.end > today ? c.dates.end : '');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [id] = useState(newClassId), prefs = useVideoPrefs(me.uid);
  useEffect(() => setError(''), [times, from, until]);
  const ready = times.days.length > 0 && hasTimes(times);
  const add = async () => {
    const fault = timesFault(times, from, until);
    if (fault) return setError(fault);
    setBusy(true);
    try {
      const series = seriesOf(times, { from, until, tz: localZone() }), videos = times.online ? await videosFor(series, prefs, me.uid, c.name) : [];
      const undo = await addSessions(sessionsFor(series, c, me, times, videos).map((s, i): Session => ({ ...s, id: `${id}-${i}` })));
      keepTimes(times);
      onClose();
      showUndo('Added the class times to your calendar', undo);
    } catch (e) {
      console.error(e);
      setError('We couldn’t add the class times. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <Window title="Add class times" size="sm" steady className="clt-window" onClose={onClose} closeDisabled={busy} onSubmit={() => ready && void add()}
      note={error ? <span className="error" role="alert">{error}</span> : times.days.length && !ready ? 'Still needed: a start time' : undefined}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="btn primary" disabled={busy || !ready}>{busy ? 'Adding…' : 'Add'}</button></>}>
      <ClassTimesFields classId={c.id} title="Days" hint="Choose the days this class meets." value={times} onChange={setTimes} uid={me.uid} from={from} until={until} setFrom={setFrom} setUntil={setUntil} />
    </Window>
  );
}
