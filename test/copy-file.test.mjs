// A copy of a file is whole: a plain file shows in lists and in Search once all of it is there, and one that couldn't be copied isn't left half made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { mediaExt } from '../src/lib/mediaExt.ts';

const out = 'test/.copy-file-built.mjs';
const F = globalThis.copyFileTest = { docs: {}, fail: '', binned: [] };
const stubs = {
  'firebase/firestore': `const F = globalThis.copyFileTest;
    export const doc = (_db, ...p) => ({ path: p.join('/'), id: p.at(-1) }); export const collection = doc;
    export const getDoc = async (r) => ({ data: () => F.docs[r.path] });
    export const getDocs = async (r) => { if (F.fail && r.path.endsWith(F.fail)) throw new Error('offline'); return { docs: Object.keys(F.docs).filter((k) => k.startsWith(r.path + '/')).map((k) => ({ id: k.split('/').pop(), data: () => F.docs[k] })) }; };
    export const setDoc = async (r, v) => { F.docs[r.path] = v; }; export const updateDoc = async (r, v) => { Object.assign(F.docs[r.path], v); }; export const serverTimestamp = () => 'now';`,
  './firebase': 'export const db = {};', '../collab/provider': 'export const copyState = async () => true, readState = async () => null, writeState = async () => {};',
  // What a lesson has with it: a plain file has none of it.
  './media': 'export const lessonSpace = (id) => `lesson:${id}`;', './fullcopy': 'export const carryMedia = async () => ({}), remap = (v) => v;', '../communicative/privatePictures': 'export const rehomeActivityPictures = async (v) => v;',
  './lessonPlanStore': 'export const fileLesson = () => [], loadPlan = async () => null, placePlan = async () => {};',
  './sharedDocs': `const F = globalThis.copyFileTest; export const newDocInFolder = null, setDocPath = null, removeSharedDoc = async (id) => { F.binned.push(id); };
    export const newSharedDoc = async (_me, kind, title) => { F.docs['sharedDocs/new'] = { kind, title, docKey: 'k', ...(kind === 'file' ? { uploadStatus: 'uploading' } : {}) }; return 'new'; };`,
};
await build({ entryPoints: ['src/lib/copyFile.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', plugins: [{ name: 'stubs', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: 'stub' } : undefined));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path] }));
} }] });
const { copyFile } = await import('./.copy-file-built.mjs');
await unlink(out);
const me = { uid: 'me', name: 'Me' }, file = { id: 'old', kind: 'file', title: 'notes.txt', owner: 'org', docKey: 'o', file: { name: 'notes.txt', type: 'text/plain', bytes: 3, parts: 1 } };

test('a copied plain file is ready, with its parts', async () => {
  F.docs = { 'sharedDocs/old/blob/p0': { part: 0, data: 'YWJj' } };
  assert.equal(await copyFile(file, me, null), 'new');
  assert.equal(F.docs['sharedDocs/new'].uploadStatus, 'ready');
  assert.equal(F.docs['sharedDocs/new/blob/p0'].data, 'YWJj');
});
test('a copy that stopped half way is put away and said', async () => {
  F.docs = {}; F.fail = 'blob';
  await assert.rejects(copyFile(file, me, null));
  assert.deepEqual(F.binned, ['new']);
  F.fail = '';
});
test('a sound or video is downloaded with the ending of what it is', () => {
  assert.deepEqual([['video/mp4', true], ['video/webm;codecs=vp9', true], ['video/quicktime', true], ['', true], ['audio/mpeg'], ['audio/mp4'], ['audio/wav'], ['']].map((a) => mediaExt(...a)), ['mp4', 'webm', 'mov', 'mp4', 'mp3', 'm4a', 'wav', 'mp3']);
});
test('a PDF whose new pages stopped half way is copied from the whole version kept before them', async () => {
  const at = 'sharedDocs/old/pdf/';
  F.docs = { [at + 'info']: { parts: 2, bytes: 6, rev: 7, pages: [], writing: 9, writingAt: 1 }, [at + 'p0']: { part: 0, data: 'NEW' }, [at + 'p1']: { part: 1, data: 'OLD1' }, [at + 'v7']: { rev: 7, parts: 2 }, [at + 'v7-0']: { data: 'OLD0' }, [at + 'v7-1']: { data: 'OLD1' }, [at + 'v7-o0']: { words: '[]' } };
  await copyFile({ ...file, kind: 'pdf', file: undefined }, me, null);
  const to = 'sharedDocs/new/pdf/';
  assert.deepEqual([F.docs[to + 'p0'].data, F.docs[to + 'p1'].data], ['OLD0', 'OLD1']);
  assert.equal(F.docs[to + 'info'].writing, undefined);
  assert.equal(Object.keys(F.docs).filter((k) => k.startsWith(to)).length, 3);
});
