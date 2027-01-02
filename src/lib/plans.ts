// The plans, in one place: the Pricing page, Super Admin, invitation codes and a teacher's own Settings all read
// this. The owner set the names and prices on 28 December 2026. Only space is a limit today (`gb`, and PLAN_GB in
// scripts/space.mjs): nothing stops a teacher at the other amounts.
export type Plan = 'free' | 'teacher' | 'ai' | 'video' | 'school';
export type PlanInfo = { k: Plan; label: string; price: string; gb: number; about: string; videoHours?: number };

/** Hours of group lessons on video a week, in the plan with video. The server counts them, and leaves out one-to-one
 *  lessons (VIDEO_WEEK in functions/calls/use-core.js): change both together. */
export const VIDEO_WEEK = 5;
/** The same words wherever the plan says what video it has. */
export const VIDEO_WORDS = { one: 'One-to-one lessons are unlimited', group: `Group lessons: ${VIDEO_WEEK} hours every week` };
/** What a week of AI is enough for: one of these or another, not all of them. Worked out from the US$1.15 a week that
 *  both plans with AI give and what each thing costs us (functions/ai/weekly-estimates.js, a lesson plan with its
 *  outline), rounded down. test/plans.test.mjs fails when a price or an amount moves them. Teachers never see money. */
export const AI_WEEK = { tasks: 11, plans: 4, pictures: 22 };
const ENOUGH = `about ${AI_WEEK.tasks} tasks, ${AI_WEEK.plans} lesson plans or ${AI_WEEK.pictures} pictures`;
export const AI_WORDS = {
  gives: `AI every week: enough for ${ENOUGH}`,
  cell: `Every week, enough for ${ENOUGH}`,
  question: 'How much can I make with AI?',
  answer: `The plans with AI give you an amount every week. It’s enough for about ${AI_WEEK.tasks} tasks, or about ${AI_WEEK.plans} lesson plans, or about ${AI_WEEK.pictures} pictures. You can mix them, and then you make fewer of each. You see how much you’ve used as a percentage, and it starts again on Monday.`,
};

/** What a teacher on their own can have. */
export const TEACHER_PLANS: PlanInfo[] = [
  { k: 'free', label: 'Free', price: '£0', gb: 1, about: '1 GB of space' },
  { k: 'teacher', label: 'Teacher', price: '£5', gb: 10, about: '10 GB of space, with unlimited classes, learners and lessons' },
  { k: 'ai', label: 'Teacher with AI', price: '£8', gb: 10, about: 'Everything in Teacher, and AI every week' },
  { k: 'video', label: 'Teacher with video', price: '£12', gb: 10, videoHours: VIDEO_WEEK, about: `Everything in Teacher with AI, and video. ${VIDEO_WORDS.one}. ${VIDEO_WORDS.group}` },
];
const SCHOOL: PlanInfo = { k: 'school', label: 'School', price: '', gb: 50, about: '50 GB for the organisation, shared by its teachers' };
/** What an organisation can have, as it was. */
export const ORG_PLANS: PlanInfo[] = [
  { ...TEACHER_PLANS[0], about: '1 GB, every app' },
  { ...TEACHER_PLANS[1], about: '10 GB, for one teacher' },
  SCHOOL,
];
/** Every plan an account can hold. A teacher on their own may still have School from before: it keeps its space. */
export const PLANS: PlanInfo[] = [...TEACHER_PLANS, SCHOOL];
export const planOf = (k?: string | null): PlanInfo => PLANS.find((p) => p.k === (k ?? 'free')) ?? PLANS[0];
export const spaceOf = (a?: { plan?: Plan; limitGb?: number } | null) => a?.limitGb ?? planOf(a?.plan).gb;

/** What a new plan does to a teacher's space. It never takes any away: more than the plan gives stays, as an amount
 *  of their own, until a super admin chooses the plan's amount. undefined: the plan's amount. */
export function spaceAfter(a: { plan?: Plan; limitGb?: number } | null | undefined, to: Plan): number | undefined {
  const now = spaceOf(a), plan = planOf(to).gb;
  if (now > plan) return now;
  // An amount set by hand below the old plan's stays too: someone chose it.
  return a?.limitGb !== undefined && a.limitGb < planOf(a.plan).gb ? a.limitGb : undefined;
}
