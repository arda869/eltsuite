// The monthly budgets of AI. Off, each job below has its own, as it always had, and the rest have none. While the week
// of AI is on there is one, the limit a super admin sees and sets (weekly.js), and everything that takes from a
// teacher's week is in it, once: the jobs in RESERVED_JOBS keep money back there themselves, call by call, and every
// other job is held there in the same write that holds it against the week, then settled at what its calls cost.
// Schwa isn't in the week, so it keeps its own (schwa/index.js). A task's Interaction and the suggestions for an empty task aren't in the week either, but
// they count themselves here, at what they cost (quiet.js). Super admins' use is counted apart, without a limit.
import { RESERVATION_PER_CALL } from './budget.js';
export const SHARED_BUDGET = 'aiBudgets';
export const JOINED_BUDGETS = ['lessonPlanBudgets', 'flashcardBudgets', 'gameBudgets', 'definitionBudgets', 'paperInstructionBudgets', 'linguisticsBudgets', 'interactionBudgets', 'monthBeforeBudgets'];
// What teachers' songs, voices, videos and speaking cost this month before the week came on. Added up once, at the switch.
const BEFORE = 'monthBeforeBudgets';
/** The jobs (weekly-estimates.js) that keep back their own money, with reserveBudget. Never held a second time. */
export const RESERVED_JOBS = new Set(['lessonOutline', 'lessonPlan', 'lessonPlanGaps', 'lessonTasks', 'taskMake', 'taskEdit', 'taskAnswers', 'taskIdeas', 'adapt', 'quiz', 'importTask', 'importLesson', 'importPicture', 'definitions', 'paperInstructions', 'flashcards', 'surveyThemes', 'surveyLanguages', 'surveyAnswers', 'linguistics', 'coach']);
const joined = policy => !policy.isAdmin && policy.monthCapMicroUsd !== undefined;
const committed = snap => { const n = snap.get('committedMicroUsd') ?? 0; if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid budget record.'); return n; };
/** Where a job is counted: `own` until the week is on. A job stays with the budget it started in until it is settled. */
export const monthBudget = (db, policy, own) => db.doc(`${joined(policy) ? SHARED_BUDGET : own}/${policy.day.slice(0, 7)}`);
/** What the other budgets hold from before the week came on this month, and from jobs that began there. */
const heldElsewhere = async (read, db, month) => (await Promise.all(JOINED_BUDGETS.map(name => read(db.doc(`${name}/${month}`))))).reduce((sum, snap) => sum + committed(snap), 0);
/**
 * The limit for the shared budget, less what this month's other budgets hold, so that nothing already spent is
 * forgotten. Read in the same transaction as the budget, before any write. Undefined, today's limit, while the week is off.
 */
export async function monthCap(tx, db, policy) {
  if (!joined(policy)) return undefined;
  return Math.max(0, policy.monthCapMicroUsd - await heldElsewhere(ref => tx.get(ref), db, policy.day.slice(0, 7)));
}
/** For Super Admin: what the shared budget holds, and what the limit is measured against. */
export async function monthUse(db, on, month = new Date().toISOString().slice(0, 7)) {
  const shared = committed(await db.doc(`${SHARED_BUDGET}/${month}`).get());
  return { shared, all: on ? shared + await heldElsewhere(ref => ref.get(), db, month) : shared };
}
/** AI has run out for the month when there is less left than one call may cost. The same for every job, so that all of it stops together. */
export const monthIsOut = (left, micro = 0) => left < Math.max(RESERVATION_PER_CALL, micro);
export const nextMonth = (now = Date.now()) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); };
const startsAgain = () => new Date(nextMonth()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const monthDetails = () => ({ monthly: true, startsAgainAt: nextMonth() });
/** Nobody has done anything wrong: it is everyone's together, and it says when it is back. */
export const monthOutWords = (learner = false) => learner ? 'AI help has run out for this month. Your work is safe. Your teacher can tell you what to do next.'
  : `The AI that all teachers share has been used up for this month. It starts again on ${startsAgain()}. All your work is safe, and everything that doesn’t use AI still works.`;
/** For a job without a reservation of its own: the shared budget as it stands, read before any write. */
export async function readMonth(tx, db, policy, job) {
  if (!joined(policy) || RESERVED_JOBS.has(job)) return null;
  const month = policy.day.slice(0, 7), ref = db.doc(`${SHARED_BUDGET}/${month}`), now = committed(await tx.get(ref));
  return { ref, month, committed: now, cap: policy.monthCapMicroUsd, left: await monthCap(tx, db, policy) - now };
}
export const holdMonth = (tx, read, micro) => tx.set(read.ref, { committedMicroUsd: read.committed + micro, limitMicroUsd: read.cap, month: read.month }, { merge: true });
/** What a job's calls cost us, whether or not they worked. A call whose cost isn't known keeps what was held. */
export function realCost(calls, held) {
  const known = calls.reduce((sum, a) => sum + (Number.isSafeInteger(a.costMicroUsd) ? a.costMicroUsd : 0), 0);
  return calls.some(a => !Number.isSafeInteger(a.costMicroUsd)) ? Math.max(held, known) : known;
}
/**
 * The end of work whose calls each settle nothing themselves (a picture, a recording): what they really cost takes the
 * place of what was kept back. `generations`: the ledger's names for this run's calls (costs/context.js); `action`: only
 * the calls of this kind, when others in the same run settle their own. A fault here leaves what was kept back.
 */
export async function settleKept(db, { budget, amount, since, generations, action }) {
  const calls = (await Promise.all([...generations].map(id => db.collection('aiCostAttempts').where('generationId', '==', id).get()))).flatMap(found => found.docs.map(d => d.data()))
    .filter(a => a.startedAt >= since && (!action || a.action === action));
  const real = realCost(calls, amount);
  await db.runTransaction(async tx => { const now = committed(await tx.get(budget)); tx.update(budget, { committedMicroUsd: Math.max(0, now - amount + real) }); });
  return real;
}
// The features whose calls no monthly budget counted while the week was off. Pictures share one with lesson media,
// which did have a budget, so those are told apart by what the call was for.
const UNCOUNTED = new Set(['designerImage', 'videoImage', 'videoPlan', 'videoScene', 'song', 'lyrics', 'speech', 'transcription', 'dialogue', 'writingFeedback', 'pronunciation', 'speakingPractice', 'speakingFeedback', 'typing']);
const uncounted = a => UNCOUNTED.has(a.feature) || (a.feature === 'lessonImage' && a.action === 'brief_image');
/** At the switch: what those cost teachers so far this month, so the limit starts from everything already spent. Calls
 *  held in the shared budget, when the week was on earlier in the month, are in it already. */
export async function countBefore(db, isAdminAccount, now = Date.now()) {
  const month = new Date(now).toISOString().slice(0, 7), start = Date.parse(month + '-01T00:00:00Z'), PAGE = 5000;
  const held = new Set((await db.collection('aiWeekHolds').where('createdAt', '>=', start).select('generationId', 'monthMicroUsd').get()).docs.filter(d => d.get('monthMicroUsd')).map(d => d.get('generationId')));
  const costs = new Map(); let cursor;
  for (;;) {
    let q = db.collection('aiCostAttempts').where('startedAt', '>=', start).orderBy('startedAt').select('startedAt', 'actorUid', 'teacherUid', 'feature', 'action', 'costMicroUsd', 'generationId').limit(PAGE);
    if (cursor) q = q.startAfter(cursor);
    const page = await q.get();
    for (const d of page.docs) {
      const a = d.data(); if (!uncounted(a) || held.has(a.generationId) || !Number.isSafeInteger(a.costMicroUsd)) continue;
      const who = `${a.actorUid ?? ''} ${a.teacherUid ?? ''}`; costs.set(who, (costs.get(who) ?? 0) + a.costMicroUsd);
    }
    cursor = page.docs.at(-1); if (page.size < PAGE) break;
  }
  // As when the week is on: nothing is counted for super admins, or for learners in a super admin's class.
  const admins = new Map(); let micro = 0;
  for (const [who, cost] of costs) {
    const uids = who.split(' ').filter(Boolean);
    for (const uid of uids) if (!admins.has(uid)) admins.set(uid, await isAdminAccount(db, uid));
    if (!uids.some(uid => admins.get(uid))) micro += cost;
  }
  return { ref: db.doc(`${BEFORE}/${month}`), record: { committedMicroUsd: micro, countedAt: now } };
}
