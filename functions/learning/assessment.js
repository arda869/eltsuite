import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { isAnswered, isMarkedByHand, questionIds, scoreQuestion, toMarkIds } from './question-core.js';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { isLate } from './late.js';
import { keepForTeacher } from './shared-copy.js';
import { readSharedPicks } from './shared-picks.js';

// True while the teacher has long answers to read or corrections to look at. The Classes
// list asks for these answers only (src/lib/needs.ts keeps the same rule).
export const waitingFor = (toMark, marks, corrections) =>
  (toMark ?? []).some(id => marks?.[id]?.score == null)
  || Object.values(corrections ?? {}).some(c => c?.status === 'resubmitted');

const validId = value => typeof value === 'string' && value.length > 0 && value.length < 150 && !value.includes('/');
const denied = () => new HttpsError('permission-denied', 'This assessment is not available to you.');

// A hidden or locked topic hides or locks its lessons too, except the one being taught now or taught in the last
// three hours (topicLetsIn in firestore.rules keeps the same rule).
export async function topicLetsIn(root, item, now = Date.now()) {
  const topicId = item.get('topicId');
  if (!validId(topicId)) return true;
  const topic = await root.collection('topics').doc(topicId).get();
  if (!topic.exists || (!topic.get('hidden') && !topic.get('locked'))) return true;
  const live = await root.collection('live').doc('state').get();
  return live.get('itemId') === item.id && (live.get('updatedAt')?.toMillis?.() ?? 0) > now - 3 * 3600_000;
}

// A task's content, key and class picks: what is needed to score it for anybody.
export async function readTask(root, taskRef, t) {
  const content = t.restricted ? (await taskRef.collection('private').doc('body').get()).get('content') : t.content;
  const key = (await taskRef.collection('private').doc('key').get()).data() ?? {};
  const sharedPicks = await readSharedPicks(root, taskRef, t, content);
  return { content, key, sharedPicks };
}

// What a long answer is marked out of (src/lib/rubric.ts and AnswerWindow keep the same rule).
const outOf = a => {
  const criteria = a?.rubric === 'cambridge' ? 20 : a?.rubric && a.rubric !== 'none'
    ? (a.criteria ?? []).filter(c => c.name?.trim()).reduce((sum, c) => sum + (Number(c.max) || 0), 0) : 0;
  return criteria || Number(a?.points) || 5;
};

// One learner's score for a task. `exam`: writing and files left empty are kept in `blank`, so a
// handed-in exam counts them as nothing out of their marks (itemResult in src/lib/reports.ts).
export function resultOf({ content, key, sharedPicks }, responses, agreed, exam = false) {
  const scored = { ...responses, ...agreed };
  const questions = questionIds(content, { ...responses, ...sharedPicks });
  const total = questions.reduce((sum, q) => {
    const score = scoreQuestion(key[q.id], scored[q.id]) ?? { got: 0, max: 0 };
    return { score: sum.score + score.got, total: sum.total + score.max };
  }, { score: 0, total: 0 });
  const blank = {};
  if (exam) {
    const empty = new Set(questions.filter(q => isMarkedByHand(q) && !key[q.id]?.ungraded && !isAnswered(responses[q.id])).map(q => q.id));
    const visit = node => {
      if (node && isMarkedByHand(node) && empty.has(node.attrs?.id)) blank[node.attrs.id] = outOf(node.attrs);
      node?.content?.forEach(visit);
    };
    visit(content);
  }
  return { ...total, ungradedIds: Object.keys(key).filter(id => key[id]?.ungraded), toMark: toMarkIds(questions, key, responses), ...(Object.keys(blank).length ? { blank } : {}) };
}

// The fields an answer gets when it is checked. `was`: what was decided when an exam was handed in. One handed in on
// time stays on time, also when the due date is moved earlier before the results are shared.
export const checkedFields = (answer, result, at, due, was) => ({
  ...result, waiting: waitingFor(result.toMark, answer?.marks, answer?.corrections), checked: true, submittedAt: at,
  attempts: (answer?.attempts ?? 0) + 1, updatedAt: FieldValue.serverTimestamp(), late: was !== false && isLate(at, due),
});

// What is different in a score worked out again (remark.js), or null. Never the answers, the marks given by hand, or when
// the work was handed in.
const alike = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function resultChange(answer, result, onAnswer = true) {
  const fields = {};
  for (const k of ['score', 'total']) if ((answer[k] ?? 0) !== result[k]) fields[k] = result[k];
  for (const k of ['ungradedIds', 'toMark']) if (!alike([...(answer[k] ?? [])].sort(), [...result[k]].sort())) fields[k] = result[k];
  const blank = b => Object.entries(b ?? {}).sort(([a], [c]) => (a < c ? -1 : 1));
  if (!alike(blank(answer.blank), blank(result.blank))) fields.blank = result.blank ?? FieldValue.delete();
  if (onAnswer) {
    const waiting = waitingFor(result.toMark, answer.marks, answer.corrections);
    if (waiting !== !!answer.waiting) fields.waiting = waiting;
  }
  return Object.keys(fields).length ? fields : null;
}

export async function assessTaskForLearner(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  const { classId, itemId, taskId, action = 'check', all = false } = data ?? {};
  if (![classId, itemId, taskId].every(validId) || !['check', 'reset'].includes(action))
    throw new HttpsError('invalid-argument', 'Choose an activity.');
  const root = db.doc(`classes/${classId}`);
  const itemRef = root.collection('items').doc(itemId);
  const taskRef = itemRef.collection('tasks').doc(taskId);
  const answerRef = root.collection('answers').doc(`${taskId}_${uid}`);
  const [member, item, task] = await Promise.all([
    root.collection('members').doc(uid).get(), itemRef.get(), taskRef.get(),
  ]);
  if (!member.exists || !item.exists || !task.exists) throw denied();
  const i = item.data(), t = task.data();
  if (i.hidden || i.locked || t.hidden || t.locked || t.kind === 'section'
      || (t.restricted && !(t.allowed ?? []).includes(member.get('learnerId')))) throw denied();
  if (!await topicLetsIn(root, item, now)) throw denied();
  const scope = i.type === 'exam' ? `i_${itemId}` : t.exam ? `t_${taskId}` : null;
  let handedIn = null, was;
  if (scope) {
    const run = await root.collection('examRuns').doc(`${scope}_${uid}`).get();
    handedIn = run.get('submittedMs') ?? null;
    was = run.get('late');
    if (!run.exists || !run.get('submittedMs') || !(i.type === 'exam' ? i.examReleased : t.examReleased)) throw denied();
  }
  const { content, key, sharedPicks } = await readTask(root, taskRef, t);
  const agreed = await agreedPairResponses(root, taskId, uid, key);
  const parts = [];
  const collectParts = node => { if (node?.type === 'subTask') parts.push(node); node?.content?.forEach(collectParts); };
  collectParts(content);
  // Reading the answer inside the transaction makes grading and freezing the responses one
  // operation. A concurrent save retries this calculation against the final saved answers.
  return db.runTransaction(async tx => {
    const answer = await tx.get(answerRef);
    // A part of a handed-in exam that was left empty has nothing saved. Its results are shared too.
    if (!answer.exists && scope && action === 'check') {
      tx.set(answerRef, { learnerUid: uid, learnerId: member.get('learnerId'), itemId, taskId, responses: {},
        ...checkedFields(null, resultOf({ content, key, sharedPicks }, {}, agreed, true), handedIn, i.due, was) });
      return { key, checked: true };
    }
    if (!answer.exists || answer.get('learnerUid') !== uid || answer.get('itemId') !== itemId
        || answer.get('learnerId') !== member.get('learnerId')) throw denied();
    const responses = answer.get('responses') ?? {};
    const questionResponses = { ...responses, ...sharedPicks };
    const scored = { ...responses, ...agreed };
    const questions = questionIds(content, questionResponses);
    if (!scope && parts.length && !answer.get('checked')) {
      const partQuestions = parts.map(part => questionIds(part, questionResponses));
      const covered = new Set(partQuestions.flatMap(part => part.map(q => q.id)));
      // Content-only parts do not need checking. Assessable parts still have to be
      // checked separately so one part cannot reveal another part's answers.
      if (questions.length && questions.every(q => covered.has(q.id)))
        throw new HttpsError('failed-precondition', 'Check each part of this activity separately.');
    }
    if (action === 'reset') {
      // Self-practice can be done again from the start as often as the learner likes. Anywhere else
      // the teacher chooses it (Checking: Try again), and what was right stays.
      const again = t.afterCheck === 'retry' || (i.type === 'practice' && all && t.afterCheck !== 'none');
      if (!answer.get('checked') || !again || scope) throw denied();
      const kept = {};
      if (!all) for (const q of questions) {
        const score = scoreQuestion(key[q.id], scored[q.id]) ?? { got: 0, max: 0 };
        if (score.max === 0 || score.got === score.max || q.type === 'writing')
          if (Object.hasOwn(responses, q.id)) kept[q.id] = responses[q.id];
      }
      tx.update(answerRef, { responses: kept, checked: false, checkedParts: [], score: FieldValue.delete(), total: FieldValue.delete(), toMark: [], waiting: waitingFor([], null, answer.get('corrections')), updatedAt: FieldValue.serverTimestamp() });
      return { responses: kept, checked: false, key: null };
    }
    if (!answer.get('checked')) {
      tx.update(answerRef, checkedFields(answer.data(), resultOf({ content, key, sharedPicks }, responses, agreed, !!scope), handedIn ?? now, i.due, was));
    }
    return { key, checked: true };
  });
}

// A group's shared copy of a task, taught live (src/lib/copyStore.ts): checking it closes the copy for the
// whole group and gives each of them the key. Nobody's own answers are read or changed. The whole class's
// copy is the teacher's to check, by showing the answers.
export async function assessCopyForLearner(db, realtime, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  const { classId, itemId, taskId, action = 'check' } = data ?? {};
  if (![classId, itemId, taskId].every(id => validId(id) && !/[.#$[\]]/.test(id)) || !['check', 'read', 'reset'].includes(action))
    throw new HttpsError('invalid-argument', 'Choose an activity.');
  const root = db.doc(`classes/${classId}`);
  const itemRef = root.collection('items').doc(itemId), taskRef = itemRef.collection('tasks').doc(taskId);
  const [member, item, task] = await Promise.all([root.collection('members').doc(uid).get(), itemRef.get(), taskRef.get()]);
  if (!member.exists || !item.exists || !task.exists) throw denied();
  const i = item.data(), t = task.data();
  if (i.hidden || i.locked || t.hidden || t.locked || t.kind === 'section' || i.type === 'exam' || t.exam
      || (t.restricted && !(t.allowed ?? []).includes(member.get('learnerId')))) throw denied();
  if (!await topicLetsIn(root, item, now)) throw denied();
  const at = realtime.ref(`copies/${classId}/${t.family ?? taskId}`);
  const place = (await at.child(`who/${uid}`).get()).val();
  if (typeof place !== 'string' || !place.startsWith('g-')) throw denied();
  const copy = at.child(`c/${place}`);
  const done = (await copy.child(`done/${taskId}`).get()).val();
  if (action === 'check' && !done) await copy.child(`done/${taskId}`).set({ by: uid, at: now });
  if (action === 'read' && !done) return { key: null, checked: false };
  const key = (await taskRef.collection('private').doc('key').get()).data() ?? {};
  if (action !== 'reset') return { key, checked: true };
  if (!done || t.afterCheck !== 'retry') throw denied();
  const content = t.restricted ? (await taskRef.collection('private').doc('body').get()).get('content') : t.content;
  const saved = (await copy.child(`r/${taskId}`).get()).val() ?? {};
  const responses = {}, recordOf = {};
  for (const [k, record] of Object.entries(saved)) {
    try { const id = decodeURIComponent(k); responses[id] = JSON.parse(record.v); recordOf[id] = k; } catch { /* left as it is */ }
  }
  const gone = {};
  for (const q of questionIds(content, responses)) {
    const score = scoreQuestion(key[q.id], responses[q.id]) ?? { got: 0, max: 0 };
    if (score.max > 0 && score.got < score.max && q.type !== 'writing' && recordOf[q.id]) gone[`r/${taskId}/${recordOf[q.id]}`] = null;
  }
  await copy.update({ ...gone, [`done/${taskId}`]: null });
  return { key: null, checked: false };
}

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
export const assessTask = onCall({ region: 'us-central1', maxInstances: 10 }, request => request.data?.shared === true && request.data?.action === 'keep'
  ? keepForTeacher(getFirestore(), getDatabaseWithUrl(RTDB), request.auth, request.data) : request.data?.shared === true
  ? assessCopyForLearner(getFirestore(), getDatabaseWithUrl(RTDB), request.auth, request.data)
  : assessTaskForLearner(getFirestore(), request.auth, request.data));

export async function resubmitCorrectionForLearner(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  const { classId, taskId, questionId } = data ?? {};
  if (![classId, taskId, questionId].every(validId)) throw new HttpsError('invalid-argument', 'Choose a question.');
  const root = db.doc(`classes/${classId}`);
  const member = await root.collection('members').doc(uid).get();
  if (!member.exists) throw denied();
  const answerRef = root.collection('answers').doc(`${taskId}_${uid}`);
  return db.runTransaction(async tx => {
    const answer = await tx.get(answerRef);
    if (!answer.exists || answer.get('learnerUid') !== uid || answer.get('learnerId') !== member.get('learnerId')) throw denied();
    const correction = answer.get('corrections')?.[questionId];
    if (correction?.status !== 'open') throw new HttpsError('failed-precondition', 'The teacher has not asked for a correction to this answer.');
    tx.update(answerRef, { [`corrections.${questionId}`]: { ...correction, status: 'resubmitted', at: now }, waiting: true });
    return { saved: true };
  });
}

export const resubmitCorrection = onCall({ region: 'us-central1', maxInstances: 10 }, request =>
  resubmitCorrectionForLearner(getFirestore(), request.auth, request.data));

// Words written before the time ended may still be on their way when it does. The rules (examStillOpen in
// firestore.rules) take them for this long after the end; then the exam closes with what is saved.
export const EXAM_GRACE_MS = 60_000;
const endOf = (run, minutes) => (minutes ? run.startMs + minutes * 60_000 : null);

// An exam and its tasks: a whole lesson (i_), or one task (t_).
async function readExam(root, scope, itemId) {
  const id = scope.slice(2), whole = scope.startsWith('i_');
  const itemRef = root.collection('items').doc(whole ? id : itemId);
  const item = await itemRef.get();
  const task = whole ? null : await itemRef.collection('tasks').doc(id).get();
  const settings = !item.exists ? null : whole ? (item.get('type') === 'exam' ? item.get('exam') ?? {} : null) : task.exists ? task.get('exam') ?? null : null;
  return { scope, whole, itemRef, item, task, settings, released: !!(whole ? item : task)?.get('examReleased') };
}
async function examTasks(root, exam) {
  const list = exam.whole ? (await exam.itemRef.collection('tasks').get()).docs : [exam.task];
  const found = await Promise.all(list.map(async t => {
    const data = t.data();
    if (data.kind === 'section') return null;
    const read = await readTask(root, exam.itemRef.collection('tasks').doc(t.id), data);
    return { id: t.id, data, ...read };
  }));
  return found.filter(Boolean);
}

function closeRun(tx, root, exam, run, at) {
  tx.update(root.collection('examRuns').doc(`${exam.scope}_${run.uid}`), { submittedMs: at, submittedAt: FieldValue.serverTimestamp(), late: isLate(at, exam.item.get('due')) });
  if (!exam.whole) return;
  // Progress screens read class answers. A server-only marker makes hand-in visible even
  // when no question has been checked and without releasing the exam's answer key.
  tx.set(root.collection('answers').doc(`__exam_${exam.item.id}_${run.uid}`), {
    learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, taskId: '__exam__',
    responses: {}, checked: false, examSubmittedMs: at, waiting: true, updatedAt: FieldValue.serverTimestamp(),
  });
}

// Marks what one learner handed in. Until the results are released the scores are kept where only the class's
// teachers can read them (examMarks); then they are written on the learner's answers, as Check does.
async function markRun(db, root, exam, tasks, run) {
  const marks = {}, answerOf = id => root.collection('answers').doc(`${id}_${run.uid}`);
  const theirs = tasks.filter(({ data: t }) => !t.restricted || (t.allowed ?? []).includes(run.learnerId));
  const saved = new Map(await Promise.all(theirs.map(async task => {
    const answer = await answerOf(task.id).get();
    return [task.id, answer.exists && answer.get('itemId') === exam.item.id ? answer.data() : null];
  })));
  const familyOf = task => task.data.family ?? task.id;
  const written = new Set(theirs.filter(task => saved.get(task.id)).map(familyOf)), counted = new Set();
  for (const task of theirs) {
    const t = task.data, mine = saved.get(task.id), answerRef = answerOf(task.id), family = familyOf(task);
    // An empty task counts when the learner could open it, and once for all its versions.
    if (!mine && (t.hidden || t.locked || t.print?.show === 'paper' || written.has(family) || counted.has(family))) continue;
    if (!mine) counted.add(family);
    const agreed = await agreedPairResponses(root, task.id, run.uid, task.key);
    const result = resultOf(task, mine?.responses ?? {}, agreed, true);
    if (!questionIds(task.content, { ...(mine?.responses ?? {}), ...task.sharedPicks }).length) continue;
    marks[task.id] = result;
    if (exam.released) await db.runTransaction(async tx => {
      const now = await tx.get(answerRef);
      if (now.exists && now.get('checked')) {
        // Released before, and its key was put right while the results were taken back.
        const change = resultChange(now.data(), resultOf(task, now.get('responses') ?? {}, agreed, true));
        if (change) tx.update(answerRef, change);
        return;
      }
      const fields = checkedFields(now.exists ? now.data() : null, result, run.submittedMs, exam.item.get('due'), run.late);
      if (now.exists) tx.update(answerRef, fields);
      else tx.set(answerRef, { learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, taskId: task.id, responses: {}, ...fields });
    });
  }
  await root.collection('examMarks').doc(`${exam.scope}_${run.uid}`).set({
    scope: exam.scope, learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, submittedMs: run.submittedMs,
    released: exam.released, tasks: marks, markedAt: FieldValue.serverTimestamp(),
  });
}

// For the class's teachers: hands in every exam whose time is over, and marks what isn't marked yet. `again` marks
// all of it again, for when the results are released: the teacher may have put an answer right since.
export async function settleExam(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  const { classId, scope, itemId, again = false } = data ?? {};
  if (!validId(classId) || !validId(scope) || !/^[it]_[^/]+$/.test(scope) || (scope.startsWith('t_') && !validId(itemId)))
    throw new HttpsError('invalid-argument', 'Choose an exam.');
  const root = db.doc(`classes/${classId}`), cls = await root.get();
  if (!cls.exists || (cls.get('teacherId') !== uid && cls.get('coTeachers')?.[uid]?.role !== 'co')) throw denied();
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) throw denied();
  const exam = await readExam(root, scope, itemId);
  if (!exam.settings) throw denied();
  const [runs, marked] = await Promise.all(['examRuns', 'examMarks'].map(c => root.collection(c).where('scope', '==', scope).get()));
  const have = new Map(marked.docs.map(d => [d.get('learnerUid'), d.data()]));
  const todo = [];
  let closed = 0;
  for (const doc of runs.docs) {
    const run = doc.data(), end = endOf(run, exam.settings.minutes);
    if (!run.submittedMs) {
      if (!end || now <= end + EXAM_GRACE_MS) continue;
      const at = await db.runTransaction(async tx => {
        const fresh = await tx.get(root.collection('examRuns').doc(`${scope}_${run.uid}`));
        if (!fresh.exists || fresh.get('submittedMs')) return fresh.exists ? fresh.get('submittedMs') : null;
        closeRun(tx, root, exam, run, end);
        return end;
      });
      if (!at) continue;
      run.submittedMs = at; run.late = isLate(at, exam.item.get('due')); closed++;
    }
    const old = have.get(run.uid);
    if (again || !old || old.submittedMs !== run.submittedMs || (exam.released && !old.released)) todo.push(run);
  }
  if (todo.length) {
    const tasks = await examTasks(root, exam);
    for (let n = 0; n < todo.length; n += 5) await Promise.all(todo.slice(n, n + 5).map(run => markRun(db, root, exam, tasks, run)));
  }
  return { closed, marked: todo.length };
}

export async function runExamForLearner(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  // `ifOver`: hand in only when the time is over by the server's clock, for a device whose own clock is wrong.
  const { classId, scope, action, ifOver = false } = data ?? {};
  if (!validId(classId) || !validId(scope) || !['start', 'submit'].includes(action) || !/^[it]_[^/]+$/.test(scope))
    throw new HttpsError('invalid-argument', 'Choose an exam.');
  if (scope.startsWith('t_') && !validId(data.itemId)) throw new HttpsError('invalid-argument', 'Choose an exam task.');
  const root = db.doc(`classes/${classId}`);
  const member = await root.collection('members').doc(uid).get();
  if (!member.exists) throw denied();
  const exam = await readExam(root, scope, data.itemId);
  if (!exam.settings || exam.item.get('hidden') || exam.item.get('locked')
      || (!exam.whole && (exam.task.get('hidden') || exam.task.get('locked')))) throw denied();
  if (action === 'start' && !await topicLetsIn(root, exam.item, now)) throw denied();
  const runRef = root.collection('examRuns').doc(`${scope}_${uid}`);
  const result = await db.runTransaction(async tx => {
    const existing = await tx.get(runRef);
    if (action === 'start') {
      if (existing.exists) return { ...existing.data(), alreadyStarted: true };
      const run = { scope, uid, learnerId: member.get('learnerId'), name: member.get('displayName') ?? '', startMs: now, startedAt: FieldValue.serverTimestamp(), submittedMs: null };
      tx.create(runRef, run);
      return { ...run, startedAt: null };
    }
    if (!existing.exists) throw denied();
    if (existing.get('submittedMs')) return { submittedMs: existing.get('submittedMs'), alreadySubmitted: true };
    const run = existing.data(), end = endOf(run, exam.settings.minutes);
    if (ifOver && (!end || now < end)) return { submittedMs: null, now };
    closeRun(tx, root, exam, run, now);
    return { submittedMs: now, run: { ...run, submittedMs: now, late: isLate(now, exam.item.get('due')) } };
  });
  if (!result.run) return result;
  // The exam is handed in whatever happens here: what isn't marked now is marked when a teacher opens the class.
  try { await markRun(db, root, exam, await examTasks(root, exam), result.run); }
  catch (error) { console.error('Could not mark an exam as it was handed in', error); }
  return { submittedMs: result.submittedMs };
}

export const manageExam = onCall({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 120 }, request => request.data?.action === 'settle'
  ? settleExam(getFirestore(), request.auth, request.data)
  : runExamForLearner(getFirestore(), request.auth, request.data));
