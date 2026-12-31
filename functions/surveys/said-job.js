// Written answers that aren't in the maker's language are translated here, a little after they come in: by the clock every five
// minutes, and at once when their maker opens the answers. Answering a survey never waits for this. said.js says what may be
// translated and what is shown; core.js keeps it. AI gets the words of up to 40 answers with a number each, and nothing else:
// no name, class or survey.
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { onCall } from '../costs/callable.js';
import { onSchedule } from '../errors/schedule.js';
import { usageContext } from '../ai/feature-usage.js';
import { generate } from '../ai/provider.js';
import { dueAgain, dueNow, keepSaid, mayStart, takeDue, tryAgain } from './core.js';
import { languageName } from './languages.js';
import { checkSaid, saidInput, saidParts, saidSchema, saidText } from './said.js';
import { countedCall } from './translate.js';

const PARTS = 12, HOUR = 60 * 60_000; // calls in one go for one survey
const teacherOf = async uid => { try { const u = await getAuth().getUser(uid); return { uid, token: { email: u.email, email_verified: u.emailVerified } }; } catch { return { uid, token: {} }; } };

/** Translates what waits in one survey. Says how many answers are ready, and what stopped it. */
export async function translateSaid(id, { db = getFirestore(), generateImpl = generate, tries = 0, now = Date.now(), who = teacherOf } = {}) {
  let done = 0;
  for (let round = 0; round < 3; round++) {
    const due = await takeDue(db, id, now);
    if (!due) return { done };
    const parts = saidParts(due.texts, due.clean), auth = await who(due.owner);
    let policy;
    try { policy = await usageContext(db, auth); } catch { await dueAgain(db, id, { why: 'agree', now, later: 6 * HOUR }); return { done, why: 'agree' }; }
    for (const part of parts.slice(0, PARTS)) {
      let got;
      try { got = checkSaid(await countedCall(db, policy, { feature: 'surveyAnswers', job: 'survey_answers', budgets: 'surveyAnswers', generateImpl, more: { schema: saidSchema, instructions: saidText, input: saidInput(part, languageName(due.to)), maxOutputTokens: 12000 } }), part, due.to); }
      catch (e) {
        const why = e instanceof HttpsError && e.code === 'resource-exhausted' ? 'week' : 'failed';
        // Nothing is counted against an answer that was never read: the allowance comes back, and so does the service.
        await dueAgain(db, id, { why, tries, now, ...(why === 'week' ? { later: 6 * HOUR } : {}) });
        return { done, why };
      }
      const missed = part.filter(x => !got[x.key]);
      await keepSaid(db, id, due.to, { ...got, ...Object.fromEntries(missed.map(x => [x.key, { f: (due.tries[x.key] ?? 0) + 1 }])) });
      done += part.length - missed.length;
      if (missed.length) { tries++; }
    }
    await dueAgain(db, id, { why: 'more', now, later: 0 });
  }
  // More than one go can do, or answers that need another try: the clock comes back to them.
  return { done };
}
/** The maker's page asks for it as the answers are opened, or presses “Try again”. */
export async function translateNow(req, { db = getFirestore(), ...more } = {}) {
  if (!req.auth || req.auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own teacher account.');
  const id = req.data?.id;
  if (!(await mayStart(db, req.auth, id))) return { done: 0 };
  if (req.data.again === true) await tryAgain(db, req.auth, id);
  return translateSaid(id, { db, who: async () => req.auth, ...more });
}
export const surveyAnswersNow = onCall({ region: 'us-central1', secrets: [], maxInstances: 4, concurrency: 8, timeoutSeconds: 300, memory: '512MiB' }, req => translateNow(req));
export const translateSurveyAnswers = onSchedule('Translating: survey answers', { schedule: 'every 5 minutes', region: 'us-central1', maxInstances: 1, timeoutSeconds: 540, memory: '512MiB' }, async () => {
  const db = getFirestore(), from = Date.now();
  for (const { id, tries } of await dueNow(db)) {
    if (Date.now() - from > 6 * 60_000) break;
    try { await translateSaid(id, { db, tries }); } catch (e) { console.error('Survey answers weren’t translated', e?.code ?? e?.message); }
  }
});
