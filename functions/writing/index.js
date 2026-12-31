import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { usageContext, chargeFeature } from '../ai/feature-usage.js';
import { generate } from '../ai/provider.js';
import { cleanFeedback } from '../ai/feedback-choice.js';
import { fullGuide } from '../ai/guide-read.js';
import { liveStage, withoutWriting } from '../ai/live.js';
import { lineOf } from '../ai/class-mistakes.js';
import { countWords } from '../ai/task-check.js';
import { TICK, draftFeedback, taskWords } from '../ai/writing-feedback.js';
import { readTask } from '../learning/assessment.js';
import { holdForTeacher } from '../learning/feedback-checks.js';
import { textOf } from '../learning/question-core.js';
import { coversNow, teachesNow } from '../learning/cover-rules.js';

const valid = x => typeof x === 'string' && /^[\w-]{1,120}$/.test(x);
const nodeOf = (content, id) => { let found = null; const visit = n => { if (n?.attrs?.id === id && n.type === 'writing') found = n; n?.content?.forEach(visit); }; visit(content); return found; };
const DEFAULT_CODES = [['T', 'Tense'], ['Gr', 'Grammar'], ['WW', 'Wrong word'], ['Sp', 'Spelling'], ['WO', 'Word order'], ['Prep', 'Preposition'], ['^', 'Missing word'], ['Art', 'Article (a, an, the)'], ['P', 'Punctuation'], ['Agr', 'Agreement (he goes, they go)'], [TICK, 'Good use of language']].map(([code, meaning]) => ({ code, meaning }));

/** A first draft of the feedback on one learner's text. Only a teacher of the class can ask for it, and only they can
 *  read it: nothing goes to the learner until the teacher sends it. */
export async function draftWriting(db, auth, d, { ask = generate, charge = chargeFeature } = {}) {
  if (!auth || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  if (![d?.classId, d?.itemId, d?.taskId, d?.qid, d?.learnerUid].every(valid)) throw new HttpsError('invalid-argument', 'Choose a text to read.');
  const root = db.doc(`classes/${d.classId}`), cls = await root.get(), uid = auth.uid;
  if (!cls.exists || !teachesNow(cls.data(), uid)) throw new HttpsError('permission-denied', 'Only the class’s teachers can do this.');
  for (const who of new Set([uid, cls.get('teacherId')])) { const a = await db.doc(`accounts/${who}`).get(); if (a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'This class can’t use AI feedback right now.'); }
  const taskRef = root.collection('items').doc(d.itemId).collection('tasks').doc(d.taskId);
  const [task, answer] = await Promise.all([taskRef.get(), root.collection('answers').doc(`${d.taskId}_${d.learnerUid}`).get()]);
  if (!task.exists || !answer.exists || answer.get('itemId') !== d.itemId) throw new HttpsError('not-found', 'We couldn’t find this text. It may have been deleted.');
  // While a learner changes it, the teacher has the version that was handed in (learning/versions.js).
  const handedIn = answer.get('checked') ? answer.get('responses') : answer.get('handedIn')?.responses;
  if (!handedIn) throw new HttpsError('failed-precondition', 'This learner hasn’t handed in their text yet.');
  const { content } = await readTask(root, taskRef, task.data()), node = nodeOf(content, d.qid), choice = cleanFeedback(node?.attrs?.getsBack);
  if (!choice) throw new HttpsError('failed-precondition', 'Choose the type of feedback for this task first.');
  const text = textOf(handedIn[d.qid]);
  if (!countWords(text)) throw new HttpsError('failed-precondition', 'There’s nothing written here yet.');
  if (text.length > 12000) throw new HttpsError('failed-precondition', 'This text is too long for a first draft.');
  const learner = answer.get('learnerId') ? await root.collection('learners').doc(answer.get('learnerId')).get() : null;
  const codes = (cls.get('codes')?.length ? cls.get('codes') : DEFAULT_CODES).map(({ code, meaning }) => ({ code, meaning }));
  const teachers = [cls.get('teacherId'), ...Object.keys(cls.get('coTeachers') ?? {}), ...(coversNow(cls.data(), uid) ? [uid] : [])], full = choice.kind === 'mark' ? await fullGuide(db, choice.guide, teachers) : null;
  const policy = await usageContext(db, auth);
  await db.runTransaction(tx => charge(tx, db, policy, 'writingFeedback'));
  liveStage('read'); liveStage('write');
  let draft;
  try {
    draft = await withoutWriting(() => draftFeedback(ask, { choice, full, codes, text, minWords: node.attrs.minWords, level: cls.get('level') ?? '', task: { instructions: String(task.get('instructions') ?? '').slice(0, 1000), prompt: String(node.attrs.prompt ?? '').slice(0, 3000), words: taskWords(content) } }));
  } catch (e) { if (e instanceof HttpsError) throw e; console.error('writing_draft_failed', e?.code ?? ''); throw new HttpsError('unavailable', 'We couldn’t make a first draft. The text is still here. Try again, or write the feedback yourself.'); }
  const meaning = code => codes.find(c => c.code === code)?.meaning ?? code;
  const mistakes = [...draft.marks.filter(m => m.codes[0] !== TICK).map(m => ({ label: meaning(m.codes[0]), quote: m.quote, fix: m.fix, line: lineOf(text, m.quote) })), ...draft.rest.filter(r => r.code).map(r => ({ label: meaning(r.code), quote: r.quote, fix: r.fix, line: lineOf(text, r.quote) }))];
  const id = `write_${d.taskId}_${d.learnerUid}_${d.qid}`;
  const batch = await holdForTeacher(db, d.classId, id, { kind: 'write', taskKey: `write_${d.taskId}_${d.qid}`, link: `/writing-feedback/read/${d.classId}/${d.itemId}/${d.taskId}/${d.qid}`, title: String(task.get('title') ?? '') || 'Writing', uid: d.learnerUid, name: learner?.get('displayName') ?? 'Learner', itemId: d.itemId, taskId: d.taskId, qid: d.qid, draft, mistakes });
  await batch.commit();
  return { id };
}
export const writingFeedback = onCall({ region: 'us-central1', secrets: [], maxInstances: 10, concurrency: 20, timeoutSeconds: 240, memory: '512MiB' }, req => draftWriting(getFirestore(), req.auth, req.data));
