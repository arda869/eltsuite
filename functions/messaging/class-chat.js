import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { chatsFollowClass, coversInChat, learnerLeft, teachersIn } from './class-shut.js';
import { coveringNow, teachesNow } from '../learning/cover-rules.js';
import { hasTeacher } from '../orgs/no-teacher.js';
import { CLASS_CHAT, messageRules, isClassChat, shutState } from './class-rules.js';

// The chat every class has while its messages and its class chat are on. Only this file makes one or changes who is in
// it: the class's teachers and its learners, always. A chat a teacher had made for the whole class, with the class's name,
// becomes the class's, with its messages (wholeClass). Any other group stays as it is, beside the new class chat. Nothing
// here deletes anything. Turned off, the chat stays with its teachers to read (`off`), and learners get it back when it
// is on again.
// An older class gets its chat when somebody first opens the class or Messages (openClassChats).

const validId = (v) => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const open = (c) => !!c && c.status !== 'deleted' && c.status !== 'session' && !c.session;

/** The class's teachers, in its chat: key → name. One who can only look stays if they were in it already. A class that
 *  waits for a teacher has nobody: its chat goes on for its learners, and whoever takes it over is let in. */
function teachersOf(c, was = [], now = Date.now()) {
  return new Map([...(hasTeacher(c) ? [[c.teacherId, c.teacherName || '']] : []), ...Object.entries(c.coTeachers ?? {}).filter(([k, t]) => t?.role === 'co' || was.includes(k)).map(([k, t]) => [k, t?.name || '']), ...coveringNow(c, now).map(([k, t]) => [k, t.name || ''])]);
}
const chatOfClass = (db, classId) => db.collection('chats').where('classId', '==', classId).where('createdBy', '==', CLASS_CHAT).limit(1);
const orgPolicy = async (tx, db, c) => (validId(c.org) ? (await tx.get(db.doc(`orgs/${c.org}`))).data()?.policy : null) ?? null;
/** Whether a teacher's group was the whole class's, so its older messages were for everybody who would read them now. All
 *  in it teach or learn here, and everybody here is in it, except learners who are known to have joined after it was made. */
function wholeClass(g, c, learners) {
  const inIt = new Set(g.members ?? []), teachers = teachersOf(c, g.members), ids = new Set(learners.map((d) => d.id)), made = Number(g.at);
  if (g.shut || g.was?.length || ![...inIt].every((k) => teachers.has(k) || ids.has(k)) || ![...teachers.keys()].every((k) => inIt.has(k))) return false;
  return learners.every((d) => inIt.has(d.id) || (made > 0 && d.get('createdAt')?.toMillis?.() > made));
}
// The chat always has the class's name.
const named = (chat, c) => (chat.className === c.name && chat.title === c.name ? {} : { className: c.name, title: c.name });

/** The class's chat with exactly the people it should have. `make`: also when it has none yet. Says its id, or ''. */
export async function classChatFor(db, classId, { make = false, now = Date.now() } = {}) {
  if (!validId(classId)) return '';
  const root = db.doc(`classes/${classId}`);
  return db.runTransaction(async (tx) => {
    const c = (await tx.get(root)).data();
    if (!open(c)) return '';
    const r = messageRules(c, await orgPolicy(tx, db, c));
    let there = (await tx.get(chatOfClass(db, classId))).docs[0], adopt = false;
    if (!there && (!make || !r.chat || c.status === 'archived' || !teachersOf(c).size)) return ''; // no new chat without a teacher in it
    if (!there) {
      const own = teachersOf(c), all = (await tx.get(root.collection('learners'))).docs;
      there = (await tx.get(db.collection('chats').where('classId', '==', classId))).docs
        .filter((d) => d.get('kind') === 'group' && d.get('title') === c.name && own.has(d.get('createdBy')) && wholeClass(d.data(), c, all))
        .sort((a, b) => (b.get('lastAt') ?? 0) - (a.get('lastAt') ?? 0))[0];
      adopt = !!there;
    }
    const was = there?.data() ?? {}, teachers = teachersOf(c, was.members, now);
    // Messages off for the whole class: who is in the chat stays, to read it. The class chat off: only the teachers.
    const learners = !r.shown ? [] : (await tx.get(root.collection('learners'))).docs;
    const people = new Map([
      ...[...teachers].map(([k, name]) => [k, { name: name || was.names?.[k] || 'Teacher', role: 'teacher' }]),
      ...learners.filter((d) => !teachers.has(d.id)).map((d) => [d.id, { name: String(d.get('displayName') ?? '') || was.names?.[d.id] || 'Learner', role: 'learner' }]),
    ]);
    const right = {
      members: [...people.keys()], names: Object.fromEntries([...people].map(([k, p]) => [k, p.name])), roles: Object.fromEntries([...people].map(([k, p]) => [k, p.role])),
    };
    const cover = coversInChat(c, right.members, now);
    if (!there) {
      const ref = db.doc(`chats/class_${classId}`);
      tx.create(ref, { ...right, ...(cover ? { cover } : {}), kind: 'group', title: c.name, className: c.name, classId, createdBy: CLASS_CHAT, at: now, lastAt: now, seen: {} });
      return ref.id;
    }
    const off = r.shown ? undefined : true; // nobody writes while learners aren't in it: what is said there is for the class
    const patch = {
      ...(was.off === off ? {} : { off: off ?? FieldValue.delete() }),
      ...(same([...(was.members ?? [])].sort(), [...right.members].sort()) ? {} : { members: right.members }), // the order is nobody's
      ...(same(sorted(was.names), sorted(right.names)) ? {} : { names: right.names }), ...(same(sorted(was.roles), sorted(right.roles)) ? {} : { roles: right.roles }),
      ...(same(sorted(was.cover), sorted(cover)) ? {} : { cover: cover ?? FieldValue.delete() }),
      ...(adopt ? { createdBy: CLASS_CHAT, madeBy: was.createdBy, className: c.name } : named(was, c)),
    };
    if (Object.keys(patch).length) tx.update(there.ref, patch);
    return there.id;
  });
}
const sorted = (o) => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));

/** One learner joined the class or left it: only their place in its chat changes, so a class of 200 joining at once is quick. */
export async function classChatLearner(db, classId, learnerId) {
  if (!validId(classId) || !validId(learnerId)) return false;
  return db.runTransaction(async (tx) => {
    const [cls, learner] = await Promise.all([tx.get(db.doc(`classes/${classId}`)), tx.get(db.doc(`classes/${classId}/learners/${learnerId}`))]);
    const c = cls.data(), chat = (await tx.get(chatOfClass(db, classId))).docs[0];
    if (!open(c) || !chat) return false;
    const r = messageRules(c, await orgPolicy(tx, db, c)), g = chat.data(), inIt = g.members.includes(learnerId), name = String(learner.data()?.displayName ?? '') || 'Learner';
    const belongs = learner.exists && r.shown;
    if (teachersOf(c, g.members).has(learnerId) || belongs === inIt && (!inIt || g.names?.[learnerId] === name)) return false;
    tx.update(chat.ref, belongs
      ? { members: FieldValue.arrayUnion(learnerId), [`names.${learnerId}`]: name, [`roles.${learnerId}`]: 'learner' }
      : { members: FieldValue.arrayRemove(learnerId), [`names.${learnerId}`]: FieldValue.delete(), [`roles.${learnerId}`]: FieldValue.delete() });
    return true;
  });
}

const MOST = 30;
/** Somebody opened a class or Messages: the chats of their classes are there, and right. */
export async function openClassChatsFor(db, auth, data) {
  if (!auth?.uid || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in to open the class chat.');
  const ids = [...new Set(Array.isArray(data?.classIds) ? data.classIds : [])];
  if (!ids.length || ids.length > MOST || !ids.every(validId)) throw new HttpsError('invalid-argument', 'Choose a class.');
  const [profile, account, ...classes] = await db.getAll(db.doc(`users/${auth.uid}`), db.doc(`accounts/${auth.uid}`), ...ids.map((id) => db.doc(`classes/${id}`)));
  if (account.data()?.suspended === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  const mine = classes.filter((d) => d.exists && (teachesNow(d.data(), auth.uid) || (profile.data()?.role === 'learner' && profile.data().classId === d.id)));
  const chats = {};
  for (const d of mine) { const id = await classChatFor(db, d.id, { make: true }); if (id) chats[d.id] = id; }
  return { chats };
}
export const openClassChats = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 120 }, (req) => openClassChatsFor(getFirestore(), req.auth, req.data));

const shapes = (c) => [c?.name, c?.teacherId, c?.coTeachers ?? {}, c?.coverTeachers ?? {}, c?.messaging?.mode === 'off', c?.messaging?.chat ?? true, c?.status, c?.org ?? null];
/** The class's name, teachers or class chat changed. A new class gets its chat with it. */
export const classChatFollows = onDocumentWritten({ document: 'classes/{classId}', region: 'us-central1', maxInstances: 5, retry: true }, async (event) => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (before && (shutState(before) !== shutState(after) || !same(before.coverTeachers, after?.coverTeachers) || String(teachersIn(before).sort()) !== String(teachersIn(after).sort()))) await chatsFollowClass(getFirestore(), event.params.classId, FieldValue.delete(), [...teachersIn(before), ...Object.keys(before.cover ?? {})]);
  if (!open(after) || (before && same(shapes(before), shapes(after)))) return;
  await classChatFor(getFirestore(), event.params.classId, { make: !before || messageRules(after).chat !== messageRules(before).chat });
});
export const classChatPeople = onDocumentWritten({ document: 'classes/{classId}/learners/{learnerId}', region: 'us-central1', maxInstances: 5, retry: true }, async (event) => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (before && after && before.displayName === after.displayName) return;
  await classChatLearner(getFirestore(), event.params.classId, event.params.learnerId);
  if (!after) await learnerLeft(getFirestore(), event.params.classId, event.params.learnerId, FieldValue.delete());
});
/** An organisation turned its class chats on or off: those there already follow. */
export async function classChatsOfOrg(db, org) {
  const classes = (await db.collection('classes').where('org', '==', org).get()).docs.filter((d) => open(d.data()));
  for (let i = 0; i < classes.length; i += 10) await Promise.all(classes.slice(i, i + 10).map((d) => classChatFor(db, d.id)));
  return classes.length;
}
const ofOrg = (o) => [o?.policy?.messages?.on !== false, o?.policy?.messages?.chats !== false];
export const classChatsFollowOrg = onDocumentUpdated({ document: 'orgs/{orgId}', region: 'us-central1', maxInstances: 2, timeoutSeconds: 300, retry: true }, async (event) => {
  if (!same(ofOrg(event.data?.before.data()), ofOrg(event.data?.after.data()))) await classChatsOfOrg(getFirestore(), event.params.orgId);
});
