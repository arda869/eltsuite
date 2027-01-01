// While an app is off, nothing new of its kind is offered: + New everywhere, and Schwa's Show me. And a limit that is
// nearly full is on the organisation's Overview. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents, stubs) => {
  const stub = { name: 'stub', setup(b) {
    b.onResolve({ filter: new RegExp(stubs.map(([r]) => r).join('|')) }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs.find(([r]) => new RegExp(r).test(a.path))[1] }));
  } };
  const out = await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, format: 'esm', write: false, jsx: 'automatic', logLevel: 'error', plugins: stubs.length ? [stub] : [] });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
const { newFileRows, libraryCopyRows } = await load("export * from './src/lib/newFileMenu'", [['react/jsx-runtime', 'export const jsx = () => null, jsxs = jsx, Fragment = null'], ['FileIcon$', 'export const FileIcon = null'], ['tools/model$', "export const standsAlone = (k) => ['flash', 'write', 'talk', 'say', 'minigame', 'doc', 'pdf', 'survey'].includes(k)"]]);
const names = (off, more = {}) => newFileRows(() => {}, { on: (a) => !off.includes(a), ...more }).filter((r) => r !== 'sep').map((r) => r.label);

test('+ New leaves out what an app that is off makes, and nothing else', () => {
  const all = names([]);
  for (const [app, label] of [['minigames', 'Minigame'], ['surveys', 'Survey'], ['collab', 'Collab document']]) {
    assert.ok(all.includes(label), label); assert.deepEqual(names([app]), all.filter((x) => x !== label), app);
  }
  assert.deepEqual(names(['minigames', 'surveys', 'collab', 'lessons', 'files']), []);
});
test('only a folder that takes files from the device offers Upload files…', () => {
  assert.ok(!names([]).includes('Upload files…')); assert.ok(names([], { upload: () => {} }).includes('Upload files…'));
});
test('school files go straight to a class; a survey is added from the class', () => {
  const rows = (kind, toClass = () => {}) => libraryCopyRows({ kind }, () => {}, toClass).map((r) => r.label);
  for (const kind of ['lesson', 'doc', 'pdf', 'file', 'flash', 'minigame', 'write', 'talk', 'say']) assert.deepEqual(rows(kind), ['Copy to My Files', 'Add to a class…'], kind);
  assert.deepEqual(rows('survey'), ['Copy to My Files']); assert.deepEqual(rows('pdf', null), ['Copy to My Files'], 'Classes is off');
});

const { offFor } = await load("export { offFor } from './src/schwa/places'", []);
test('Schwa doesn’t show the way to an app that is off', () => {
  const on = (off) => (a) => a !== off;
  assert.equal(offFor(['@minigames'], on('minigames')), 'minigames'); assert.equal(offFor(['@files', 'Minigame'], on('minigames')), 'minigames');
  assert.equal(offFor(['@minigames'], on('surveys')), ''); assert.equal(offFor(['@collab', 'Share'], on('collab')), 'collab'); assert.equal(offFor([], on('files')), '');
});

const { appOffWords } = await load("export { appOffWords } from './src/pages/admin/askAppOff'", [['lib/ask$', 'export const ask = null']]);
test('the question before an app is turned off uses the app’s own word, and promises nothing about files where there are none', () => {
  const end = ' Nothing is deleted, and nothing changes for learners.';
  assert.equal(appOffWords({ k: 'collab', name: 'Collab' }), 'Teachers can’t open Collab or make new documents until you turn Collab on again. Documents they’ve already made still open, in classes and from saved links.' + end);
  assert.match(appOffWords({ k: 'pdf', name: 'PDF' }), /make new PDFs until .* PDFs they’ve already made/); assert.match(appOffWords({ k: 'surveys', name: 'Surveys' }), /make new ones until .* Surveys they’ve already made/);
  assert.equal(appOffWords({ k: 'schwa', name: 'Schwa' }), 'Teachers can’t open Schwa until you turn Schwa on again.' + end);
});

const { limitsNear } = await load("export { limitsNear } from './src/pages/admin/attention'", [
  ['lib/admin$', "export const LIMITS = [['teachers', 'teachers'], ['classes', 'classes'], ['learners', 'learners'], ['callMinutes', 'call minutes']].map(([k, unit]) => ({ k, unit })), orgLimit = (o, k) => o.limits[k] ?? null, orgUsed = (o, k) => o.used[k] ?? 0, libName = (o) => o.name + ' Files'"],
  ['(days|plans|no-teacher.js|/ui)$', 'export const localDay = () => "", spaceOf = () => 0, hasTeacher = () => true, GB = 1, daysSince = () => 0, millis = () => 0, plural = () => ""']]);
test('a limit that is nearly full or full is worth a look', () => {
  const near = (limits, used) => limitsNear({ name: 'Harbour School', limits, used }).map((a) => `${a.n ? `${a.n} ` : ''}${a.title}`);
  assert.deepEqual(near({ teachers: 8 }, { teachers: 7 }), ['1 more teacher before the limit']); assert.deepEqual(near({ teachers: 8 }, { teachers: 6 }), []);
  assert.deepEqual(near({ learners: 100, classes: 10 }, { learners: 95, classes: 10 }), ['No room for more classes', '5 more learners before the limit']);
  assert.deepEqual(near({ classes: 10 }, { classes: 9 }), ['1 more class before the limit']); assert.deepEqual(near({}, { teachers: 90 }), []); assert.deepEqual(near({ classes: 2 }, { classes: 1 }), []);
  // An invitation that waits has a place kept for it.
  const [full] = limitsNear({ name: 'Harbour School', limits: { teachers: 8 }, used: { teachers: 7 } }, 1);
  assert.equal(full.title, 'No room for more teachers'); assert.equal(full.text, 'Harbour School has 7 of 8 teachers, and 1 invitation is waiting. You can ask ELT Suite to raise the limit.');
  assert.match(limitsNear({ name: 'Harbour School', limits: { callMinutes: 600 }, used: { callMinutes: 600 } })[0].text, /^Harbour School has used 600 of 600 call minutes this month\./);
});
