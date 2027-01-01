import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { notSession, type ClassDoc } from './classes';
import { keepKnown, lastKnown } from './lastKnown';
import { serverNow } from './serverTime';
import { localZone } from './tz';
import { coversNow, dayWords } from '../../functions/learning/cover-rules.js';

// Cover teachers: a colleague who teaches a class for set days (functions/learning/cover-rules.js). The server adds, changes
// and ends them (functions/learning/covers.js), and its clock says when they are in. Here the pages follow that clock, so
// nothing of a class stays on the screen after its last day.

export { coverLine, coveringNow, coversNow, dayWords, daysWords } from '../../functions/learning/cover-rules.js';
export type Cover = { name: string; first: string; last: string; from: number; until: number };
export type Covers = Record<string, Cover>;
/** One class in a cover teacher's own list. */
export type CoverOf = { id: string; classId: string; className: string; uid: string; first: string; last: string; from: number; until: number; state: 'set' | 'on' | 'ending' };

const call = <T,>(data: object) => httpsCallable<object, T>(getFunctions(app, 'us-central1'), 'coverTeacher', { timeout: 120_000 })(data).then((r) => r.data);
export const setCover = (d: { classId: string; uid: string; first: string; last: string; note: string; byName: string }) => call<Omit<Cover, 'name'>>({ action: 'set', zone: localZone(), ...d });
export const endCover = (classId: string, uid: string, byName: string) => call<{ ended: boolean }>({ action: 'end', classId, uid, byName });
export const coverNote = async (classId: string, uid: string) => String((await getDoc(doc(db, 'classes', classId, 'coverNotes', uid))).data()?.note ?? '');

/** “Cover until 14 January”, for the cover teacher on their days. */
export const coverUntil = (c: Pick<ClassDoc, 'coverTeachers'> | null | undefined, uid?: string | null) => (c && uid && coversNow(c, uid, serverNow()) ? `Cover until ${dayWords(c.coverTeachers![uid].last)}` : '');
/** Those whose days aren't over, the next first. */
export const coversOf = (c: Pick<ClassDoc, 'coverTeachers'>, now = serverNow()) => Object.entries(c.coverTeachers ?? {}).filter(([, x]) => x.until > now).sort((a, b) => a[1].from - b[1].from);

/** This teacher's own days in the class are over, and nothing else lets them in. The rules refuse the class by then; here the page does too. */
export const coverOver = (c: Pick<ClassDoc, 'teacherId' | 'coTeachers' | 'coverTeachers'> | null | undefined, uid?: string | null) => !!c && !!uid && c.teacherId !== uid && !c.coTeachers?.[uid] && !!c.coverTeachers?.[uid] && c.coverTeachers[uid].until <= serverNow();
/** The name of a class that can't be opened because this teacher's days as its cover teacher ended, or ''. */
export async function endedCover(classId: string, uid: string): Promise<string> {
  const kept = lastKnown<CoverOf[]>(`covers ${uid}`)?.find((x) => x.classId === classId && (x.state === 'ending' || x.until <= serverNow()));
  if (kept) return kept.className || 'this class';
  // The notice that the server leaves for them when the days end (functions/learning/covers.js).
  const told = (await getDoc(doc(db, 'reportNews', `cover_${classId}_${uid}_${uid}`)).catch(() => null))?.data();
  return told?.what === 'ended' ? String(told.className || 'this class') : '';
}
export const COVER_ENDED = (name: string) => `Your days as cover teacher of ${name} have ended. What you marked and wrote stays with the class.`;

/** Draws the page again at each of these moments. */
export function useMoments(at: number[]) {
  const [, tick] = useState(0), now = serverNow(), next = Math.min(...at.filter((t) => t > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    // A timer can't be longer than about 24 days.
    const t = window.setTimeout(() => tick((n) => n + 1), Math.min(next - serverNow() + 50, 2 ** 31 - 1));
    return () => window.clearTimeout(t);
  });
}

const asClass = (id: string, d: object) => ({ id, ...d }) as ClassDoc;
const mine = (uid: string) => query(collection(db, 'classCovers'), where('uid', '==', uid));
/** The classes this teacher covers today; null until they have been heard of. */
export function useCoveredClasses(uid?: string | null): { classes: ClassDoc[] | null; covers: CoverOf[] } {
  const [covers, setCovers] = useState<CoverOf[] | null>(() => lastKnown(`covers ${uid}`) ?? null);
  const [docs, setDocs] = useState<Record<string, ClassDoc | null>>({});
  const [again, setAgain] = useState(0);
  useEffect(() => {
    setCovers(lastKnown(`covers ${uid}`) ?? null); setDocs({});
    if (!uid) return;
    return onSnapshot(mine(uid), (s) => setCovers(keepKnown(`covers ${uid}`, s.docs.map((d) => ({ ...(d.data() as Omit<CoverOf, 'id'>), id: d.id })))), () => (keepKnown(`covers ${uid}`, undefined), setCovers([])));
  }, [uid]);
  const list = covers ?? [], now = serverNow();
  useMoments(list.flatMap((x) => [x.from, x.until]));
  const on = list.filter((x) => x.state !== 'ending' && x.from <= now && x.until > now).map((x) => x.classId).sort(), key = on.join();
  useEffect(() => {
    const ids = key ? key.split(',') : [];
    setDocs((was) => Object.fromEntries(ids.map((id) => [id, was[id]]).filter(([, c]) => c)));
    // Asked a moment too early, or without a connection: asked once more.
    let timer = 0;
    const stop = ids.map((id) => onSnapshot(doc(db, 'classes', id), (s) => setDocs((was) => ({ ...was, [id]: s.exists() ? asClass(id, s.data()) : null })), () => { setDocs((was) => ({ ...was, [id]: null })); if (again < 3) timer = window.setTimeout(() => setAgain((n) => n + 1), 5000); }));
    return () => { stop.forEach((f) => f()); window.clearTimeout(timer); };
  }, [key, again]);
  const classes = covers && on.every((id) => id in docs) ? on.map((id) => docs[id]).filter((c): c is ClassDoc => !!c && notSession(c) && coversNow(c, uid, now)) : null;
  const same = classes?.map((c) => c.id).join();
  return { classes: useMemo(() => classes, [docs, same, classes === null]), covers: list }; // eslint-disable-line react-hooks/exhaustive-deps
}
/** The same, once. */
export async function coveredClasses(uid: string): Promise<ClassDoc[]> {
  const now = serverNow(), all = (await getDocs(mine(uid)).catch(() => null))?.docs.map((d) => d.data() as CoverOf).filter((x) => x.state !== 'ending' && x.from <= now && x.until > now) ?? [];
  const got = await Promise.all(all.map((x) => getDoc(doc(db, 'classes', x.classId)).catch(() => null)));
  return got.flatMap((s) => (s?.exists() ? [asClass(s.id, s.data())] : []));
}
