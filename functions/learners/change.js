import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { CLASS_CHAT } from '../messaging/class-rules.js';
import { chatsFollowClass, groupNote } from '../messaging/class-shut.js'; // its chat follows the class by itself (messaging/class-chat.js)
import { looseName } from '../learning/learner-name.js';
import { lessonTakes } from '../learning/assessment.js';
import { minutesFor } from '../learning/extra-time.js';

// A learner's name changes, or they move to another class. Both are one write here on the server: the class list, the
// learner's own record and the list that signing in reads can't disagree, and a learner is never in two classes or in
// none. A move keeps the same account, so their chats and files stay theirs, and coming back finds the old work.

export const NAME_MAX = 100;
const ONLINE = 75_000, LIVE = 10 * 60_000;
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
const say = (code, message) => new HttpsError(code, message);
export const stopped = message => say('failed-precondition', message);
export const isLesson = c => c.status === 'session' || 'session' in c; // a lesson file taught live: only the server makes these
export const teaches = (c, uid) => c.teacherId === uid || c.coTeachers?.[uid]?.role === 'co';
export const newPin = () => String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
export const passwordFor = (code, pin) => `${String(code).toUpperCase()}#${pin}`;

export async function teacherOf(db, auth, classId, learnerId) {
  if (!auth?.uid) throw say('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw say('permission-denied', 'Leave the learner preview first.');
  if (!validId(classId) || !validId(learnerId)) throw say('invalid-argument', 'Choose a learner in a class.');
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) throw say('permission-denied', 'This account is suspended.');
}
function checkClass(snap, uid) {
  if (!snap.exists) throw say('not-found', 'We couldn’t find this class. It may have been deleted.');
  const c = snap.data();
  if (!teaches(c, uid)) throw say('permission-denied', 'Only a class’s own teachers can change its learners.');
  if (isLesson(c) || c.status === 'deleted') throw stopped(`${c.name || 'This class'} is closed, so its learners can’t be changed.`);
  return c;
}
export const uidOf = learner => {
  const uid = learner.get('authUid');
  if (!validId(uid)) throw stopped('This learner has no valid sign-in account.');
  return uid;
};
export const theirs = (profile, classId, learnerId) => profile.exists && profile.get('role') === 'learner' && profile.get('classId') === classId && profile.get('learnerId') === learnerId;
export const someoneElse = () => stopped('This sign-in account belongs to someone else.');

/** A name kept with a post or an old lesson follows the new one in the way it was written: whole, first name, or first name and initial. */
export function followName(kept, was, now) {
  const ways = [n => n, n => n.split(' ')[0], n => { const p = n.split(' '); return p.length > 1 ? `${p[0]} ${p.at(-1)[0]}.` : p[0]; }];
  const tidy = n => String(n ?? '').trim().replace(/\s+/g, ' ');
  const way = kept && ways.find(f => f(tidy(was)) === tidy(kept));
  return way ? way(tidy(now)) : kept;
}

export async function renameLearnerIn(db, auth, data) {
  const { classId, learnerId } = data ?? {};
  await teacherOf(db, auth, classId, learnerId);
  const name = typeof data?.name === 'string' ? data.name.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
  if (!name) throw say('invalid-argument', 'Type their name first.');
  if (name.length > NAME_MAX) throw say('invalid-argument', `Use up to ${NAME_MAX} characters.`);
  const root = db.doc(`classes/${classId}`);
  const { was, uid, movedFrom } = await db.runTransaction(async tx => {
    const [cls, learner] = await Promise.all([tx.get(root), tx.get(root.collection('learners').doc(learnerId))]);
    const c = checkClass(cls, auth.uid);
    if (!learner.exists) throw say('not-found', 'This learner is no longer in the class.');
    if (learner.get('teacherUid')) throw stopped('They have an account of their own, so they choose their name.');
    const uid = uidOf(learner), was = String(learner.get('displayName') ?? '');
    const codeRef = db.doc(`classCodes/${c.classCode}`), memberRef = root.collection('members').doc(uid), userRef = db.doc(`users/${uid}`);
    const [code, member, profile] = await Promise.all([tx.get(codeRef), tx.get(memberRef), tx.get(userRef)]);
    if (!theirs(profile, classId, learnerId)) throw someoneElse();
    const roster = code.get('roster') ?? [];
    if (roster.some(r => r.id !== learnerId && looseName(r.name) === looseName(name))) throw say('already-exists', `There is already a learner called ${name} in this class. Add something to tell them apart, such as a surname initial or a middle name.`);
    tx.update(learner.ref, { displayName: name });
    if (member.exists) tx.update(memberRef, { displayName: name });
    tx.update(userRef, { displayName: name });
    tx.update(codeRef, { roster: roster.some(r => r.id === learnerId) ? roster.map(r => (r.id === learnerId ? { ...r, name } : r)) : [...roster, { id: learnerId, name }] });
    return { was, uid, movedFrom: (profile.get('movedFrom') ?? []).filter(validId) };
  });
  if (was !== name) await nameFollows(db, { classIds: [classId, ...movedFrom], learnerId, uid, was, name });
  return { name };
}

// Places in a class that keep a copy of a learner's name: whose it is, and where the name is.
const COPIES = [['attendance', 'uid', 'name'], ['surveyResponses', 'uid', 'name'], ['examRuns', 'uid', 'name'], ['recaps', 'uid', 'name'], ['avatars', 'uid', 'name'],
  ['threads', 'by', 'byName'], ['notebook', 'addedBy', 'addedByName'], ['notebook', 'editedBy', 'editedByName'], ['feedback', 'fromUid', 'fromName']];

/** The copies of a name in chats, posts, past lessons and files. The name itself has changed by now, so a copy that
 *  can't be written is logged and the rest go on. An anonymous post keeps no name, and gets none. */
async function nameFollows(db, { classIds, learnerId, uid, was, name }) {
  const go = async (what, run) => { try { await run(); } catch (error) { console.error(`A learner’s new name did not reach ${what}`, learnerId, error); } };
  const put = async (d, field) => { const kept = d.get(field), next = followName(kept, was, name); if (kept && next !== kept) await d.ref.update({ [field]: next }); };
  for (const id of classIds) {
    const root = db.doc(`classes/${id}`);
    for (const [col, whose, field] of COPIES) await go(col, async () => {
      for (const d of (await root.collection(col).where(whose, '==', uid).get()).docs) {
        await put(d, field);
        // The copy a parent's link opens.
        if (col === 'recaps' && validId(d.get('token'))) { const share = await db.doc(`recapShares/${d.get('token')}`).get(); if (share.exists) await put(share, field); }
      }
    });
    await go('deleted lessons', async () => { for (const bin of (await root.collection('deletedItems').select().get()).docs) for (const d of (await bin.ref.collection('kept').where('uid', '==', uid).get()).docs) if (COPIES.some(([col, , field]) => field === 'name' && d.get('path').startsWith(`${col}/`))) await put(d, 'data.name'); });
    await go('boards', async () => { for (const board of await root.collection('boards').listDocuments()) for (const d of (await board.collection('posts').where('byUid', '==', uid).get()).docs) await put(d, 'byName'); });
    await go('comments', async () => {
      for (const found of (await root.collection('annotations').where('learnerUid', '==', uid).get()).docs) {
        if (!found.get('replies')?.some(r => r.by === uid)) continue;
        await db.runTransaction(async tx => { const d = await tx.get(found.ref); if (d.exists) tx.update(d.ref, { replies: (d.get('replies') ?? []).map(r => (r.by === uid ? { ...r, name: followName(r.name, was, name) } : r)) }); });
      }
    });
    if (id !== classIds[0]) await go('a class they left', async () => { const d = await root.collection('movedLearners').doc(learnerId).get(); if (d.exists) await put(d, 'displayName'); });
  }
  await go('discussions', async () => { for (const d of (await db.collectionGroup('posts').where('learnerId', '==', learnerId).get()).docs) await put(d, 'byName'); });
  await go('chats', async () => {
    for (const d of (await db.collection('chats').where('members', 'array-contains', learnerId).get()).docs) {
      const last = d.get('last');
      await d.ref.update({ [`names.${learnerId}`]: name, ...(last?.by === learnerId && last.name ? { 'last.name': followName(last.name, was, name) } : {}) });
    }
  });
  for (const col of ['sharedDocs', 'sharedFolders']) await go(col, async () => {
    for (const d of (await db.collection(col).where('memberIds', 'array-contains', uid).get()).docs) if (d.get('members')?.[uid]) await put(d, `members.${uid}.name`);
  });
}

/** The exam this learner has started and can still go on writing, or null. */
async function examOpen(root, uid, now) {
  const runs = (await root.collection('examRuns').where('uid', '==', uid).get()).docs.map(d => d.data()).filter(r => !r.submittedMs);
  let items = null;
  for (const run of runs) {
    const whole = run.scope?.startsWith('i_'), id = String(run.scope ?? '').slice(2);
    if (!validId(id)) continue;
    let item, task = null;
    if (whole) item = await root.collection('items').doc(id).get();
    else for (const i of items ??= (await root.collection('items').get()).docs) {
      const t = await i.ref.collection('tasks').doc(id).get();
      if (t.exists) { item = i; task = t; break; }
    }
    if (!item?.exists) continue;
    const minutes = (whole ? item : task).get('exam')?.minutes;
    const extra = minutes && validId(run.learnerId) ? (await root.collection('extraTime').doc(`${run.scope}_${run.learnerId}`).get()).data() : null;
    if (minutes && !run.waits && now >= run.startMs + minutesFor(minutes, extra) * 60_000) continue; // over: it hands itself in, wherever they are
    if (await lessonTakes(root, item, task, now)) return { word: item.get('exam')?.test ? 'test' : 'exam', title: String((task ?? item).get('title') || item.get('title') || 'an exam') };
  }
  return null;
}

export async function moveLearnerTo(db, identities, auth, data, now = Date.now()) {
  const { classId, learnerId, toClassId } = data ?? {};
  await teacherOf(db, auth, classId, learnerId);
  if (!validId(toClassId) || toClassId === classId) throw say('invalid-argument', 'Choose another class.');
  const from = db.doc(`classes/${classId}`), to = db.doc(`classes/${toClassId}`), pin = newPin();
  let before = null; // the sign-in to put back if the write after it fails
  const move = async tx => {
    const [oldClass, newClass, learner, arrived, secret, support] = await Promise.all([tx.get(from), tx.get(to), tx.get(from.collection('learners').doc(learnerId)), tx.get(to.collection('learners').doc(learnerId)), tx.get(from.collection('secrets').doc(learnerId)), tx.get(from.collection('support').doc(learnerId))]);
    const old = checkClass(oldClass, auth.uid), next = checkClass(newClass, auth.uid);
    if (!learner.exists) {
      // Asked twice, or the answer was lost on the way: they are there already, with the PIN they were given.
      if (!arrived.exists) throw say('not-found', 'This learner is no longer in the class.');
      const kept = await tx.get(to.collection('secrets').doc(learnerId));
      if (before && kept.get('pin')) await identities.updateUser(before.uid, { password: passwordFor(next.classCode, kept.get('pin')) }); // two at once: the one that was written counts
      return { name: arrived.get('displayName'), pin: kept.get('pin') ?? '', already: true };
    }
    const uid = uidOf(learner), name = String(learner.get('displayName') ?? ''), first = name.split(' ')[0];
    if (learner.get('teacherUid')) throw stopped(`${first} has an account of their own, so they can’t be moved. Add them to the other class instead.`);
    if (next.status === 'archived') throw stopped(`${next.name} is archived. Restore it first.`);
    const userRef = db.doc(`users/${uid}`), oldCode = db.doc(`classCodes/${old.classCode}`), newCode = db.doc(`classCodes/${next.classCode}`);
    const orgs = next.org && next.org !== old.org ? db.doc(`orgs/${next.org}`) : null; // in the same one, the count stays the same
    const [profile, leaving, joining, live, here, org] = await Promise.all([tx.get(userRef), tx.get(oldCode), tx.get(newCode), tx.get(from.collection('live').doc('state')), tx.get(from.collection('presence').doc(uid)), orgs ? tx.get(orgs) : null]);
    if (!theirs(profile, classId, learnerId)) throw someoneElse();
    if (!joining.exists) throw stopped(`${next.name} has no class code, so nobody can join it.`);
    if ((joining.get('roster') ?? []).some(r => r.id !== learnerId && looseName(r.name) === looseName(name))) throw say('already-exists', `There is already a learner called ${name} in ${next.name}. Change one of the names first.`);

    const at = d => d.get('at')?.toMillis?.() ?? 0;
    const teaching = live.exists && live.get('teaching') && now - (live.get('updatedAt')?.toMillis?.() ?? 0) < LIVE;
    if (teaching && here.exists && now - at(here) < ONLINE && (here.get('itemId') === live.get('itemId') || here.get('video'))) throw stopped(`${first} is in the live lesson now. Move them when the lesson ends.`);
    const exam = await examOpen(from, uid, now);
    if (exam) throw stopped(`${first} has started “${exam.title}” and hasn’t handed it in. Move them after they hand it in, or lock the ${exam.word} first. What they wrote is saved.`);

    const limit = org?.get('limits')?.learners;
    if (typeof limit === 'number') {
      const called = org.get('name') || 'The organisation';
      if (!org.get('teachers')?.[auth.uid]) throw stopped(`${called} has a limit of learners, so only its own teachers can add them to ${next.name}.`);
      const used = Number(org.get('usage')?.learners ?? 0);
      if (used >= limit) throw say('resource-exhausted', `${called} has reached its limit of ${limit} learners. Ask an admin of ${called} to raise it with ELT Suite.`);
      tx.update(orgs, { 'usage.learners': used + 1 });
    }

    const langs = learner.get('langs') ?? [];
    tx.delete(learner.ref);
    tx.delete(secret.ref);
    // What helps them goes with them: the same teacher has both classes. Nothing of it stays behind.
    tx.delete(support.ref);
    if (support.exists) tx.set(to.collection('support').doc(learnerId), support.data()); else tx.delete(to.collection('support').doc(learnerId));
    tx.delete(from.collection('members').doc(uid));
    if (leaving.exists) tx.update(oldCode, { roster: (leaving.get('roster') ?? []).filter(r => r.id !== learnerId) });
    tx.update(from, { learnerCount: FieldValue.increment(-1) });
    tx.set(from.collection('movedLearners').doc(learnerId), { displayName: name, authUid: uid, toClassId, toName: next.name ?? '', at: now });
    tx.set(to.collection('learners').doc(learnerId), { displayName: name, authUid: uid, ...(langs.length ? { langs } : {}), createdAt: FieldValue.serverTimestamp() });
    tx.set(to.collection('secrets').doc(learnerId), { pin });
    tx.set(to.collection('members').doc(uid), { learnerId, displayName: name });
    tx.update(newCode, { roster: [...(joining.get('roster') ?? []).filter(r => r.id !== learnerId), { id: learnerId, name }] });
    tx.update(to, { learnerCount: FieldValue.increment(1), ...(langs.length ? { langs: [...new Set([...(next.langs ?? []), ...langs])].sort() } : {}) });
    tx.delete(to.collection('movedLearners').doc(learnerId)); // back in a class they left
    tx.update(userRef, { classId: toClassId, movedFrom: [...new Set([...(profile.get('movedFrom') ?? []), classId])].filter(id => id !== toClassId) });
    // The password is made of the class code and the PIN. It changes last, just before the write: if this fails nobody has moved.
    before ??= { uid, code: old.classCode, pin: secret.get('pin') };
    await identities.updateUser(uid, { password: passwordFor(next.classCode, pin) });
    return { name, pin, uid, avatar: profile.get('avatar') };
  };
  let done;
  try { done = await db.runTransaction(move); }
  catch (error) {
    if (!before) throw error;
    // The write may have gone through although its answer was lost.
    const profile = await db.doc(`users/${before.uid}`).get().catch(() => null);
    if (profile && theirs(profile, toClassId, learnerId)) {
      const kept = (await to.collection('secrets').doc(learnerId).get()).get('pin');
      if (kept) await identities.updateUser(before.uid, { password: passwordFor((await to.get()).get('classCode'), kept) });
      return { name: profile.get('displayName'), pin: kept ?? pin };
    }
    // Nobody moved: their PIN works in their class again. One they chose themselves isn't known here, so they get a new one.
    try {
      await identities.updateUser(before.uid, { password: passwordFor(before.code, before.pin ?? pin) });
      if (!before.pin) await from.collection('secrets').doc(learnerId).set({ pin });
    } catch (e) { console.error('Could not put back a learner’s sign-in', learnerId, e); }
    throw error;
  }
  if (!done.already) await tidyMove(db, { from, to, classId, learnerId, ...done });
  return { name: done.name, pin: done.pin };
}

/** What isn't needed to be in the new class: the old class's groups, and the picture they chose. */
async function tidyMove(db, { from, to, classId, learnerId, uid, name, avatar }) {
  try {
    for (const d of (await db.collection('chats').where('members', 'array-contains', learnerId).get()).docs)
      if (d.get('kind') === 'group' && d.get('classId') === classId && d.get('createdBy') !== CLASS_CHAT) {
        await d.ref.collection('msgs').doc(`left_${learnerId}`).set(groupNote(learnerId, name, 'learner', Date.now(), { what: 'class' }));
        await d.ref.update({ members: d.get('members').filter(k => k !== learnerId) });
      }
    // A chat with a teacher that had closed is open again, when that teacher teaches them in the new class.
    await chatsFollowClass(db, classId, FieldValue.delete());
  } catch (error) { console.error('Could not take a moved learner out of their old groups', learnerId, error); }
  try {
    for (const d of (await from.collection('avatars').where('uid', '==', uid).get()).docs) await d.ref.delete();
    if (!validId(avatar)) return;
    const free = await db.runTransaction(async tx => {
      const ref = to.collection('avatars').doc(avatar), taken = await tx.get(ref);
      if (taken.exists && taken.get('uid') !== uid) return false;
      tx.set(ref, { uid, name, learnerId });
      return true;
    });
    if (!free) await db.doc(`users/${uid}`).update({ avatar: FieldValue.delete() }); // somebody there has it: they choose again
  } catch (error) { console.error('Could not bring a moved learner’s picture', learnerId, error); }
}

export const renameLearner = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 120 }, req => renameLearnerIn(getFirestore(), req.auth, req.data));
export const moveLearner = onCall({ region: 'us-central1', maxInstances: 5 }, req => moveLearnerTo(getFirestore(), getAuth(), req.auth, req.data));
