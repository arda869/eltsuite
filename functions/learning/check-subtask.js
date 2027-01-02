import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { isAnswered, keyForWork, keyWithSame, questionIds, scoreQuestion, standing, toMarkIds } from './question-core.js';
import { classTakes, formsFor, handInFields, topicLetsIn } from './assessment.js';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { readSharedPicks } from './shared-picks.js';

const subTasksOf = (content) => {
  const found = [];
  const walk = (node) => {
    if (node?.type === 'subTask') found.push(node);
    node?.content?.forEach(walk);
  };
  walk(content);
  return found;
};

export async function checkSubTaskForLearner(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth?.token?.proxyBy) throw new HttpsError('permission-denied', 'You don’t have access to this task.');
  const { classId, itemId, taskId, partId, action } = data ?? {};
  if (![classId, itemId, taskId].every((x) => typeof x === 'string' && x.length > 0 && x.length < 150) || !['check', 'read'].includes(action))
    throw new HttpsError('invalid-argument', 'Choose a task and a part.');
  const root = db.doc(`classes/${classId}`);
  const itemRef = root.collection('items').doc(itemId);
  const taskRef = itemRef.collection('tasks').doc(taskId);
  const answerRef = root.collection('answers').doc(`${taskId}_${uid}`);
  const [member, item, task] = await Promise.all([
    root.collection('members').doc(uid).get(), itemRef.get(), taskRef.get(),
  ]);
  if (!member.exists || !item.exists || !task.exists)
    throw new HttpsError('permission-denied', 'You don’t have access to this task.');
  const t = task.data(), i = item.data();
  if (i.hidden || i.locked || t.locked || t.hidden || t.givenPdf || t.kind === 'section' || i.type === 'exam' || t.exam || (t.restricted && !(t.allowed ?? []).includes(member.get('learnerId'))))
    throw new HttpsError('permission-denied', 'We can’t check this task now.');
  if (!await topicLetsIn(root, item, now)) throw new HttpsError('permission-denied', 'We can’t check this task now.');
  if (action === 'check' && !await classTakes(root)) throw new HttpsError('permission-denied', 'We can’t check this task now.');
  const content = t.restricted
    ? (await taskRef.collection('private').doc('body').get()).get('content')
    : t.content;
  const parts = subTasksOf(content).map((node, index) => ({ id: String(node.attrs?.id || `st${index}`), node }));
  const pickResponses = await readSharedPicks(root, taskRef, t, content);
  const keySnap = await taskRef.collection('private').doc('key').get();
  const keyNow = keyWithSame(content, keySnap.data() ?? {});
  const agreed = await agreedPairResponses(root, taskId, uid, keyNow);
  const forms = await formsFor(root, content);
  // The answer, checked part list, and frozen responses must come from one transaction. Two
  // simultaneous part checks then retry against the latest state instead of losing one another.
  return db.runTransaction(async tx => {
    const answer = await tx.get(answerRef);
    if (!answer.exists || answer.get('learnerUid') !== uid || answer.get('itemId') !== itemId || answer.get('learnerId') !== member.get('learnerId'))
      throw new HttpsError('permission-denied', 'You don’t have access to this task.');
    if (action === 'check' && answer.get('checked') === true)
      throw new HttpsError('failed-precondition', 'You’ve already checked this task.');
    const fullKey = keyForWork(keyNow, answer.data());
    const responses = answer.get('responses') ?? {};
    const questionResponses = { ...responses, ...pickResponses };
    const partQuestions = parts.map(({ id, node }) => ({ id, questions: questionIds(node, questionResponses) }));
    const allQuestions = questionIds(content, questionResponses);
    const covered = new Set(partQuestions.flatMap((part) => part.questions.map((q) => q.id)));
    if (!parts.length || !allQuestions.length || allQuestions.some((q) => !covered.has(q.id))) throw new HttpsError('failed-precondition', 'This task checks all your answers together.');
    const stored = Array.isArray(answer.get('checkedParts')) ? answer.get('checkedParts') : [];
    const target = partQuestions.find((part) => part.id === partId);
    if (action === 'check' && (!target || !target.questions.length || !target.questions.some((q) => isAnswered(standing(content, responses)[q.id]))))
      throw new HttpsError('failed-precondition', 'Answer at least one question in this part first.');
    const checkedParts = action === 'check' && !stored.includes(partId) ? [...stored, partId] : stored;
    const checkedResponses = { ...(answer.get('checkedResponses') ?? {}) };
    if (action === 'check' && !stored.includes(partId)) {
      for (const q of target.questions) checkedResponses[q.id] = responses[q.id] ?? null;
    }
    const visibleIds = new Set(partQuestions.filter((part) => checkedParts.includes(part.id)).flatMap((part) => part.questions.map((q) => q.id)));
    const key = Object.fromEntries([...visibleIds].filter((id) => fullKey[id]).map((id) => [id, fullKey[id]]));
    // A discussion-only part has no answers to check and must not prevent a finished task.
    const complete = partQuestions.filter((part) => part.questions.length).every((part) => checkedParts.includes(part.id));
    if (action === 'check') {
      const update = { checkedParts, checkedResponses, ungradedIds: Object.keys(fullKey).filter(id => fullKey[id]?.ungraded), updatedAt: FieldValue.serverTimestamp() };
      if (complete) {
        const totals = allQuestions.reduce((sum, q) => {
          const s = scoreQuestion(fullKey[q.id], Object.hasOwn(agreed, q.id) ? agreed[q.id] : Object.hasOwn(checkedResponses, q.id) ? checkedResponses[q.id] : responses[q.id]);
          return { score: sum.score + s.got, total: sum.total + s.max };
        }, { score: 0, total: 0 });
        const toMark = [...toMarkIds(allQuestions, fullKey, responses), ...forms];
        Object.assign(update, handInFields(answer.data(), { ...totals, toMark, bothForms: true }, now, i.due, allQuestions, responses, i.type === 'practice', forms));
      }
      tx.update(answerRef, update);
    }
    return { checkedParts, key, complete };
  });
}

export const checkSubTask = onCall({ region: 'us-central1', maxInstances: 10 }, request =>
  checkSubTaskForLearner(getFirestore(), request.auth, request.data));
