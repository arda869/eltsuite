import { asShut, CLASS_SHUT } from '../messages/classChat/shut';
import { inChatNow } from '../../functions/learning/cover-rules.js';
import { keepKnown, lastKnown } from './lastKnown';
import { justMade } from './motion';
import { quietNow } from './status';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, FieldPath, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, arrayUnion, arrayRemove, increment, writeBatch, type DocumentData, type DocumentReference, type WriteBatch } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { app, db, rtdb } from './firebase';
import { serverNow } from './serverTime';
import { onDisconnect, onValue, ref, remove, set } from 'firebase/database';
import type { AnswerKey } from './questions';
import { oldIcon } from '../emoji/icons';
import { groupName } from '../../functions/messaging/group-name.js';
import { bothKeep, isClassChat, kindsIn, teacherAndLearner } from '../../functions/messaging/class-rules.js';
import { groupWithout } from './groupMembers';
import { onItsWay } from './onItsWay';
import { HIDDEN_LINE, useBlocked, whyRefused } from './safety';
import { miniName } from '../minigames/model';
import { isHidden, lastAfter, lastIsHidden, previewOf, reopenedAt, type LastLine } from './chatLast';

// Messages. Learners write to classmates and their teachers; teachers write to learners in
// their classes and to colleagues. Chats are one to one or groups. A message is rich: the
// same text tools as tasks, @tags, replies, reactions, and whole task elements (a question,
// a vocabulary box…) that the reader can answer right there. Teachers can also send
// materials (lessons, tasks, documents, media) that colleagues copy into their own classes.
//
// Everyone has a key: a teacher's sign-in id, or a learner's learner id.

export type Person = { key: string; name: string; role: 'teacher' | 'learner'; classId?: string; authUid?: string; /** A cover teacher's last moment, for a learner who writes to them. */ until?: number; /** Messages are off in their class. */ quiet?: true };
export type Chat = {
  id: string;
  members: string[];
  names: Record<string, string>;
  roles: Record<string, 'teacher' | 'learner'>;
  kind: 'dm' | 'group';
  title?: string;
  usual?: string; // the name a group was given when nobody typed one (functions/messaging/group-name.js)
  classId?: string | null; // set when learners are in it: their teachers can read it
  shut?: Shut; // people can only read it, under Past classes
  off?: true; // the class chat is off: its teachers read it, and nobody writes
  cover?: Record<string, number>; // the last moment of a cover teacher in it: after it they are in it no more
  was?: string[]; // teachers who no longer teach its class, and aren't in it any more
  createdBy: string;
  at: number;
  lastAt: number;
  voiceAt?: number; // when our server last wrote down a voice note here (for search)
  searchRev?: number; // incremented when an older message is edited, deleted or restored
  last?: LastLine;
  seen?: Record<string, number>; // when each person last opened it (for unread counts; private)
  read?: Record<string, number>; // read receipts: as seen, but only from people who share them
  got?: Record<string, number>; // when each person's app last received its messages (delivered)
  fromBlocked?: boolean; // only on this device: its last message is from someone this person blocked
  nothingNew?: boolean; // only on this device: its last message was taken back, and nothing before it is unread
  hidden?: Record<string, number>; // deleted from this person's list (and its messages before then); a new message brings it back
};
export type Msg = {
  id: string;
  by: string;
  name: string;
  role: 'teacher' | 'learner';
  at: number;
  text: string; // plain text, for previews
  content?: JSONContent | null;
  key?: AnswerKey;
  blocks?: number; // task elements in it
  mentions?: string[];
  replyTo?: { id: string; name: string; text: string } | null;
  share?: { id: string; title: string; kind: string; ownerName: string } | null;
  call?: { kind: 'audio' | 'video'; at: number } | null; // a call started in the chat (components/MsgCards)
  file?: { id: string; title: string; kind: string; ownerName: string; copy?: boolean /* opening it asks to make their own */ } | null; // a file from Files, shown with a preview
  place?: { kind: 'folder' | 'lesson' | 'survey'; title: string; to: string; ownerName: string } | null; // a folder or a class lesson, to open together, or a survey to answer
  kept?: number; // how many copies our server has kept of what it said (functions/messaging/kept.js)
  voice?: { media: string; parts: number; secs: number; levels: number[]; from?: { chat: string; msg: string } } | null; // a voice note (src/messages/voice); from: the one it was forwarded from
  att?: { media: string; name: string; size: number; parts: number } | null; // a file from a learner's device (src/messages/files)
  has?: string[]; // what is in a learner's message besides words (class-rules.js), for the rules
  heard?: string[]; // who has played it; only used for each person's own dot
  reactions?: Record<string, string[]>;
  edited?: number;
  deleted?: boolean;
  takenDown?: boolean; // by the people who read reports: nobody can bring it back
  waiting?: boolean; // only on this device: written, not sent yet (no connection)
  shareAnswers?: boolean; // the others see everyone's answers once they have answered
  event?: { what: 'added' | 'removed'; names: string[] } | { what: 'left' | 'class'; names?: undefined }; // who joined or left the group (messages/GroupNote.tsx): a line, not a message
  fwd?: { name: string; at: number } | null; // forwarded: who first sent it, and when
};
// One person's answers to the questions in a message.
// The answers were shown after the first try, so that one counts. What they tried after it is kept beside it.
export type ChatAnswer = { by: string; name: string; at: number; responses: Record<string, unknown>; score: number; total: number; again?: { n: number; responses: Record<string, unknown>; score: number; total: number } };

const col = collection(db, 'chats');
export const msgsCol = (chatId: string) => collection(db, 'chats', chatId, 'msgs');

// Someone took back their last message. The chat is new only if they wrote something else I haven't read: a chat keeps
// no more than its last message, so the others are looked up, once.
// The same goes for a last message from someone this person blocked.
const takenBack = (c: Chat, me: string) => (!!c.last?.deleted || !!c.fromBlocked) && unreadIn(c, me);
const backKey = (c: Chat, me: string) => [c.id, c.lastAt, c.searchRev ?? 0, c.seen?.[me] ?? 0].join();
const stillNew = new Map<string, Promise<boolean>>();
const anyNew = (c: Chat, me: string, blocked: string[]) => {
  const key = backKey(c, me), had = stillNew.get(key);
  if (had) return had;
  const from = Math.max(c.seen?.[me] ?? 0, c.hidden?.[me] ?? 0);
  const p = getDocs(query(msgsCol(c.id), where('at', '>', from), orderBy('at', 'desc'), limit(50))).then((s) => s.docs.some((d) => d.data().by !== me && !d.data().deleted && !d.data().event && !blocked.includes(d.data().by)), () => (stillNew.delete(key), true));
  stillNew.set(key, p);
  return p;
};
/** Why a chat can only be read (functions/messaging/class-shut.js): its class is archived, deleted or gone, its teacher left, or
 *  the learner in it was removed from the class. */
export type Shut = { why: 'archived' | 'deleted' | 'gone' | 'left' | 'removed'; name: string; until?: number; who?: string };
/** My chats, without those of past classes: what everything but People and search uses. */
export function useChats(me?: string) {
  const all = useEveryChat(me);
  return useMemo(() => all && all.filter((c) => !c.shut), [all]);
}
/** With those of past classes, which have `shut`. */
export function useEveryChat(me?: string) {
  const list = useChatList(me), blocked = useBlocked(me), names = Object.keys(blocked).sort().join();
  // The words of someone this person blocked are folded in the list too, as they are in the chat.
  const all = useMemo(() => (list && names ? list.map((c) => (c.last && c.last.by !== me && names.split(',').includes(c.last.by) ? { ...c, fromBlocked: true, last: { ...c.last, text: HIDDEN_LINE, mentions: [] } } : c)) : list), [list, names, me]);
  const [news, setNews] = useState<Record<string, boolean>>({});
  const asked = me && all ? all.filter((c) => takenBack(c, me)) : [], key = asked.map((c) => backKey(c, me!)).join('|');
  useEffect(() => {
    let live = true;
    for (const c of asked) void anyNew(c, me!, names.split(',')).then((some) => live && setNews((x) => ({ ...x, [backKey(c, me!)]: some })));
    return () => void (live = false);
  }, [key, me]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (key && me && all ? all.map((c) => (takenBack(c, me) && !news[backKey(c, me)] ? { ...c, nothingNew: true } : c)) : all), [all, key, news, me]);
}
/** Somebody opened a chat with this person and hasn't written in it: it comes with the first message, or when this person opens it too. */
const onlyOpened = (c: Chat & { call?: unknown }, me: string) => c.kind === 'dm' && !c.last && !c.call && c.createdBy !== me && !c.seen?.[me] && new URLSearchParams(location.search).get('c') !== c.id; // its own address still opens it
function useChatList(me?: string) {
  const [list, setList] = useState<Chat[] | null>(() => lastKnown(`chats ${me}`) ?? null);
  useEffect(() => {
    setList(lastKnown(`chats ${me}`) ?? null);
    if (!me) return;
    return onSnapshot(
      query(col, where('members', 'array-contains', me)),
      { includeMetadataChanges: true },
      (s) => {
        if (s.empty && s.metadata.fromCache) return;
        setList(keepKnown(`chats ${me}`, s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Chat, 'id'>) })).filter((c) => !isHidden(c, me) && !onlyOpened(c, me) && inChatNow(c, me, serverNow())).map((c) => (lastIsHidden(c, me) ? { ...c, last: undefined } : c)).sort((a, b) => b.lastAt - a.lastAt)));
      },
      () => (keepKnown(`chats ${me}`, undefined), setList([])),
    );
  }, [me]);
  useEffect(() => {
    const look = () => setList((l) => l && [...l]);
    for (const e of ['ll-seen', CLASS_SHUT]) window.addEventListener(e, look);
    return () => { for (const e of ['ll-seen', CLASS_SHUT]) window.removeEventListener(e, look); };
  }, []);
  return useMemo(() => list && list.map(asShut), [list]);
}
// For learners, other learners' names as the class shows them (first name, initial, nickname…).
export function withShownNames(list: Chat[] | null, nameFor?: (key: string, name: string) => string): Chat[] | null {
  if (!list || !nameFor) return list;
  return list.map((c) => ({ ...c, names: Object.fromEntries(Object.entries(c.names).map(([k, v]) => [k, c.roles?.[k] === 'learner' ? nameFor(k, v) : v])) }));
}
export const unreadIn = (c: Chat, me: string) => !c.nothingNew && !!c.last && c.last.by !== me && Math.max(c.seen?.[me] ?? 0, seenHere.get(c.id) ?? 0) < c.lastAt;
// In a large class chat everybody's “I've seen it” would reach everybody else, again and again. There it is kept on this
// device and written down now and then, and read receipts aren't sent.
const MANY = 30, SEEN_EVERY = 5 * 60_000;
const seenHere = new Map<string, number>(), seenWritten = new Map<string, number>();
const inMany = (c: Chat) => isClassChat(c) && c.members.length > MANY;
export function useUnread(me?: string) {
  const chats = useChats(me);
  return useMemo(() => (chats ?? []).filter((c) => me && unreadIn(c, me)).length, [chats, me]);
}

export function useMessageHistory(chatId?: string) {
  const [list, setList] = useState<Msg[] | null>(() => (chatId ? lastKnown(`messages ${chatId}`) ?? null : null));
  const [pageSize, setPageSize] = useState(200);
  const [hasOlder, setHasOlder] = useState(false);
  useEffect(() => { setList(chatId ? lastKnown(`messages ${chatId}`) ?? null : null); setPageSize(200); setHasOlder(false); }, [chatId]);
  useEffect(() => {
    if (!chatId) return;
    return onSnapshot(query(msgsCol(chatId), orderBy('at', 'desc'), limit(pageSize)), { includeMetadataChanges: true }, (s) => {
      if (s.empty && s.metadata.fromCache) return;
      setHasOlder(s.docs.length === pageSize);
      const now = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>), ...(d.metadata.hasPendingWrites ? { waiting: true } : {}) })).reverse();
      // One that is as it was stays the same thing, so it isn't drawn again when another comes.
      const had = new Map((lastKnown<Msg[]>(`messages ${chatId}`) ?? []).map((m) => [m.id, m]));
      now.forEach((m, i) => { const was = had.get(m.id); if (was && JSON.stringify(was) === JSON.stringify(m)) now[i] = was; });
      keepKnown(`messages ${chatId}`, now.slice(-200));
      setList(now);
    }, () => { keepKnown(`messages ${chatId}`, undefined); setList([]); setHasOlder(false); });
  }, [chatId, pageSize]);
  return { msgs: list, hasOlder, loadOlder: () => setPageSize((size) => size + 200) };
}

// Opening a chat they deleted from their own list: it is back, without what was written before.
const showAgain = async (c: Chat, me: string) => { if (isHidden(c, me)) await updateDoc(doc(col, c.id), { [`hidden.${me}`]: reopenedAt(c.hidden![me]) }); };
// One to one chats have a fixed id, so the same two people always meet in the same chat.
export async function openChat(me: Person, others: Person[], title = ''): Promise<string> {
  const people = [me, ...others.filter((o) => o.key !== me.key)];
  const members = people.map((p) => p.key);
  const learnerClass = people.find((p) => p.role === 'learner')?.classId ?? null;
  const base = {
    members,
    names: Object.fromEntries(people.map((p) => [p.key, p.name])),
    roles: Object.fromEntries(people.map((p) => [p.key, p.role])),
    classId: learnerClass,
    createdBy: me.key,
    at: serverNow(),
    lastAt: serverNow(),
    seen: { [me.key]: serverNow() },
  };
  // A chat with yourself, for notes: one per person, like WhatsApp's "Message yourself".
  if (people.length === 1) {
    const id = 'self_' + me.key;
    const ref = doc(col, id);
    const s = await getDoc(ref).catch(() => null);
    if (!s?.exists()) await setDoc(ref, { ...base, kind: 'dm' });
    else await showAgain({ ...(s.data() as Chat), id }, me.key);
    return id;
  }
  if (people.length === 2) {
    const id = 'dm_' + [...members].sort().join('_');
    const ref = doc(col, id);
    const s = await getDoc(ref).catch(() => null);
    // The rules let a teacher start one with a learner of theirs or a colleague. The server looks at the rest:
    // a teacher they share a class with, for one. It says no in words when it is neither.
    const old = s?.exists() ? (s.data() as Chat) : null;
    // Only to read until now: the server opens it when they are in a class of mine again, or says why not.
    if (old?.shut) return me.role === 'teacher' ? serverChat({ me: me.name, people: named(people.slice(1)) }) : id;
    const covers = people.filter((p) => p.until).map((p) => [p.key, p.until]);
    if (!s?.exists()) await setDoc(ref, { ...base, ...(covers.length ? { cover: Object.fromEntries(covers) } : {}), kind: 'dm' }).catch((e: { code?: string }) => {
      if (me.role !== 'teacher' || e?.code !== 'permission-denied') throw e;
      return serverChat({ me: me.name, people: named(people.slice(1)) });
    });
    else {
      await showAgain({ ...old!, id }, me.key);
      if (!old!.last && !old!.seen?.[me.key]) await updateDoc(ref, { [`seen.${me.key}`]: serverNow() });
    }
    return id;
  }
  return serverChat({ me: me.name, title: title.trim(), people: named(people.slice(1)) });
}
// Groups, and adding people to one: the server looks at each person first (functions/messaging/start.js).
const named = (people: Person[]) => people.map((p) => ({ key: p.key, name: p.name, classId: p.classId ?? null }));
const serverChat = async (data: { chatId?: string; me?: string; title?: string; people: ReturnType<typeof named> }) => (await httpsCallable<typeof data, { id: string }>(getFunctions(app, 'us-central1'), 'startChat')(data)).data.id;
/** Why a chat couldn't be started, when it is because of who it was with; otherwise the usual words. */
export const chatError = (e: unknown, usual: string) => ((e as { details?: { reason?: string } })?.details?.reason === 'not-yours' || (e as { code?: string })?.code === 'functions/failed-precondition' ? (e as Error).message : (e as { code?: string })?.code === 'permission-denied' ? 'You can’t write to this person just now.' : usual);
/** The chats of these classes, made and put right by our server (functions/messaging/class-chat.js): class → chat. */
export const openClassChats = async (classIds: string[]) => (await httpsCallable<{ classIds: string[] }, { chats: Record<string, string> }>(getFunctions(app, 'us-central1'), 'openClassChats')({ classIds })).data.chats;
/** The class's own chat, back in the list if this person had taken it out. Nothing when the class has none now. */
export async function openClassChat(me: Person, classId: string): Promise<string | undefined> {
  const id = (await openClassChats([classId]))[classId];
  const chat = id ? await getDoc(doc(col, id)) : null;
  if (chat?.exists()) await showAgain({ ...(chat.data() as Chat), id: chat.id }, me.key);
  return id;
}
// Only the teacher who started the group can (managesGroup). The class a group belongs to never changes.
export const addToGroup = (c: Chat, people: Person[]) => serverChat({ chatId: c.id, people: named(people) });
// The group says who joined and who left, in a line of its own: nothing new to read, so nobody gets an unread mark for it.
const withNote = (c: Chat, me: string, event: Msg['event'], change: DocumentData) => {
  const batch = writeBatch(db);
  batch.set(doc(msgsCol(c.id)), { by: me, name: c.names[me] ?? '', role: c.roles[me] ?? 'learner', at: serverNow(), text: '', event });
  batch.update(doc(col, c.id), change);
  return batch.commit();
};
export const removeFromGroup = (c: Chat, me: string, key: string) => withNote(c, me, { what: 'removed', names: [c.names[key] ?? ''] }, groupWithout(c, key));
// Deleting a chat: the person who started it deletes it for everyone; anyone else deletes it from
// their own list, with its messages so far (as in WhatsApp). A new message brings it back.
// Between a teacher and a learner it is always their own list only (bothKeep).
export const deletesForAll = (c: Chat, me: string) => c.createdBy === me && !c.shut && !bothKeep(c);
export const deleteChat = (c: Chat, me: string) => (deletesForAll(c, me)
  ? httpsCallable(getFunctions(app, 'us-central1'), 'deleteConversation')({ chatId: c.id })
  : updateDoc(doc(col, c.id), { [`hidden.${me}`]: serverNow() }));
/** For everyone, with all its messages: a teacher, a past class’s group (functions/messaging/delete.js). */
export const deleteForGood = (c: Chat) => httpsCallable(getFunctions(app, 'us-central1'), 'deleteConversation')({ chatId: c.id });
// Somebody who may not write now (stopped, or outside the class's hours) can still leave: then there is no line about it.
export const leaveGroup = (c: Chat, me: string) => withNote(c, me, { what: 'left' }, { members: arrayRemove(me) }).catch((e) => {
  if ((e as { code?: string }).code !== 'permission-denied') throw e;
  return updateDoc(doc(col, c.id), { members: arrayRemove(me) });
});
export const renameGroup = (c: Chat, title: string) => updateDoc(doc(col, c.id), { title: title.trim() });
// Opening a chat marks it read; with read receipts on, the others can see that too.
export const markRead = (c: Chat, me: string, receipts = true) => {
  if (c.shut) return;
  const now = serverNow();
  const p: Record<string, number> = {};
  if (inMany(c)) {
    if (!unreadIn(c, me)) return;
    seenHere.set(c.id, now);
    window.dispatchEvent(new Event('ll-seen'));
    if (now - (seenWritten.get(c.id) ?? 0) < SEEN_EVERY) return;
    seenWritten.set(c.id, now);
    return updateDoc(doc(col, c.id), { [`seen.${me}`]: now }).catch(() => {});
  }
  if ((c.seen?.[me] ?? 0) < c.lastAt) p[`seen.${me}`] = now;
  if (receipts && (c.read?.[me] ?? 0) < c.lastAt) p[`read.${me}`] = now;
  if (!isClassChat(c) && (c.got?.[me] ?? 0) < c.lastAt) p[`got.${me}`] = gotAt(c);
  return Object.keys(p).length > 0 && updateDoc(doc(col, c.id), p).catch(() => {});
};
/** Someone else's last message can be marked unread again, to come back to. What the others see of it stays. */
export const canMarkUnread = (c: Chat, me: string) => !!c.last && c.last.by !== me && !unreadIn(c, me);
export const markUnread = (c: Chat, me: string) => (seenHere.delete(c.id), updateDoc(doc(col, c.id), { [`seen.${me}`]: c.lastAt - 1 }).catch(() => {}));
// A message from a device whose clock is ahead has a time that hasn't come yet. It has still arrived: said as “now”, it
// would never be enough, and the app would say it again after each of its own writes.
const gotAt = (c: Chat) => Math.max(serverNow(), c.lastAt);
// The app has the new messages (it is open somewhere): "delivered", as two grey ticks.
export function markGot(list: Chat[], me: string) {
  for (const c of list) if (!isClassChat(c) && c.last && c.last.by !== me && (c.got?.[me] ?? 0) < c.lastAt) void updateDoc(doc(col, c.id), { [`got.${me}`]: gotAt(c) }).catch(() => {});
}
// Where a message of mine has got to with each of the others: sent, delivered, read.
export type Tick = 'waiting' | 'sent' | 'got' | 'read';
export function tickOf(c: Chat, m: Msg, me: string, receipts: boolean): Tick {
  if (m.waiting) return 'waiting';
  const others = c.members.filter((k) => k !== me);
  if (!others.length) return 'read';
  if (receipts && others.every((k) => (c.read?.[k] ?? 0) >= m.at)) return 'read';
  if (others.every((k) => Math.max(c.got?.[k] ?? 0, c.read?.[k] ?? 0, c.seen?.[k] ?? 0) >= m.at)) return 'got';
  return 'sent';
}

// Plain text of rich content, and who is tagged in it.
export function plainOf(n?: JSONContent | null): string {
  if (!n) return '';
  if (n.type === 'text') return n.text ?? '';
  if (n.type === 'mention') return '@' + (n.attrs?.label ?? '');
  if (n.type === 'miniGame') { const g = n.attrs?.mini as { title?: string; game?: string } | null; return `Minigame: ${g?.title?.trim() || miniName(g?.game ?? '')}`; }
  if (n.type === 'hardBreak') return ' ';
  if (n.type === 'icon') return oldIcon(String(n.attrs?.name))?.[0] ?? '';
  const inner = (n.content ?? []).map(plainOf).join(n.type === 'doc' ? ' ' : '');
  return inner;
}
export function mentionsOf(n?: JSONContent | null, out: string[] = []): string[] {
  if (!n) return out;
  if (n.type === 'mention' && n.attrs?.id) out.push(String(n.attrs.id));
  (n.content ?? []).forEach((c) => mentionsOf(c, out));
  return out;
}
const INLINE_ONLY = new Set(['paragraph', 'text', 'hardBreak', 'mention', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'ipa', 'stress', 'sym', 'icon']);
// Only the task parts of a message: its task elements and the lines with questions in them.
export const taskPartsOf = (n: JSONContent, hasQuestion: (x: JSONContent) => boolean): JSONContent[] => (n.content ?? []).filter((c) => !INLINE_ONLY.has(c.type ?? '') || hasQuestion(c));
export const blocksIn = (n?: JSONContent | null): number => (!n ? 0 : (n.content ?? []).filter((c) => !INLINE_ONLY.has(c.type ?? '')).length);
// Empty: no words and nothing else in it. A question, a gap or any task element on its own is enough to send.
const BARE = new Set(['doc', 'paragraph', 'text', 'hardBreak']);
const hasThing = (n?: JSONContent | null): boolean => !!n && (!BARE.has(n.type ?? 'doc') || (n.content ?? []).some(hasThing));
export const isEmptyContent = (n?: JSONContent | null) => !plainOf(n).trim() && !hasThing(n);

// Without a connection it is kept and sent later (onItsWay). `late` hears of one refused after that.
export async function sendMsg(c: Chat, me: Person, m: Omit<Msg, 'id' | 'by' | 'name' | 'role' | 'at' | 'waiting'>, late: (e: unknown) => void = (e) => notSent(e, m.text), along?: (batch: WriteBatch, id: string) => void) {
  const at = serverNow();
  const clean = JSON.parse(JSON.stringify({ ...m, ...(me.role === 'learner' ? { has: kindsIn(m) } : {}), by: me.key, name: me.name, role: me.role, at }));
  // The message and the chat preview must either both save or both fail. A partial
  // send used to leave a message behind while telling the sender to retry it.
  const batch = writeBatch(db);
  const message = doc(msgsCol(c.id));
  along?.(batch, message.id);
  batch.set(message, clean);
  batch.update(doc(col, c.id), { lastAt: at, last: { id: message.id, text: previewOf(m), name: me.name, by: me.key, mentions: m.mentions ?? [] }, [`seen.${me.key}`]: at });
  await onItsWay(batch.commit(), late);
}
const say = (e: unknown, words: string) => { console.error(e); void import('./ask').then(({ tell }) => tell(words)); };
const NOT_SENT = 'We couldn’t send one of your messages. Open the chat and send it again.';
const notSent = (e: unknown, text = '') => void whyRefused(e, text).then((why) => say(e, why ?? NOT_SENT));
const notSaved = (e: unknown) => say(e, 'We couldn’t save your change to a message. Open the chat and try again.');
// Keep search invalidation in the same write as the message change. Otherwise a browser can keep
// showing a deleted message from its local search cache long after the message itself is gone.
// The chat's line in the list goes with it (lastAfter), read afresh: someone may have written since.
const changeMessage = async (c: Chat, m: Msg, patch: DocumentData) => {
  const now = await getDoc(doc(col, c.id)).then((s) => (s.exists() ? (s.data() as Chat) : c), () => c);
  const last = lastAfter(now, { ...m, deleted: false, ...patch });
  const write = async (again: boolean): Promise<void> => {
    const batch = writeBatch(db), ref = doc(msgsCol(c.id), m.id), kept = teacherAndLearner(now, m.role === 'teacher') ? await keepCopy(batch, c.id, ref, patch.deleted === true) : {};
    batch.update(ref, { ...patch, ...kept });
    batch.update(doc(col, c.id), { searchRev: increment(1), ...(last ? { last } : {}) });
    // The copy has to be exactly what the message is. Somebody may have reacted a moment ago: once more, read afresh.
    await onItsWay(batch.commit(), notSaved).catch((e) => { if (again && 'kept' in kept && (e as { code?: string }).code === 'permission-denied') return write(false); throw e; });
  };
  await write(true);
};
// With a teacher and a learner in the chat, what the message said goes along in the same write, for a report. Nobody can read
// the copy afterwards, and the rules refuse the change without one. A deleted message that comes back has nothing to keep.
async function keepCopy(batch: WriteBatch, chatId: string, ref: DocumentReference, gone: boolean): Promise<{ kept?: number }> {
  const was = (await getDoc(ref)).data() as Msg | undefined;
  if (!was || was.deleted) return {};
  const kept = (was.kept ?? 0) + 1;
  batch.set(doc(db, 'chats', chatId, 'keptMsgs', `${ref.id}_${kept}`), { ...was, copy: { msg: ref.id, at: serverTimestamp(), gone } });
  return { kept };
}
export const editMsg = (c: Chat, m: Msg, patch: Partial<Msg>) => changeMessage(c, m, JSON.parse(JSON.stringify({ ...patch, ...(m.role === 'learner' ? { has: kindsIn({ ...m, ...patch }) } : {}), edited: serverNow() })));
export const deleteMsg = (c: Chat, m: Msg) => changeMessage(c, m, { deleted: true, content: null, text: '', key: {}, share: null, blocks: 0, ...(m.voice ? { voice: null } : {}), ...(m.att ? { att: null } : {}) });
// Just after deleting, the sender can bring the message back (the Undo notice, or Ctrl+Z).
export const UNDO_MS = 60_000;
const undoable = new Map<string, { chat: string; data: Record<string, unknown>; until: number }>();
export function deleteWithUndo(c: Chat, m: Msg) {
  const { id: _id, ...rest } = m as Msg & Record<string, unknown>;
  void _id;
  undoable.set(m.id, { chat: c.id, until: serverNow() + UNDO_MS, data: JSON.parse(JSON.stringify({ content: rest.content ?? null, text: rest.text ?? '', key: rest.key ?? {}, share: rest.share ?? null, blocks: rest.blocks ?? 0, ...(m.voice ? { voice: m.voice } : {}), ...(m.att ? { att: m.att } : {}) })) });
  return deleteMsg(c, m);
}
export async function undoDelete(c: Chat, m: Msg) {
  const id = m.id;
  const u = undoable.get(id);
  if (!u || u.until < serverNow()) return;
  await changeMessage(c, m, { ...u.data, deleted: false });
  undoable.delete(id);
}
// Quick reactions, under the names the first ones had (src/emoji/icons.ts). Any other emoji is kept as itself.
export const QUICK_REACTS = ['thumbsup', 'love', 'laugh', 'wow', 'think', 'sad'];
// Older reactions were words.
export const WORD_REACTS: Record<string, string> = { thanks: 'Thanks', gotit: 'Got it', great: 'Great', question: 'Question' };
export function react(c: Chat, m: Msg, r: string, me: string) {
  const on = (m.reactions?.[r] ?? []).includes(me);
  if (!on) justMade(m.id + r);
  return updateDoc(doc(msgsCol(c.id), m.id), new FieldPath('reactions', r), on ? arrayRemove(me) : arrayUnion(me)); // some emoji can't stand in a dotted path
}

export const isSelf = (c: Chat) => c.kind === 'dm' && c.members.length === 1;
export const chatTitle = (c: Chat, me: string) => (isSelf(c) ? 'Notes to self' : c.kind === 'group' ? groupName(c) : c.names[c.members.find((k) => k !== me) ?? ''] ?? 'Chat');

// Who is typing: a time stamp in the live database while someone writes, cleared on send.
export function setTyping(chatId: string, me: string, on: boolean) {
  const r = ref(rtdb, `typing/${chatId}/${me}`);
  if (on) {
    set(r, serverNow()).catch(() => {});
    onDisconnect(r).remove().catch(() => {});
  } else remove(r).catch(() => {});
}
export function useTyping(chatId: string, me: string) {
  const [map, setMap] = useState<Record<string, number>>({});
  const [, tick] = useState(0);
  useEffect(() => {
    const off = onValue(ref(rtdb, `typing/${chatId}`), (s) => setMap((s.val() as Record<string, number>) ?? {}), () => {});
    const t = window.setInterval(() => tick((x) => x + 1), 2000);
    return () => (off(), window.clearInterval(t));
  }, [chatId]);
  return Object.entries(map).filter(([k, at]) => k !== me && serverNow() - at < 7000).map(([k]) => k);
}

// Sounds, made in the browser: a soft two-note chime for a new message, a light tap on send.
let ctx: AudioContext | null = null;
export function chime(kind: 'in' | 'out') {
  if (!soundsOn() || (kind === 'in' && quietNow())) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const notes = kind === 'in' ? [[880, 0], [1318.5, 0.09]] : [[660, 0]];
    for (const [f, d] of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d);
      g.gain.linearRampToValueAtTime(kind === 'in' ? 0.12 : 0.06, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + (kind === 'in' ? 0.45 : 0.12));
      o.connect(g).connect(ctx.destination);
      o.start(t + d);
      o.stop(t + d + 0.5);
    }
  } catch {
    /* no sound */
  }
}
export function soundsOn() {
  try {
    return localStorage.getItem('ll.msgSounds') !== 'off';
  } catch {
    return true;
  }
}
export function setSounds(on: boolean) {
  try {
    localStorage.setItem('ll.msgSounds', on ? 'on' : 'off');
  } catch {
    /* fine */
  }
}

// Each teacher chooses whether unread messages come by email, and after how long.
export type MsgPrefs = { email: boolean; after: number; receipts?: boolean; ready?: boolean }; // ready: read from the account, not still the usual ones. after: minutes. receipts: off hides when you've read, and when others have
export const AFTER: [number, string][] = [
  [15, '15 minutes'],
  [60, '1 hour'],
  [240, '4 hours'],
  [1440, '1 day'],
  [4320, '3 days'],
];
export function useMsgPrefs(uid?: string) {
  const [p, setP] = useState<MsgPrefs>({ ready: false, email: false, after: 60, receipts: true });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (s) => {
      const v = s.data()?.msgPrefs as Partial<MsgPrefs> | undefined;
      setP({ ready: true, email: !!v?.email, after: v?.after ?? 60, receipts: v?.receipts !== false });
    }, () => {});
  }, [uid]);
  return p;
}
// Only what was changed: the rest may not have been read yet.
export const saveMsgPrefs = (uid: string, p: Partial<Omit<MsgPrefs, 'ready'>>) => updateDoc(doc(db, 'users', uid), Object.fromEntries(Object.entries(p).map(([k, v]) => ['msgPrefs.' + k, v])));

// Answers to a message's questions. The sender gets all of them; anyone else gets their own, and
// everyone's once they have answered, if the sender allowed that.
const answersCol = (chatId: string, msgId: string) => collection(db, 'chats', chatId, 'msgs', msgId, 'answers');
export const saveAnswer = (chatId: string, msgId: string, a: ChatAnswer) =>
  onItsWay(setDoc(doc(answersCol(chatId, msgId), a.by), JSON.parse(JSON.stringify(a))), (e) => say(e, 'We couldn’t send your answers. Open the chat and send them again.'));
export function useAnswers(chatId: string, m: Msg, me: string, on: boolean) {
  const [mine, setMine] = useState<ChatAnswer | null | undefined>(undefined);
  const [all, setAll] = useState<ChatAnswer[] | null>(null);
  const sender = m.by === me;
  useEffect(() => {
    if (!on || sender) return;
    return onSnapshot(doc(answersCol(chatId, m.id), me), (s) => setMine(s.exists() ? (s.data() as ChatAnswer) : null), () => setMine(null));
  }, [chatId, m.id, me, on, sender]);
  const canList = on && (sender || (!!m.shareAnswers && !!mine));
  useEffect(() => {
    if (!canList) return setAll(null);
    return onSnapshot(answersCol(chatId, m.id), (s) => setAll(s.docs.map((d) => d.data() as ChatAnswer).sort((a, b) => a.at - b.at)), () => setAll(null));
  }, [chatId, m.id, canList]);
  return { mine, all };
}

// Enter to send: on unless turned off (kept on this device).
export function enterSendOn() {
  try {
    const v = localStorage.getItem('ll.enterSend');
    // On a phone the Return key makes a new line unless chosen otherwise.
    return v === null ? !window.matchMedia('(max-width: 640px)').matches : v === '1';
  } catch {
    return true;
  }
}
export function saveEnterSend(v: boolean) {
  try {
    localStorage.setItem('ll.enterSend', v ? '1' : '0');
  } catch {
    /* fine */
  }
}


// Quiet while recording: messages still arrive and count as unread, but make no sound, banner or
// phone notification. The studio turns it on for the length of a recording (quietUntil, a time),
// on this device and for the server's notifications (quiet/{uid}).
let quietTill = 0;
export const isQuiet = () => Date.now() < quietTill;
export async function setQuiet(uid: string | undefined, until: number) {
  quietTill = until;
  if (!uid) return;
  try {
    const { setDoc: set, doc: d } = await import('firebase/firestore');
    await set(d(db, 'quiet', uid), { until });
  } catch { /* quiet on this device at least */ }
}
