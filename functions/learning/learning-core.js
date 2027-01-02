import { HttpsError } from 'firebase-functions/v2/https';
import { coversNow } from './cover-rules.js';

// A teacher who is a learner in someone else's class. The learner's account stays as it is: the class's teacher made it,
// and it has its own code and PIN. What is kept here is only a link to it from the teacher's own account
// (users/{uid}/learning/{classId}), written by the server and readable by that person alone. Nothing about the teacher's
// account is written in the class, so its teacher and learners see an ordinary learner.
//
// To make a link, the browser signs in as the learner with the code, the name and the PIN, in the ordinary way and under
// the ordinary limits (join.js), and gives us that sign-in as proof. The PIN itself never comes here and is not kept.

const LEARNER = /@learners\.lesson-lit\.firebaseapp\.com$/i;
/** Classes one teacher can be a learner in. */
export const MOST = 50;
/** How long after signing in as the learner the proof is taken, in seconds. */
export const PROOF_FOR = 300;
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
const say = (code, message, details) => new HttpsError(code, message, details);

/** A signed-in teacher in their own account: not a learner, not someone's preview, not paused. */
async function teacher(db, auth) {
  if (!auth?.uid) throw say('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy || auth.token?.learningFor || LEARNER.test(auth.token?.email ?? '')) throw say('permission-denied', 'Only a teacher’s own account can do this.');
  const [profile, account] = await Promise.all([db.doc(`users/${auth.uid}`).get(), db.doc(`accounts/${auth.uid}`).get()]);
  if (profile.get('role') !== 'teacher') throw say('permission-denied', 'Only a teacher’s own account can do this.');
  if (account.get('suspended') === true) throw say('permission-denied', 'This account is suspended.');
  return auth.uid;
}
const teaches = (c, uid) => c.teacherId === uid || !!c.coTeachers?.[uid] || (c.teacherIds ?? []).includes(uid) || coversNow(c, uid);
const isLesson = c => c.status === 'session' || 'session' in c; // a lesson file taught live
/** When this account's PIN or password last changed. Anything signed in before that has to sign in again. */
const stampOf = identity => String(identity?.tokensValidAfterTime ?? '');

async function accountOf(identities, uid) {
  try { return await identities.getUser(uid); }
  catch (error) { if (error?.code === 'auth/user-not-found') return null; throw error; }
}
async function teacherName(db, c) {
  if (typeof c.teacherName === 'string' && c.teacherName) return c.teacherName.slice(0, 100);
  return String((await db.doc(`users/${c.teacherId}`).get()).get('displayName') ?? '').slice(0, 100);
}
/** What the teacher's own pages show of the class. */
const about = async (db, c) => ({ name: String(c.name ?? ''), level: String(c.level ?? ''), themeColor: String(c.themeColor ?? ''), cover: typeof c.cover === 'string' ? c.cover : null, classCode: String(c.classCode ?? ''), teacherName: await teacherName(db, c) });

/** The class and the learner a link leads to, as they are now. `state`: 'ok', 'pin' (the PIN has changed) or 'gone'. */
async function follow(db, identities, classId, link) {
  const root = db.doc(`classes/${classId}`), uid = link.learnerUid;
  const [cls, learner, profile, identity] = await Promise.all([root.get(), root.collection('learners').doc(link.learnerId).get(), db.doc(`users/${uid}`).get(), accountOf(identities, uid)]);
  const c = cls.data();
  const here = cls.exists && c.status !== 'deleted' && !isLesson(c) && learner.exists && learner.get('authUid') === uid
    && profile.get('role') === 'learner' && profile.get('classId') === classId && profile.get('learnerId') === link.learnerId && identity && !identity.disabled;
  if (!here) return { state: 'gone' };
  return { state: stampOf(identity) === link.stamp ? 'ok' : 'pin', c, root, name: String(learner.get('displayName') ?? ''), avatar: profile.get('avatar') ?? null };
}

/** Makes the link, or renews it after a new PIN. `data.proof` is the sign-in made with the code, the name and the PIN. */
export async function joinAsLearner(db, identities, auth, data, now = Date.now()) {
  const uid = await teacher(db, auth);
  let proof;
  try { proof = await identities.verifyIdToken(String(data?.proof ?? ''), true); }
  catch { throw say('permission-denied', 'We couldn’t check your PIN. Try again.'); }
  const age = now / 1000 - Number(proof.auth_time);
  if (!LEARNER.test(proof.email ?? '') || proof.firebase?.sign_in_provider !== 'password' || proof.proxyBy || proof.learningFor || !(age < PROOF_FOR)) throw say('permission-denied', 'We couldn’t check your PIN. Try again.');
  const profile = await db.doc(`users/${proof.uid}`).get(), classId = profile.get('classId'), learnerId = profile.get('learnerId');
  if (profile.get('role') !== 'learner' || !validId(classId) || !validId(learnerId)) throw say('not-found', 'This learner is no longer in the class.');
  const link = { learnerId, learnerUid: proof.uid, stamp: stampOf(await accountOf(identities, proof.uid)) };
  const found = await follow(db, identities, classId, link);
  if (found.state !== 'ok') throw say('not-found', 'This learner is no longer in the class.');
  if (teaches(found.c, uid)) throw say('failed-precondition', 'You teach this class.', { reason: 'own' });
  const all = db.collection(`users/${uid}/learning`), ref = all.doc(classId), was = await ref.get();
  if (!was.exists && (await all.get()).docs.length >= MOST) throw say('resource-exhausted', `You can be a learner in up to ${MOST} classes. Take one off your page first.`, { reason: 'many' });
  const card = await about(db, found.c);
  await ref.set({ ...link, ...card, joinedAt: was.get('joinedAt') ?? now });
  return { classId, already: was.exists, ...card, avatar: found.avatar, learnerName: found.name };
}

async function linkOf(db, uid, classId) {
  if (!validId(classId)) throw say('invalid-argument', 'Choose a class.');
  const link = await db.doc(`users/${uid}/learning/${classId}`).get();
  if (!link.exists) throw say('not-found', 'This class isn’t on your page.', { reason: 'none' });
  return link;
}

/** A short pass into the class as its learner, for one tab of the person who has the link. */
export async function openAsLearner(db, identities, auth, data) {
  const uid = await teacher(db, auth), link = await linkOf(db, uid, data?.classId);
  const found = await follow(db, identities, data.classId, link.data());
  if (found.state === 'gone') throw say('failed-precondition', 'You’re not in this class any more. Ask your teacher.', { reason: 'gone' });
  if (found.state === 'pin') throw say('failed-precondition', 'Your PIN has changed. Ask your teacher for your new PIN.', { reason: 'pin' });
  try { return { pass: await identities.createCustomToken(link.get('learnerUid'), { learningFor: uid }) }; }
  catch (error) {
    // The server's account can't sign passes until it has the Service Account Token Creator role. The PIN still works.
    console.error('A pass for a learner could not be made', error);
    throw say('failed-precondition', 'The server can’t make a pass yet.', { reason: 'pass' });
  }
}

/** Takes the class off the teacher's page. The learner, the answers and the class stay as they are. */
export async function leaveAsLearner(db, auth, data) {
  const uid = await teacher(db, auth);
  if (!validId(data?.classId)) throw say('invalid-argument', 'Choose a class.');
  await db.doc(`users/${uid}/learning/${data.classId}`).delete();
  return { left: true };
}

const something = v => (Array.isArray(v) ? v.some(something) : v && typeof v === 'object' ? Object.values(v).some(something) : v !== null && v !== undefined && v !== '' && v !== false);
/** Nothing in it is for this learner: as forOthers in src/lib/lessonWork.ts. */
function forOthers(item, learnerId) {
  if (item.work?.of !== item.id || item.work.n !== item.taskCount) return false;
  const { only, units = [] } = item.work;
  return only ? !only.includes(learnerId) : item.type === 'exam' && units.length > 0 && units.every(u => u.to && !u.to.includes(learnerId));
}
/** Whether there is still something to do in a lesson, from what the lesson says of its work (src/lib/lessonWork.ts). */
function toDo(item, answers, learnerId) {
  if (answers.some(a => a.examSubmittedMs)) return false;
  if (item.work?.of === item.id && item.work.n === item.taskCount) {
    const mine = item.work.units.filter(u => !u.to || u.to.includes(learnerId));
    return !mine.length || mine.some(u => !answers.some(a => u.t.includes(a.taskId) && (((a.checked || a.takenIn) && !a.spoken) || (u.own && Object.values(a.responses ?? {}).filter(something).length >= u.own))));
  }
  return answers.filter(a => a.checked || a.takenIn).length < (item.taskCount || 1);
}

/** The classes on the teacher's page, each with its state, its times and the lessons its learners can see. */
export async function learningList(db, identities, auth) {
  const uid = await teacher(db, auth);
  const links = (await db.collection(`users/${uid}/learning`).get()).docs;
  return { classes: await Promise.all(links.map(async snap => {
    const link = snap.data(), classId = snap.id, found = await follow(db, identities, classId, link);
    if (found.state === 'gone') return { classId, state: 'gone', sessions: [], items: [] };
    const { c, root } = found, card = await about(db, c);
    if (Object.entries(card).some(([k, v]) => link[k] !== v)) await snap.ref.set(card, { merge: true });
    if (found.state === 'pin') return { classId, state: 'pin', sessions: [], items: [] };
    const [sessions, items, topics, answers] = await Promise.all([
      db.collection('sessions').where('classId', '==', classId).get(), root.collection('items').where('hidden', '==', false).get(),
      root.collection('topics').get(), root.collection('answers').where('learnerUid', '==', link.learnerUid).get(),
    ]);
    const topic = new Map(topics.docs.map(d => [d.id, d.data()])), theirs = answers.docs.map(d => d.data());
    const shown = items.docs.map(d => ({ ...d.data(), id: d.id })).filter(i => !i.topicId || (topic.has(i.topicId) && !topic.get(i.topicId).hidden))
      .filter(i => !forOthers(i, link.learnerId) || theirs.some(a => a.itemId === i.id));
    const seen = new Set(shown.map(i => i.id));
    return {
      classId, state: 'ok',
      // Only what a learner in the class sees of its times: not the teacher's notes, guests or calendar.
      sessions: sessions.docs.map(d => ({ ...d.data(), id: d.id })).filter(s => s.kind === 'class' && !s.cancelled).map(s => ({
        id: s.id, owner: '', ownerName: '', kind: 'class', classId, title: String(s.title ?? ''), itemId: seen.has(s.itemId) ? s.itemId : null, start: s.start, mins: s.mins,
        ...Object.fromEntries(['tz', 'weeks', 'repeat', 'skip', 'place'].filter(k => s[k] != null).map(k => [k, s[k]])), online: !!s.online,
        // Cancelled times say so, without the lesson they had.
        ...(Array.isArray(s.off) && s.off.length ? { off: s.off.map(o => ({ weeks: o.weeks ?? [], ...(o.name ? { name: String(o.name) } : {}) })) } : {}),
      })),
      items: shown.map(i => ({ id: i.id, title: String(i.title ?? ''), type: i.type ?? 'lesson', order: i.order ?? 0, topicId: i.topicId ?? null, schedule: i.schedule?.at ? { at: i.schedule.at } : null, due: i.due ?? null,
        ...(i.due ? { todo: !i.locked && !topic.get(i.topicId)?.locked && toDo(i, theirs.filter(a => a.itemId === i.id), link.learnerId) } : {}) })),
    };
  })) };
}

export async function learningClassService(db, identities, auth, data, now = Date.now()) {
  if (data?.action === 'join') return joinAsLearner(db, identities, auth, data, now);
  if (data?.action === 'open') return openAsLearner(db, identities, auth, data);
  if (data?.action === 'leave') return leaveAsLearner(db, auth, data);
  if (data?.action === 'list') return learningList(db, identities, auth);
  throw say('invalid-argument', 'Choose what to do.');
}
