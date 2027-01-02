import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { shutState } from './class-rules.js';
import { usualGroupName } from './group-name.js';
import { OWNER } from './owner.js';
import { coversNow, inChatNow } from '../learning/cover-rules.js';
import { coversInChat, groupNote } from './class-shut.js';

// Who a teacher may write to: the learners of any class they teach or look in on, and their colleagues: the teachers
// in their list, in their organisation, or in one of their classes. firestore.rules lets a page start a chat with one
// such person by itself; groups, adding people to one, and two teachers who only share a class come here.
const MOST = 60;
const isKey = (k) => typeof k === 'string' && k.length > 0 && k.length <= 128 && !k.includes('/') && !/^\.\.?$/.test(k) && !k.startsWith('__');
const words = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
const refuse = (code, message) => { throw new HttpsError(code, message); };

export async function superAdmin(db, token) {
  const email = String(token?.email ?? '').toLowerCase();
  if (!email) return false;
  return email === OWNER || (token.email_verified === true && (await db.doc(`superAdmins/${email}`).get()).exists);
}

/** The teachers and learners among `people` this teacher may write to: key → { role, classId? }. Anyone else is left out. */
export async function mayReach(db, uid, token, people) {
  const found = new Map(), keys = [...new Set(people.map((p) => p.key))].filter((k) => k !== uid);
  const email = String(token?.email ?? '').toLowerCase();
  const [account, own, joined, covered, everyone, runs] = await Promise.all([
    db.doc(`accounts/${uid}`).get(),
    db.collection('classes').where('teacherId', '==', uid).get(),
    db.collection('classes').where('teacherIds', 'array-contains', uid).get(),
    db.collection('classCovers').where('uid', '==', uid).get(),
    superAdmin(db, token),
    email ? db.collection('orgs').where('adminEmails', 'array-contains', email).get() : { docs: [] },
  ]);
  const orgId = account.get('org'), org = typeof orgId === 'string' && orgId ? (await db.doc(`orgs/${orgId}`).get()).data() : null;
  // An organisation's admins look after its teachers, and the learners of its classes.
  const inOrg = Object.assign({}, org?.teachers?.[uid] ? org.teachers : null, ...runs.docs.map((o) => o.get('teachers'))), running = new Set(runs.docs.map((o) => o.id));
  const mine = new Map();
  for (const c of [...own.docs, ...joined.docs]) if (!shutState(c.data())) mine.set(c.id, c.data());
  for (const c of covered.size ? await db.getAll(...covered.docs.map((d) => db.doc(`classes/${d.get('classId')}`))) : []) if (coversNow(c.data(), uid) && !shutState(c.data())) mine.set(c.id, c.data());
  const named = [...new Set(people.map((p) => p.classId).filter((id) => isKey(id) && !mine.has(id)))].slice(0, 10);
  for (const c of named.length ? await db.getAll(...named.map((id) => db.doc(`classes/${id}`))) : [])
    if (c.exists && !shutState(c.data()) && (everyone || running.has(c.get('org')))) mine.set(c.id, c.data());
  const teaches = (k) => [...mine.values()].some((c) => c.teacherId === k || c.coTeachers?.[k] || coversNow(c, k));
  const left = [];
  for (const k of keys) (inOrg[k] || teaches(k) ? found.set(k, { role: 'teacher' }) : left.push(k));
  if (left.length) {
    const backs = await db.getAll(...left.map((k) => db.doc(`users/${k}/colleagues/${uid}`)));
    backs.forEach((d, i) => d.exists && found.set(left[i], { role: 'teacher' }));
  }
  // The class the page says a learner is in, then the teacher's other classes.
  const said = new Map(people.map((p) => [p.key, p.classId]));
  let looking = left.filter((k) => !found.has(k));
  const first = looking.filter((k) => mine.has(said.get(k)));
  if (first.length) (await db.getAll(...first.map((k) => db.doc(`classes/${said.get(k)}/learners/${k}`)))).forEach((d, i) => d.exists && found.set(first[i], { role: 'learner', classId: said.get(first[i]) }));
  for (const id of mine.keys()) {
    looking = looking.filter((k) => !found.has(k));
    if (!looking.length) break;
    (await db.getAll(...looking.map((k) => db.doc(`classes/${id}/learners/${k}`)))).forEach((d, i) => d.exists && found.set(looking[i], { role: 'learner', classId: id }));
  }
  if (everyone && looking.some((k) => !found.has(k))) {
    looking = looking.filter((k) => !found.has(k));
    (await db.getAll(...looking.map((k) => db.doc(`users/${k}`)))).forEach((d, i) => d.get('role') === 'teacher' && found.set(looking[i], { role: 'teacher' }));
  }
  return found;
}

export const NOT_YOURS = 'You can write to your own learners and your colleagues.';
function refuseMissing(people, found, uid) {
  const missing = people.filter((p) => p.key !== uid && !found.has(p.key));
  if (!missing.length) return;
  const names = missing.slice(0, 3).map((p) => p.name).filter(Boolean), more = missing.length - names.length;
  const who = !names.length ? 'Someone you chose' : more > 0 ? `${names.join(', ')} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  throw new HttpsError('permission-denied', `${who} ${missing.length > 1 ? 'aren’t' : 'isn’t'} one of your learners or colleagues. ${NOT_YOURS}`, { reason: 'not-yours' });
}

const CLOSED = 'You can only read this chat now.';
export async function startChatFor(db, auth, data, now = Date.now()) {
  if (!auth?.uid) refuse('unauthenticated', 'Sign in to write to someone.');
  const uid = auth.uid, people = (Array.isArray(data?.people) ? data.people : []).map((p) => ({ key: p?.key, name: words(p?.name, 120), classId: isKey(p?.classId) ? p.classId : null }));
  if (!people.length || people.length > MOST || people.some((p) => !isKey(p.key))) refuse('invalid-argument', 'Choose who to write to.');
  const [profile, account] = await db.getAll(db.doc(`users/${uid}`), db.doc(`accounts/${uid}`));
  if (profile.get('role') !== 'teacher') refuse('permission-denied', 'Only teachers can start this chat.');
  if (account.get('suspended') === true && !(await superAdmin(db, auth.token))) refuse('permission-denied', 'Your account is paused, so you can’t start a chat.');
  const others = [...new Map(people.filter((p) => p.key !== uid).map((p) => [p.key, p])).values()];
  if (!others.length) refuse('invalid-argument', 'Choose who to write to.');
  const chats = db.collection('chats');
  // A learner is known in chats by their learner id. Some places know them by their sign-in instead.
  if (others.length === 1) {
    const they = await db.doc(`users/${others[0].key}`).get();
    if (they.get('role') === 'learner' && isKey(they.get('learnerId'))) Object.assign(others[0], { key: they.get('learnerId'), classId: they.get('classId') ?? null });
  }

  // A cover teacher is in a chat with learners until their last moment (coversInChat).
  const stamp = async (classId, members) => { const cover = isKey(classId) ? coversInChat((await db.doc(`classes/${classId}`).get()).data(), members, now) : undefined; return cover ? { cover } : {}; };
  if (data.chatId !== undefined) {
    if (!isKey(data.chatId)) refuse('invalid-argument', 'Choose a group.');
    const ref = chats.doc(data.chatId), was = await ref.get();
    if (was.get('shut')) refuse('failed-precondition', CLOSED);
    if (!was.exists || was.get('kind') !== 'group' || was.get('createdBy') !== uid || was.get('roles')?.[uid] !== 'teacher') refuse('permission-denied', 'Only the teacher who started a group can add people to it.');
    const found = await mayReach(db, uid, auth.token, others.map((p) => ({ ...p, classId: p.classId ?? was.get('classId') ?? null })));
    refuseMissing(others, found, uid);
    await db.runTransaction(async (tx) => {
      const g = (await tx.get(ref)).data();
      if (!inChatNow(g, uid, now)) refuse('permission-denied', 'Only the teacher who started a group can add people to it.');
      const members = [...new Set([...g.members, ...others.map((p) => p.key)])];
      if (members.length > MOST) refuse('failed-precondition', `A group holds up to ${MOST} people.`);
      const added = new Map(others.map((p) => [p.key, p])), fresh = others.filter((p) => !g.members.includes(p.key)).map((p) => p.name || 'Someone');
      if (fresh.length) tx.set(ref.collection('msgs').doc(), groupNote(uid, g.names?.[uid] ?? '', 'teacher', now, { what: 'added', names: fresh }));
      tx.update(ref, {
        members,
        names: Object.fromEntries(members.map((k) => [k, (added.get(k)?.name || g.names?.[k]) ?? ''])),
        roles: Object.fromEntries(members.map((k) => [k, found.get(k)?.role ?? g.roles?.[k] ?? 'learner'])),
      });
    });
    return { id: ref.id };
  }

  if (others.length + 1 > MOST) refuse('failed-precondition', `A group holds up to ${MOST} people.`);
  const members = [uid, ...others.map((p) => p.key)], dm = others.length === 1;
  const ref = dm ? chats.doc('dm_' + [...members].sort().join('_')) : chats.doc();
  // A chat they already have stays theirs, whoever they teach now.
  if (dm) {
    const was = await ref.get(), mine = inChatNow(was.data(), uid, now);
    if (mine && !was.get('shut')) return { id: ref.id };
    // One they could only read, or had lost: open again when they teach this learner in a class of today.
    if (was.exists && (mine || was.get('was')?.includes(uid))) {
      const here = (await mayReach(db, uid, auth.token, others)).get(others[0].key);
      if (here?.role === 'learner') { await ref.update({ members, classId: here.classId, cover: FieldValue.delete(), ...(await stamp(here.classId, members)), was: FieldValue.delete(), shut: FieldValue.delete() }); return { id: ref.id }; }
      if (mine) refuse('failed-precondition', CLOSED);
    }
  }
  const found = await mayReach(db, uid, auth.token, others);
  refuseMissing(others, found, uid);
  const mine = words(data.me, 120) || profile.get('displayName') || 'Teacher';
  const names = { [uid]: mine, ...Object.fromEntries(others.map((p) => [p.key, p.name])) }, typed = words(data.title, 200), usual = usualGroupName(members, names);
  const chat = {
    members,
    names,
    roles: { [uid]: 'teacher', ...Object.fromEntries(others.map((p) => [p.key, found.get(p.key).role])) },
    classId: others.map((p) => found.get(p.key)).find((x) => x.role === 'learner')?.classId ?? null,
    createdBy: uid, at: now, lastAt: now, seen: { [uid]: now },
    ...(dm ? { kind: 'dm' } : { kind: 'group', title: typed || usual, ...(typed ? {} : { usual }) }),
  };
  Object.assign(chat, await stamp(chat.classId, members));
  try { await ref.create(chat); } catch (e) { if (e?.code !== 6) throw e; }
  return { id: ref.id };
}

export const startChat = onCall({ region: 'us-central1', maxInstances: 10 }, (req) => startChatFor(getFirestore(), req.auth, req.data));
