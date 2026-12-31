// Suggested feedback on a learner's recording, for their teacher to check. Learners never get a suggestion: it waits in
// classes/{c}/sayChecks, which only the class's teachers can read (firestore.rules), and nothing here writes to a learner's
// answer. There is no setting for this. What a learner reads is what their teacher sends. The speech service, the wording and
// the credits come from index.js.
import { HttpsError } from 'firebase-functions/v2/https';
import { readTask } from '../learning/assessment.js';
import { holdForTeacher } from '../learning/feedback-checks.js';
import { areaByName, cleanPractice, kindOf, wordsOf } from './areas.js';
import { measureWords, quality, readWav } from './measure.js';
import { cleanWritten, soundsOf } from './ipa.js';
import { judge, smoothOf } from './rules.js';
import { NotSetUp } from './not-set-up.js';
import { filesOf, no, valid } from './tries.js';
import { checkWording, heardAs } from './wording.js';
import { teachesNow } from '../learning/cover-rules.js';

export const checkId = (taskId, uid, nodeId) => `${taskId}_${uid}_${nodeId}`;
/** Everyone's suggestions for one practice wait together, as writing and conversations do (functions/learning/feedback-checks.js).
 *  That holds what the teacher changed and whether it was sent. The words and the sounds stay in sayChecks. */
export const holdId = (taskId, uid, nodeId) => `say_${checkId(taskId, uid, nodeId)}`;

const nodeIn = (content, id) => {
  let found = null;
  const walk = n => { if (!n || found) return; if (n.type === 'pronunciation' && n.attrs?.id === id) { found = n; return; } n.content?.forEach(walk); };
  walk(content);
  return found;
};

/** The words and times the pictures of the sound need, and nothing more. */
const timesOf = a => a.words.filter(w => Number.isFinite(w.start)).map(w => ({ w: w.word, s: w.start, e: w.end }));

/** A recording nobody could hear well gets no comments at all. */
export function poorOf(audio, text) { const { samples, rate } = readWav(audio), q = quality(samples, rate, wordsOf(text).length); return q.ok ? '' : q.problem; }
const nothing = poor => ({ poor, clear: null, work: [], alone: [], words: [], heard: '', times: [] });

/** One recording, listened to and put in words: what the rules chose, and how to say it. */
export async function suggestFor({ audio, practice, feedback, service, word }) {
  const poor = poorOf(audio, practice.text);
  if (poor) return nothing(poor);
  const heard = await service.assess({ audio, text: practice.text });
  const { samples, rate } = readWav(audio), analysis = measureWords(heard, samples, rate);
  const areas = (feedback?.areas ?? []).map(a => areaByName(a)?.id).filter(Boolean), kind = kindOf(feedback);
  const verdict = judge(analysis, practice, { kind, areas });
  const points = [...(verdict.clear ? [verdict.clear] : []), ...verdict.work];
  let texts = checkWording(null, points, practice.text);
  if (points.length && word) try { texts = checkWording(await word(practice.level, points), points, practice.text); } catch { /* Our own words are there already. */ }
  const textOf = id => texts.find(t => t.id === id)?.text ?? '';
  return {
    clear: verdict.clear ? { ...verdict.clear, text: textOf(verdict.clear.id) } : null,
    work: verdict.work.map(w => ({ ...w, text: textOf(w.id) })),
    alone: verdict.alone, words: verdict.words, heard: heardAs(practice.text, verdict.work), times: timesOf(analysis),
    sounds: soundsOf(analysis, { smooth: smoothOf(analysis.words), parts: Object.fromEntries(verdict.work.filter(w => w.kind === 'other-part').map(w => [w.words[0], w.heardPart])) }),
  };
}

async function audioOf(cls, file) {
  if (!valid(file?.id)) throw new HttpsError('not-found', 'We couldn’t find this recording. It may have been deleted.');
  const rec = await cls.collection('files').doc(file.id).get(), parts = Number(rec.get('parts')) || 0;
  if (!rec.exists || parts < 1 || parts > 6) throw new HttpsError('not-found', 'We couldn’t find this recording. It may have been deleted.');
  const all = await Promise.all(Array.from({ length: parts }, (_, k) => cls.collection('files').doc(`${file.id}_p${k}`).get()));
  if (all.some(p => p.get('owner') !== rec.get('owner'))) throw new HttpsError('not-found', 'We couldn’t find this recording. It may have been deleted.');
  return { owner: rec.get('owner'), bytes: new Uint8Array(Buffer.concat(all.map(p => Buffer.from(String(p.get('data') ?? ''), 'base64')))) };
}

/** For a class's teacher: listens to one recording and keeps the suggestion where only teachers can read it. */
export async function suggestForTeacher(db, auth, data, { service, word, charge, context, now = Date.now }) {
  if (!auth || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  if (data?.action === 'status') {
    const on = (await db.doc('admin/pronunciation').get()).get('on') === true;
    if (!on) return { on: false, ready: false };
    try { await service(); return { on, ready: true }; } catch (e) { if (e instanceof NotSetUp) return { on, ready: false }; throw e; }
  }
  const { classId, taskId, learnerUid, nodeId, fileId } = data ?? {};
  if (![classId, taskId, learnerUid, nodeId, fileId].every(valid)) throw new HttpsError('invalid-argument', 'Choose a recording.');
  const cls = db.doc(`classes/${classId}`), c = await cls.get();
  if (!c.exists || !teachesNow(c.data(), auth.uid)) throw no('Only the class’s teachers can do this.');
  // How it sounded, as the teacher wrote it. It is kept with the suggestions, where no learner can read it, and needs no AI.
  if (data.action === 'heard') {
    const answer = await cls.collection('answers').doc(`${taskId}_${learnerUid}`).get();
    if (!answer.exists || !filesOf(answer, nodeId).some(f => f.id === fileId)) throw new HttpsError('not-found', 'We couldn’t find this recording. It may have been deleted.');
    const written = cleanWritten(data.written);
    await cls.collection('sayChecks').doc(checkId(taskId, learnerUid, nodeId)).set({ taskId, learnerUid, nodeId, itemId: answer.get('itemId'), written: { [fileId]: written } }, { merge: true });
    return { written };
  }
  const [account, admin] = await Promise.all([db.doc(`accounts/${c.get('teacherId')}`).get(), db.doc('admin/pronunciation').get()]);
  if (admin.get('on') !== true) throw new HttpsError('failed-precondition', 'Suggestions aren’t switched on yet. You can listen and write your own feedback.');
  if (account.get('suspended') === true || account.get('over') === true) throw no('This class can’t use AI right now.');
  const answer = await cls.collection('answers').doc(`${taskId}_${learnerUid}`).get();
  const file = answer.exists ? filesOf(answer, nodeId).find(f => f.id === fileId) : null;
  if (!file) throw new HttpsError('not-found', 'We couldn’t find this recording. It may have been deleted.');
  const taskRef = cls.collection('items').doc(String(answer.get('itemId'))).collection('tasks').doc(taskId), task = await taskRef.get();
  if (!task.exists) throw new HttpsError('not-found', 'We couldn’t find this task. It may have been deleted.');
  const node = nodeIn((await readTask(cls, taskRef, task.data())).content, nodeId);
  const practice = cleanPractice(node?.attrs), ref = cls.collection('sayChecks').doc(checkId(taskId, learnerUid, nodeId));
  if (!practice.text) throw new HttpsError('failed-precondition', 'This practice has no sentence, so we can’t compare the recording.');

  const audio = await audioOf(cls, file);
  if (audio.owner !== learnerUid) throw no('This recording belongs to someone else.');
  // Too quiet, too noisy or cut off: we say so, and it costs nothing.
  const poor = poorOf(audio.bytes, practice.text), itemId = answer.get('itemId');
  if (poor) { const made = { status: 'ready', at: now(), ...nothing(poor) }; await ref.set({ taskId, learnerUid, nodeId, itemId, tries: { [fileId]: made } }, { merge: true }); return made; }
  let speech;
  try { speech = await service(); } catch (e) { if (e instanceof NotSetUp) throw new HttpsError('failed-precondition', 'Suggestions aren’t set up yet. You can listen and write your own feedback.'); throw e; }
  const usage = await context(db, auth);
  const before = await db.runTransaction(async tx => {
    const s = await tx.get(ref), t = s.get('tries')?.[fileId];
    if (t?.status === 'ready' || (t?.status === 'pending' && now() - (t.at ?? 0) < 120_000)) return t;
    await charge(tx, db, usage, 'pronunciation');
    tx.set(ref, { taskId, learnerUid, nodeId, itemId, tries: { [fileId]: { status: 'pending', at: now() } } }, { merge: true });
    return null;
  });
  if (before) return before;
  try {
    const result = await suggestFor({ audio: audio.bytes, practice, feedback: node.attrs?.feedback, service: speech, word });
    const made = JSON.parse(JSON.stringify({ status: 'ready', at: now(), ...result }));
    const name = (await cls.collection('members').doc(learnerUid).get()).get('displayName') ?? 'Learner';
    const batch = await holdForTeacher(db, classId, holdId(taskId, learnerUid, nodeId), { kind: 'say', taskKey: `say_${taskId}_${nodeId}`, link: `/pronunciation/check/${classId}/${itemId}/${taskId}/${nodeId}`, title: task.get('title') ?? 'Pronunciation', uid: learnerUid, name, itemId, draft: { file: fileId } }, now());
    batch.set(ref, { tries: { [fileId]: made } }, { merge: true }); await batch.commit();
    return made;
  } catch (e) {
    await ref.set({ tries: { [fileId]: { status: 'failed', at: now() } } }, { merge: true });
    if (e instanceof HttpsError) throw e;
    console.error('pronunciation_check_failed', e?.name);
    throw new HttpsError('unavailable', 'We couldn’t check this recording. Listen to it yourself, or try again.');
  }
}
