// What payments need to know about the plans. src/lib/plans.ts is the app's own list; test/payments.test.mjs fails
// when the names, prices or space here and there differ. Amounts are pence, VAT included.
export const PAID_PLANS = Object.freeze(['teacher', 'ai', 'video']);
export const MONTH_PENCE = Object.freeze({ teacher: 500, ai: 800, video: 1200 });
/** A year is twelve months' price. The 13th month is then free (free-month.js). */
export const pence = (plan, every) => MONTH_PENCE[plan] * (every === 'year' ? 12 : 1);
export const EVERY = Object.freeze(['month', 'year']);
export const PLAN_GB = Object.freeze({ free: 1, teacher: 10, ai: 10, video: 10, school: 50 });
const RANK = ['free', 'teacher', 'ai', 'video', 'school'];
/** How much a plan gives, to compare two. */
export const rankOf = (plan) => Math.max(0, RANK.indexOf(plan));

/** As spaceAfter in src/lib/plans.ts: a new plan never takes space away. undefined: the plan's own amount. */
export function spaceAfter(a, to) {
  const from = PLAN_GB[a?.plan] ?? PLAN_GB.free, now = a?.limitGb ?? from, gives = PLAN_GB[to];
  if (now > gives) return now;
  return a?.limitGb !== undefined && a.limitGb < from ? a.limitGb : undefined;
}

/**
 * What a teacher's account becomes when what they pay for changes. `paid` is the plan they pay for now, or ''.
 *
 * `accounts/{uid}.plan` is the plan the whole app reads, and a super admin sets it by hand. `paidPlan` beside it is the
 * server's note: `plan` is what they pay for, `was` the plan they have without paying, `set` what a payment last wrote.
 * If `plan` is no longer what a payment wrote, somebody chose it since, so it becomes the plan they have without paying.
 * A payment can lift a teacher above that plan and never puts them below it.
 *
 * Gives { plan, limitGb, paidPlan } to write; undefined means "remove the field". null: nothing changes.
 */
export function accountAfter(account, paid) {
  const a = account ?? {};
  if (a.deleted || a.deletionRequested) return null;
  const note = a.paidPlan;
  // An organisation decides its teachers' plan. What they pay for is only noted, for the day they leave (ownPlan).
  if (a.org) return (note?.plan ?? '') === paid ? null : { paidPlan: paid ? { plan: paid, was: null, set: null } : undefined };
  if (!paid && !note) return null;
  const now = a.plan ?? 'free';
  const without = note && note.set === now ? note.was : now;
  const next = paid && rankOf(paid) > rankOf(without) ? paid : without;
  const paidPlan = paid ? { plan: paid, was: without, set: next } : undefined;
  if (next === now) return paidPlan && note && ['plan', 'was', 'set'].every((k) => paidPlan[k] === note[k]) ? null : { paidPlan };
  return { plan: next, limitGb: spaceAfter(a, next), paidPlan };
}

/** The plan of a teacher who has just left an organisation: the one they pay for themselves, or Free. */
export const ownPlan = (account) => {
  const paid = PAID_PLANS.includes(account?.paidPlan?.plan) ? account.paidPlan.plan : '';
  return paid ? { plan: paid, paidPlan: { plan: paid, was: 'free', set: paid } } : { plan: 'free' };
};
