import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, waitForPendingWrites } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { isLate } from '../../functions/learning/late.js';
import { ask, tell } from './ask';
import { countWords } from './classList';
import { dayDiff, dayName, dayAndTime } from './days';
import { app, db } from './firebase';
import { learnerEmail, learnerPassword, learnerProof } from './learners';
import { beforeLeaving, goIn, handBack, learningNow, ownPage } from './learningTab';
import { comingUp, type Session } from './sessions';
import type { Item } from './classes';

// The classes where a teacher is a learner. The link to each is made and followed on our server
// (functions/learning/learning-core.js); the class is opened as its learner by lib/learningTab.ts.

export type LearningItem = Pick<Item, 'id' | 'title' | 'type' | 'order' | 'topicId' | 'schedule' | 'due'> & { todo?: boolean };
type Card = { name: string; level: string; themeColor: string; cover: string | null; classCode: string; teacherName: string };
/** `state` is known once the server has answered: 'pin' the PIN has changed, 'gone' not in the class any more. */
export type LearningClass = Card & { id: string; learnerId: string; joinedAt: number; state?: 'ok' | 'pin' | 'gone'; sessions: Session[]; items: LearningItem[] };
type Now = { classId: string; state: 'ok' | 'pin' | 'gone'; sessions: Session[]; items: LearningItem[] };
export type Joined = Card & { classId: string; already: boolean; avatar: string | null; learnerName: string };

const call = <T,>(data: object) => httpsCallable<object, T>(getFunctions(app, 'us-central1'), 'learningClass')(data).then((r) => r.data);
export const reasonOf = (e: unknown) => (e as { details?: { reason?: string } })?.details?.reason ?? '';

// A PIN typed a moment ago, in this page's memory only: opening the class straight after joining never asks for it again.
const typed = new Map<string, string>();

export async function joinClass(code: string, name: string, secret: string): Promise<Joined> {
  const { data } = await httpsCallable<{ code: string; name: string }, { learnerId: string }>(getFunctions(app, 'us-central1'), 'resolveLearnerSignIn')({ code, name });
  const joined = await learnerProof(data.learnerId, code, secret, (proof) => call<Joined>({ action: 'join', proof }));
  typed.set(joined.classId, secret);
  window.setTimeout(() => typed.delete(joined.classId), 120_000);
  void refresh(true);
  return joined;
}

type Wants = 'pin' | 'newPin' | 'gone' | 'none' | 'retry';
/** Opens the class in this tab. What it still needs comes back when it can't: the PIN, or nothing we can do here. */
export async function openClass(c: Pick<LearningClass, 'id' | 'name' | 'teacherName' | 'learnerId' | 'classCode'>, to: string | null, secret = typed.get(c.id)): Promise<Wants> {
  const info = { classId: c.id, className: c.name, teacherName: c.teacherName, name: c.name, path: ownPage(to) };
  try {
    const { pass } = await call<{ pass: string }>({ action: 'open', classId: c.id });
    goIn({ ...info, token: pass });
    return new Promise(() => {}); // the page is leaving
  } catch (e) {
    const why = reasonOf(e);
    if (why === 'gone' || why === 'none') return why;
    if (why === 'pin') return 'newPin';
    if (why !== 'pass') return 'retry';
    if (!secret) return 'pin';
    // Our server can't make a pass, so the learner's own sign-in opens it.
    goIn({ ...info, email: learnerEmail(c.learnerId), password: learnerPassword(c.classCode, secret) });
    return new Promise(() => {});
  }
}
/** The PIN typed on the way in: the server checks it, and the class opens with it from now on. */
export async function openWithPin(c: LearningClass, to: string | null, secret: string) {
  await learnerProof(c.learnerId, c.classCode, secret, (proof) => call({ action: 'join', proof }));
  typed.set(c.id, secret);
  return openClass(c, to, secret);
}

/** Out of the class, to the teacher's own page. Answers still on their way are sent first. */
export async function backToMyClasses(to = '/classes') {
  const saved = Promise.all([...beforeLeaving].map((f) => f())).then(() => waitForPendingWrites(db)).then(() => true, () => true);
  const sent = await Promise.race([saved, new Promise<boolean>((r) => window.setTimeout(() => r(false), 4000))]);
  if (!sent && !(await ask('Your last answers haven’t been saved yet. Check your connection and wait a moment, or go back to your classes without them.', { ok: 'Go back without them' }))) return;
  await import('./status').then((s) => s.clearStatusBeforeSignOut()).catch(() => {});
  handBack();
  window.location.assign(to);
}
/** The learner's sign-in stopped working (a new PIN, or taken out of the class): the page that says so. */
export function openAgain() {
  const c = learningNow();
  handBack();
  window.location.replace(c ? `/learning/${encodeURIComponent(c.classId)}` : '/classes');
}

// ------------------------------------------------------------------ the list
let known: { uid: string; at: number; classes: Now[] } | null = null;
let asking: Promise<void> | null = null;
let whose = '';
const heard = new Set<() => void>();
async function refresh(now = false) {
  if (!whose || asking || (!now && known?.uid === whose && Date.now() - known.at < 60_000)) return asking ?? undefined;
  const uid = whose;
  asking = call<{ classes: Now[] }>({ action: 'list' }).then((r) => { known = { uid, at: Date.now(), classes: r.classes }; }, () => {}).finally(() => { asking = null; heard.forEach((f) => f()); });
  return asking;
}

/** Null until the first answer. The classes themselves come from the person's own list, so they show at once. */
export function useLearning(uid?: string): LearningClass[] | null {
  const [links, setLinks] = useState<Omit<LearningClass, 'sessions' | 'items' | 'state'>[] | null>(null);
  const [tick, setTick] = useState(0);
  const any = !!links?.length, ids = links?.map((l) => l.id).join() ?? '';
  useEffect(() => {
    setLinks(null);
    if (!uid) return;
    whose = uid;
    return onSnapshot(collection(db, 'users', uid, 'learning'), (s) => setLinks(s.docs.map((d) => ({ ...(d.data() as Omit<LearningClass, 'id'>), id: d.id }))), () => setLinks([]));
  }, [uid]);
  useEffect(() => {
    if (!any) return;
    const hear = () => setTick((n) => n + 1), back = () => { if (document.visibilityState === 'visible') void refresh(); };
    heard.add(hear);
    const heardOf = known?.classes ?? [];
    void refresh(!ids.split(',').every((id) => heardOf.some((c) => c.classId === id)));
    document.addEventListener('visibilitychange', back);
    const every = window.setInterval(back, 5 * 60_000);
    return () => { heard.delete(hear); document.removeEventListener('visibilitychange', back); window.clearInterval(every); };
  }, [any, ids]);
  return useMemo(() => links && links.map((l) => {
    const now = known?.uid === uid ? known?.classes.find((c) => c.classId === l.id) : undefined;
    return { ...l, state: now?.state, sessions: now?.sessions ?? [], items: now?.items ?? [] };
  }).sort((a, b) => b.joinedAt - a.joinedAt), [links, tick, uid]); // eslint-disable-line react-hooks/exhaustive-deps
}
const NONE: LearningClass[] = [];
/** The ones that can be opened now, for lists that only add to a page. */
export const useOpenLearning = (uid?: string) => { const all = useLearning(uid); return useMemo(() => all?.filter((c) => c.state === 'ok') ?? NONE, [all]); };

/** One line about what comes next: the time in bold, then what it is. */
export function nextInClass(c: LearningClass, now = Date.now()): { when: string; what: string } {
  if (c.state === 'gone') return { when: '', what: 'You’re not in this class any more' };
  if (c.state === 'pin') return { when: 'Your PIN has changed', what: '' };
  if (!c.state) return { when: '', what: 'One moment…' };
  const next = comingUp(c.sessions, { [c.id]: c.items as Item[] }, now)[0];
  const due = c.items.filter((i) => i.todo && i.due).sort((a, b) => a.due! - b.due!), first = due[0];
  if (first && (!next || first.due! < next.at)) {
    const late = isLate(now, first.due), only = due.every((i) => i.type === 'lesson');
    return { when: `${late ? 'Was due' : 'Due'} ${dayName(first.due!, now).replace(/^(Today|Tomorrow|Yesterday)$/, (d) => d.toLowerCase())}`, what: due.length === 1 ? first.title : only ? `${due.length} lessons to do` : `${due.length} things to do` };
  }
  if (next) return { when: next.at <= now ? 'On now' : dayAndTime(next.at, now), what: next.item?.title ?? '' };
  return { when: '', what: countWords(c.items).replace(', none planned', '') };
}

/** Something to show on Home: a lesson today, or work due by the day after tomorrow (or since yesterday). */
export function soonInClass(c: LearningClass, now = Date.now()): boolean {
  if (c.state !== 'ok') return false;
  const next = comingUp(c.sessions, { [c.id]: c.items as Item[] }, now)[0];
  return (!!next && dayDiff(now, next.at) <= 0) || c.items.some((i) => i.todo && !!i.due && i.due > now - 864e5 && i.due < now + 2 * 864e5);
}

/** Asks first. The learner, the answers and the class stay as they are. */
export async function takeOffMyPage(c: Pick<LearningClass, 'id' | 'name' | 'teacherName'>): Promise<boolean> {
  if (!(await ask(`Take ${c.name} off your page? Your work stays with ${c.teacherName || 'your teacher'}. To come back, join again with the class code and your PIN.`, { ok: 'Take off my page' }))) return false;
  try { await call({ action: 'leave', classId: c.id }); return true; }
  catch (e) { console.error(e); await tell(`We couldn’t take ${c.name} off your page. Check your connection and try again.`); return false; }
}
