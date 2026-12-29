// The lesson plan's plain logic (src/lib/lessonPlan.ts): what a stage is, who works with whom, time, what a copy
// takes and that AI only ever fills empty places. Run: node --test test/lesson-plan.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ entryPoints: ['src/lib/lessonPlan.ts'], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] });
const P = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const text = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const task = (id, more = {}) => ({ id, kind: 'task', title: id.toUpperCase(), instructions: '', content: text('x'), ...more });
const head = (id, title) => ({ id, kind: 'section', title });
const plan = (more = {}) => P.readPlan(more);

test('a section with its tasks is one stage; a task outside one is a stage of its own', () => {
  const s = P.stagesOf([task('a', { identity: { name: 'Warmer' } }), head('s1', 'Reading'), task('b'), task('c'), head('s2', 'Nothing yet')]);
  assert.deepEqual(s.map((x) => [x.id, x.name, x.section, x.rows.map((r) => r.no)]), [['a', 'Warmer', false, [1]], ['s1', 'Reading', true, [2, 3]]]);
  assert.equal(P.rowName(s[0], s[0].rows[0]), 'A', 'the task keeps its title under its activity type');
  assert.equal(P.rowName(s[1], s[1].rows[0]), 'B');
  assert.equal(P.rowName(...[P.stagesOf([task('z')])[0]].flatMap((x) => [x, x.rows[0]])), '', 'a stage already called that says it once');
});
test('other versions of a task and a blank first task are not stages', () => {
  const blank = { id: 'n', kind: 'task', title: '', instructions: '', starter: true, content: { type: 'doc', content: [{ type: 'paragraph' }] } };
  assert.deepEqual(P.stagesOf([blank]), []);
  const s = P.stagesOf([task('a', { family: 'a', variants: ['b'] }), task('b', { family: 'a' }), task('c')]);
  assert.deepEqual(s.map((x) => [x.id, x.rows[0].no]), [['a', 1], ['c', 2]]);
});
test('interaction: the task’s setting first, then what its instruction says, then how it starts', () => {
  const of = (more) => P.patternsOf(task('a', more));
  assert.deepEqual(of({ interaction: 'class' }), ['T–L']);
  assert.deepEqual(of({ interaction: 'own', instructions: 'Work in pairs.' }), ['L']);
  assert.deepEqual(of({ interaction: 'groups' }), ['L–L–L']);
  assert.deepEqual(of({ interaction: 'groups', instructions: 'Work in pairs.' }), ['L–L']);
  assert.deepEqual(of({ instructions: 'Work in pairs. Then talk as a class.' }), ['T–L', 'L–L']);
  assert.deepEqual(of({ instructions: 'Work in small groups.' }), ['L–L–L']);
  assert.deepEqual(of({ instructions: 'Complete the sentences.' }), ['L']);
  const [stage] = P.stagesOf([task('a', { interaction: 'own' })]);
  assert.deepEqual(P.wayOf(plan(), stage.rows[0]), ['L']);
  assert.deepEqual(P.wayOf(plan({ stages: { a: { interaction: ['L–L', 'T–L', 'nonsense'] } } }), stage.rows[0]), ['T–L', 'L–L'], 'the plan’s own choice wins, in one order');
});
test('time: totals, the line beside the lesson’s length and the running clock', () => {
  const s = P.stagesOf([head('s', 'One'), task('a'), task('b'), task('c')]);
  const p = plan({ stages: { a: { minutes: 10 }, b: { minutes: '45' }, c: { minutes: 15 } } });
  assert.equal(P.stageMinutes(p, s[0]), 70); assert.equal(P.totalMinutes(p, s), 70);
  assert.deepEqual(P.timeLine(70, 60), { text: 'This adds up to 70 minutes. The lesson is 60.', off: true });
  assert.equal(P.timeLine(60, 60).off, false); assert.deepEqual(P.timeLine(0, 60), { text: '', off: false });
  assert.match(P.timeLine(10, 60, 1).text, /One task has no time yet/);
  assert.deepEqual(P.runningClock(p, s, '23:30'), { a: '23:30', b: '23:40', c: '00:25' });
  assert.deepEqual(P.runningClock(plan({ stages: { a: { minutes: 10 } } }), s, '9.05'), { a: '09:05', b: '09:15' }, 'it stops rather than guess');
  assert.deepEqual(P.runningClock(p, s, ''), {});
  assert.equal(P.clockOf('25:00'), null); assert.equal(P.minutesOf(-3), null); assert.equal(P.minutesOf(''), null);
});
test('a saved plan is read whatever it lacks', () => {
  assert.deepEqual(P.readPlan(null), P.EMPTY_PLAN);
  const p = P.readPlan({ aim: 5, focus: ['Writing', 'Grammar', 'Nope'], stages: { a: { minutes: 'x' } }, language: [{ target: 'T' }], problems: 'no', facts: { teacher: ' ' } });
  assert.equal(p.aim, ''); assert.deepEqual(p.focus, ['Grammar', 'Writing']); assert.deepEqual(p.stages, { a: {} }); assert.equal(p.language[0].id, 'l0'); assert.deepEqual(p.facts, {});
  assert.equal(P.planWritten(P.EMPTY_PLAN), false); assert.equal(P.planWritten(plan({ stages: { a: { minutes: 5 } } })), true);
  assert.equal(P.wantsLanguage(plan({ focus: ['Reading'] })), false); assert.equal(P.wantsLanguage(plan({ focus: ['Vocabulary'] })), true);
  assert.deepEqual(P.factsOf(plan({ facts: { level: 'B2' } }), { level: 'B1', klass: 'Evening' }).level, 'B2');
});
test('a copy keeps the plan, its stages follow the copied tasks, and what is only this class’s stays', () => {
  const p = plan({ aim: 'talk', personal: 'mine', profile: 'Ana…', stages: { a: { aim: 'To a', minutes: 5 }, gone: { minutes: 9 } }, facts: { date: '1 May', start: '09:00', length: '60', klass: 'B1' } });
  const ids = { a: 'a2' };
  for (const to of ['same', 'other', 'colleague']) {
    const c = P.planForCopy(p, ids, to);
    assert.deepEqual(c.stages, { a2: { aim: 'To a', minutes: 5 } }); assert.equal(c.aim, 'talk'); assert.equal(c.facts.length, '60');
    assert.ok(!c.facts.date && !c.facts.start, 'a date is one lesson’s');
    assert.equal(c.profile, to === 'same' ? 'Ana…' : ''); assert.equal(c.personal, to === 'colleague' ? '' : 'mine'); assert.equal(!!c.facts.klass, to === 'same');
  }
});
test('AI fills only what is empty', () => {
  const s = P.stagesOf([task('a'), task('b')]);
  const item = { target: 'going to', sentence: 'I’m going to cook.', meaning: 'a plan', ccqs: 'Now? No.', form: 'be + going to', pron: '/ˈgənə/', use: 'neutral', problems: { form: { p: 'no be', s: 'finger drill' } } };
  const draft = { aim: 'AI aim', subaims: 'AI sub', assumptions: 'AI know', problems: [{ p: 'x', s: 'y' }, { p: '', s: '' }], language: [item], stages: [{ id: 'a', aim: 'To AI' }, { id: 'b', aim: 'To AI b' }, { id: 'zz', aim: 'not ours' }], tasks: [{ id: 'a', minutes: 3 }, { id: 'b', minutes: 20 }, { id: 'zz', minutes: 1 }] };
  const mine = plan({ focus: ['Grammar'], aim: 'my aim', stages: { a: { aim: 'To mine', minutes: 7 } }, language: [{ id: 'k', target: 'Going to', sentence: '', form: 'my form' }] });
  const before = structuredClone(mine), out = P.fillEmpty(mine, draft, s, () => 'new');
  assert.deepEqual(mine, before, 'the plan it was given is not changed');
  assert.equal(out.aim, 'my aim'); assert.equal(out.subaims, 'AI sub'); assert.deepEqual(out.problems, [{ p: 'x', s: 'y' }]);
  assert.deepEqual(out.stages, { a: { aim: 'To mine', minutes: 7 }, b: { aim: 'To AI b', minutes: 20 } });
  assert.equal(out.language.length, 1); assert.equal(out.language[0].id, 'k'); assert.equal(out.language[0].target, 'Going to'); assert.equal(out.language[0].form, 'my form'); assert.equal(out.language[0].sentence, item.sentence);
  assert.deepEqual(P.fillEmpty(plan(), draft, s, () => 'new').language, [], 'no analysis where the lesson has no language focus');
  assert.equal(P.fillEmpty(plan({ focus: ['Grammar'] }), draft, s, () => 'new').language[0].id, 'new');
  assert.equal(P.anyGap(P.gapsOf(out, s)), P.gapsOf(out, s).assumptions || P.gapsOf(out, s).language);
});
test('materials come from the lesson, each once', () => {
  const media = (kind, title) => ({ type: 'media', attrs: { kind, title, media: 'm1' } });
  const m = P.materialsIn([task('a', { content: { type: 'doc', content: [media('audio', 'At the airport'), media('audio', 'At the airport')] } })], [{ no: 1, taskId: 'a', title: 'Role cards', each: 'One set for each group' }]);
  assert.deepEqual(m, ['Worksheet 1: Role cards (one set for each group)', 'Recording: At the airport']);
  assert.deepEqual(P.materialsIn([task('a')], [{ no: 2, taskId: 'a', title: 'Roles', each: '', letter: 'B' }]), ['Worksheet 2 (Version B): Roles'], 'one that only Version B prints says so');
});
test('the time under the list of tasks: only when a task has minutes, and saying which have none', () => {
  const stages = P.stagesOf([head('s1', 'Reading'), task('a'), task('b', { family: 'b', variants: ['b2'] }), task('b2', { family: 'b' }), task('c')]);
  assert.deepEqual(P.timeSaid(P.lessonTime(plan(), stages)), []);
  assert.deepEqual(P.timeSaid(P.lessonTime(plan({ stages: { a: { minutes: 10 }, b: { minutes: 45 }, gone: { minutes: 5 } } }), stages)), ['About 55 minutes', '1 task has no time yet']);
  assert.deepEqual(P.timeSaid(P.lessonTime(plan({ stages: { a: { minutes: 10 }, b: { minutes: 5 }, c: { minutes: 5 } } }), stages)), ['About 20 minutes']);
});
