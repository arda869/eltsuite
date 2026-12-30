import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { calAttrs, newPairState, pairFree, pairIssues, pairSignature, pairState, pairStep, pairView, ROLES } from './engine.js';

// Find a time together. Both weeks stay in the teacher-only activities document. The role
// (Learner A or B) comes from the signed-in learner's place in the class pairs, never from
// the request, and each learner's view document holds only their own week.
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(id);
const clone = value => JSON.parse(JSON.stringify(value));
const pending = message => ({ pending: true, message });
const NO_PAIR = 'Your teacher will put you with a partner.';

/** The class pair this learner is in: the task's own grouping (Teach live → Who works together), else the
 *  groups its versions are given out by, else the groups in Teach live. */
async function pairOf(a, learnerId) {
  const [task, live] = await Promise.all([a.taskRef.get(), a.root.collection('live').doc('state').get()]);
  const groupSetId = [task.get('grouping'), task.get('dist.groupSetId'), live.get('groupSetId')].find(validId) || '';
  if (!validId(groupSetId)) return null;
  const set = await a.root.collection('groupSets').doc(groupSetId).get();
  const group = (set.get('groups') ?? []).find(g => (g.members ?? []).includes(learnerId));
  if (!group || !validId(group.id)) return null;
  const index = group.members.indexOf(learnerId);
  // Pairs only: a third learner in a group waits rather than seeing someone's card.
  if (index > 1 || group.members.length < 2) return { tooMany: index > 1 };
  return { groupSetId, group, role: ROLES[index], ids: { A: group.members[0], B: group.members[1] } };
}

export async function runCalendarPair(db, a, data, now = Date.now()) {
  const { activityId } = a.context;
  if (!/^cal-[A-Za-z0-9_-]{1,140}$/.test(activityId)) throw new HttpsError('invalid-argument', 'Choose a calendar in a saved lesson.');
  const source = await a.taskRef.collection('private').doc('activities').get();
  const node = source.get('nodes')?.[activityId];
  if (node?.type !== 'calendarPair' || node.attrs?.off === true) throw new HttpsError('failed-precondition', 'Save the lesson before learners find a time.');
  const task = await a.taskRef.get();
  const content = task.get('restricted') ? (await a.taskRef.collection('private').doc('body').get()).get('content') : task.get('content');
  let found = null;
  const visit = n => { if (!found && n?.type === 'calendar' && n.attrs?.id === activityId.slice(4)) found = n; n?.content?.forEach(visit); };
  visit(content);
  if (!found) throw new HttpsError('failed-precondition', 'Save the lesson before learners find a time.');
  const grid = calAttrs({ ...found.attrs, mode: 'slots' });
  const free = pairFree({ pair: { free: node.attrs?.free } });
  if (pairIssues(grid, free).length) throw new HttpsError('failed-precondition', a.teacher ? pairIssues(grid, free)[0] : 'This task isn’t ready yet. Ask your teacher.');
  // A teacher who plays with one learner (lib/playWith.tsx) is Learner B of that learner, who must have no partner.
  const plays = a.teacher && validId(data.play);
  if (a.teacher && !plays) return { ready: true };

  const member = await a.root.collection('members').doc(plays ? data.play : a.uid).get();
  const learnerId = member.get('learnerId');
  const views = a.run.collection('views');
  let place = validId(learnerId) ? await pairOf(a, learnerId) : null;
  const mateRef = validId(learnerId) ? a.run.collection('rooms').doc(`mate_${learnerId}`.slice(0, 150)) : null;
  if (plays && (!mateRef || place?.role || place?.tooMany)) return { ready: true };
  let mate = null;
  if (mateRef && !place?.role && !place?.tooMany) {
    mate = plays ? { uid: a.uid, name: String((await db.doc(`users/${a.uid}`).get()).get('displayName') || 'Your teacher') } : (await mateRef.get()).get('mate') ?? null;
    if (mate) place = { ref: mateRef, group: { name: 'Pair' }, role: plays ? 'B' : 'A', ids: { A: learnerId, B: mate.uid } };
  }
  if (!place?.role) {
    const view = pending(place?.tooMany ? 'This task is for two learners. Your teacher will put you with one partner.' : NO_PAIR);
    await db.runTransaction(async tx => {
      tx.set(a.run, { itemId: a.context.itemId, taskId: a.context.taskId, activityId, kind: 'calendarPair', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(views.doc(a.uid), view);
    });
    // The caller's own view also comes back with the answer, so their screen never waits on the listener.
    return { pending: true, view };
  }
  const learners = await Promise.all(ROLES.filter(r => r === 'A' || !mate).map(r => a.root.collection('learners').doc(place.ids[r]).get()));
  const people = Object.fromEntries(ROLES.map((r, i) => [r, mate && r === 'B' ? mate : { uid: learners[i].get('authUid'), name: String(learners[i].get('displayName') || 'your partner') }]));
  if (people[place.role].uid !== a.uid) throw new HttpsError('permission-denied', 'This activity is not available to you.');
  // One record per question, pair and assignment: new weeks or new partners start a new agreement.
  const roomRef = place.ref ?? a.run.collection('rooms').doc(`${place.groupSetId}_${place.group.id}`.slice(0, 150));
  const generation = [pairSignature(grid, free), place.ids.A, place.ids.B].join('|');
  const action = data.action ?? 'open';
  if (!['open', 'offer', 'confirm'].includes(action)) throw new HttpsError('invalid-argument', 'Choose a time, then try again.');
  return db.runTransaction(async tx => {
    const room = await tx.get(roomRef);
    let state = room.exists && room.get('generation') === generation ? pairState(room.get('state')) : newPairState();
    if (action !== 'open') {
      try { state = pairStep(state, free, place.role, { action, revision: Number(data.revision), slot: String(data.slot ?? '') }); }
      catch (e) { throw new HttpsError('failed-precondition', e.message); }
    }
    tx.set(a.run, { itemId: a.context.itemId, taskId: a.context.taskId, activityId, kind: 'calendarPair', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    // A learner who has a partner now no longer plays with the teacher.
    if (!mate) for (const r of ROLES) tx.delete(a.run.collection('rooms').doc(`mate_${place.ids[r]}`.slice(0, 150)));
    tx.set(roomRef, clone({ name: place.group.name || 'Pair', ...(mate ? { mate } : {}), generation, learners: place.ids, names: { A: people.A.name, B: people.B.name }, state, updatedAt: now }));
    const viewOf = r => clone({ pending: false, calendarPair: pairView(grid, free, state, r, people[r === 'A' ? 'B' : 'A'].name) });
    for (const r of ROLES) if (validId(people[r].uid)) tx.set(views.doc(people[r].uid), viewOf(r));
    // Only the caller's own view: never the partner's week.
    return { revision: state.revision, done: state.done, view: viewOf(place.role) };
  });
}
