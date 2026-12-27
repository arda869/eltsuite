// My Files shows what was done before it is kept, and the uploads and downloads panel says what is going on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (file) => { const r = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')); };
const { aheadOf, foldersAhead } = await load('src/lib/ahead.ts'), { jobsTitle } = await load('src/lib/fileJobs.ts');
const files = [{ key: 'a', name: 'A', folder: '' }, { key: 'b', name: 'B', folder: 'Term' }, { key: 'c', name: 'C', folder: 'Term/One' }, { key: 'd', name: 'D', folder: 'Term 2' }];

test('steps show in order: a new name, a move, gone', () => {
  const now = aheadOf(files, [{ id: 1, files: { a: { name: 'A2' }, d: { gone: true } } }, { id: 2, files: { a: { folder: 'Term' } } }]);
  assert.deepEqual(now[0], { key: 'a', name: 'A2', folder: 'Term' }); assert.deepEqual(now.map((f) => f.key), ['a', 'b', 'c']);
  assert.equal(files[0].name, 'A', 'the list itself is left alone');
});
test('a folder goes with all inside it, never with one whose name only starts the same', () => {
  const step = [{ id: 1, folders: [['Term', 'Old/Term']] }];
  assert.deepEqual(aheadOf(files, step).map((f) => f.folder), ['', 'Old/Term', 'Old/Term/One', 'Term 2']);
  assert.deepEqual(foldersAhead(['Term', 'Term 2', 'Term/One'], step), ['Old/Term', 'Old/Term/One', 'Term 2']);
  assert.deepEqual(aheadOf(files, [{ id: 1, folders: [['Term', null]] }]).map((f) => f.key), ['a', 'd']);
  assert.deepEqual(foldersAhead(['Term', 'Term 2', 'Term/One'], [{ id: 1, folders: [['Term', null]] }]), ['Term 2']);
});
test('the panel says what is going on, then how it ended', () => {
  const j = (way, state) => ({ id: 1, way, state, name: 'x', part: 0 });
  assert.equal(jobsTitle([j('up', 'going'), j('up', 'waiting'), j('up', 'done')]), 'Uploading 2 files');
  assert.equal(jobsTitle([j('down', 'going')]), 'Downloading 1 file');
  assert.equal(jobsTitle([j('up', 'done'), j('up', 'failed')]), '1 file couldn’t be added');
  assert.equal(jobsTitle([j('down', 'failed')]), '1 file couldn’t be downloaded');
  assert.equal(jobsTitle([j('up', 'done'), j('down', 'done')]), '1 file added, 1 file downloaded');
  assert.equal(jobsTitle([j('up', 'stopped')]), 'Cancelled');
  assert.equal(jobsTitle([j('up', 'going'), j('down', 'going'), j('down', 'waiting')]), 'Uploading 1 file, downloading 2 files');
  assert.equal(jobsTitle([j('copy', 'going')]), 'Making a copy…');
  assert.equal(jobsTitle([j('down', 'going'), j('copy', 'going'), j('copy', 'going')]), 'Downloading 1 file, making 2 copies…');
  assert.equal(jobsTitle([j('copy', 'done')]), '1 copy made');
  assert.equal(jobsTitle([j('copy', 'failed')]), '1 file couldn’t be copied');
  assert.equal(jobsTitle([j('up', 'failed'), j('copy', 'failed')]), '2 files couldn’t be saved');
});
