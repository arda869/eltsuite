// The weekly allowance of AI: the sums, the week's edges and the estimates. The transactions are checked against
// the emulator in weekly-integration.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { START_WEEKLY_MICRO_USD, amountFor, percentOf, planOf, shownPercent, weekEnd, weekId, weekStart, weeklySettings } from '../../functions/ai/weekly.js';
import { AI_JOBS, FEATURE_JOB, JOB_RATES, estimateMicroUsd } from '../../functions/ai/weekly-estimates.js';
import { validateWeek } from '../../functions/ai/admin-usage.js';
import { AI_FEATURES } from '../../functions/ai/features.js';
import { summarise } from '../../scripts/ai-estimates.mjs';

test('a week runs from Monday 00:00 UTC to the next, for everybody', () => {
  assert.equal(weekId(Date.parse('2026-12-27T23:59:59.999Z')), '2026-12-21');
  assert.equal(weekId(Date.parse('2026-12-28T00:00:00Z')), '2026-12-28');
  assert.equal(weekId(Date.parse('2027-01-03T23:59:59Z')), '2026-12-28', 'over the new year');
  assert.equal(new Date(weekEnd(Date.parse('2026-12-30T12:00:00Z'))).toISOString(), '2027-01-04T00:00:00.000Z');
  for (let i = 0; i < 400; i++) {
    const now = Date.parse('2026-01-01T07:13:00Z') + i * 86400000;
    assert.equal(new Date(weekStart(now)).getUTCDay(), 1);
    assert.ok(weekStart(now) <= now && now < weekEnd(now));
  }
});
test('every plan starts at about US$5 a month, and a teacher’s own amount replaces the plan’s', () => {
  assert.equal(START_WEEKLY_MICRO_USD, 1_150_000);
  const settings = weeklySettings(undefined);
  assert.equal(settings.on, false, 'off until a super admin turns it on');
  assert.deepEqual(settings.plans, { free: 1_150_000, teacher: 1_150_000, ai: 1_150_000, video: 1_150_000, school: 1_150_000 });
  settings.plans.free = 0;
  assert.equal(amountFor(settings, undefined, undefined), 0);
  assert.equal(amountFor(settings, { plan: 'teacher' }, undefined), 1_150_000);
  assert.equal(amountFor(settings, { plan: 'teacher' }, 0), 0, 'none is an amount of its own');
  assert.equal(amountFor(settings, { plan: 'teacher' }, 'lots'), 1_150_000);
  assert.equal(planOf({ plan: 'free', org: 'o1' }), 'school');
  assert.equal(planOf({ plan: 'gold' }), 'free');
  assert.equal(planOf({ plan: 'ai' }), 'ai');
});
test('a percentage is never less than what is held', () => {
  assert.equal(percentOf(145_000, 1_150_000), 13);
  assert.equal(percentOf(1, 1_150_000), 1);
  assert.equal(percentOf(1_150_000, 1_150_000), 100);
  assert.equal(percentOf(1, 0), 100);
});
test('the number a teacher sees is whole, and never says 100% before it is', () => {
  assert.deepEqual([[0, 100], [1, 1000], [429, 1000], [999, 1000], [1000, 1000], [2000, 1000], [0, 0]].map(([n, of]) => shownPercent(n, of)), [0, 1, 42, 99, 100, 100, 100]);
});
test('damaged settings never give more than the plan starts with, or turn the week on', () => {
  const s = weeklySettings({ on: 'yes', plans: { free: -1, teacher: 1.5, school: Infinity }, version: 'x' });
  assert.deepEqual(s, { on: false, plans: Object.fromEntries(['free', 'teacher', 'ai', 'video', 'school'].map(p => [p, START_WEEKLY_MICRO_USD])), version: 0 });
});
test('what a super admin saves is checked', () => {
  const plans = { free: 0, teacher: 0, ai: 1_150_000, video: 1_150_000, school: 2_000_000 };
  assert.deepEqual(validateWeek({ on: true, plans, version: 3, extra: 1 }), { on: true, plans });
  for (const bad of [{ on: 1, plans, version: 0 }, { on: true, plans: { ...plans, gold: 1 }, version: 0 }, { on: true, plans: { ...plans, free: -1 }, version: 0 }, { on: true, plans: { ...plans, free: 1e12 }, version: 0 }, { on: true, plans, version: -1 }, undefined])
    assert.throws(() => validateWeek(bad), { code: 'invalid-argument' });
});
test('every AI feature teachers use has an estimate, and the free ones have none', () => {
  for (const f of AI_FEATURES) assert.equal(Object.hasOwn(FEATURE_JOB, f.id), !f.internal, f.id);
  for (const [id, job] of Object.entries(AI_JOBS)) {
    assert.ok(job.kind && job.label && job.why && ['good', 'fair', 'rough'].includes(job.sure), id);
    const micro = estimateMicroUsd(id, 60);
    assert.ok(Number.isSafeInteger(micro) && micro > 0, id);
  }
  assert.throws(() => estimateMicroUsd('nothing'));
  assert.throws(() => estimateMicroUsd('constructor'));
});
test('a longer job costs more, and a ten-second video scene is more than a week', () => {
  assert.ok(estimateMicroUsd('speakingPractice', 300) > estimateMicroUsd('speakingPractice', 60));
  assert.equal(estimateMicroUsd('videoScene', 5), 600_000);
  assert.ok(estimateMicroUsd('videoScene', 10) > START_WEEKLY_MICRO_USD);
  assert.ok(JOB_RATES.speech.unit > 0);
});
test('every place that starts an AI job says which job it is, by a name we have', () => {
  const files = ['ai/assistant', 'ai/task-tools', 'ai/file-task-tools', 'ai/materials', 'ai/media-worker', 'ai/resource-adapt', 'ai/lesson-plan', 'ai/import-picture-job', 'ai/brief-image', 'songs/index', 'games/ai', 'speech/dialogue'];
  for (const file of files) {
    const text = readFileSync(new URL(`../../functions/${file}.js`, import.meta.url), 'utf8');
    const jobs = [...text.matchAll(/job: ?([^}\n]*)\}/g)].flatMap(m => [...m[1].matchAll(/[?:] ?'(\w+)'|^'(\w+)'/g)].map(x => x[1] ?? x[2]));
    assert.ok(jobs.length, file);
    for (const job of jobs) assert.ok(Object.hasOwn(AI_JOBS, job), `${file}: ${job}`);
  }
});
test('the estimates are worked out again from the ledger, without failed calls or jobs with no price', () => {
  const call = (generationId, costMicroUsd, status = 'success', feature = 'lessonActivities') => ({ generationId, costMicroUsd, status, feature });
  const rows = summarise([call('a', 100), call('a', 50), call('a', 999, 'failed'), call('b', 400), call('c', null), call('d', 10, 'success', 'voiceNotes'), call('e', 70)], [{ generationId: 'a', job: 'taskMake' }, { generationId: 'b', job: 'taskMake' }]);
  assert.deepEqual(rows.map(r => [r.name, r.jobs, r.middle, r.most, r.enough]), [['feature lessonActivities', 1, 70, 70, false], ['taskMake', 2, 150, 400, false]]);
});
