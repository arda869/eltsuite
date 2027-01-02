// Which ready lessons a class with no lesson yet is offered: its level or the nearest, and right for its ages.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/lib/readyLessons.ts'; export { LESSON_TEMPLATES } from './src/startPages/lessons.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { atItsLevel, pickReady, levelsToAsk, LESSON_TEMPLATES } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const hub = (id, level, more = {}) => ({ id, level, interaction: 'Pairs', ...more });
const HUB = [hub('a1', 'A1'), hub('a2', 'A2'), hub('a2b1', 'A2/B1'), hub('b1', 'B1'), hub('b2', 'B2')];
const ours = LESSON_TEMPLATES.filter((t) => t.ready).map((t) => ({ id: t.id, ...t.ready }));
const ids = (list, cls) => pickReady(list, { id: 'c', name: 'Class', ...cls }).map((x) => x.id);

test('the class’s level first, then the nearest, never two levels too high', () => {
  assert.deepEqual(ids(HUB, { level: 'B1' }), ['a2b1', 'b1', 'a2']);
  assert.deepEqual(ids(HUB, { level: 'A1' }), ['a1', 'a2', 'a2b1']);
  assert.deepEqual(ids(HUB, { level: 'C1' }), ['b2', 'a2b1', 'b1']);
  assert.deepEqual(ids(HUB, { level: 'C2' }), ['b2'], 'fewer when fewer suit it');
  assert.deepEqual(ids(HUB, { level: 'Mixed' }), ['a1', 'a2', 'a2b1'], 'any level for a mixed class');
  assert.deepEqual(ids([hub('b2', 'B2')], { level: 'A2' }), []);
});

test('Pre-A1 is a level under A1: nothing two levels higher, and it is said when none is at the class’s level', () => {
  assert.deepEqual(ids(HUB, { level: 'Pre-A1' }), ['a1']);
  assert.ok(!ids(ours, { level: 'Pre-A1' }).some((id) => ['grammar', 'vocabulary', 'first'].includes(id)), 'A2 is two levels too high');
  assert.equal(atItsLevel([hub('a1', 'A1')], { level: 'Pre-A1' }), false); assert.equal(atItsLevel([], { level: 'B1' }), false);
  assert.equal(atItsLevel([hub('a2', 'A2')], { level: 'A2' }), true); assert.equal(atItsLevel([], { level: 'Mixed' }), true);
  assert.deepEqual(levelsToAsk({ id: 'c', name: 'c', level: 'Pre-A1' }), [['A1']]);
});

test('children are offered only what somebody has checked is right for them', () => {
  const list = [...HUB, hub('kids', 'A2', { suits: { learners: ['young'] } }), hub('grown', 'A2', { suits: { learners: ['adults'] } })];
  for (const cls of [{ ages: 'under13' }, { learningProfile: { ageGroup: 'Young learners' } }, { ages: 'adults', learningProfile: { ageGroup: 'Young learners' } }]) assert.deepEqual(ids(list, { level: 'A2', ...cls }), ['kids'], JSON.stringify(cls));
  assert.deepEqual(ids(HUB, { level: 'B1', ages: 'under13' }), []);
  assert.deepEqual(ids(ours, { level: 'B1', ages: 'under13' }).sort(), ['grammar', 'vocabulary']);
  assert.ok(!ids(ours, { level: 'B1', ages: 'teens' }).includes('writing'), 'a message about work isn’t for teenagers');
});

test('one learner isn’t offered a lesson for a group, and a training class isn’t offered English lessons', () => {
  const list = [hub('groups', 'B1', { interaction: 'Small groups' }), hub('mingle', 'B1', { interaction: 'Mingle, Whole class' }), hub('pairs', 'B1')];
  assert.deepEqual(ids(list, { level: 'B1', learnerCount: 1 }), ['pairs']);
  assert.equal(ids(list, { level: 'B1', learnerCount: 0 }).length, 3);
  assert.ok(!ids(ours, { level: 'B1', learnerCount: 1 }).includes('first'));
  assert.deepEqual(ids(HUB, { level: 'B1', kind: 'training' }), []);
});

test('the Resource Hub is asked for the class’s level first, and for nothing too high', () => {
  const [first, ...rest] = levelsToAsk({ id: 'c', name: 'c', level: 'A2' });
  assert.ok(first.includes('A2') && first.includes('A2/B1') && !first.includes('A1'));
  assert.ok(rest.flat().includes('A1') && !rest.flat().includes('B2'));
  assert.equal(levelsToAsk({ id: 'c', name: 'c' }).length, 1);
});
