// The place in a longer recording, kept on the device for each person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/media/places.ts'], bundle: true, write: false, format: 'esm', plugins: [{ name: 's', setup(b) { b.onResolve({ filter: /firebase$/ }, (a) => ({ path: a.path, namespace: 's' })); b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export const auth=globalThis.who' })); } }] });
globalThis.who = { currentUser: { uid: 'mia' } }; const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) };
const { keepPlace, placeOf } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
test('a longer recording goes on from its place, for that person', () => {
  keepPlace('a', 72.34, 200); assert.equal(placeOf('a', 200), 72.3); who.currentUser.uid = 'leo'; assert.equal(placeOf('a', 200), 0); who.currentUser.uid = 'mia'; assert.equal(placeOf('a', 200), 72.3);
});
test('a short one, one just begun and one that had nearly ended begin again', () => { keepPlace('b', 30, 59); assert.equal(placeOf('b', 59), 0); keepPlace('b', 3, 200); assert.equal(placeOf('b', 200), 0); keepPlace('a', 196, 200); assert.equal(placeOf('a', 200), 0); });
test('fifty at most, and nothing for somebody who isn’t signed in', () => { for (let i = 0; i < 60; i++) keepPlace('r' + i, 20, 100); assert.equal(Object.keys(JSON.parse(box.get('ll.places.mia'))).length, 50); who.currentUser = null; const n = box.size; keepPlace('z', 20, 100); assert.equal(box.size, n); assert.equal(placeOf('z', 100), 0); });
