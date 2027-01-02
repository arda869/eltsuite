import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { isAnswered, isHandedIn, isMarkedByHand, keyForWork, keyWithSame, questionIds, scoreQuestion, toMarkIds, trainerForms } from './question-core.js';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { markOutOf } from '../ai/guides.js';
import { firstHandIn, isLate, runLate } from './late.js';
import { firstTry } from './first-try.js';
import { cleanExtra, minutesFor } from './extra-time.js';
import { keepForTeacher } from './shared-copy.js';
import { readSharedPicks } from './shared-picks.js';
import { keptVersion, versionsAfter } from './versions.js';
import { takeInMine } from './taken-in.js';
import { joinGiven, keptGiven, placeGiven, placeNotes, sharedWith, waitingFor } from './exam-given.js';
import { teachesNow } from './cover-rules.js';

export { waitingFor };

const validId = value => typeof value === 'string' && value.length > 0 && value.length < 150 && !value.includes('/');
const denied = () => new HttpsError('permission-denied', 'You don’t have access to this assessment.');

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

/** Whether a class takes answers: an archived class is over, and its learners only read (classTakes in firestore.rules). */
export const classTakes = async root => ['active', 'session'].includes((await root.get()).get('status') ?? 'active');
/** Whether a learner's lesson takes answers now: its class is not archived, it isn't hidden or locked, and its topic lets it in. `task` too, when there is one. */
export async function lessonTakes(root, item, task = null, now = Date.now()) {
  if (!item.exists || item.get('hidden') || item.get('locked')) return false;
  if (task && (!task.exists || task.get('hidden') || task.get('locked'))) return false;
  return await classTakes(root) && await topicLetsIn(root, item, now);
}

// A task's content, key and class picks: what is needed to score it for anybody.
export async function readTask(root, taskRef, t) {
  const content = t.restricted ? (await taskRef.collection('private').doc('body').get()).get('content') : t.content;
  const key = (await taskRef.collection('private').doc('key').get()).data() ?? {};
  const sharedPicks = await readSharedPicks(root, taskRef, t, content);
  return { content, key: keyWithSame(content, key), sharedPicks, forms: await formsFor(root, content) };
}
/** Forms with questions for the trainer (src/training/whoFills.ts). They show only in a class for teachers' own training. */
export async function formsFor(root, content) {
  const forms = trainerForms(content);
  return forms.length && (await root.get()).get('kind') === 'training' ? forms : [];
}

// What a long answer is marked out of (src/lib/rubric.ts and AnswerWindow keep the same rule).
const outOf = a => {
  if (a?.getsBack?.kind === 'mark' && a.getsBack.guide?.criteria?.length) return markOutOf(a.getsBack.guide);
  const criteria = a?.rubric === 'cambridge' ? 20 : a?.rubric && a.rubric !== 'none'
    ? (a.criteria ?? []).filter(c => c.name?.trim()).reduce((sum, c) => sum + (Number(c.max) || 0), 0) : 0;
  return criteria || Number(a?.points) || 5;
};

// One learner's score for a task. `exam`: writing and files left empty are kept in `blank`, so a
// handed-in exam counts them as nothing out of their marks (itemResult in src/lib/reports.ts).
/** `bothForms`: short and long forms in gaps counted the same. Work checked before they did keeps its result (paperFor). */
export function resultOf({ content, key, sharedPicks, forms = [], before }, responses, agreed, exam = false) {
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
  return { ...total, ungradedIds: Object.keys(key).filter(id => key[id]?.ungraded), toMark: [...toMarkIds(questions, key, responses), ...forms], ...(before ? {} : { bothForms: true }), ...(Object.keys(blank).length ? { blank } : {}) };
}

/** The paper as it was for work that has its result (an answer, or an exam's marks): a gap's short and long forms count the
 *  same in what was marked since they do. An older result stays as it was, until the work is handed in again. */
export const paperFor = (paper, work) => (!work || work.bothForms ? paper : { ...paper, before: true, key: keyForWork(paper.key, { checked: true }) });

/** The same for a saved answer. A task checked part by part is scored on what each part held when it was checked (check-subtask.js). */
export function scoreOf(paper, answer, agreed, exam = false) {
  const responses = answer?.responses ?? {};
  if (!answer?.checkedParts?.length) return resultOf(paper, responses, agreed, exam);
  const { toMark } = resultOf(paper, responses, agreed, exam);
  return { ...resultOf(paper, { ...responses, ...(answer.checkedResponses ?? {}) }, agreed, exam), toMark };
}

// The fields an answer gets when it is checked. `was`: what was decided when an exam was handed in. One handed in on
// time stays on time, also when the due date is moved earlier before the results are shared.
export const checkedFields = (answer, result, at, due, was) => ({
  ...result, waiting: waitingFor(result.toMark, answer?.marks, answer?.corrections), checked: true, submittedAt: at,
  attempts: (answer?.attempts ?? 0) + 1, updatedAt: FieldValue.serverTimestamp(), late: was !== false && isLate(at, due),
});

// The same for work handed in again after a learner opened it: a mark given for other words isn't one for these
// (versions.js), so the new version waits for the teacher.
export function handInFields(answer, result, at, due, questions, responses, emptied, forms) {
  const next = versionsAfter(answer, questions, responses, at, emptied, forms);
  const fields = next ? { ...checkedFields({ ...answer, ...next }, result, at, due), ...next, handedIn: FieldValue.delete() } : checkedFields(answer, result, at, due);
  return answer?.takenIn ? { ...fields, takenIn: FieldValue.delete() } : fields;
}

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

// An exam's answer when its results are shared: its scores, with what the teacher gave by hand.
// An exam opened again is late only when it was late the first time.
function sharedFields(answer, kept, result, run, due) {
  const given = kept ? joinGiven(kept.given, answer) : null;
  const hand = given ? { marks: given.marks, ...(Object.keys(given.corrections).length ? { corrections: given.corrections } : {}) } : {};
  const first = run.reopened?.length ? firstHandIn(run) : null;
  return { ...hand, ...checkedFields({ ...answer, ...hand }, result, run.submittedMs, due, run.late), ...(first ? { firstIn: first, late: run.late !== false && isLate(first, due) } : {}) };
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
  let run = null;
  if (scope) {
    run = (await root.collection('examRuns').doc(`${scope}_${uid}`).get()).data();
    if (!run || !sharedWith(i.type === 'exam' ? i.examReleased : t.examReleased, run)) throw denied();
  }
  const paper = await readTask(root, taskRef, t), { content, sharedPicks, forms } = paper;
  const agreed = await agreedPairResponses(root, taskId, uid, paper.key);
  // In an archived class checked work can still be read, and nothing more is checked or done again. An exam's shared results come as always.
  const takes = !!scope || await classTakes(root);
  const parts = [];
  const collectParts = node => { if (node?.type === 'subTask') parts.push(node); node?.content?.forEach(collectParts); };
  collectParts(content);
  // Reading the answer inside the transaction makes grading and freezing the responses one
  // operation. A concurrent save retries this calculation against the final saved answers.
  return db.runTransaction(async tx => {
    const answer = await tx.get(answerRef);
    if (scope && (await tx.get(root.collection('examRuns').doc(`${scope}_${uid}`))).get('submittedMs') !== run.submittedMs) throw denied();
    const kept = scope && action === 'check' ? await keptGiven(tx, root, scope, taskId, uid) : null;
    // What it was marked with the first time: on the answer, or beside an exam.
    const marked = answer.get('checked') ? answer.data() : scope ? (await tx.get(root.collection('examMarks').doc(`${scope}_${uid}`))).get('tasks')?.[taskId] : null;
    const mine = paperFor(paper, marked), { key } = mine;
    // A part of a handed-in exam that was left empty has nothing saved. Its results are shared too.
    if (!answer.exists && scope && action === 'check') {
      tx.set(answerRef, { learnerUid: uid, learnerId: member.get('learnerId'), itemId, taskId, responses: {},
        ...sharedFields(null, kept, resultOf(mine, {}, agreed, true), run, i.due) });
      kept?.clear();
      return { key, checked: true };
    }
    if (!answer.exists || answer.get('learnerUid') !== uid || answer.get('itemId') !== itemId
        || answer.get('learnerId') !== member.get('learnerId')) throw denied();
    if (!takes && (action === 'reset' || !answer.get('checked'))) throw denied();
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
    // A plan, a form or writing with nothing in it is not handed in, whatever sent it here: the learner would find it
    // closed and empty. One that was closed that way opens again. An exam is handed in as it is.
    const nothingIn = !scope && questions.length > 0 && questions.every(q => isHandedIn(q) && !isAnswered(scored[q.id]));
    if (nothingIn && action === 'check' && !answer.get('checked'))
      throw new HttpsError('failed-precondition', 'There is nothing to hand in yet.');
    if (nothingIn && action === 'reset' && answer.get('checked')) {
      tx.update(answerRef, { checked: false, checkedParts: [], toMark: [], score: FieldValue.delete(), total: FieldValue.delete(), submittedAt: FieldValue.delete(),
        attempts: FieldValue.delete(), late: FieldValue.delete(), waiting: waitingFor([], null, answer.get('corrections')), updatedAt: FieldValue.serverTimestamp() });
      return { responses, checked: false, key: null };
    }
    if (action === 'reset') {
      // Self-practice can be done again as often as the learner likes: the wrong answers, or all of it. Anywhere
      // else the teacher chooses it (Checking: Try again), and what was right stays.
      const again = t.afterCheck === 'retry' || (i.type === 'practice' && t.afterCheck !== 'none');
      if (!answer.get('checked') || !again || scope) throw denied();
      // Their writing and files always stay, ready to change, and the teacher keeps what was handed in (versions.js).
      const kept = {}, version = keptVersion(answer.data(), questions), first = firstTry(answer.data(), questions);
      for (const q of questions) {
        if (all && !isHandedIn(q)) continue;
        const score = scoreQuestion(key[q.id], scored[q.id]) ?? { got: 0, max: 0 };
        if (score.max === 0 || score.got === score.max || isHandedIn(q))
          if (Object.hasOwn(responses, q.id)) kept[q.id] = responses[q.id];
      }
      tx.update(answerRef, { responses: kept, checked: false, checkedParts: [], score: FieldValue.delete(), total: FieldValue.delete(),
        ...(first ? { first } : {}), ...(version ? { handedIn: version } : { toMark: [], waiting: waitingFor([], null, answer.get('corrections')) }), updatedAt: FieldValue.serverTimestamp() });
      return { responses: kept, checked: false, key: null };
    }
    if (!answer.get('checked')) {
      const result = resultOf(mine, responses, agreed, !!scope);
      tx.update(answerRef, scope ? sharedFields(answer.data(), kept, result, run, i.due) : handInFields(answer.data(), result, now, i.due, questions, responses, i.type === 'practice', forms));
      kept?.clear();
    }
    // A PDF given to a class: the answers never leave the server. The learner is told which of theirs are right,
    // unless the teacher chose No checking.
    if (t.givenPdf) return { key: null, checked: true, ...(i.givenPdf?.quiet ? {} : { right: rightOnes(questions, key, scored) }) };
    return { key, checked: true };
  });
}
const rightOnes = (questions, key, responses) => Object.fromEntries(questions.flatMap(q => {
  const score = key[q.id]?.ungraded ? null : scoreQuestion(key[q.id], responses[q.id]);
  if (!(score?.max > 0)) return [];
  const whole = score.got === score.max, r = responses[q.id];
  // Matching is right or wrong row by row, as the learner sees it anywhere else.
  return [[q.id, key[q.id].kind === 'match' && !whole ? key[q.id].map.map((m, i) => Array.isArray(r) && m >= 0 && r[i] === m) : whole]];
}));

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
  if (i.hidden || i.locked || t.hidden || t.locked || t.givenPdf || t.kind === 'section' || i.type === 'exam' || t.exam
      || (t.restricted && !(t.allowed ?? []).includes(member.get('learnerId')))) throw denied();
  if (!await topicLetsIn(root, item, now)) throw denied();
  const at = realtime.ref(`copies/${classId}/${t.family ?? taskId}`);
  const place = (await at.child(`who/${uid}`).get()).val();
  if (typeof place !== 'string' || !place.startsWith('g-')) throw denied();
  const copy = at.child(`c/${place}`);
  const done = (await copy.child(`done/${taskId}`).get()).val();
  if ((action === 'reset' || (action === 'check' && !done)) && !await classTakes(root)) throw denied();
  if (action === 'check' && !done) await copy.child(`done/${taskId}`).set({ by: uid, at: now });
  if (action === 'read' && !done) return { key: null, checked: false };
  const key = (await taskRef.collection('private').doc('key').get()).data() ?? {};
  if (action !== 'reset') return { key, checked: true };
  if (!done || t.afterCheck !== 'retry') throw denied();
  const content = t.restricted ? (await taskRef.collection('private').doc('body').get()).get('content') : t.content;
  const full = keyWithSame(content, key), saved = (await copy.child(`r/${taskId}`).get()).val() ?? {};
  const responses = {}, recordOf = {};
  for (const [k, record] of Object.entries(saved)) {
    try { const id = decodeURIComponent(k); responses[id] = JSON.parse(record.v); recordOf[id] = k; } catch { /* left as it is */ }
  }
  const gone = {};
  for (const q of questionIds(content, responses)) {
    const score = scoreQuestion(full[q.id], responses[q.id]) ?? { got: 0, max: 0 };
    if (score.max > 0 && score.got < score.max && q.type !== 'writing' && recordOf[q.id]) gone[`r/${taskId}/${recordOf[q.id]}`] = null;
  }
  await copy.update({ ...gone, [`done/${taskId}`]: null });
  return { key: null, checked: false };
}

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
export const assessTask = onCall({ region: 'us-central1', maxInstances: 10 }, request => request.data?.shared === true && request.data?.action === 'keep'
  ? keepForTeacher(getFirestore(), getDatabaseWithUrl(RTDB), request.auth, request.data) : request.data?.shared === true
  ? assessCopyForLearner(getFirestore(), getDatabaseWithUrl(RTDB), request.auth, request.data)
  : request.data?.action === 'end' ? takeInMine(getFirestore(), request.auth, request.data)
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
    const itemRef = root.collection('items').doc(String(answer.get('itemId')));
    const [item, task] = await Promise.all([itemRef.get(), itemRef.collection('tasks').doc(taskId).get()]);
    if (!await lessonTakes(root, item, task, now)) throw new HttpsError('failed-precondition', 'This lesson is closed for now. Your teacher can open it again.');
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
const endOf = (run, minutes, extra) => (minutes ? run.startMs + minutesFor(minutes, extra) * 60_000 : null);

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
  tx.update(root.collection('examRuns').doc(`${exam.scope}_${run.uid}`), { submittedMs: at, submittedAt: FieldValue.serverTimestamp(), late: runLate(run, at, exam.item.get('due')) });
  if (!exam.whole) return;
  // Progress screens read class answers. A server-only marker makes hand-in visible even
  // when no question has been checked and without releasing the exam's answer key.
  tx.set(root.collection('answers').doc(`__exam_${exam.item.id}_${run.uid}`), {
    learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, taskId: '__exam__',
    responses: {}, checked: false, examSubmittedMs: at, ...(run.held ? { examHeld: true } : {}), waiting: true, updatedAt: FieldValue.serverTimestamp(),
  });
}

// Marks what one learner handed in. Until the results are released the scores are kept where only the class's
// teachers can read them (examMarks), beside what a teacher gave by hand; then both go on the learner's answers.
async function markRun(db, root, exam, tasks, run) {
  const marks = {}, answerOf = id => root.collection('answers').doc(`${id}_${run.uid}`), released = sharedWith(exam.released, run);
  // Opened again meanwhile, there is nothing to mark until it is handed in again.
  const runRef = root.collection('examRuns').doc(`${exam.scope}_${run.uid}`), same = async tx => { const now = (await tx.get(runRef)).data(); return now?.submittedMs === run.submittedMs && !!now.held === !!run.held; };
  // Marked before: what it was marked with stays (paperFor).
  const record = root.collection('examMarks').doc(`${exam.scope}_${run.uid}`), before = (await record.get()).data(), had = before?.submittedMs === run.submittedMs ? before.tasks ?? {} : {};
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
    const result = resultOf(paperFor(task, had[task.id]), mine?.responses ?? {}, agreed, true);
    if (!questionIds(task.content, { ...(mine?.responses ?? {}), ...task.sharedPicks }).length) continue;
    marks[task.id] = result;
    if (released) await db.runTransaction(async tx => {
      const now = await tx.get(answerRef);
      if (!await same(tx)) return;
      if (now.exists && now.get('checked')) {
        // Released before, and its key was put right while the results were taken back.
        const change = resultChange(now.data(), resultOf(paperFor(task, now.data()), now.get('responses') ?? {}, agreed, true));
        if (change) tx.update(answerRef, change);
        return;
      }
      const kept = await keptGiven(tx, root, exam.scope, task.id, run.uid);
      const fields = sharedFields(now.exists ? now.data() : null, kept, result, run, exam.item.get('due'));
      if (now.exists) tx.update(answerRef, fields);
      else tx.set(answerRef, { learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, taskId: task.id, responses: {}, ...fields });
      kept?.clear();
    });
  }
  await placeRun(db, root, tasks, run);
  await db.runTransaction(async tx => {
    const old = await tx.get(record);
    if (!await same(tx)) return;
    // Everything but `given`, which is the teachers'.
    const fields = {
      scope: exam.scope, learnerUid: run.uid, learnerId: run.learnerId, itemId: exam.item.id, submittedMs: run.submittedMs,
      released, apart: true, tasks: marks, markedAt: FieldValue.serverTimestamp(),
    };
    if (old.exists) tx.update(record, fields); else tx.set(record, fields);
  });
}
// What the teachers gave by hand on one learner's exam, where it belongs now.
// One at a time: they are all in one record.
async function placeRun(db, root, tasks, run) {
  for (const task of tasks) await placeGiven(db, root, root.collection('answers').doc(`${task.id}_${run.uid}`));
}

// The class's owner or a co-teacher, and the exam they chose. Someone who may only look can't manage an exam.
async function teacherOfExam(db, auth, data) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw denied();
  const { classId, scope, itemId } = data ?? {};
  if (!validId(classId) || !validId(scope) || !/^[it]_[^/]+$/.test(scope) || (scope.startsWith('t_') && !validId(itemId)))
    throw new HttpsError('invalid-argument', 'Choose an exam.');
  const root = db.doc(`classes/${classId}`), cls = await root.get();
  if (!cls.exists || !teachesNow(cls.data(), uid)) throw denied();
  if ((await db.doc(`accounts/${uid}`).get()).get('suspended') === true) throw denied();
  return { uid, root, scope, exam: await readExam(root, scope, itemId) };
}

// For the class's teachers: hands in every exam whose time is over, and marks what isn't marked yet. `again` marks
// all of it again, for when the results are released: the teacher may have put an answer right since.
export async function settleExam(db, auth, data, now = Date.now()) {
  const { root, scope, exam } = await teacherOfExam(db, auth, data), { again = false } = data;
  if (!exam.settings) {
    // A task that is no exam any more: what was kept for its results goes to the learners.
    if (exam.whole || !exam.task?.exists) throw denied();
    const left = await root.collection('examMarks').where('scope', '==', scope).get();
    for (const m of left.docs) await placeRun(db, root, [exam.task], { uid: m.get('learnerUid') });
    await placeNotes(db, root, [exam.task.id]);
    return { closed: 0, marked: 0 };
  }
  const [runs, marked, extras] = await Promise.all(['examRuns', 'examMarks', 'extraTime'].map(c => root.collection(c).where('scope', '==', scope).get()));
  const extraOf = new Map(extras.docs.map(d => [d.get('learnerId'), d.data()]));
  const have = new Map(marked.docs.map(d => [d.get('learnerUid'), d.data()]));
  const todo = [];
  let closed = 0;
  for (const doc of runs.docs) {
    const run = doc.data(), end = endOf(run, exam.settings.minutes, extraOf.get(run.learnerId));
    if (run.waits && !run.submittedMs) continue; // opened again, and not started yet
    if (!run.submittedMs) {
      if (!end || now <= end + EXAM_GRACE_MS) continue;
      const at = await db.runTransaction(async tx => {
        const fresh = await tx.get(root.collection('examRuns').doc(`${scope}_${run.uid}`));
        if (!fresh.exists || fresh.get('submittedMs')) return fresh.exists ? fresh.get('submittedMs') : null;
        closeRun(tx, root, exam, run, end);
        return end;
      });
      if (!at) continue;
      run.submittedMs = at; run.late = runLate(run, at, exam.item.get('due')); closed++;
    }
    // Released once more: also the exams that were opened again after the first time.
    if (again && exam.released && run.held) await db.runTransaction(async tx => {
      const ref = root.collection('examRuns').doc(`${scope}_${run.uid}`), hand = root.collection('answers').doc(`__exam_${exam.item.id}_${run.uid}`);
      const [fresh, marker] = [await tx.get(ref), exam.whole ? await tx.get(hand) : null];
      if (fresh.get('submittedMs') !== run.submittedMs) return;
      tx.update(ref, { held: false }); run.held = false;
      if (marker?.exists) tx.update(hand, { examHeld: FieldValue.delete() });
    });
    const old = have.get(run.uid);
    if (again || !old || old.submittedMs !== run.submittedMs || sharedWith(exam.released, run) !== !!old.released || (!old.released && !old.apart)) todo.push(run);
  }
  if (todo.length) {
    const tasks = await examTasks(root, exam);
    for (let n = 0; n < todo.length; n += 5) await Promise.all(todo.slice(n, n + 5).map(run => markRun(db, root, exam, tasks, run)));
    await placeNotes(db, root, tasks.map(t => t.id));
  }
  return { closed, marked: todo.length };
}

// For the class's teachers: opens one learner's handed-in exam again, however it was handed in. Their answers can be
// changed, and they have `minutes` from when they press Start by the server's clock: until then `waits` holds the minutes and
// the start is 0, so nothing can be written. Start moves it, and everything that counts the time goes on as before. Without a
// time limit there is nothing to start. What teachers gave by hand stays beside the exam. If the results were released, this learner's
// wait until they are released once more. `submittedMs` is the hand-in the teacher saw: two teachers open it once.
const MAX_MINUTES = 600;
export async function reopenExam(db, auth, data, now = Date.now()) {
  const { uid, root, scope, exam } = await teacherOfExam(db, auth, data), { learnerUid, submittedMs, minutes = null } = data;
  if (!exam.settings) throw denied();
  const why = String(data.why ?? '').trim().slice(0, 300), limit = exam.settings.minutes || null;
  if (!validId(learnerUid)) throw new HttpsError('invalid-argument', 'Choose a learner.');
  if (limit && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES)) throw new HttpsError('invalid-argument', 'Choose how many minutes learners have.');
  const by = (await db.doc(`users/${uid}`).get()).get('displayName') ?? '';
  const taskIds = exam.whole ? (await exam.itemRef.collection('tasks').get()).docs.map(t => t.id) : [exam.task.id];
  const at = name => root.collection('answers').doc(`${name}_${learnerUid}`), record = root.collection('examMarks').doc(`${scope}_${learnerUid}`);
  const runRef = root.collection('examRuns').doc(`${scope}_${learnerUid}`);
  const result = await db.runTransaction(async tx => {
    const run = await tx.get(runRef);
    if (!run.exists) throw denied();
    if (!run.get('submittedMs')) return { alreadyOpen: true };
    if (run.get('submittedMs') !== submittedMs) throw new HttpsError('failed-precondition', 'This exam was handed in again since you looked.');
    const old = await tx.get(record), answers = await Promise.all(taskIds.map(id => tx.get(at(id))));
    const given = { ...(old.get('given') ?? {}) };
    for (const [n, answer] of answers.entries()) {
      if (!answer.exists || answer.get('itemId') !== exam.item.id) continue;
      const { marks, corrections } = joinGiven(given[taskIds[n]], answer.data());
      if (Object.keys(marks).length || Object.keys(corrections).length) given[taskIds[n]] = { marks, corrections };
      const gone = Object.fromEntries(['marks', 'corrections', 'score', 'total', 'toMark', 'ungradedIds', 'blank', 'submittedAt', 'late', 'handedIn'].map(k => [k, FieldValue.delete()]));
      tx.update(answer.ref, { ...gone, checked: false, waiting: false });
    }
    const who = { scope, learnerUid, learnerId: run.get('learnerId') ?? '', itemId: exam.item.id };
    if (old.exists) tx.update(record, { given, released: false, apart: true, tasks: FieldValue.delete(), submittedMs: FieldValue.delete() });
    else if (Object.keys(given).length) tx.set(record, { ...who, given });
    const opened = { at: now, handedInMs: submittedMs, minutes: limit ? minutes : null, by: uid, name: by, why };
    // Progress screens read this in place of the hand-in.
    if (exam.whole) tx.set(at(`__exam_${exam.item.id}`), { learnerUid, learnerId: who.learnerId, itemId: exam.item.id, taskId: '__exam__', responses: {}, checked: false, waiting: false, examOpenAgain: now, updatedAt: FieldValue.serverTimestamp() });
    tx.update(runRef, {
      submittedMs: null, submittedAt: FieldValue.delete(), held: exam.released || !!run.get('held'), reopened: [...(run.get('reopened') ?? []), opened],
      firstStartMs: run.get('firstStartMs') ?? run.get('startMs'), ...(limit ? { startMs: 0, waits: minutes } : {}),
    });
    return { opened: true };
  });
  if (result.opened) await placeNotes(db, root, taskIds).catch(error => console.error('Could not put the notes on an exam away', error));
  return result;
}

// Extra time one learner has in one test or exam (extra-time.js), before they start or while they write. It is kept here
// only, never on their run: a teacher who can only look at the class reads the runs.
const extraRef = (root, scope, learnerId) => root.collection('extraTime').doc(`${scope}_${learnerId}`);
async function extraHere(tx, root, scope, learnerId) {
  if (!validId(learnerId)) return null;
  const { percent, minutes } = (await tx.get(extraRef(root, scope, learnerId))).data() ?? {};
  return cleanExtra({ percent, minutes }) ?? null;
}
// Nothing chosen for this test: what their teacher set for every test (support, src/lib/support.ts), as it is when they start.
const extraAlways = async (tx, root, learnerId) => cleanExtra({ percent: (await tx.get(root.collection('support').doc(learnerId))).get('extra') }) ?? null;
export async function setExtraTime(db, auth, data, now = Date.now()) {
  const { uid, root, scope, exam } = await teacherOfExam(db, auth, data), { learnerId } = data, extra = cleanExtra(data.extra);
  if (!exam.settings) throw denied();
  if (!validId(learnerId) || !(await root.collection('learners').doc(learnerId).get()).exists) throw new HttpsError('invalid-argument', 'Choose a learner.');
  if (extra === undefined) throw new HttpsError('invalid-argument', 'Choose how much extra time they get.');
  return db.runTransaction(async tx => {
    const run = (await tx.get(root.collection('examRuns').where('scope', '==', scope).where('learnerId', '==', learnerId))).docs[0];
    if (run?.get('submittedMs')) throw new HttpsError('failed-precondition', 'They have handed in. Open it again to give them more time.');
    if (extra) tx.set(extraRef(root, scope, learnerId), { scope, itemId: exam.item.id, learnerId, ...extra, by: uid, at: now });
    else tx.delete(extraRef(root, scope, learnerId));
    return { extra };
  });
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
  if (!exam.settings) throw denied();
  // A closed exam can't be started. One that has started can still be handed in, so a lock never costs a learner their paper.
  const runRef = root.collection('examRuns').doc(`${scope}_${uid}`);
  // One a teacher opened again for this learner can be started while it is closed for the others.
  if (action === 'start' && !((await runRef.get()).get('waits') ? await classTakes(root) : await lessonTakes(root, exam.item, exam.whole ? null : exam.task, now))) throw denied();
  const result = await db.runTransaction(async tx => {
    const existing = await tx.get(runRef);
    if (action === 'start') {
      if (existing.get('waits') && !existing.get('submittedMs')) {
        const limit = exam.settings.minutes || null, extra = await extraHere(tx, root, scope, existing.get('learnerId'));
        const startMs = limit ? now + (existing.get('waits') - minutesFor(limit, extra)) * 60_000 : now;
        tx.update(runRef, { startMs, waits: FieldValue.delete() });
        const { waits: _, ...run } = existing.data();
        return { ...run, startMs };
      }
      if (existing.exists) return { ...existing.data(), alreadyStarted: true };
      const learnerId = member.get('learnerId'), always = await extraHere(tx, root, scope, learnerId) ? null : await extraAlways(tx, root, learnerId);
      const run = { scope, uid, learnerId, name: member.get('displayName') ?? '', startMs: now, startedAt: FieldValue.serverTimestamp(), submittedMs: null };
      tx.create(runRef, run);
      if (always) tx.set(extraRef(root, scope, learnerId), { scope, itemId: exam.item.id, learnerId, ...always, always: true, at: now });
      return { ...run, startedAt: null };
    }
    if (!existing.exists) throw denied();
    if (existing.get('submittedMs')) return { submittedMs: existing.get('submittedMs'), alreadySubmitted: true };
    if (existing.get('waits')) return { submittedMs: null, now };
    const run = existing.data(), end = endOf(run, exam.settings.minutes, await extraHere(tx, root, scope, run.learnerId));
    if (ifOver && (!end || now < end)) return { submittedMs: null, now };
    closeRun(tx, root, exam, run, now);
    return { submittedMs: now, run: { ...run, submittedMs: now, late: runLate(run, now, exam.item.get('due')) } };
  });
  if (!result.run) return result;
  // The exam is handed in whatever happens here: what isn't marked now is marked when a teacher opens the class.
  try { await markRun(db, root, exam, await examTasks(root, exam), result.run); }
  catch (error) { console.error('Could not mark an exam as it was handed in', error); }
  return { submittedMs: result.submittedMs };
}

export const manageExam = onCall({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 120 }, request => request.data?.action === 'reopen'
  ? reopenExam(getFirestore(), request.auth, request.data) : request.data?.action === 'settle'
  ? settleExam(getFirestore(), request.auth, request.data) : request.data?.action === 'extra'
  ? setExtraTime(getFirestore(), request.auth, request.data)
  : runExamForLearner(getFirestore(), request.auth, request.data));
