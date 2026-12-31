// Chooses a task's Interaction when the teacher hasn't and the task's own words don't say (src/lib/interactionChoice.ts
// looks there first), and checks one the teacher chose. It is sent the title, the instruction, the kinds of element and a
// short piece of the text: no class, no learners, nothing about the teacher. Task text is data, never an instruction.
//
// It is part of making a task, so it never takes from a teacher's week. What it costs is in our ledger and in the month's
// limit for all teachers together. When AI is off for somebody, or has run out, it answers "nothing" and the task keeps
// the way its kind starts with: this never puts an error in front of anyone.
import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { generate } from './provider.js';
import { checkModel, MONTHLY_LIMIT_MICRO_USD } from './budget.js';
import { chargeFeature, usageContext } from './feature-usage.js';
import { JOB_MODEL, TEXT_MODELS } from './models.js';
import { monthBudget, monthCap, monthIsOut } from './month-budget.js';
import { amountFor } from './weekly.js';
import { checkInteraction, interactionInput, interactionInstructions, interactionSchema } from './interaction-core.js';

const NOTHING = { way: null };
/** Kept back while it is asked, more than one call can cost on the job's own model; settled at what it did cost. */
export const HOLD_MICRO_USD = 1000;
export const KEEP_DAYS = 90;
const whole = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);
/** What a call cost, in millionths of a dollar. */
export const costOf = (usage) => { const r = TEXT_MODELS[usage?.model] ?? TEXT_MODELS[JOB_MODEL.task_interaction]; return Math.ceil(whole(usage?.inputTokens) * r.input + whole(usage?.outputTokens) * r.output); };
export const answerId = (uid, input) => createHash('sha256').update(JSON.stringify([uid, input])).digest('hex');

export async function chooseInteraction(req, { db = getFirestore(), generateImpl = generate, now = Date.now() } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const input = interactionInput(req.data ?? {}), uid = req.auth.uid;
  if (!input) return NOTHING;
  const [p, a] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (p.get('role') !== 'teacher' || a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'This is for active teacher accounts.');
  const kept = db.doc('interactionAnswers/' + answerId(uid, input)), before = await kept.get();
  if (before.exists) return { way: before.get('way'), alsoFine: before.get('alsoFine') ?? [], sure: before.get('sure') === true, reason: before.get('reason') };
  let budget, held = false;
  try {
    checkModel(JOB_MODEL.task_interaction);
    // Refuses a teacher who hasn't agreed to AI, before anything is counted or sent.
    const policy = await usageContext(db, req.auth);
    // A plan or an organisation that gives no AI gives none here.
    if (policy.weekly && !policy.isAdmin && amountFor(policy.weekly, a.data(), (await db.doc('aiAllowances/' + uid).get()).get('weeklyMicroUsd')) === 0) return NOTHING;
    budget = monthBudget(db, policy, policy.isAdmin ? 'interactionAdminBudgets' : 'interactionBudgets');
    held = await db.runTransaction(async (tx) => {
      const used = whole((await tx.get(budget)).get('committedMicroUsd')), cap = (await monthCap(tx, db, policy)) ?? MONTHLY_LIMIT_MICRO_USD;
      if (!policy.isAdmin && monthIsOut(cap - used)) return false;
      await chargeFeature(tx, db, policy, 'taskInteraction');
      tx.set(budget, { committedMicroUsd: used + HOLD_MICRO_USD }, { merge: true });
      return true;
    });
  } catch (e) {
    // Off for this teacher, not agreed to, or today's are used: nothing is chosen here, and nobody is told off for it.
    if (e instanceof HttpsError && e.code !== 'internal') return NOTHING;
    console.error('interaction_not_started');
    return NOTHING;
  }
  if (!held) return NOTHING;
  let answer = null, usage = null;
  try {
    const r = await generateImpl({ model: JOB_MODEL.task_interaction, name: 'task_interaction', schema: interactionSchema, instructions: interactionInstructions, input, maxOutputTokens: 400, timeoutMs: 12000 });
    usage = r.usage;
    answer = checkInteraction(r.value, input);
  } catch { /* The task's words are never put in a log. A call that went wrong may have been charged for: the hold stays. */ }
  if (usage) await db.runTransaction(async (tx) => { const used = whole((await tx.get(budget)).get('committedMicroUsd')); tx.set(budget, { committedMicroUsd: Math.max(0, used - HOLD_MICRO_USD + costOf(usage)) }, { merge: true }); }).catch(() => console.error('interaction_settlement_failed'));
  if (!answer) return NOTHING;
  await kept.set({ uid, ...answer, expiresAt: Timestamp.fromMillis(now + KEEP_DAYS * 86_400_000) }).catch(() => {});
  return answer;
}
export const taskInteraction = onCall({ region: 'us-central1', secrets: [], maxInstances: 5, concurrency: 40, timeoutSeconds: 30 }, (req) => chooseInteraction(req));
