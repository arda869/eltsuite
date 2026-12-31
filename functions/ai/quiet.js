// The small AI jobs nobody asks for by pressing a button: choosing a task's Interaction (interaction.js) and suggesting
// what an empty task could be (suggest.js). They work the same way, so it is here once:
//  - They never take from a teacher's week. What they cost is in our ledger and in the month's limit for all teachers.
//  - A teacher who hasn't agreed to AI, has it off, or has used today's gets "nothing", never an error.
//  - The same question is never paid for twice: answers are kept for KEEP_DAYS, each teacher's own.
import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { generate } from './provider.js';
import { checkModel, MONTHLY_LIMIT_MICRO_USD } from './budget.js';
import { chargeFeature, usageContext } from './feature-usage.js';
import { JOB_MODEL, TEXT_MODELS } from './models.js';
import { monthBudget, monthCap, monthIsOut } from './month-budget.js';
import { amountFor } from './weekly.js';

export const KEEP_DAYS = 90;
const whole = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);
/** What a call cost, in millionths of a dollar. */
export const costOf = (usage, job) => { const r = TEXT_MODELS[usage?.model] ?? TEXT_MODELS[JOB_MODEL[job]]; return Math.ceil(whole(usage?.inputTokens) * r.input + whole(usage?.outputTokens) * r.output); };
export const answerId = (uid, input) => createHash('sha256').update(JSON.stringify([uid, input])).digest('hex');

/**
 * ask: { feature, job, read(data) → what is sent or null, schema, instructions, check(value, input) → the answer or null,
 * kept(record) → an answer kept before, nothing, hold: kept back while it is asked, more than one call can cost, maxOutputTokens }
 */
export async function quietAnswer(req, ask, { db = getFirestore(), generateImpl = generate, now = Date.now() } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const input = ask.read(req.data ?? {}), uid = req.auth.uid, model = JOB_MODEL[ask.job];
  if (!input) return ask.nothing;
  const [p, a] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (p.get('role') !== 'teacher' || a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'This is for active teacher accounts.');
  const kept = db.doc('interactionAnswers/' + answerId(uid, input)), before = await kept.get();
  if (before.exists) return ask.kept(before);
  let budget, held = false;
  try {
    checkModel(model);
    // Refuses a teacher who hasn't agreed to AI, before anything is counted or sent.
    const policy = await usageContext(db, req.auth);
    // A plan or an organisation that gives no AI gives none here.
    if (policy.weekly && !policy.isAdmin && amountFor(policy.weekly, a.data(), (await db.doc('aiAllowances/' + uid).get()).get('weeklyMicroUsd')) === 0) return ask.nothing;
    budget = monthBudget(db, policy, policy.isAdmin ? 'interactionAdminBudgets' : 'interactionBudgets');
    held = await db.runTransaction(async (tx) => {
      const used = whole((await tx.get(budget)).get('committedMicroUsd')), cap = (await monthCap(tx, db, policy)) ?? MONTHLY_LIMIT_MICRO_USD;
      if (!policy.isAdmin && monthIsOut(cap - used)) return false;
      await chargeFeature(tx, db, policy, ask.feature);
      tx.set(budget, { committedMicroUsd: used + ask.hold }, { merge: true });
      return true;
    });
  } catch (e) {
    // Off for this teacher, not agreed to, or today's are used: nobody is told off for it.
    if (!(e instanceof HttpsError) || e.code === 'internal') console.error('quiet_ai_not_started', ask.job);
    return ask.nothing;
  }
  if (!held) return ask.nothing;
  let answer = null, usage = null;
  try {
    const r = await generateImpl({ model, name: ask.job, schema: ask.schema, instructions: ask.instructions, input, maxOutputTokens: ask.maxOutputTokens, timeoutMs: 12000 });
    usage = r.usage;
    answer = ask.check(r.value, input);
  } catch { /* The task's words are never put in a log. A call that went wrong may have been charged for: the hold stays. */ }
  if (usage) await db.runTransaction(async (tx) => { const used = whole((await tx.get(budget)).get('committedMicroUsd')); tx.set(budget, { committedMicroUsd: Math.max(0, used - ask.hold + costOf(usage, ask.job)) }, { merge: true }); }).catch(() => console.error('quiet_ai_settlement_failed', ask.job));
  if (!answer) return ask.nothing;
  await kept.set({ uid, ...answer, expiresAt: Timestamp.fromMillis(now + KEEP_DAYS * 86_400_000) }).catch(() => {});
  return answer;
}
