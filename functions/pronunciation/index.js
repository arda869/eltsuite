// Pronunciation (src/pronunciation): suggested feedback for the teacher to check.
// A learner never gets a suggestion: it waits in classes/{c}/sayChecks, which only the class's teachers can read, until
// the teacher sends what they chose. With no speech service, or with suggestions switched off, everything else works.
import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { chargeFeature, usageContext } from '../ai/feature-usage.js';
import { generate } from '../ai/provider.js';
import { readTask } from '../learning/assessment.js';
import { areaByName, cleanPractice } from './areas.js';
import { measureWords, readWav } from './measure.js';
import { judge } from './rules.js';
import { NotSetUp, speechService } from './service.js';
import { filesOf, no, valid } from './tries.js';
import { WORDING_JOB, checkWording, heardAs, wordingInput, wordingInstructions, wordingSchema } from './wording.js';

export const checkId = (taskId, uid, nodeId) => `${taskId}_${uid}_${nodeId}`;

const nodeIn = (content, id) => {
  let found = null;
  const walk = n => { if (!n || found) return; if (n.type === 'pronunciation' && n.attrs?.id === id) { found = n; return; } n.content?.forEach(walk); };
  walk(content);
  return found;
};

/** The words and times the pictures of the sound need, and nothing more. */
const timesOf = a => a.words.filter(w => Number.isFinite(w.start)).map(w => ({ w: w.word, s: w.start, e: w.end }));

/** One recording, listened to and put in words: what the rules chose, and how to say it. */
export async function suggestFor({ audio, practice, feedback, service, word }) {
  const heard = await service.assess({ audio, text: practice.text });
  const { samples, rate } = readWav(audio), analysis = measureWords(heard, samples, rate);
  const areas = (feedback?.areas ?? []).map(a => areaByName(a)?.id).filter(Boolean), kind = feedback?.kind ?? 'general';
  const verdict = judge(analysis, practice, { kind, areas });
  const points = [...(verdict.clear ? [verdict.clear] : []), ...verdict.work];
  let texts = checkWording(null, points, practice.text);
  if (points.length && word) try { texts = checkWording(await word(practice.level, points), points, practice.text); } catch { /* Our own words are there already. */ }
  const textOf = id => texts.find(t => t.id === id)?.text ?? '';
  return {
    clear: verdict.clear ? { ...verdict.clear, text: textOf(verdict.clear.id) } : null,
    work: verdict.work.map(w => ({ ...w, text: textOf(w.id) })),
    alone: verdict.alone, words: verdict.words, heard: heardAs(practice.text, verdict.work), times: timesOf(analysis),
  };
}

async function audioOf(cls, file) {
  if (!valid(file?.id)) throw new HttpsError('not-found', 'This recording has gone.');
  const rec = await cls.collection('files').doc(file.id).get(), parts = Number(rec.get('parts')) || 0;
  if (!rec.exists || parts < 1 || parts > 6) throw new HttpsError('not-found', 'This recording has gone.');
  const all = await Promise.all(Array.from({ length: parts }, (_, k) => cls.collection('files').doc(`${file.id}_p${k}`).get()));
  if (all.some(p => p.get('owner') !== rec.get('owner'))) throw new HttpsError('not-found', 'This recording has gone.');
  return { owner: rec.get('owner'), bytes: new Uint8Array(Buffer.concat(all.map(p => Buffer.from(String(p.get('data') ?? ''), 'base64')))) };
}

/** For a class's teacher: listens to one recording and keeps the suggestion where only teachers can read it. */
export async function suggestForTeacher(db, auth, data, { service = speechService, word, charge = chargeFeature, context = usageContext, now = Date.now } = {}) {
  if (!auth || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  if (data?.action === 'status') {
    const on = (await db.doc('admin/pronunciation').get()).get('on') === true;
    if (!on) return { on: false, ready: false };
    try { await service(); return { on, ready: true }; } catch (e) { if (e instanceof NotSetUp) return { on, ready: false }; throw e; }
  }
  const { classId, taskId, learnerUid, nodeId, fileId } = data ?? {};
  if (![classId, taskId, learnerUid, nodeId, fileId].every(valid)) throw new HttpsError('invalid-argument', 'Choose a recording.');
  const cls = db.doc(`classes/${classId}`), c = await cls.get();
  if (!c.exists || (c.get('teacherId') !== auth.uid && c.get(`coTeachers.${auth.uid}.role`) !== 'co')) throw no('Only the class’s teachers can do this.');
  const [account, admin] = await Promise.all([db.doc(`accounts/${c.get('teacherId')}`).get(), db.doc('admin/pronunciation').get()]);
  if (admin.get('on') !== true) throw new HttpsError('failed-precondition', 'Suggestions aren’t switched on yet. You can listen and write your own feedback.');
  if (account.get('suspended') === true || account.get('over') === true) throw no('This class can’t use AI right now.');
  const answer = await cls.collection('answers').doc(`${taskId}_${learnerUid}`).get();
  const file = answer.exists ? filesOf(answer, nodeId).find(f => f.id === fileId) : null;
  if (!file) throw new HttpsError('not-found', 'This recording has gone.');
  const taskRef = cls.collection('items').doc(String(answer.get('itemId'))).collection('tasks').doc(taskId), task = await taskRef.get();
  if (!task.exists) throw new HttpsError('not-found', 'This task has gone.');
  const node = nodeIn((await readTask(cls, taskRef, task.data())).content, nodeId);
  const practice = cleanPractice(node?.attrs), ref = cls.collection('sayChecks').doc(checkId(taskId, learnerUid, nodeId));
  if (!practice.text) throw new HttpsError('failed-precondition', 'This practice has no sentence to compare with.');

  const audio = await audioOf(cls, file);
  if (audio.owner !== learnerUid) throw no('This recording belongs to someone else.');
  let speech;
  try { speech = await service(); } catch (e) { if (e instanceof NotSetUp) throw new HttpsError('failed-precondition', 'Suggestions aren’t set up yet. You can listen and write your own feedback.'); throw e; }
  const usage = await context(db, auth);
  const before = await db.runTransaction(async tx => {
    const s = await tx.get(ref), t = s.get('tries')?.[fileId];
    if (t?.status === 'ready' || (t?.status === 'pending' && now() - (t.at ?? 0) < 120_000)) return t;
    await charge(tx, db, usage, 'pronunciation');
    tx.set(ref, { taskId, learnerUid, nodeId, itemId: answer.get('itemId'), tries: { [fileId]: { status: 'pending', at: now() } } }, { merge: true });
    return null;
  });
  if (before) return before;
  try {
    const result = await suggestFor({ audio: audio.bytes, practice, feedback: node.attrs?.feedback, service: speech, word });
    const made = JSON.parse(JSON.stringify({ status: 'ready', at: now(), ...result }));
    await ref.set({ tries: { [fileId]: made } }, { merge: true });
    return made;
  } catch (e) {
    await ref.set({ tries: { [fileId]: { status: 'failed', at: now() } } }, { merge: true });
    if (e instanceof HttpsError) throw e;
    console.error('pronunciation_check_failed', e?.name);
    throw new HttpsError('unavailable', 'We couldn’t listen to this one just now. Please listen to it yourself, or try again.');
  }
}

const reword = async (level, points) => (await generate({ apiKey: undefined, model: 'gpt-6.1-sol', schema: wordingSchema, name: WORDING_JOB, instructions: wordingInstructions, input: wordingInput(level, points) })).value;
const options = { region: 'us-central1', secrets: [], maxInstances: 5, concurrency: 4, timeoutSeconds: 120, memory: '512MiB' };
export const pronunciationSuggest = onCall(options, request => suggestForTeacher(getFirestore(), request.auth, request.data, { word: reword }));
