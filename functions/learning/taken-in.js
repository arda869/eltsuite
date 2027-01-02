// The end of a live lesson takes in everything its learners have answered, whether or not they pressed Check answers or
// Hand in. The teacher has it as handed-in work, with its score and what waits to be marked. For the learner nothing is
// closed: the answer isn't `checked`, and no try is used up, so they can finish it and hand it in themselves.
//   takenIn    when a lesson took it in; gone as soon as the learner hands in
//   handedIn   the version the teacher has (versions.js). A task with no Check has none: its newest answers count.
// Never exams, self-practice, games, surveys (they have their own place), or a task with nothing answered.
import { HttpsError } from 'firebase-functions/v2/https';
import { isAnswered, isGame, questionIds, standing } from './question-core.js';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { lessonTakes, readTask, scoreOf } from './assessment.js';
import { waitingFor } from './exam-given.js';
import { isLate } from './late.js';
import { versionsAfter } from './versions.js';

const AT_ONCE = 20;
const plain = v => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, plain(v[k])])) : v ?? null);
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const some = responses => Object.values(responses ?? {}).some(isAnswered);

/** The learner saves it without a button: No checking, or only reflections and games (savesItself in src/lib/lessonEnd.ts). */
const savesItself = (task, questions) => task.afterCheck === 'none' || questions.every(q => q.type === 'reflect' || isGame(q));

/** What to write when a lesson ends, or null when there is nothing (new) to take in. */
export function takenFields(answer, task, paper, agreed, due, now) {
  if (!answer || answer.checked) return null;
  const responses = { ...(answer.responses ?? {}), ...(answer.checkedParts?.length ? answer.checkedResponses ?? {} : {}) };
  const questions = questionIds(paper.content, { ...responses, ...paper.sharedPicks }), stands = standing(paper.content, responses);
  if (!questions.some(q => !isGame(q) && isAnswered(stands[q.id]))) return null;
  const own = savesItself(task, questions), { score, total, toMark, ungradedIds } = scoreOf(paper, answer, agreed);
  if (answer.takenIn && (own ? same([...(answer.toMark ?? [])].sort(), [...toMark].sort()) : same(answer.handedIn?.responses, responses))) return null;
  // A mark stays with the words it was given for, as when a learner hands in again.
  const next = own ? null : versionsAfter(answer, questions, responses, now, false, paper.forms);
  const given = next ?? answer;
  return { ...next, takenIn: now, submittedAt: now, late: isLate(now, due), toMark, ungradedIds, bothForms: true, waiting: waitingFor(toMark, given.marks, given.corrections),
    ...(own ? {} : { handedIn: { responses, score, total } }) };
}

/** An answer as the teacher has it after the lesson. */
export const asTaken = a => (a?.takenIn && !a.checked ? { ...a, ...a.handedIn, checked: true } : a);

/** Everything answered in a lesson that has ended, or only one learner's (`only`). Those who came to it, or wrote in it
 *  `since` it started, did the work. Safe to run again. Returns how many answers were taken in. */
export async function takeIn(db, classId, itemId, { only = null, since = null, now = Date.now() } = {}) {
  const root = db.doc(`classes/${classId}`), itemRef = root.collection('items').doc(itemId), item = await itemRef.get();
  if (!item.exists || ['exam', 'practice', 'homework'].includes(item.get('type'))) return 0;
  const saved = (await root.collection('answers').where(...(only ? ['learnerUid', '==', only] : ['itemId', '==', itemId])).get()).docs
    .filter(d => d.get('itemId') === itemId && d.get('learnerUid') && d.get('checked') !== true && some(d.get('responses')));
  const members = {}, came = {}, tasks = {}, papers = {};
  const one = async d => {
    const uid = d.get('learnerUid'), taskId = d.get('taskId'), taskRef = itemRef.collection('tasks').doc(taskId);
    const [member, there, task] = await Promise.all([members[uid] ??= root.collection('members').doc(uid).get(), came[uid] ??= root.collection('attendance').doc(`${itemId}_${uid}`).get(), tasks[taskId] ??= taskRef.get()]);
    if (!member.exists || !task.exists || !(there.exists || (since !== null && (d.get('updatedAt')?.toMillis?.() ?? 0) >= since))) return 0;
    const t = task.data();
    if (t.kind === 'section' || t.exam || (t.restricted && !(t.allowed ?? []).includes(member.get('learnerId')))) return 0;
    const paper = await (papers[taskId] ??= readTask(root, taskRef, t)), agreed = await agreedPairResponses(root, taskId, uid, paper.key);
    return db.runTransaction(async tx => {
      // Read again here: words that are still coming in go with it, and a learner who hands in at this moment has done so.
      const snap = await tx.get(d.ref), fields = snap.exists && snap.get('itemId') === itemId ? takenFields(snap.data(), t, paper, agreed, item.get('due'), now) : null;
      if (fields) tx.update(d.ref, fields);
      return fields ? 1 : 0;
    });
  };
  let taken = 0;
  for (let n = 0; n < saved.length; n += AT_ONCE) taken += (await Promise.all(saved.slice(n, n + AT_ONCE).map(one))).reduce((a, b) => a + b, 0);
  return taken;
}

const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
/** For a learner whose lesson has ended: the last words they wrote, saved after the lesson was over or once they were
 *  back online, go in too. Only their own, and only a lesson they came to. */
export async function takeInMine(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const { classId, itemId } = data ?? {};
  if (!validId(classId) || !validId(itemId)) throw new HttpsError('invalid-argument', 'Choose a lesson.');
  const denied = () => new HttpsError('permission-denied', 'You don’t have access to this lesson.');
  if (auth.token?.proxyBy) throw denied();
  const root = db.doc(`classes/${classId}`), item = await root.collection('items').doc(itemId).get();
  const [member, came, live] = await Promise.all([root.collection('members').doc(uid).get(), root.collection('attendance').doc(`${itemId}_${uid}`).get(), root.collection('live').doc('state').get()]);
  if (!member.exists || !await lessonTakes(root, item, null, now)) throw denied();
  // Still being taught: the end of the lesson takes it in.
  if (!came.exists || (live.get('teaching') === true && live.get('itemId') === itemId)) return { taken: 0 };
  return { taken: await takeIn(db, classId, itemId, { only: uid, now }) };
}
