// The page a teacher watches: only real differences are marked, Stop ends only the caller’s own job, and every
// kind of question an import can make can be drawn while it is being written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';
import { stopJob } from '../../functions/ai/stop-job.js';
import { importView } from '../../functions/ai/live-job-views.js';
import { cleanDraft } from '../../functions/ai/live-views.js';
import { asImportModel, importElements, importLesson } from './import-types-fixture.mjs';

const root = new URL('../../', import.meta.url).pathname;
const built = await build({ stdin: { contents: "export * from './src/ai/live/compare.ts';", resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', write: false, define: { 'import.meta.env': '{}' } });
const target = new URL(`./.live-compare-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { compareContent, compareText, withArrivals } = await import(target.href);
await unlink(target);

const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] }), doc = (...content) => ({ type: 'doc', content });
const marks = node => [...(node.marks ?? []).filter(m => m.type === 'aiLive').map(m => m.attrs.k + ':' + node.text), ...(node.content ?? []).flatMap(marks)];
const plain = node => node.type === 'text' ? node.text : (node.content ?? []).map(plain).join('');

test('the same page has no changes', () => {
  assert.deepEqual(compareContent(doc(p('One.'), p('Two.')), doc(p('One.'), p('Two.'))).steps, []);
  assert.deepEqual(compareText('One.', 'One.', new Set(), '').steps, []);
});
test('only the words that really changed are crossed out and written', () => {
  const from = doc(p('People were wait in a long line.'), p('Nothing here changed.')), to = doc(p('People were waiting in a long line.'), p('Nothing here changed.'));
  const { steps } = compareContent(from, to);
  assert.equal(steps.length, 1);
  assert.match(steps[0].was, /wait/); assert.match(steps[0].now, /waiting/);
  const done = compareContent(from, to, new Set(steps.map(s => s.key))).content, words = marks(done);
  assert.ok(words.some(w => w.startsWith('old:') && w.includes('wait')) && words.some(w => w.startsWith('fresh:') && w.includes('waiting')), words.join(' | '));
  assert.ok(!words.some(w => w.includes('Nothing')), 'words that stayed are not marked');
});
test('a part taken out or added is a change of its own', () => {
  assert.equal(compareContent(doc(p('One.'), p('Two.')), doc(p('One.'))).steps.length, 1);
  assert.equal(compareContent(doc(p('One.')), doc(p('One.'), p('A new last line.'))).steps.length, 1);
});
test('words that arrive are the draft’s own words, in order', () => {
  const runs = new Map();
  withArrivals(doc(p('Last Friday')), runs, 0, true);
  const next = withArrivals(doc(p('Last Friday, Mina opened a stall.')), runs, 300, true);
  assert.equal(plain(next), 'Last Friday, Mina opened a stall.');
});

function fakeDb(rows) {
  const db = { doc: path => ({ path }), runTransaction: work => work({ get: async ref => ({ exists: ref.path in rows, get: k => rows[ref.path]?.[k] }), update: (ref, value) => Object.assign(rows[ref.path], value) }) };
  return db;
}
test('Stop ends the teacher’s own running job, and nothing else', async () => {
  const rows = { 'aiPrivate/me/jobs/a1': { status: 'running' }, 'aiPrivate/me/jobs/resource_b2': { status: 'running' }, 'aiPrivate/me/jobs/c3': { status: 'completed' }, 'aiPrivate/other/jobs/d4': { status: 'running' } };
  const db = fakeDb(rows);
  assert.deepEqual(await stopJob({ db, uid: 'me', requestId: 'a1' }), { stopped: true });
  assert.equal(rows['aiPrivate/me/jobs/a1'].status, 'failed'); assert.equal(rows['aiPrivate/me/jobs/a1'].failureCode, 'stopped');
  assert.deepEqual(await stopJob({ db, uid: 'me', requestId: 'b2' }), { stopped: true });
  assert.deepEqual(await stopJob({ db, uid: 'me', requestId: 'c3' }), { stopped: false }); assert.equal(rows['aiPrivate/me/jobs/c3'].status, 'completed', 'a finished job stays finished');
  assert.deepEqual(await stopJob({ db, uid: 'me', requestId: 'd4' }), { stopped: false }); assert.equal(rows['aiPrivate/other/jobs/d4'].status, 'running', 'another teacher’s job is untouched');
  for (const bad of ['../other/jobs/d4', '', null, 'a/b', 'x'.repeat(101)]) assert.deepEqual(await stopJob({ db, uid: 'me', requestId: bad }), { stopped: false });
});

test('every kind an import can make is drawn, finished and half-finished', () => {
  const view = importView({ lesson: true });
  for (const [kind, element] of Object.entries(importElements)) {
    const model = asImportModel(importLesson([element]));
    for (const value of [model, importLesson([element])]) {
      const page = cleanDraft(view(value, null));
      assert.ok(page?.parts[0]?.content?.content?.length, `${kind}: finished`);
      assert.doesNotThrow(() => view(value, ['tasks', 0, 'inlineElements', 0]), `${kind}: while it is written`);
    }
  }
});
