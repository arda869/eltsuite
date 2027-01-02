import { lazy, Suspense, useEffect, useState } from 'react';
import type { ClassDoc, Item } from '../../lib/classes';
import { AHEAD, beforeChange, told, untold, type ClassNews, type ClassTime } from '../../lib/classNews';
import { hasVideoRoom, modeOfItem } from '../../lib/lessonMode';
import { cancelledIn, classNow, lessonOf, loneLessons, occurrences, zoneOf, type Session, type Undo } from '../../lib/sessions';
import { showUndo } from '../../components/UndoToast';

const TellClass = lazy(() => import('./TellClass').then((m) => ({ default: m.TellClass })));

/** A class's times, as its learners have them, for “Tell the class” (lib/classNews.ts). */
export function timesOfClass(sessions: Session[], items: Item[] | undefined, id: string): ClassTime[] {
  const a = Date.now(), b = a + AHEAD, own = sessions.filter((s) => s.kind === 'class' && s.classId === id);
  const online = (i: Item | undefined, by: boolean) => by && (!i || hasVideoRoom(modeOfItem(i)));
  return [
    ...[...occurrences(own, a, b), ...cancelledIn(own, a, b)].map((o) => ({ start: o.start, end: o.end, online: online(lessonOf(o, items), !!o.s.online), place: o.s.place?.trim() ?? '', tz: zoneOf(o.s), ...(o.off ? { off: o.off.name ?? '' } : {}) })),
    ...loneLessons(sessions, items, id, a, b).map((i) => ({ start: i.schedule!.at, end: i.schedule!.at + 3600e3, online: hasVideoRoom(modeOfItem(i)), place: '', tz: zoneOf({}) })),
  ];
}

// The class's times were changed somewhere else than in the calendar: the message with Undo offers “Tell the class” too. The
// window has a place of its own (main.tsx), so it opens when the settings are closed by then.
type Telling = { c: ClassDoc; me: { uid: string; name: string }; news: ClassNews; again: boolean; now: ClassTime[]; done: (sent?: string) => void };
let open: ((t: Telling | null) => void) | null = null;
export function TellHost() {
  const [t, setT] = useState<Telling | null>(null);
  useEffect(() => { open = setT; return () => { open = null; }; }, []);
  if (!t) return null;
  const close = (sent?: string) => { setT(null); t.done(sent); };
  return <Suspense fallback={null}><TellClass c={t.c} learners={t.c.learnerCount ?? 0} me={t.me} news={t.news} again={t.again} onClose={() => close()} onSent={() => { told(t.me.uid, t.c.id, t.now, t.news); close(t.c.name); }} /></Suspense>;
}
export const timesNow = async (c: ClassDoc) => { const { sessions, items } = await classNow(c.id); return timesOfClass(sessions, items, c.id); };
/** Runs a change to a class's times, then says what was done, with Undo and, where there are learners, “Tell the class”. */
export async function changeAndTell(c: ClassDoc, me: { uid: string; name: string }, run: () => Promise<Undo>, say: (undo: Undo) => string) {
  const before = c.learnerCount ? await timesNow(c) : [], undo = await run();
  offerToTell(c, me, before, undo, say(undo));
}
/** The same for a change that was made already. `before`: the times the class had. */
export function offerToTell(c: ClassDoc, me: { uid: string; name: string }, before: ClassTime[], undo: Undo, text: string) {
  const again = (sent?: string) => showUndo(sent ? `Sent to ${sent}. ${text}` : text, undo);
  if (!c.learnerCount) return again();
  beforeChange(me.uid, c.id, before);
  const tell = async () => { const now = await timesNow(c).catch(() => null), u = now && untold(me.uid, c.id, () => now); if (u) open?.({ c, me, ...u, now: now!, done: again }); else again(); };
  showUndo(text, undo, false, { act: 'Tell the class', run: () => void tell() });
}
