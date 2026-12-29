// The monthly budgets of AI. Off, each job below has its own, as it always had. While the week of AI is on, every job
// that had a monthly budget draws on one, the limit a super admin sees and sets (weekly.js).
// Schwa isn't in the week, so it keeps its own (schwa/index.js). Super admins' use is counted apart, without a limit.
export const SHARED_BUDGET = 'aiBudgets';
export const JOINED_BUDGETS = ['lessonPlanBudgets', 'flashcardBudgets', 'gameBudgets', 'definitionBudgets', 'paperInstructionBudgets', 'linguisticsBudgets'];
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
