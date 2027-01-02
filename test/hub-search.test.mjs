import test from 'node:test';
import assert from 'node:assert/strict';
import { HUB_LEVELS, hubLevel, levelsWith, levelTyped, matchesHub, levelsCovered, levelsIn } from '../src/resourceHub/hubSearch.ts';

const any = { level: '', aim: '', time: '', online: false, interaction: '', prep: '', kind: '' };
const r = (o) => ({ title: 'Have you ever…?', focus: 'Present perfect for experience', summary: 'Find a classmate who has done each thing.', level: 'A2–B1', interaction: 'Whole class mingle', minutes: 35, prep: 'Print', mode: 'Face-to-face and online', ...o });

test('a level range covers every level in it', () => {
  assert.deepEqual(levelsCovered('A2–B1'), ['A2', 'B1']);
  assert.deepEqual(levelsCovered('A1-B2'), ['A1', 'A2', 'B1', 'B2']);
  assert.deepEqual(levelsCovered('B1'), ['B1']);
  assert.deepEqual(levelsIn('speaking c2 and B1'), ['C2', 'B1']);
});
test('level codes typed in search work', () => {
  assert.equal(matchesHub(r(), 'B1', any), true);
  assert.equal(matchesHub(r(), 'c2', any), false);
  assert.equal(matchesHub(r({ level: 'C2' }), 'C2 opinions', any), false);
  assert.equal(matchesHub(r({ level: 'C2', title: 'Strong opinions' }), 'C2 opinions', any), true);
});
test('filters always win over keywords', () => {
  // The keyword matches the title, but the level filter leaves it out.
  assert.equal(matchesHub(r(), 'present perfect', { ...any, level: 'C1' }), false);
  assert.equal(matchesHub(r(), 'present perfect', { ...any, level: 'A2' }), true);
  assert.equal(matchesHub(r({ mode: 'Face-to-face only' }), 'present', { ...any, online: true }), false);
  assert.equal(matchesHub(r(), '', { ...any, time: '30 minutes or less' }), false);
  assert.equal(matchesHub(r({ resourceType: 'lesson' }), '', { ...any, kind: 'Activities' }), false);
});
test('the Hub’s levels, with A2–B1 as a level of its own', () => {
  assert.deepEqual(HUB_LEVELS, ['A1', 'A2', 'A2–B1', 'B1', 'B2']);
  const at = (level, chosen) => matchesHub(r({ level }), '', { ...any, level: chosen });
  assert.deepEqual(['A2', 'A2–B1', 'B1', 'A2–B2'].map((l) => at(l, 'A2–B1')), [false, true, false, true]);
  assert.deepEqual(['A2', 'A2–B1', 'B1'].map((l) => at(l, 'A2')), [true, true, false]);
  assert.deepEqual(['A2-B1', 'a2/b1', 'A2–B1', 'C1'].map(hubLevel), ['A2–B1', 'A2–B1', 'A2–B1', 'C1']);
  assert.deepEqual(['a2-b1 questions', 'A2/B1', 'b1 opinions', 'opinions'].map(levelTyped), ['A2–B1', 'A2–B1', 'B1', '']);
});
test('only the levels that find something are offered, and the one chosen stays', () => {
  const have = (levels, now) => levelsWith(levels.map((level) => ({ level })), now);
  assert.deepEqual(have(['A2–B1', 'C1']), ['A2', 'A2–B1', 'B1', 'C1']); assert.deepEqual(have(['A1–B2']), HUB_LEVELS); assert.deepEqual(have(['B1'], 'B2'), ['B1', 'B2']); assert.deepEqual(have([]), []);
});
