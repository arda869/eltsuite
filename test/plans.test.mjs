// The plans, what changing one does to a teacher's space, and the line under the week's bars.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AI_WEEK, AI_WORDS, ORG_PLANS, PLANS, TEACHER_PLANS, VIDEO_WEEK, VIDEO_WORDS, planOf, spaceAfter, spaceOf } from '../src/lib/plans.ts';
import { VIDEO_WEEK as COUNTED } from '../functions/calls/use-core.js';
import { estimateMicroUsd } from '../functions/ai/weekly-estimates.js';
import { START_WEEKLY_MICRO_USD, WEEKLY_PLANS } from '../functions/ai/weekly.js';
import { AI_PLANS, aiByHand, aiGrant, aiWithPlan, hasAi, planGivesAi } from '../functions/ai/access.js';
import { spaceAfter as paidSpaceAfter } from '../functions/payments/plans.js';
import { hoursLeft, percent, weekLine } from '../src/lib/weekLine.ts';

test('the space job gives each plan the same space as the app', () => {
  const said = readFileSync(new URL('../scripts/space.mjs', import.meta.url), 'utf8').match(/PLAN_GB = (\{[^}]*\})/)[1];
  assert.deepEqual(Function(`return ${said}`)(), Object.fromEntries(PLANS.map((p) => [p.k, p.gb])));
});
test('older records still read', () => {
  assert.equal(planOf(undefined).k, 'free'); assert.equal(planOf('teacher').label, 'Teacher'); assert.equal(spaceOf({ plan: 'school' }), 50); assert.equal(spaceOf({ plan: 'school', limitGb: 50 }), 50); assert.equal(spaceOf(null), 1);
  assert.deepEqual(ORG_PLANS.map((p) => p.k), ['free', 'teacher', 'school']); assert.ok(!TEACHER_PLANS.some((p) => p.k === 'school'));
});
test('a plan gives its own space, up and down, and an amount set by hand stays', () => {
  for (const from of TEACHER_PLANS) for (const to of TEACHER_PLANS) {
    assert.equal(spaceOf({ plan: to.k, limitGb: spaceAfter({ plan: from.k }, to.k) }), to.gb, `${from.k} to ${to.k}`);
    assert.equal(spaceOf({ plan: from.k, limitGb: spaceAfter({ plan: to.k, limitGb: spaceAfter({ plan: from.k }, to.k) }, from.k) }), from.gb, `${from.k} to ${to.k} and back`);
    for (const limitGb of [0.5, 25, 200]) assert.equal(spaceAfter({ plan: from.k, limitGb }, to.k), limitGb, `${limitGb} GB by hand, ${from.k} to ${to.k}`);
  }
  // The older School plan can't be chosen again, so its 50 GB stay.
  assert.equal(spaceAfter({ plan: 'school' }, 'teacher'), 50); assert.equal(spaceAfter({ plan: 'school', limitGb: 50 }, 'teacher'), 50);
  // The server does the same when a payment starts or ends.
  for (const from of PLANS) for (const to of TEACHER_PLANS) for (const limitGb of [undefined, 0.5, 25]) assert.equal(paidSpaceAfter({ plan: from.k, limitGb }, to.k), spaceAfter({ plan: from.k, limitGb }, to.k));
});
test('a plan with AI turns AI on and takes it back, and a choice made by hand stays', () => {
  assert.deepEqual(TEACHER_PLANS.filter((p) => planGivesAi({ plan: p.k })).map((p) => p.k), ['ai', 'video']);
  for (const grant of [undefined, {}, { enabled: false }, { enabled: false, from: 'plan' }, { enabled: true, from: 'plan' }]) for (const p of TEACHER_PLANS) assert.equal(hasAi(grant, { plan: p.k }), AI_PLANS.includes(p.k), `${JSON.stringify(grant)} ${p.k}`);
  // Older records: on was always chosen by hand.
  for (const p of PLANS) { assert.equal(hasAi({ enabled: true }, { plan: p.k }), true); assert.equal(hasAi({ enabled: true, from: 'hand' }, { plan: p.k }), true); assert.equal(hasAi({ enabled: false, from: 'hand' }, { plan: p.k }), false); }
  // An organisation's teacher has no plan of their own.
  assert.equal(hasAi(undefined, { plan: 'ai', org: 'hill' }), false); assert.equal(hasAi({ enabled: true }, { org: 'hill' }), true); assert.equal(hasAi(undefined, undefined), false);
  // The switch: the same as the plan is the plan's again.
  assert.deepEqual(aiGrant(true, { plan: 'ai' }), { enabled: true, from: 'plan' }); assert.deepEqual(aiGrant(false, { plan: 'ai' }), { enabled: false, from: 'hand' }); assert.deepEqual(aiGrant(true, { plan: 'free' }), { enabled: true, from: 'hand' }); assert.equal(aiByHand(aiGrant(false, { plan: 'free' })), null);
  // Given a plan with AI by a super admin, a teacher whose AI was off has it.
  assert.deepEqual(aiWithPlan({ enabled: false, from: 'hand' }, 'video'), { enabled: true, from: 'plan' }); assert.equal(aiWithPlan({ enabled: false, from: 'hand' }, 'teacher'), null); assert.equal(aiWithPlan({ enabled: true }, 'ai'), null);
});
test('the week of video is the one the server counts, and one-to-one is unlimited in both', () => {
  assert.equal(VIDEO_WEEK, COUNTED.hours); assert.equal(COUNTED.oneToOne, false); assert.match(VIDEO_WORDS.one, /unlimited/); assert.match(planOf('video').about, /One-to-one lessons are unlimited\. Group lessons: 5 hours every week/);
});
test('what is left is never more than there is', () => {
  assert.deepEqual([0, 2, 1.51, 4, 4.01, 4.99, 5, 9].map((h) => hoursLeft(h, 5)), ['5 of 5 hours left this week', '3 of 5 hours left this week', '3.4 of 5 hours left this week', '1 of 5 hours left this week', '59 minutes left this week', 'No hours left this week', 'No hours left this week', 'No hours left this week']);
  assert.equal(hoursLeft(4.98, 5), '1 minute left this week'); assert.equal(weekLine([{ name: 'Group video', used: 1 }], 1, () => 'Monday'), 'This week’s group video is used. Starts again on Monday.');
});
test('what Pricing says a week of AI is enough for is what the server’s estimates and amount give', () => {
  const fits = (...jobs) => Math.floor(START_WEEKLY_MICRO_USD / jobs.reduce((t, j) => t + estimateMicroUsd(j), 0));
  assert.deepEqual(AI_WEEK, { tasks: fits('taskMake'), plans: fits('lessonOutline', 'lessonPlan'), pictures: fits('picture') });
  for (const w of [AI_WORDS.gives, AI_WORDS.cell, AI_WORDS.answer]) { assert.match(w, /about \d/); assert.match(w, / or /); assert.doesNotMatch(w, /\$|£|dollar|credit/i); }
  assert.deepEqual(PLANS.map((p) => p.k).sort(), [...WEEKLY_PLANS].sort());
});
test('the line says which amount is nearly used, or used, and never that anything stopped', () => {
  const line = (ai, video) => weekLine([ai !== undefined && { name: 'AI', used: ai }, video !== undefined && { name: 'Group video', used: video }].filter(Boolean), 1, () => 'Monday');
  assert.equal(line(.42, .4), 'This week. Starts again on Monday.'); assert.equal(line(undefined, .79), 'This week. Starts again on Monday.');
  assert.equal(line(undefined, .8), 'Most of this week’s group video is used. Starts again on Monday.'); assert.equal(line(undefined, 1), 'This week’s group video is used. Starts again on Monday.');
  assert.equal(line(.9, .85), 'Most of this week’s AI and group video is used. Starts again on Monday.'); assert.equal(line(1.2, 1), 'This week’s AI and group video are used. Starts again on Monday.');
  assert.equal(line(1, .9), 'This week’s AI is used. Most of your group video is used. Starts again on Monday.'); assert.equal(weekLine([{ name: 'Group video', used: null }], null), 'This week.');
  assert.deepEqual([0, .001, .29, .4, .999, 1, 2].map(percent), [0, 1, 29, 40, 99, 100, 100]);
});
