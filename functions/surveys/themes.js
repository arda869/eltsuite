// “Find themes with AI” in a survey's answers. It reads one question's written answers in one round, and keeps a suggestion
// for the teacher to check (surveys/{id}/themes). core.js decides whether it may, and which answers can be read.
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { onCall } from '../costs/callable.js';
import { checkModel, reserveBudget, settleBudget } from '../ai/budget.js';
import { chargeFeature, usageContext } from '../ai/feature-usage.js';
import { showJob, surveyThemesView } from '../ai/live-jobs.js';
import { JOB_MODEL } from '../ai/models.js';
import { monthBudget, monthCap } from '../ai/month-budget.js';
import { generate } from '../ai/provider.js';
import { forThemes, keepSuggestion } from './core.js';
import { checkThemes, themesInput, themesSchema, themesText } from './themes-core.js';

export async function findThemes(req, { db = getFirestore(), generateImpl = generate } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const got = await forThemes({ db, caller: req.auth, data: req.data }), { input, keys } = themesInput(got.question, got.texts, got.names), model = JOB_MODEL.survey_themes;
  checkModel(model);
  const policy = await usageContext(db, req.auth), budget = monthBudget(db, policy, policy.isAdmin ? 'surveyThemesAdminBudgets' : 'surveyThemesBudgets');
  const reservation = await db.runTransaction(async tx => {
    const b = await tx.get(budget), r = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, policy.isAdmin, await monthCap(tx, db, policy));
    await chargeFeature(tx, db, policy, 'surveyThemes');
    tx.set(budget, { committedMicroUsd: r.balance }, { merge: true });
    return r;
  }).catch(e => { if (e instanceof HttpsError) throw e; throw new HttpsError('resource-exhausted', 'AI isn’t available right now. You can still sort the answers yourself.'); });
  try {
    showJob('survey_themes', surveyThemesView, { read: [`Reading ${keys.length} answers, without names.`] });
    const r = await generateImpl({ apiKey: undefined, model, schema: themesSchema, name: 'survey_themes', instructions: themesText, input, maxOutputTokens: 6000 });
    const found = checkThemes(r.value, { keys, names: got.names, count: k => got.known.get(k) ?? 0, least: got.least });
    await db.runTransaction(async tx => {
      const b = await tx.get(budget);
      tx.set(budget, { committedMicroUsd: settleBudget(b.get('committedMicroUsd'), reservation.reserved, [r.usage]).balance }, { merge: true });
    });
    if (found.themes.length) await keepSuggestion(db, got, { ...found, keys });
    return { found: found.themes.length };
  } catch {
    // The reservation stays, so retries can't get round the spending cap.
    throw new HttpsError('unavailable', 'We couldn’t find themes just now. Try again in a moment. Your answers haven’t changed.');
  }
}
export const surveyThemes = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, timeoutSeconds: 180, memory: '512MiB' }, req => findThemes(req));
