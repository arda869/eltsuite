// Cut, Copy and Paste in right-click menus: which go in the row at the top, and counting to the 25 uses after which
// the row has only its icons (src/lib/clipCount.ts, src/lib/clipUses.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents, plugins = []) => import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', plugins })).outputFiles[0].text).toString('base64') + '#' + Math.random());
const m = await load("export * from './src/lib/clipCount.ts'");
const row = (label) => ({ label });
const names = (l) => l.map((x) => (x === 'sep' ? '-' : x.label));

test('two or more go in the row, always in the same order; one alone stays where it is', () => {
  const both = m.splitClip([row('Play'), 'sep', row('Copy'), row('Cut'), 'sep', row('Delete')]);
  assert.deepEqual([names(both.clip), names(both.rest)], [['Cut', 'Copy'], ['Play', '-', 'Delete']]);
  const all = m.splitClip([row('Cut'), row('Copy'), row('Paste after'), 'sep', row('Select all')]);
  assert.deepEqual([names(all.clip), names(all.rest)], [['Cut', 'Copy', 'Paste after'], ['Select all']]);
  const one = m.splitClip([row('Reply'), row('Copy'), 'sep', row('Copy the link')]);
  assert.deepEqual([names(one.clip), names(one.rest)], [[], ['Reply', 'Copy', '-', 'Copy the link']]);
  // A line at the end, once what was under it has gone, goes too.
  assert.deepEqual(names(m.splitClip([row('Split here'), 'sep', row('Cut'), row('Copy')]).rest), ['Split here']);
});

test('what the device kept and what the profile says: the larger, and nothing odd', () => {
  assert.deepEqual(m.begin(null, undefined), { saved: 0, waiting: 0 });
  assert.deepEqual(m.begin({ saved: 5, waiting: 3 }, 15), { saved: 15, waiting: 3 });
  assert.deepEqual(m.begin({ saved: 'x', waiting: -2 }, NaN), { saved: 0, waiting: 0 });
});

// The counter itself, with stand-ins for Firestore and the browser.
const person = async ({ kept = {}, phone = false } = {}) => {
  const writes = [], store = { ...kept };
  globalThis.__clip = { writes, fail: false };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v) };
  globalThis.sessionStorage = { getItem: () => null };
  globalThis.window = { matchMedia: () => ({ matches: phone }) };
  const stub = { name: 'stub', setup(b) {
    b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'fs', namespace: 'stub' }));
    b.onResolve({ filter: /\.\/(firebase|learners|ask)$/ }, () => ({ path: 'none', namespace: 'stub' }));
    b.onLoad({ filter: /^fs$/, namespace: 'stub' }, () => ({ contents: "export const doc=(d,...p)=>p.join('/');export const getDoc=()=>{};export const increment=(n)=>n;export const updateDoc=(at,v)=>{if(__clip.fail)return Promise.reject(Error('refused'));__clip.writes.push([at,v.clipUses]);return Promise.resolve()};" }));
    b.onLoad({ filter: /^none$/, namespace: 'stub' }, () => ({ contents: 'export const db={};export const learnerEmail=0;export const learnerPassword=0;' }));
  } };
  return { u: await load("export * from './src/lib/clipUses.ts'", [stub]), writes, store };
};
const times = (n, f) => { for (let i = 0; i < n; i++) f(); };

test('icons only after 25 uses, with five small writes and none after', async () => {
  const { u, writes } = await person();
  u.clipUsed(); // nobody signed in
  u.clipPerson('t1', {}); times(24, u.clipUsed); assert.equal(u.clipIconsOnly(), false);
  u.clipUsed(); assert.equal(u.clipIconsOnly(), true);
  times(10, u.clipUsed);
  assert.deepEqual(writes, Array(5).fill(['users/t1', 5]));
});

test('another device goes on from the profile, and a reload from the device', async () => {
  const a = await person(); a.u.clipPerson('t1', { clipUses: 20 }); times(3, a.u.clipUsed); assert.deepEqual(a.writes, []);
  const b = await person({ kept: a.store }); b.u.clipPerson('t1', { clipUses: 20 }); times(2, b.u.clipUsed);
  assert.equal(b.u.clipIconsOnly(), true); assert.deepEqual(b.writes, [['users/t1', 5]]);
  // Someone else on the same computer starts from nothing.
  b.u.clipPerson('t2', {}); assert.equal(b.u.clipIconsOnly(), false);
});

test('a write that is refused says nothing and goes with the next five', async () => {
  const { u, writes } = await person(); u.clipPerson('t1', {});
  globalThis.__clip.fail = true; times(5, u.clipUsed); await new Promise((r) => setTimeout(r, 0));
  globalThis.__clip.fail = false; times(5, u.clipUsed);
  assert.deepEqual(writes, [['users/t1', 10]]);
});

test('larger text and phones keep the words', async () => {
  const { u } = await person(); u.clipPerson('t1', { clipUses: 25 }); assert.equal(u.clipIconsOnly(), true);
  for (const textSize of ['L', 'XL']) { u.clipPerson('t1', { clipUses: 25, textSize }); assert.equal(u.clipIconsOnly(), false); }
  u.clipPerson('t1', { clipUses: 25, textSize: 'S' }); assert.equal(u.clipIconsOnly(), true);
  const phone = await person({ phone: true }); phone.u.clipPerson('t1', { clipUses: 25 }); assert.equal(phone.u.clipIconsOnly(), false);
});
