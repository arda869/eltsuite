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
  assert.deepEqual(s, { on: false, plans: Object.fromEntries(['free', 'teacher', 'ai', 'video', 'school'].map(p => [p, START_WEEKLY_MICRO_USD])), monthCapMicroUsd: 20_000_000, version: 0 });
});
test('what a super admin saves is checked', () => {
  const plans = { free: 0, teacher: 0, ai: 1_150_000, video: 1_150_000, school: 2_000_000 };
  assert.deepEqual(validateWeek({ on: true, plans, version: 3, extra: 1 }), { on: true, plans });
  for (const bad of [{ on: 1, plans, version: 0 }, { on: true, plans: { ...plans, gold: 1 }, version: 0 }, { on: true, plans: { ...plans, free: -1 }, version: 0 }, { on: true, plans: { ...plans, free: 1e12 }, version: 0 }, { on: true, plans, version: -1 }, undefined])
    assert.throws(() => validateWeek(bad), { code: 'invalid-argument' });
});
test('every AI feature teachers use has an estimate, and the free ones have none', () => {
  // Schwa helps with ELT Suite itself, so the week never takes from it or stops it (its daily limit stays).
  // Choosing a task's Interaction happens by itself, so it never takes from the week either.
  for (const f of AI_FEATURES) assert.equal(Object.hasOwn(FEATURE_JOB, f.id), !f.internal && f.id !== 'schwa' && !['taskInteraction', 'taskSuggestions'].includes(f.id), f.id);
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
test('the cap for all teachers together moves with the switch, and every job but Schwa’s counts against it', async () => {
  const { reserveBudget, MONTHLY_LIMIT_MICRO_USD, WEEKLY_MONTHLY_LIMIT_MICRO_USD } = await import('../../functions/ai/budget.js');
  const { mediaReservation } = await import('../../functions/ai/media-contract.js');
  const { weeklySettings } = await import('../../functions/ai/weekly.js');
  const { capAfter } = await import('../../functions/ai/admin-usage.js');
  const { readFileSync, readdirSync } = await import('node:fs');
  assert.equal(MONTHLY_LIMIT_MICRO_USD, 20_000_000); assert.equal(WEEKLY_MONTHLY_LIMIT_MICRO_USD, 100_000_000);
  // Off, or a record that can't be read, is always the lower one.
  for (const data of [undefined, {}, { on: false, monthCapMicroUsd: 90_000_000 }, { on: true }, { on: true, monthCapMicroUsd: '90' }, { on: true, monthCapMicroUsd: 2e9 }]) assert.equal(weeklySettings(data).monthCapMicroUsd, 20_000_000, JSON.stringify(data));
  assert.equal(weeklySettings({ on: true, monthCapMicroUsd: 100_000_000 }).monthCapMicroUsd, 100_000_000);
  const off = weeklySettings({}), on = weeklySettings({ on: true, monthCapMicroUsd: 60_000_000 });
  assert.equal(capAfter(off, true, 1), 100_000_000); assert.equal(capAfter(on, true, 70_000_000), 70_000_000); assert.equal(capAfter(on, true), 60_000_000);
  assert.equal(capAfter(on, false, 60_000_000), undefined); assert.equal(capAfter(off, false, 5), undefined);
  assert.throws(() => reserveBudget(20_000_000, 1)); assert.throws(() => reserveBudget(20_000_000, 1, false, NaN));
  assert.equal(reserveBudget(20_000_000, 1, false, 100_000_000).balance, 20_440_000); assert.throws(() => reserveBudget(99_900_000, 1, false, 100_000_000));
  const image = { kind: 'image', source: 'generated' }, now = Date.parse('2026-12-28');
  assert.throws(() => mediaReservation(image, 20_000_000, now)); assert.ok(mediaReservation(image, 20_000_000, now, false, 100_000_000)); assert.throws(() => mediaReservation(image, 100_000_000, now, false, 100_000_000));
  // Every monthly reservation asks for the shared limit, except Schwa's, and lesson media's, made only while the week is off.
  const files = ['ai', 'definitions', 'games', 'learning', 'linguistics', 'schwa', 'songs', 'speech', 'speaking', 'video', 'writing'].flatMap((d) => readdirSync(`functions/${d}`).filter((f) => f.endsWith('.js')).map((f) => `functions/${d}/${f}`));
  let shared = 0;
  for (const file of files) {
    const code = readFileSync(file, 'utf8'); if (/export function (reserveBudget|mediaReservation)/.test(code)) continue;
    for (const c of code.match(/(?:=|return )\s*(?:reserveBudget|mediaReservation)\(.*?sAdmin.*?\)(?=[;,\s]|$)/gm) ?? []) { const own = ['functions/schwa/index.js', 'functions/ai/media-worker.js'].includes(file); assert.equal(/sAdmin, ?(?:await monthCap\(tx, ?db, ?\w+\)|cap)\)/.test(c), !own, `${file}: ${c}`); shared += Number(!own); }
  }
  assert.equal(shared, 20);
  assert.match(readFileSync('functions/ai/media-worker.js', 'utf8'), /if\(usagePolicy\.isAdmin\|\|!usagePolicy\.weekly\)\{\s*reservation=mediaReservation/);
});
test('one monthly budget while the week is on: what the others hold counts, and off each has its own', async () => {
  const { JOINED_BUDGETS, monthBudget, monthCap, monthUse } = await import('../../functions/ai/month-budget.js');
  const month = '2026-12', docs = Object.fromEntries(JOINED_BUDGETS.map((name, i) => [`${name}/${month}`, (i + 1) * 1_000_000]));
  docs[`aiBudgets/${month}`] = 5_000_000; docs[`schwaBudgets/${month}`] = 9_000_000; docs[`flashcardAdminBudgets/${month}`] = 9_000_000;
  const db = { doc: (path) => ({ path, get: async () => ({ get: () => docs[path] }) }) }, tx = { get: (ref) => ref.get() };
  const all = JOINED_BUDGETS.reduce((n, _, i) => n + (i + 1) * 1_000_000, 0);
  const on = { uid: 't', isAdmin: false, day: '2026-12-29', monthCapMicroUsd: 100_000_000 }, off = { uid: 't', isAdmin: false, day: '2026-12-29' }, admin = { ...on, isAdmin: true };
  assert.equal(monthBudget(db, on, 'flashcardBudgets').path, 'aiBudgets/2026-12'); assert.equal(monthBudget(db, off, 'flashcardBudgets').path, 'flashcardBudgets/2026-12'); assert.equal(monthBudget(db, admin, 'flashcardAdminBudgets').path, 'flashcardAdminBudgets/2026-12');
  assert.equal(await monthCap(tx, db, on), 100_000_000 - all); assert.equal(await monthCap(tx, db, off), undefined); assert.equal(await monthCap(tx, db, admin), undefined);
  assert.equal(await monthCap(tx, db, { ...on, monthCapMicroUsd: 1_000_000 }), 0);
  assert.deepEqual(await monthUse(db, true, month), { shared: 5_000_000, all: 5_000_000 + all }); assert.deepEqual(await monthUse(db, false, month), { shared: 5_000_000, all: 5_000_000 });
  docs[`gameBudgets/${month}`] = 'x'; await assert.rejects(monthCap(tx, db, on));
});
test('every job in the week is in the month’s limit once: kept back by its own code, or held with the week', async () => {
  const { RESERVED_JOBS, monthIsOut, monthOutWords, nextMonth, readMonth, realCost } = await import('../../functions/ai/month-budget.js');
  for (const job of RESERVED_JOBS) assert.ok(Object.hasOwn(AI_JOBS, job), job);
  // A file that keeps back its own money starts only reserved jobs; any other file starts none of them.
  const { readdirSync } = await import('node:fs'), files = readdirSync('functions', { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.includes('node_modules'));
  const started = new Set();
  for (const file of files) {
    const code = readFileSync(`functions/${file}`, 'utf8'), keeps = /await monthCap\(/.test(code);
    // Schwa, choosing a task's Interaction and suggesting tasks are outside the week, with budgets of their own that are in the month (JOINED_BUDGETS).
    if (['ai/feature-usage.js', 'ai/month-budget.js', 'schwa/index.js', 'ai/quiet.js', 'ai/media-worker.js', 'speech/access.js'].includes(file)) continue;
    for (const [, feature, rest] of code.matchAll(/(?:chargeFeature|charge|reserveSpeech|reserveFeature)\((?:tx, ?db, ?\w+|db, ?\w+|(?:req\.)?auth), ?'(\w+)'(.*)/g)) {
      const said = [...(/job: ?([^}]*)/.exec(rest)?.[1] ?? '').matchAll(/[?:] ?'(\w+)'|^'(\w+)'/g)].map((m) => m[1] ?? m[2]), jobs = said.length ? said : [FEATURE_JOB[feature]];
      for (const job of jobs) { started.add(job); if (feature === 'coach') continue; assert.equal(RESERVED_JOBS.has(job), keeps, `${file}: ${job}`); }
    }
  }
  assert.ok(started.size > 20, [...started].join());
  const ref = (path) => ({ path, get: async () => ({ get: () => (path === 'aiBudgets/2026-12' ? 60_000_000 : 0) }) }), db = { doc: ref }, tx = { get: (r) => r.get() }, on = { isAdmin: false, day: '2026-12-29', monthCapMicroUsd: 100_000_000 };
  assert.equal(await readMonth(tx, db, on, 'taskMake'), null); assert.equal(await readMonth(tx, db, { ...on, monthCapMicroUsd: undefined }, 'song'), null); assert.equal(await readMonth(tx, db, { ...on, isAdmin: true }, 'song'), null);
  assert.equal((await readMonth(tx, db, on, 'song')).left, 40_000_000);
  assert.equal(monthIsOut(440_000), false); assert.equal(monthIsOut(439_999), true); assert.equal(monthIsOut(500_000, 600_000), true);
  assert.equal(nextMonth(Date.parse('2026-12-29T10:00:00Z')), Date.parse('2027-01-01T00:00:00Z'));
  assert.match(monthOutWords(), /^The AI that all teachers share has been used up for this month\. It starts again on 1 \w+\./); assert.doesNotMatch(monthOutWords(true), /\$|you’ve/i);
  // What it cost us, worked or not; a call we don't know the price of keeps what was held.
  assert.equal(realCost([], 500), 0); assert.equal(realCost([{ costMicroUsd: 300 }, { costMicroUsd: 400 }], 500), 700); assert.equal(realCost([{ costMicroUsd: 300 }, { costMicroUsd: null }], 500), 500);
});
