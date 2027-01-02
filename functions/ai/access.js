// Who can make things with AI: their plan, unless a super admin set it by hand for this teacher. Everything that asks
// (the server's actions, the app's buttons, Super Admin) asks here, so a plan that is given, paid for or taken back does
// what it says at once. A teacher still agrees to AI themselves (permission.js), and the switch for everyone and the
// week's amount still hold.
//
//   aiPilot/{uid}   enabled   on or off, as it was when somebody last pressed the switch
//                   from      'plan': whatever the plan gives. 'hand': somebody chose otherwise. Older records have none:
//                             on was always chosen by hand; off was where everybody started, so it is the plan's.
export const AI_PLANS = ['ai', 'video'];
/** Whether the plan itself has AI. An organisation's teachers have no plan of their own. */
export const planGivesAi = (account) => !account?.org && AI_PLANS.includes(account?.plan);
/** What a super admin chose for this teacher, or null for the plan's. */
export const aiByHand = (grant) => (grant?.enabled === true && grant.from !== 'plan' ? true : grant?.enabled === false && grant.from === 'hand' ? false : null);
export const hasAi = (grant, account) => aiByHand(grant) ?? planGivesAi(account);
/** What to save when a super admin presses the switch: the same as the plan gives is the plan's again. */
export const aiGrant = (enabled, account) => ({ enabled, from: enabled === planGivesAi(account) ? 'plan' : 'hand' });
/** Given a plan with AI, a teacher has AI, also when it was off before. null: nothing to save. */
export const aiWithPlan = (grant, plan) => (AI_PLANS.includes(plan) && aiByHand(grant) === false ? { enabled: true, from: 'plan' } : null);
