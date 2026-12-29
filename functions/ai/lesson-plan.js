// “Fill in what’s missing with AI” in a lesson's plan: suggestions for its empty places, for the teacher to
// check. The job sees the lesson's tasks and notes, the level and what the plan already says; the app never
// sends the class profile or anything about learners. Nothing is saved here, and the teacher's notes are never
// written to: the app puts each suggestion in an empty place, with one Undo.
import { monthBudget, monthCap } from './month-budget.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { onCall } from '../costs/callable.js';
import { getFirestore } from 'firebase-admin/firestore';
import { generate } from './provider.js';
import { checkModel, reserveBudget, settleBudget } from './budget.js';
import { usageContext, chargeFeature } from './feature-usage.js';
import { JOB_MODEL } from './models.js';
import { lessonPlanView, showJob } from './live-jobs.js';
import { checkLessonPlan, lessonPlanInput, lessonPlanSchema, lessonPlanText } from './lesson-plan-core.js';

export async function draftLessonPlan(req, { db = getFirestore(), generateImpl = generate } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  let input;
  try { input = lessonPlanInput(req.data ?? {}); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
  const uid = req.auth.uid;
  const [p, a] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (p.get('role') !== 'teacher' || a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'Lesson plan suggestions are available to active teacher accounts.');
  const model = JOB_MODEL.lesson_plan_draft;
  checkModel(model);
  const policy = await usageContext(db, req.auth);
  const budget = monthBudget(db, policy, policy.isAdmin ? 'lessonPlanAdminBudgets' : 'lessonPlanBudgets');
  const reservation = await db.runTransaction(async (tx) => {
    const b = await tx.get(budget);
    const r = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, policy.isAdmin, await monthCap(tx, db, policy));
    await chargeFeature(tx, db, policy, 'lessonPlan', { job: 'lessonPlanGaps' });
    tx.set(budget, { committedMicroUsd: r.balance }, { merge: true });
    return r;
  }).catch((e) => {
    if (e instanceof HttpsError) throw e;
    throw new HttpsError('resource-exhausted', 'AI isn’t available right now. You can still write the plan yourself.');
  });
  try {
    const tasks = input.stages.reduce((n, s) => n + s.tasks.length, 0);
    showJob('lesson_plan_draft', lessonPlanView(input), { read: [`I’ve read your ${tasks === 1 ? 'task' : `${tasks} tasks`} and your notes.`, input.level ? `Planning for ${input.level} learners.` : ''] });
    const r = await generateImpl({ apiKey: undefined, model, schema: lessonPlanSchema, name: 'lesson_plan_draft', instructions: lessonPlanText, input, maxOutputTokens: 8000 });
    const result = checkLessonPlan(r.value, input);
    await db.runTransaction(async (tx) => {
      const b = await tx.get(budget);
      tx.set(budget, { committedMicroUsd: settleBudget(b.get('committedMicroUsd'), reservation.reserved, [r.usage]).balance }, { merge: true });
    });
    return result;
  } catch {
    // The reservation stays, so retries can't get round the spending cap.
    throw new HttpsError('unavailable', 'We couldn’t fill in the plan. Try again in a moment. Your plan hasn’t changed.');
  }
}

export const lessonPlanDraft = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, timeoutSeconds: 180 }, (req) => draftLessonPlan(req));
