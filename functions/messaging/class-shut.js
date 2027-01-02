import { isClassChat, shutState } from './class-rules.js';
import { clearLater } from './later-clear.js';
import { hasTeacher } from '../orgs/no-teacher.js';
import { coveringNow } from '../learning/cover-rules.js';

// The chats that belong to a class: its class chat, the groups with its learners, and the chats of one teacher and one
// learner. They follow the class. `shut` on a chat says that people can only read it, and why:
//   { why: 'archived' | 'deleted' | 'gone' | 'left' | 'removed', name (the class), until (when a deleted class goes for good), who (the teacher who left, or
//   the learner who was removed from the class: learnerLeft, below) }
// `was` lists the teachers who no longer teach the class. They aren't in the chat any more, so nothing of it is theirs to
// read. A teacher who is added again is back in it. Colleagues' own chats have nothing to do with a class.
export const KEPT_DAYS = 30; // DELETE_AFTER_DAYS in src/lib/deletion.ts
const validId = (v) => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const learnersIn = (d) => (d.get('members') ?? []).filter((k) => d.get('roles')?.[k] === 'learner');
const past = (d) => d.get('was') ?? [];
/** Notes to self have one member, and no teacher who left. */
const ofClass = (d) => isClassChat(d.data()) || ((d.get('members')?.length > 1 || past(d).length > 0) && learnersIn(d).length > 0);
/** A class that waits for a teacher (functions/orgs/leave-core.js) has none here. */
export const teachersIn = (c, now = Date.now()) => (c ? [...(hasTeacher(c) ? [c.teacherId] : []), ...Object.keys(c.coTeachers ?? {}), ...coveringNow(c, now).map(([k]) => k)] : []);
/** `cover` on a chat: the last moment of each cover teacher in it, for the rules and inChatNow. */
export const coversInChat = (c, members, now = Date.now()) => { const all = coveringNow(c, now).filter(([k]) => members.includes(k)).map(([k, x]) => [k, x.until]); return all.length ? Object.fromEntries(all) : undefined; };
const chatsOf = async (db, classId) => (await db.collection('chats').where('classId', '==', classId).get()).docs.filter(ofClass);
const shutWith = (why, c, d) => ({
  why, name: String(c?.name ?? d.get('shut')?.name ?? d.get('className') ?? ''),
  ...(why === 'deleted' && c?.deletedAt ? { until: (c.deletedAt.toMillis?.() ?? Number(c.deletedAt)) + KEPT_DAYS * 86400_000 } : {}),
  ...(why === 'left' ? { who: String(d.get('names')?.[past(d)[0]] ?? '') } : {}),
});

/** Puts a class's chats right, for the class as it is now: closed or open again, without the teachers who stopped teaching
 *  it (`stopped`: who might have), and with those who are back. Nothing is erased, and doing it twice, or late, comes to
 *  the same. `none` is the database's “take the field away”: the notification job has a copy of the library of its own.
 *  Says how many chats changed. */
export async function chatsFollowClass(db, classId, none, stopped = [], now = Date.now()) {
  if (!validId(classId)) return 0;
  const root = db.doc(`classes/${classId}`), c = (await root.get()).data();
  if (c?.status === 'session') return 0;
  const teach = teachersIn(c, now), out = c ? stopped.filter((k) => !teach.includes(k)) : [], state = shutState(c);
  const chats = await chatsOf(db, classId);
  const people = (d) => {
    const went = [...past(d).filter((k) => !teach.includes(k)), ...out.filter((k) => d.get('members').includes(k) && !past(d).includes(k))];
    return { went, members: [...d.get('members').filter((k) => !went.includes(k)), ...past(d).filter((k) => teach.includes(k))] };
  };
  // A learner in another class now takes their chat with a teacher along, when that teacher teaches them there too.
  const loses = chats.filter((d) => d.get('kind') === 'dm' && (state || people(d).went.length));
  const next = await classNow(db, root, classId, [...new Set(loses.flatMap(learnersIn))]);
  const todo = [];
  for (const d of chats) {
    if (d.get('kind') === 'dm' && d.get('shut')?.why === 'removed') continue; // the learner's account is gone, whatever the class does
    if (d.get('kind') === 'dm' && learnersIn(d).some((k) => next.teachers.has(k))) continue; // colleagues: one took a course
    let { went, members } = people(d), cls = c, id = classId, why = state;
    const other = d.get('kind') === 'dm' ? next.of.get(learnersIn(d)[0]) : undefined, theirs = [...past(d), ...d.get('members')].filter((k) => d.get('roles')?.[k] === 'teacher');
    if (loses.includes(d) && other && theirs.length && theirs.every((k) => teachersIn(other.c, now).includes(k))) {
      cls = other.c; id = other.id; why = shutState(cls); went = []; members = [...new Set([...d.get('members'), ...past(d)])];
    }
    const taught = isClassChat(d.data()) || members.some((k) => d.get('roles')?.[k] === 'teacher');
    if (!why && went.length && !taught) why = 'left';
    const want = why ? shutWith(why, cls, { get: (k) => (k === 'was' ? went : d.get(k)) }) : undefined, keep = isClassChat(d.data()) ? [] : went, cover = coversInChat(cls, members, now);
    const patch = {
      ...(id === classId ? {} : { classId: id }), ...(same(members, d.get('members')) ? {} : { members }), ...(same(keep, past(d)) ? {} : { was: keep.length ? keep : none }),
      ...(same(sorted(want), sorted(d.get('shut'))) ? {} : { shut: want ?? none }), ...(same(sorted(cover), sorted(d.get('cover'))) ? {} : { cover: cover ?? none }),
    };
    if (Object.keys(patch).length) todo.push([d.ref, patch]);
  }
  for (let i = 0; i < todo.length; i += 400) { const b = db.batch(); for (const [ref, patch] of todo.slice(i, i + 400)) b.update(ref, patch); await b.commit(); }
  return todo.length;
}
const sorted = (o) => (o ? Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)) : null);

/** What a group says when somebody joins or leaves it (`event` on a message, GroupNote in MessagesPage.tsx). It isn't news: the chat's
 *  last message and who has read it stay as they are. */
export const groupNote = (by, name, role, at, event) => ({ by, name, role, at, text: '', event });

/** A learner was removed from a class, and their account with it. They go out of every group, which says so, and a chat
 *  between them and one other person can only be read. Nobody's messages are deleted. One who moved to another class keeps
 *  their chats (functions/learners/change.js). Doing it twice comes to the same. Says how many chats changed. */
export async function learnerLeft(db, classId, learnerId, none, now = Date.now()) {
  if (!validId(classId) || !validId(learnerId)) return 0;
  const root = db.doc(`classes/${classId}`), [c, l, account] = await Promise.all([root.get(), root.collection('learners').doc(learnerId).get(), db.collection('users').where('learnerId', '==', learnerId).limit(1).get()]);
  if (!c.exists || l.exists || account.size) return 0;
  const chats = (await db.collection('chats').where('members', 'array-contains', learnerId).get()).docs.filter((d) => !isClassChat(d.data()) && d.get('members').length > 1);
  let n = 0;
  for (const { ref } of chats) n += await db.runTransaction(async (tx) => {
    const g = (await tx.get(ref)).data(), who = String(g?.names?.[learnerId] ?? '');
    if (!g?.members?.includes(learnerId)) return 0;
    if (g.kind === 'dm') {
      if (g.shut?.why === 'removed') return 0;
      tx.update(ref, { shut: { why: 'removed', name: String(c.get('name') ?? ''), who } });
      return 1;
    }
    tx.set(ref.collection('msgs').doc(`left_${learnerId}`), groupNote(learnerId, who, 'learner', now, { what: 'class' }));
    tx.update(ref, { members: g.members.filter((k) => k !== learnerId), [`names.${learnerId}`]: none, [`roles.${learnerId}`]: none });
    return 1;
  });
  return n;
}

/** Which of these learners have a teacher's account, and the other class of those who moved. */
async function classNow(db, root, classId, keys) {
  const teachers = new Set(), of = new Map();
  if (!keys.length) return { teachers, of };
  const here = new Set((await root.collection('learners').get()).docs.map((d) => d.id));
  for (let i = 0; i < keys.length; i += 30) {
    const some = keys.slice(i, i + 30), away = some.filter((k) => !here.has(k));
    for (const u of await db.getAll(...some.map((k) => db.doc(`users/${k}`)))) if (u.get('role') === 'teacher') teachers.add(u.id);
    if (away.length) for (const u of (await db.collection('users').where('learnerId', 'in', away).get()).docs) if (validId(u.get('classId')) && u.get('classId') !== classId) of.set(u.get('learnerId'), u.get('classId'));
  }
  const classes = new Map();
  for (const id of new Set(of.values())) classes.set(id, (await db.doc(`classes/${id}`).get()).data());
  return { teachers, of: new Map([...of].filter(([, id]) => classes.get(id)).map(([k, id]) => [k, { id, c: classes.get(id) }])) };
}

/** The messages of a chat that have to stay although the chat is erased. There are none: a report has copies of its own from
 *  the moment it is sent (functions/safety/reports.js), and keeps them as long as the report itself is kept. */
export async function messagesKeptForReports(_db, _chatId) { return []; }

/** Erases a chat with everything in it: messages, answers, scores, pictures, files, voice notes and their words. A
 *  message kept for a report stays, with its sound or file, where nobody in the chat can open it. Safe to run again. */
export async function eraseChat(db, ref) {
  await clearLater(db, 'chat', ref.id); // what waits to be sent there goes with it
  const kept = await messagesKeptForReports(db, ref.id);
  // The chat itself goes last, so a run that stopped half way finds it again.
  if (!kept.length) {
    for (const part of await ref.listCollections()) await db.recursiveDelete(part);
    await ref.delete();
    return true;
  }
  await ref.update({ members: [], shut: { why: 'gone', name: '' } });
  const msgs = await db.getAll(...kept.map((id) => ref.collection('msgs').doc(id))), media = msgs.map((m) => m.get('voice')?.media ?? m.get('att')?.media).filter(Boolean);
  for (const m of (await ref.collection('msgs').get()).docs) if (!kept.includes(m.id)) await db.recursiveDelete(m.ref);
  for (const m of (await ref.collection('media').get()).docs) if (!media.some((id) => m.id === id || m.id.startsWith(id + '_'))) await m.ref.delete();
  for (const m of (await ref.collection('voice').get()).docs) if (!kept.includes(m.id)) await m.ref.delete();
  return false;
}
/** Erases every chat of a class that is being deleted for good. A chat its teacher and learner still have in another class stays. */
export async function eraseClassChats(db, classId, none) {
  if (!validId(classId)) return 0;
  await chatsFollowClass(db, classId, none);
  const next = await chatsOf(db, classId), known = new Set((await db.getAll(...[...new Set(next.flatMap(learnersIn))].map((k) => db.doc(`users/${k}`)), db.doc('users/-'))).filter((u) => u.get('role') === 'teacher').map((u) => u.id));
  let n = 0;
  for (const d of next) if (d.get('kind') !== 'dm' || !learnersIn(d).some((k) => known.has(k))) { await eraseChat(db, d.ref); n += 1; }
  return n;
}
