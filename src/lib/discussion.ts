import { useEffect, useMemo, useState } from 'react';
import { whoPicked } from './tagPicks';
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, increment, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { atOnce } from './atOnce';
import { db } from './firebase';
import { CLASS_OVER, classIsOver, shownName, type ClassDoc } from './classes';
import { serverNow } from './serverTime';
import { discussionRules, fromWhen, isOpen, kindsInPost, opensAt, type ClassDiscussion, type Shown } from './classRules';

// Discussion board: one per class. Threads (a prompt from the teacher, or a learner's own
// thread) with one level of replies. Reactions, @mentions, moderation and private language
// feedback (through the annotation system, keyed "disc:<threadId>").

export type Reactions = Record<string, string[]>; // emoji -> uids
export type Thread = {
  id: string;
  title: string;
  body: string;
  by: string;
  byName: string;
  learnerId?: string;
  teacher: boolean;
  at: number;
  lastAt: number;
  replyCount: number;
  pinned?: boolean;
  locked?: boolean;
  hidden?: boolean;
  approved: boolean;
  link?: { itemId: string; taskId?: string; title: string } | null;
  reactions?: Reactions;
  mentions?: string[];
  reported?: Record<string, number>;
};
export type Post = { id: string; body: string; by: string; byName: string; learnerId?: string; teacher: boolean; at: number; hidden?: boolean; approved: boolean; reactions?: Reactions; mentions?: string[]; reported?: Record<string, number>; edited?: number };
export type DiscussionSettings = { learnersStart: boolean; approval: boolean; replies: boolean; muted: string[]; track: boolean };
export const discussionSettings = (c?: ClassDoc | null): DiscussionSettings => { const r = discussionRules(c); return { learnersStart: r.starts, approval: r.approval, replies: r.replies, muted: c?.discussion?.muted ?? [], track: c?.discussion?.track !== false }; };
export const REACTIONS = ['👍', '❤️', '😂', '💡', '👏'];

const threads = (classId: string) => collection(db, 'classes', classId, 'threads');
const posts = (classId: string, tid: string) => collection(db, 'classes', classId, 'threads', tid, 'posts');

/** `look`: a colleague who can only look at the class: they read everything the teacher does and change nothing. */
export type Me = { uid: string; name: string; learnerId?: string; teacher: boolean; look?: boolean };
/** Who wrote it, as `me` may see them: a classmate has the name the class shows other learners (Class settings). */
export const nameToShow = (x: { teacher?: boolean; byName: string; learnerId?: string }, me: Me, c?: ClassDoc | null) => (me.teacher || x.teacher ? x.byName : shownName(x.byName, x.learnerId ?? '', c));
export const writer = (x: { teacher?: boolean; by: string; byName: string; learnerId?: string }, me: Me, c?: ClassDoc | null) => (x.by === me.uid ? 'You' : x.teacher && !me.teacher ? 'Your teacher' : nameToShow(x, me, c));
/** My name in a notice about what I wrote: a classmate gets the name other learners see, a teacher the full one. */
export const nameInNotice = (me: Me, to: string, c?: ClassDoc | null) => (me.teacher || to === 'teacher' ? me.name : shownName(me.name, me.learnerId ?? '', c));
/** Who is told about a post by `from`, and the name they are given. While the post waits for the teacher (`waits`) only the
    teachers hear of it: a notice has its words in it. `later`: the classmates left out then, told once it is approved. */
export function whoToTell(uids: string[], from: Me, people: { uid: string; learnerId?: string }[], c: ClassDoc | null | undefined, when: 'now' | 'waits' | 'later' = 'now') {
  const told = new Set<string>();
  return uids.filter((u) => u !== from.uid).flatMap((uid) => {
    // A learner's list knows the classmates by their learner ids only (l_…).
    const p = people.find((x) => x.uid === uid || (!!x.learnerId && uid === 'l_' + x.learnerId));
    if (!p) return [];
    const to = p.learnerId ?? 'teacher';
    if (told.has(to) || (when !== 'now' && (to === 'teacher') !== (when === 'waits'))) return [];
    told.add(to);
    return [{ to, uid, fromName: nameInNotice(from, to, c) }];
  });
}
const paused = (c: ClassDoc | null | undefined, me: Me) => !me.teacher && discussionSettings(c).muted.includes(me.learnerId ?? '');
const inTime = (c: ClassDoc | null | undefined, me: Me) => me.teacher || isOpen(discussionRules(c).hours, serverNow());
export const canPost = (c: ClassDoc | null | undefined, me: Me) => !me.look && (me.teacher || !classIsOver(c)) && !paused(c, me) && inTime(c, me);
export const canStart = (c: ClassDoc | null | undefined, me: Me) => canPost(c, me) && (me.teacher || discussionSettings(c).learnersStart);
/** Learners answer a teacher's discussion and their own; one a classmate started, when the class allows it. */
export const canReplyTo = (c: ClassDoc | null | undefined, me: Me, t: Pick<Thread, 'teacher' | 'by' | 'locked'>) => canPost(c, me) && (me.teacher || (!t.locked && (t.teacher || t.by === me.uid || discussionSettings(c).replies)));
/** Why I can't post now, in a learner's words. */
export const noPostWords = (c: ClassDoc | null | undefined, me: Me) => {
  if (me.look || canPost(c, me)) return '';
  if (classIsOver(c)) return `${CLASS_OVER}. You can read the board, but you can’t write on it any more.`;
  if (paused(c, me)) return 'You can read the board, but your teacher has paused your posting for now.';
  const now = serverNow();
  return `You can read the board. ${fromWhen(opensAt(discussionRules(c).hours, now), now)}`;
};
/** What is in this post that learners can't add in this class, as they are told; '' when it is fine. */
export const cannotAdd = (c: ClassDoc | null | undefined, me: Me, text: string) => {
  const bad = me.teacher ? [] : kindsInPost(text).filter((k) => discussionRules(c).no.includes(k));
  return bad.length ? `You can’t add ${bad.join(' or ')} here. Take ${bad.length > 1 ? 'them' : bad[0] === 'links' ? 'the link' : 'the picture'} out, then post again.` : '';
};
/** Whether learners see Discussion. `org`: what their organisation allows. */
export const discussionIsOn = (c: ClassDoc | null | undefined, org?: Shown | null) => discussionRules(c, org).on;

// @Name mentions: names from the roster (first name or full name), plus "teacher".
export function findMentions(text: string, people: { uid: string; name: string }[]): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/@([\p{L}][\p{L}']*)/gu)) {
    const q = m[1].toLowerCase();
    // The one who was picked from the list, when several people have this name.
    for (const p of whoPicked(text, q, people.filter((x) => q === x.name.toLowerCase() || q === x.name.toLowerCase().split(' ')[0]), (x) => x.uid)) out.add(p.uid);
  }
  return [...out];
}

export async function startThread(classId: string, c: ClassDoc | null | undefined, me: Me, t: { title: string; body: string; link?: Thread['link']; mentions?: string[] }) {
  const s = discussionSettings(c);
  const now = Date.now();
  const r = await addDoc(threads(classId), {
    title: t.title.trim().slice(0, 140),
    body: t.body.trim().slice(0, 4000),
    by: me.uid,
    byName: me.name,
    ...(me.learnerId ? { learnerId: me.learnerId } : {}),
    teacher: me.teacher,
    at: now,
    lastAt: now,
    replyCount: 0,
    pinned: false,
    locked: false,
    hidden: false,
    approved: me.teacher || !s.approval,
    link: t.link ?? null,
    reactions: {},
    mentions: t.mentions ?? [],
    createdAt: serverTimestamp(),
  });
  return r.id;
}
export async function reply(classId: string, c: ClassDoc | null | undefined, me: Me, tid: string, body: string, mentions: string[] = []) {
  const s = discussionSettings(c);
  const approved = me.teacher || !s.approval;
  const now = Date.now();
  await addDoc(posts(classId, tid), { body: body.trim().slice(0, 4000), by: me.uid, byName: me.name, ...(me.learnerId ? { learnerId: me.learnerId } : {}), teacher: me.teacher, at: now, hidden: false, approved, reactions: {}, mentions, createdAt: serverTimestamp() });
  markSeen(classId, tid); // what I just wrote is not news to me
  if (approved) await updateDoc(doc(threads(classId), tid), { lastAt: now, replyCount: increment(1) }).catch(() => {});
}
/** When the teacher reads learners' posts first, a learner's changed reply waits for them again, like a new one. */
export async function editPost(classId: string, c: ClassDoc | null | undefined, me: Me, tid: string, p: Pick<Post, 'id' | 'body' | 'approved'>, body: string, mentions?: string[]) {
  const text = body.trim().slice(0, 4000);
  const again = p.approved && text !== p.body && !me.teacher && discussionSettings(c).approval;
  await updateDoc(doc(posts(classId, tid), p.id), { body: text, edited: Date.now(), ...(mentions ? { mentions } : {}), ...(again ? { approved: false } : {}) });
  if (again) await updateDoc(doc(threads(classId), tid), { replyCount: increment(-1) }).catch(() => {});
}
export const editThread = (classId: string, tid: string, patch: Partial<Pick<Thread, 'title' | 'body' | 'pinned' | 'locked' | 'hidden' | 'approved'>>) => updateDoc(doc(threads(classId), tid), patch);
export const deleteThread = (classId: string, tid: string) => deleteDoc(doc(threads(classId), tid));
export const setPost = (classId: string, tid: string, pid: string, patch: Partial<Pick<Post, 'hidden' | 'approved'>>) => updateDoc(doc(posts(classId, tid), pid), patch);
/** A reply waiting for approval was never counted. */
export async function deletePost(classId: string, tid: string, p: Pick<Post, 'id' | 'approved'>) {
  await deleteDoc(doc(posts(classId, tid), p.id));
  if (p.approved) await updateDoc(doc(threads(classId), tid), { replyCount: increment(-1) }).catch(() => {});
}
export async function approvePost(classId: string, tid: string, pid: string) {
  await updateDoc(doc(posts(classId, tid), pid), { approved: true });
  await updateDoc(doc(threads(classId), tid), { lastAt: Date.now(), replyCount: increment(1) }).catch(() => {});
}

export function react(classId: string, tid: string, pid: string | null, emoji: string, uid: string, on: boolean) {
  const ref = pid ? doc(posts(classId, tid), pid) : doc(threads(classId), tid);
  return updateDoc(ref, { [`reactions.${emoji}`]: on ? arrayUnion(uid) : arrayRemove(uid) });
}
export function clearReports(classId: string, tid: string, pid: string | null) {
  const ref = pid ? doc(posts(classId, tid), pid) : doc(threads(classId), tid);
  return updateDoc(ref, { reported: deleteField() });
}
export const muteLearner = (c: ClassDoc, learnerId: string, mute: boolean) => updateDoc(doc(db, 'classes', c.id), { 'discussion.muted': mute ? arrayUnion(learnerId) : arrayRemove(learnerId) });
export const saveDiscussionSettings = (c: ClassDoc, s: Partial<ClassDiscussion>) => updateDoc(doc(db, 'classes', c.id), Object.fromEntries(Object.entries(s).map(([k, v]) => [`discussion.${k}`, v])));

// Threads: teachers see everything; learners see approved, visible ones plus their own.
export function useThreads(classId: string, me: Me | null) {
  const [list, setList] = useState<Thread[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !me) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Thread, 'id'>) }));
    const sort = (l: Thread[]) => [...l].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.lastAt - a.lastAt);
    if (me.teacher) return onSnapshot(query(threads(classId), orderBy('lastAt', 'desc')), (s) => setList(sort(map(s))), () => {});
    let a: Thread[] = [];
    let b: Thread[] = [];
    const merge = () => setList(sort([...a, ...b.filter((x) => !a.some((y) => y.id === x.id))]));
    const u1 = onSnapshot(query(threads(classId), where('approved', '==', true), where('hidden', '==', false)), (s) => ((a = map(s)), merge()), () => ((a = []), merge()));
    const u2 = onSnapshot(query(threads(classId), where('by', '==', me.uid)), (s) => ((b = map(s)), merge()), () => ((b = []), merge()));
    return () => (u1(), u2());
  }, [classId, me?.uid, me?.teacher]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
export function useThread(classId: string, tid: string) {
  const [t, setT] = useState<Thread | null | undefined>(undefined);
  useEffect(() => {
    if (!classId || !tid) return;
    return onSnapshot(doc(threads(classId), tid), (s) => setT(s.exists() ? ({ id: s.id, ...(s.data() as Omit<Thread, 'id'>) }) : null), () => setT(null));
  }, [classId, tid]);
  return t;
}
export function usePosts(classId: string, tid: string, me: Me | null) {
  const [list, setList] = useState<Post[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !tid || !me) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) }));
    const sort = (l: Post[]) => [...l].sort((a, b) => a.at - b.at);
    if (me.teacher) return onSnapshot(query(posts(classId, tid), orderBy('at')), (s) => setList(sort(map(s))), () => {});
    let a: Post[] = [];
    let b: Post[] = [];
    const merge = () => setList(sort([...a, ...b.filter((x) => !a.some((y) => y.id === x.id))]));
    const u1 = onSnapshot(query(posts(classId, tid), where('approved', '==', true), where('hidden', '==', false)), (s) => ((a = map(s)), merge()), () => ((a = []), merge()));
    const u2 = onSnapshot(query(posts(classId, tid), where('by', '==', me.uid)), (s) => ((b = map(s)), merge()), () => ((b = []), merge()));
    return () => (u1(), u2());
  }, [classId, tid, me?.uid, me?.teacher]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}

// Unread markers, per device.
const SEEN = 'll-disc-seen';
const seenKey = (classId: string) => `disc-seen-${classId}`;
export function readSeen(classId: string): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(seenKey(classId)) ?? '{}');
  } catch {
    return {};
  }
}
export function markSeen(classId: string, tid: string) {
  try {
    const cur = readSeen(classId);
    cur[tid] = Date.now();
    localStorage.setItem(seenKey(classId), JSON.stringify(cur));
    window.dispatchEvent(new Event(SEEN));
  } catch {
    /* private window */
  }
}
export const isUnread = (t: Thread, seen: Record<string, number>) => (seen[t.id] ?? 0) < t.lastAt;

/** How many discussions have something new for this learner: the number in their bar and on their home. */
export function useUnreadThreads(classId: string, threads: Thread[], uid?: string) {
  const [seen, setSeen] = useState(() => readSeen(classId));
  useEffect(() => {
    const look = () => setSeen(readSeen(classId));
    look();
    window.addEventListener(SEEN, look);
    return () => window.removeEventListener(SEEN, look);
  }, [classId]);
  return useMemo(() => threads.filter((t) => t.approved && !t.hidden && t.by !== uid && isUnread(t, seen)).length, [threads, seen, uid]);
}

// Participation per learner (posts and replies), for reports.
export async function participation(classId: string) {
  const { getDocs } = await import('firebase/firestore');
  const ts = await getDocs(threads(classId));
  const counts: Record<string, { threads: number; replies: number; name: string }> = {};
  const bump = (learnerId: string | undefined, name: string, k: 'threads' | 'replies') => {
    if (!learnerId) return;
    counts[learnerId] = counts[learnerId] ?? { threads: 0, replies: 0, name };
    counts[learnerId][k]++;
  };
  const replies = await atOnce(ts.docs, (t) => getDocs(posts(classId, t.id)));
  for (const [i, t] of ts.docs.entries()) {
    const d = t.data() as Thread;
    if (!d.teacher) bump(d.learnerId, d.byName, 'threads');
    replies[i].docs.forEach((p) => {
      const pd = p.data() as Post;
      if (!pd.teacher) bump(pd.learnerId, pd.byName, 'replies');
    });
  }
  return counts;
}
