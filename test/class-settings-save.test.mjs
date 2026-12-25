// Saving the class settings changes only what was changed: two teachers can have them open at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'fs', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: "export const deleteField = () => 'DELETE';" })); } };
const out = await build({ entryPoints: ['src/lib/classSettings.ts'], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error' });
const { changedSettings } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const open = { name: 'B1', themeColor: 'plum', dates: { start: null, end: null }, teaching: { showMarker: true, seeLearners: true }, nicknames: { a: 'Mimi', b: 'Leo' }, meeting: { url: 'https://a.b', passcode: '1' }, learningProfile: { focus: 'x', age: 'adults' }, codes: [{ code: 'T' }] };

test('only the setting that changed is saved', () => {
  assert.deepEqual(changedSettings(open, { ...open, themeColor: 'teal' }), { themeColor: 'teal' });
  assert.deepEqual(changedSettings(open, structuredClone(open)), {});
});
test('one of several under the same heading leaves the others', () => {
  assert.deepEqual(changedSettings(open, { ...open, teaching: { showMarker: false, seeLearners: true }, dates: { start: '2027-01-01', end: null } }), { 'teaching.showMarker': false, 'dates.start': '2027-01-01' });
  assert.deepEqual(changedSettings(open, { ...open, nicknames: { b: 'Leon' } }), { 'nicknames.a': 'DELETE', 'nicknames.b': 'Leon' });
});
test('a meeting goes together, and a class with no learning profile yet gets a whole one', () => {
  const next = { ...open, meeting: { url: 'https://c.d', passcode: '1' }, learningProfile: { focus: 'y', age: 'adults' } };
  assert.deepEqual(changedSettings(open, next), { meeting: next.meeting, learningProfile: next.learningProfile });
  assert.deepEqual(changedSettings(open, next, { learningProfile: { focus: 'x', age: 'adults' } })['learningProfile.focus'], 'y');
});
