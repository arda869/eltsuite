// No two files in one folder have one name, also when the names were read ahead, and a new file takes few trips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';

const out = 'test/.file-names-built.mjs';
const F = globalThis.fileNamesTest = { docs: {}, trips: [], before: null };
const stubs = {
  'firebase/firestore': `const F = globalThis.fileNamesTest, trip = async (t) => { F.trips.push(t); await new Promise((r) => setTimeout(r, 5)); };
    const snap = (path) => ({ ref: { path }, exists: () => path in F.docs, data: () => F.docs[path] && { ...F.docs[path] } });
    export const doc = (_db, ...p) => ({ path: p.join('/') }), collection = doc, where = (...w) => w, query = (c, w) => ({ ...c, w });
    export const getDoc = async (r) => { const s = snap(r.path), d = s.data(); await trip('get'); return { ...s, data: () => d }; };
    export const getDocs = async (q) => { const rows = Object.keys(F.docs).filter((k) => k.startsWith(q.path + '/')).map((k) => { const d = { ...F.docs[k] }; return { ref: { path: k }, data: () => d }; }); await trip('list'); return { docs: rows }; };
    export const runTransaction = async (_db, fn) => { const writes = []; const put = (r, d) => writes.push([r.path, d]);
      await fn({ get: async (r) => { await trip('get'); return snap(r.path); }, set: (r, d) => put(r, d), update: (r, d) => put(r, { ...F.docs[r.path], ...d }) }); await trip('write'); for (const [p, d] of writes) F.docs[p] = d; };`,
  './firebase': `export const db = {}, auth = { currentUser: { uid: 'me' } };`,
};
await build({ entryPoints: ['src/lib/fileNames.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', plugins: [{ name: 'stubs', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: 'stub' } : undefined));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path] }));
} }] });
const { writeNamedFile, readNamesAhead, forgetNames } = await import('./.file-names-built.mjs');
await unlink(out);

let n = 0;
const make = (title = 'Untitled minigame', path = '') => writeNamedFile({ path: `sharedDocs/n${++n}` }, { owner: 'me', path }, title, { owner: 'me', path }, true, true);
const start = (docs = {}) => { F.docs = docs; F.trips = []; forgetNames(); };
const rest = () => new Promise((r) => setTimeout(r, 40));
const names = () => Object.entries(F.docs).filter(([k]) => /^(sharedDocs|users)\//.test(k)).map(([, d]) => d.title ?? d.name).sort();

test('the lists are read together, after the version', async () => {
  start({ 'sharedDocs/a': { owner: 'me', title: 'Untitled minigame' }, 'users/me/archive/b': { name: 'untitled minigame (2)', folder: '' } });
  assert.equal(await make(), 'Untitled minigame (3)');
  assert.deepEqual(F.trips, ['get', 'list', 'list', 'get', 'write']);
});
test('with the names read ahead, making is the write alone, one after another too', async () => {
  start({ 'sharedDocs/a': { owner: 'me', title: 'Untitled minigame' } });
  readNamesAhead({ owner: 'me' }); readNamesAhead({ owner: 'me' }); await rest();
  assert.equal(F.trips.length, 3, 'read once'); F.trips = [];
  assert.equal(await make(), 'Untitled minigame (2)'); assert.equal(await make(), 'Untitled minigame (3)');
  assert.deepEqual(F.trips, ['get', 'write', 'get', 'write']);
});
test('a name taken since they were read ahead is caught', async () => {
  start(); readNamesAhead({ owner: 'me' }); await rest();
  // Another device makes a file: the folder's version goes on.
  const lock = async () => { await make(); return Object.keys(F.docs).find((k) => k.startsWith('fileNamespaces/')); };
  const key = await lock(); F.docs['sharedDocs/other'] = { owner: 'me', title: 'Untitled minigame (2)' }; F.docs[key] = { ...F.docs[key], version: F.docs[key].version + 1 };
  assert.equal(await make(), 'Untitled minigame (3)');
  assert.equal(new Set(names()).size, names().length);
});
test('a name that is free again is used again, and each folder has its own', async () => {
  start(); await make(); const [id] = Object.keys(F.docs).filter((k) => k.startsWith('sharedDocs/'));
  F.docs[id].deletedAt = 1; forgetNames();
  assert.equal(await make(), 'Untitled minigame'); assert.equal(await make(undefined, 'Autumn term'), 'Untitled minigame');
});
test('names that couldn’t be read ahead are read when they are needed', async () => {
  start({ 'sharedDocs/a': { owner: 'me', title: 'Untitled minigame' } });
  const docs = F.docs; Object.defineProperty(F, 'docs', { configurable: true, get() { throw new Error('offline'); } });
  readNamesAhead({ owner: 'me' }); await rest(); Object.defineProperty(F, 'docs', { configurable: true, writable: true, value: docs });
  assert.equal(await make(), 'Untitled minigame (2)');
});
