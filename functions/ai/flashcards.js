// “Ask AI” and “Fill with AI” in Flashcards: drafts for the teacher to check. The job sees only the
// teacher's short request (or the words on the cards they chose), the level and what to suggest. It
// never sees the class, learners, progress or anything else in the set. Nothing it writes is saved
// here: the teacher accepts each suggestion in the app before a card is made or changed.
import { monthBudget, monthCap } from './month-budget.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { onCall } from '../costs/callable.js';
import { getFirestore } from 'firebase-admin/firestore';
import { generate } from './provider.js';
import { checkModel, reserveBudget, settleBudget } from './budget.js';
import { usageContext, chargeFeature } from './feature-usage.js';
import { JOB_MODEL } from './models.js';
import { flashcardsView, showJob } from './live-jobs.js';
import { checkFlashcards, flashcardInput, flashcardSchema, flashcardText } from './flashcard-drafts-core.js';

export async function draftFlashcards(req, { db = getFirestore(), generateImpl = generate } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  let input;
  try { input = flashcardInput(req.data ?? {}); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
  const uid = req.auth.uid;
  const [p, a] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (p.get('role') !== 'teacher' || a.get('suspended') === true || a.get('over') === true) throw new HttpsError('permission-denied', 'Flashcard drafts are available to active teacher accounts.');
  const model = JOB_MODEL.flashcard_drafts;
  checkModel(model);
  const policy = await usageContext(db, req.auth);
  const budget = monthBudget(db, policy, policy.isAdmin ? 'flashcardAdminBudgets' : 'flashcardBudgets');
  const reservation = await db.runTransaction(async (tx) => {
    const b = await tx.get(budget);
    const r = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, policy.isAdmin, await monthCap(tx, db, policy));
    await chargeFeature(tx, db, policy, 'flashcards');
    tx.set(budget, { committedMicroUsd: r.balance }, { merge: true });
    return r;
  }).catch((e) => {
    if (e instanceof HttpsError) throw e;
    throw new HttpsError('resource-exhausted', 'AI isn’t available right now. You can still add the cards yourself.');
  });
  try {
    showJob('flashcard_drafts', flashcardsView, { read: [input.level ? `Writing for ${input.level} learners.` : ''] });
    const r = await generateImpl({
      apiKey: undefined,
      model,
      schema: flashcardSchema,
      name: 'flashcard_drafts',
      instructions: flashcardText,
      input,
      maxOutputTokens: 4000,
    });
    const result = checkFlashcards(r.value, input);
    await db.runTransaction(async (tx) => {
      const b = await tx.get(budget);
      tx.set(budget, { committedMicroUsd: settleBudget(b.get('committedMicroUsd'), reservation.reserved, [r.usage]).balance }, { merge: true });
    });
    return result;
  } catch {
    // The reservation stays, so retries can't get round the spending cap.
    throw new HttpsError('unavailable', 'We couldn’t draft the cards. Try again in a moment. Your set hasn’t changed.');
  }
}

export const flashcardDrafts = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, timeoutSeconds: 120 }, (req) => draftFlashcards(req));
