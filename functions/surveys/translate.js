// “Translate with AI” for a survey (translation.js): a draft of its lines in another language, for the teacher to check beside
// the original. AI gets the survey's own words and nothing about anybody. Nothing is saved here: the lines go back to the
// page, which keeps them as a draft, and a language can't be sent until its maker says that it is checked.
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { onCall, withCosts } from '../costs/callable.js';
import { costContext } from '../costs/context.js';
import { checkModel, reserveBudget, settleBudget } from '../ai/budget.js';
import { chargeFeature, usageContext } from '../ai/feature-usage.js';
import { showJob, surveyLinesView } from '../ai/live-jobs.js';
import { JOB_MODEL } from '../ai/models.js';
import { monthBudget, monthCap } from '../ai/month-budget.js';
import { generate } from '../ai/provider.js';
import { isLanguage, languageName } from './languages.js';
import { cleanSurvey } from './model.js';
import { checkDraft, draftInput, draftParts, draftSchema, draftText } from './translation.js';

/** One call that is counted and paid for like every AI job, by itself: a long survey or many answers are several. Used for a
 *  draft and for written answers (said-job.js). */
export const countedCall = (db, policy, what) => withCosts({ uid: policy.uid, db }, () => { if (policy.weekly?.on) costContext.getStore().weekly = true; return oneCall(db, policy, what); });
async function oneCall(db, policy, { feature, job, budgets, generateImpl, more }) {
  const budget = monthBudget(db, policy, policy.isAdmin ? `${budgets}AdminBudgets` : `${budgets}Budgets`), model = JOB_MODEL[job];
  checkModel(model);
  const held = await db.runTransaction(async tx => {
    const b = await tx.get(budget), r = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, policy.isAdmin, await monthCap(tx, db, policy));
    await chargeFeature(tx, db, policy, feature);
    tx.set(budget, { committedMicroUsd: r.balance }, { merge: true });
    return r;
  }).catch(e => { if (e instanceof HttpsError) throw e; throw new HttpsError('resource-exhausted', 'AI isn’t available right now. Try again later. Your work is safe.'); });
  // If it fails, the reservation stays, so retries can't get round the spending cap.
  const r = await generateImpl({ apiKey: undefined, model, name: job, ...more });
  await db.runTransaction(async tx => { const b = await tx.get(budget); tx.set(budget, { committedMicroUsd: settleBudget(b.get('committedMicroUsd'), held.reserved, [r.usage]).balance }, { merge: true }); });
  return r.value;
}

export async function draftLanguage(req, { db = getFirestore(), generateImpl = generate } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const { id, code, only } = req.data ?? {}, uid = req.auth.uid;
  if (typeof id !== 'string' || !/^[\w-]{1,150}$/.test(id) || !isLanguage(code) || (only !== undefined && !(Array.isArray(only) && only.length <= 4000 && only.every(k => typeof k === 'string')))) throw new HttpsError('invalid-argument', 'Choose a language.');
  const file = await db.doc(`sharedDocs/${id}`).get();
  if (!file.exists || file.get('kind') !== 'survey' || Number(file.get('deletedAt')) > 0 || (file.get('owner') !== uid && file.get('members')?.[uid]?.role !== 'edit')) throw new HttpsError('permission-denied', 'You can’t change this survey.');
  const survey = cleanSurvey(file.get('survey')), parts = draftParts(survey, file.get('title') ?? '', code, only), policy = await usageContext(db, req.auth), lines = {};
  if (!parts.length) return { lines, left: 0 };
  showJob('survey_translate', surveyLinesView, { read: [`Reading ${parts.flat().length} lines.`, `Translating them into ${languageName(code)}.`] });
  let left = 0;
  for (const part of parts) {
    let got = {};
    try { got = checkDraft(await countedCall(db, policy, { feature: 'surveyLanguages', job: 'survey_translate', budgets: 'surveyLanguages', generateImpl, more: { schema: draftSchema, instructions: draftText, input: draftInput(survey, code, part), maxOutputTokens: 12000 } }), part); }
    catch (e) {
      // What is ready is kept: the allowance can run out half way.
      if (!Object.keys(lines).length) { if (e instanceof HttpsError) throw e; throw new HttpsError('unavailable', 'We couldn’t translate the survey just now. Try again in a moment. Your survey hasn’t changed.'); }
      left += part.length; continue;
    }
    for (const l of part) if (got[l.key]) lines[l.key] = [l.mark, got[l.key]]; else left++;
  }
  return { lines, left };
}
export const surveyTranslate = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, timeoutSeconds: 300, memory: '512MiB' }, req => draftLanguage(req));
