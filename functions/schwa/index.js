// Schwa, when no written answer matched a question on the teacher's device. A model chooses one of our answers, or
// writes a short one from the facts we send with the question (reply.js); it knows nothing else, and what it returns is
// checked. Free for teachers, and outside their weekly AI. How many a teacher has each day is `schwa` in
// functions/ai/features.js, and each month has a cap.
import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { markCostFailure } from '../costs/context.js';
import { checkModel, reserveBudget, settleBudget } from '../ai/budget.js';
import { chargeFeature, usageContext } from '../ai/feature-usage.js';
import { showJob } from '../ai/live-jobs.js';
import { JOB_MODEL } from '../ai/models.js';
import { generate } from '../ai/provider.js';
import { readWeeklySettings } from '../ai/weekly.js';
import { ANSWERS } from './answers.js';
import { KNOWN } from './known.js';
import { checkReply, factsFor, lastOf, schwaInput, schwaSchema, schwaText } from './reply.js';

export const KEEP_DAYS = 90;

const clean = (q) => q.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
export function questionOf(d) {
  const q = typeof d?.question === 'string' ? clean(d.question) : '';
  if (!q) throw new HttpsError('invalid-argument', 'Write a question first.');
  return q;
}

const OURS = new Set([...ANSWERS, ...KNOWN].flatMap((a) => `${a.q} ${a.keys} ${a.a}`.toLowerCase().split(/[^\p{L}]+/u)).concat('i', 'elt', 'suite', 'english', 'pdf', 'ielts', 'ipad', 'mac', 'chrome', 'safari', 'windows', 'android'));
/** A question as it is kept: short, with no addresses, links or numbers, and no capital word that isn't one of ours. */
export function keptQuestion(question) {
  const words = question.replace(/\S*@\S*/g, '…').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '…').replace(/\S*\d\S*/g, '…').split(' ');
  return words.map((w) => { const bare = w.replace(/[^\p{L}]/gu, ''); return /^\p{Lu}/u.test(bare) && !OURS.has(bare.toLowerCase()) && !COMMON.has(bare.toLowerCase()) ? '…' : w; }).join(' ').replace(/…(?:[\s…]*…)+/g, '…').slice(0, 140).trim();
}
// Words a question starts with.
const COMMON = new Set('how what where when why who which can could do does did is are am will would should may the a an my we you it there if in on to and please help tell show has have'.split(' '));
const idOf = (q) => createHash('sha256').update(q.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim()).digest('hex').slice(0, 32);

/** Keeps a question we had no answer for: the words and how many times, never who asked. */
export async function keepQuestion(db, question, now = Date.now()) {
  const q = keptQuestion(question);
  if ((q.match(/\p{L}{2,}/gu) ?? []).length < 2) return;
  const ref = db.doc(`schwaQuestions/${idOf(q)}`);
  await db.runTransaction(async (tx) => {
    const was = await tx.get(ref);
    if (was.exists) tx.update(ref, { count: FieldValue.increment(1), last: now });
    else tx.set(ref, { question: q, count: 1, first: now, last: now, expiresAt: Timestamp.fromMillis(now + KEEP_DAYS * 86_400_000) });
  });
}

/** Is Schwa on for this teacher? The same order as the app's other switches (src/lib/admin.ts). */
async function isOn(db, account) {
  const org = account.get('org'), [all, theirs] = await Promise.all([db.doc('admin/features').get(), org ? db.doc(`orgs/${org}`).get() : null]);
  const own = account.get('features')?.schwa;
  if (own !== undefined) return own;
  if (theirs?.get('allow')?.apps?.schwa === false || theirs?.get('policy')?.apps?.schwa === false) return false;
  return theirs?.get('allow')?.apps?.schwa === true || all.get('apps')?.schwa !== false;
}

export async function answerSchwa(req, { db = getFirestore(), generateImpl = generate, keep = keepQuestion } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const question = questionOf(req.data), last = lastOf(req.data, clean), uid = req.auth.uid;
  const [p, a] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (p.get('role') !== 'teacher' || a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'Schwa answers questions for active teacher accounts.');
  const policy = await usageContext(db, req.auth);
  if (!policy.isAdmin && !(await isOn(db, a))) throw new HttpsError('permission-denied', 'Schwa is switched off.');
  const model = JOB_MODEL.schwa_answer, budget = db.doc(`schwaBudgets/${policy.day.slice(0, 7)}`);
  let reservation;
  try {
    checkModel(model);
    reservation = await db.runTransaction(async (tx) => {
      const b = await tx.get(budget), r = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, policy.isAdmin);
      await chargeFeature(tx, db, policy, 'schwa');
      tx.set(budget, { committedMicroUsd: r.balance }, { merge: true });
      return r;
    });
  } catch (e) {
    // The written answers still work without this, so it is never an error on the teacher's screen.
    return { kind: e instanceof HttpsError && e.code === 'resource-exhausted' && !e.details?.monthly ? 'limit' : 'none' };
  }
  try {
    showJob('schwa_answer', null);
    const week = await readWeeklySettings(db).then((w) => w.on, () => false), sent = factsFor(question, last, { week });
    const r = await generateImpl({ apiKey: undefined, model, schema: schwaSchema, name: 'schwa_answer', instructions: schwaText, input: schwaInput(question, last, sent), maxOutputTokens: 600 });
    const found = checkReply(r.value, sent);
    await db.runTransaction(async (tx) => { const b = await tx.get(budget); tx.set(budget, { committedMicroUsd: settleBudget(b.get('committedMicroUsd'), reservation.reserved, [r.usage]).balance }, { merge: true }); });
    if (found.kind === 'unsure') await keep(db, question).catch(() => {});
    return found;
  } catch {
    markCostFailure();
    // The reservation stays, so trying again counts towards the month's cap.
    return { kind: 'none' };
  }
}

export const askSchwa = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, timeoutSeconds: 30 }, (req) => answerSchwa(req));
