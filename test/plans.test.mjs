// The plans, what changing one does to a teacher's space, and the line under the week's bars.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AI_WORDS, ORG_PLANS, PLANS, TEACHER_PLANS, VIDEO_WEEK, VIDEO_WORDS, planOf, spaceAfter, spaceOf } from '../src/lib/plans.ts';
import { VIDEO_WEEK as COUNTED } from '../functions/calls/use-core.js';
import { hoursLeft, percent, weekLine } from '../src/lib/weekLine.ts';

test('the space job gives each plan the same space as the app', () => {
  const said = readFileSync(new URL('../scripts/space.mjs', import.meta.url), 'utf8').match(/PLAN_GB = (\{[^}]*\})/)[1];
  assert.deepEqual(Function(`return ${said}`)(), Object.fromEntries(PLANS.map((p) => [p.k, p.gb])));
});
test('older records still read', () => {
  assert.equal(planOf(undefined).k, 'free'); assert.equal(planOf('teacher').label, 'Teacher'); assert.equal(spaceOf({ plan: 'school' }), 50); assert.equal(spaceOf({ plan: 'school', limitGb: 50 }), 50); assert.equal(spaceOf(null), 1);
  assert.deepEqual(ORG_PLANS.map((p) => p.k), ['free', 'teacher', 'school']); assert.ok(!TEACHER_PLANS.some((p) => p.k === 'school'));
});
test('no plan takes space away, and a plan that gives more gives it', () => {
  for (const from of PLANS) for (const to of TEACHER_PLANS) for (const limitGb of [undefined, from.gb, 25, 200]) {
    const a = { plan: from.k, limitGb }, after = { plan: to.k, limitGb: spaceAfter(a, to.k) };
    assert.ok(spaceOf(after) >= Math.min(spaceOf(a), Math.max(spaceOf(a), to.gb)), `${from.k} ${limitGb} to ${to.k}`);
  }
  assert.equal(spaceAfter({ plan: 'free' }, 'teacher'), undefined); assert.equal(spaceAfter({ plan: 'free', limitGb: 1 }, 'video'), undefined); assert.equal(spaceAfter({ plan: 'school', limitGb: 50 }, 'teacher'), 50); assert.equal(spaceAfter({ plan: 'teacher' }, 'free'), 10);
});
test('the week of video is the one the server counts, and one-to-one is unlimited in both', () => {
  assert.equal(VIDEO_WEEK, COUNTED.hours); assert.equal(COUNTED.oneToOne, false); assert.match(VIDEO_WORDS.one, /unlimited/); assert.match(planOf('video').about, /One-to-one lessons are unlimited\. Group lessons: 5 hours every week/);
});
test('what is left is never more than there is', () => {
  assert.deepEqual([0, 2, 1.51, 4, 4.01, 4.99, 5, 9].map((h) => hoursLeft(h, 5)), ['5 of 5 hours left this week', '3 of 5 hours left this week', '3.4 of 5 hours left this week', '1 of 5 hours left this week', '59 minutes left this week', 'No hours left this week', 'No hours left this week', 'No hours left this week']);
  assert.equal(hoursLeft(4.98, 5), '1 minute left this week'); assert.equal(weekLine([{ name: 'Group video', used: 1 }], 1, () => 'Monday'), 'This week’s group video is used. Starts again on Monday.');
});
test('the AI words promise no number, no credits and nothing by the week', () => { for (const w of Object.values(AI_WORDS)) assert.doesNotMatch(w, /\d|credit|week/i); });
test('the line says which amount is nearly used, or used, and never that anything stopped', () => {
  const line = (ai, video) => weekLine([ai !== undefined && { name: 'AI', used: ai }, video !== undefined && { name: 'Group video', used: video }].filter(Boolean), 1, () => 'Monday');
  assert.equal(line(.42, .4), 'This week. Starts again on Monday.'); assert.equal(line(undefined, .79), 'This week. Starts again on Monday.');
  assert.equal(line(undefined, .8), 'Most of this week’s group video is used. Starts again on Monday.'); assert.equal(line(undefined, 1), 'This week’s group video is used. Starts again on Monday.');
  assert.equal(line(.9, .85), 'Most of this week’s AI and group video is used. Starts again on Monday.'); assert.equal(line(1.2, 1), 'This week’s AI and group video are used. Starts again on Monday.');
  assert.equal(line(1, .9), 'This week’s AI is used. Most of your group video is used. Starts again on Monday.'); assert.equal(weekLine([{ name: 'Group video', used: null }], null), 'This week.');
  assert.deepEqual([0, .001, .4, .999, 1, 2].map(percent), [0, 1, 40, 99, 100, 100]);
});
