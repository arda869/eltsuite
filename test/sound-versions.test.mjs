// Saving over a sound: learners have the whole old one or the whole new one, never a mix, whatever fails on the way.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = box(); globalThis.sessionStorage = box();
globalThis.window ??= Object.assign(new EventTarget(), { localStorage, sessionStorage, location: { search: '', hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } });
globalThis.location ??= window.location;
globalThis.document ??= Object.assign(new EventTarget(), { documentElement: { dataset: {}, style: {} }, createElement: () => ({ style: {} }), visibilityState: 'visible' });
globalThis.BroadcastChannel = class { postMessage() {} addEventListener() {} close() {} };
const mock = (f) => new URL(`./mock/${f}`, import.meta.url).pathname;
const alias = { 'firebase/app': mock('app.ts'), 'firebase/auth': mock('auth.ts'), 'firebase/firestore': mock('firestore.ts'), 'firebase/database': mock('database.ts'), 'firebase/functions': mock('functions.ts'), 'firebase-functions/v2/https': mock('server-shims.ts'), 'firebase-functions/v2/firestore': mock('server-shims.ts'), 'firebase-admin/firestore': mock('server-shims.ts'), 'firebase-admin/database': mock('server-shims.ts'), 'firebase-admin/auth': mock('server-shims.ts') };
const out = await build({ stdin: { contents: `export * from './src/lib/archive.ts'; export { carryMedia } from './src/lib/fullcopy.ts'; export { defaultSound } from './src/lib/phonAudio.ts'; export * as fs from 'firebase/firestore';`, resolveDir: process.cwd() }, alias, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', packages: 'external' });
const file = new URL('./.sound-versions.mjs', import.meta.url);
await writeFile(file, out.outputFiles[0].text);
let app; try { app = await import(file.href); } finally { await unlink(file); }
const { fs, saveSound, replaceSound, soundUrl, loadManifest, mediaIn, archiveAdd, archiveGet, changedSince, carryMedia, defaultSound } = app;

const U = 'teacher1', C = 'class1', PIECE = 450 * 1024;
const sound = (letter, pieces) => new Blob([letter.repeat(PIECE * (pieces - 1) + 10)], { type: 'audio/mpeg' });
const fault = (...l) => sessionStorage.setItem('mockfs-faults', JSON.stringify(l));
const heard = async (space, id, m) => { const t = await (await fetch(await soundUrl(space, id, m ?? await loadManifest(space, id)))).text(); return `${[...new Set(t)].join('')} ${t.length}`; };
const pieces = (space, id) => { const at = space.startsWith('user:') ? `users/${space.slice(5)}/media/` : `classes/${space}/media/`; return Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(at + id + '_p')).length; };
const setUp = async (n) => {
  const home = `user:${U}`, { mediaId } = await saveSound(home, sound('a', n), { title: 'Line', duration: 1, project: 'old tracks' });
  const id = await archiveAdd(U, { kind: 'audio', name: 'Line', folder: '', tags: [], size: 1, home: { classId: home, mediaId } });
  const inClass = await mediaIn(U, await archiveGet(U, id), C);
  return { home, mediaId, inClass, item: await archiveGet(U, id) };
};
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
const wait = () => new Promise((r) => setTimeout(r, 5));

test('a new version is whole in every place, and the old pieces go', async () => {
  const { home, mediaId, inClass, item } = await setUp(3);
  await replaceSound(U, item, sound('b', 2), { script: [], duration: 2, project: 'new tracks' });
  for (const [s, id] of [[home, mediaId], [C, inClass]]) { assert.equal(await heard(s, id), `b ${PIECE + 10}`); assert.equal(pieces(s, id), 2); assert.equal((await loadManifest(s, id)).project, 'new tracks'); }
  await wait();
  await replaceSound(U, await archiveGet(U, item.id), sound('c', 1), { script: [], duration: 2, project: 'x' });
  assert.equal(await heard(C, inClass), 'c 10'); assert.equal(pieces(C, inClass), 1);
});
test('when any piece is refused, learners still have the whole old sound and nothing is left behind', async () => {
  const { home, mediaId, inClass, item } = await setUp(3);
  for (const path of [`users/${U}/media/${mediaId}_p`, `classes/${C}/media/${inClass}_p`]) {
    fault({ op: 'set', path, count: 1, code: 'unavailable' }); await wait();
    await assert.rejects(replaceSound(U, item, sound('b', 3), { script: [], duration: 2, project: 'new tracks' }));
    fault(); await wait();
    for (const [s, id] of [[home, mediaId], [C, inClass]]) { assert.equal(await heard(s, id), `a ${PIECE * 2 + 10}`); assert.equal(pieces(s, id), 3); assert.equal((await loadManifest(s, id)).project, 'old tracks'); }
  }
});
test('the change-over itself refused: the old sound stays', async () => {
  const { mediaId, home, item } = await setUp(2);
  fault({ op: 'batch', path: `users/${U}/media/${mediaId}`, count: 1, code: 'unavailable' });
  await assert.rejects(replaceSound(U, item, sound('b', 2), { script: [], duration: 2 }));
  await wait(); fault();
  assert.equal(await heard(home, mediaId), `a ${PIECE + 10}`); assert.equal(pieces(home, mediaId), 2);
});
test('a player that was part way through the old sound never gets what is left of it', async () => {
  const { home, mediaId, item } = await setUp(3), old = await loadManifest(home, mediaId);
  await replaceSound(U, item, sound('b', 1), { script: [], duration: 2 });
  await assert.rejects(heard(home, mediaId, old));
});
test('a replaced sound is copied into another class whole', async () => {
  const { inClass, item } = await setUp(3);
  await replaceSound(U, item, sound('b', 2), { script: [], duration: 2 });
  const map = await carryMedia(C, 'class2', [{ media: inClass }]);
  assert.equal(await heard('class2', map[inClass]), `b ${PIECE + 10}`);
  assert.equal(await heard('class3', await mediaIn(U, await archiveGet(U, item.id), 'class3')), `b ${PIECE + 10}`);
});
test('when the tracks weren’t kept, the old ones don’t stay with the new sound', async () => {
  const { home, mediaId, item } = await setUp(1);
  await replaceSound(U, item, sound('b', 1), { script: [], duration: 2 });
  assert.equal((await loadManifest(home, mediaId)).project, undefined);
});
test('a new name is kept, in My Files and in every place', async () => {
  const { inClass, item } = await setUp(1);
  assert.equal(await replaceSound(U, item, sound('b', 1), { title: 'Better', script: [], duration: 2 }), 'Better');
  assert.equal((await archiveGet(U, item.id)).name, 'Better'); assert.equal((await loadManifest(C, inClass)).title, 'Better');
});
test('it is known when a newer version was saved after this one was opened', async () => {
  const { home, mediaId, item } = await setUp(1), opened = await loadManifest(home, mediaId);
  assert.equal(await changedSince(home, mediaId, opened), false);
  await replaceSound(U, item, sound('b', 1), { script: [], duration: 2 });
  assert.equal(await changedSince(home, mediaId, opened), true);
});
test('a sound that couldn’t be fetched is asked for again', async () => {
  const { home, mediaId } = await setUp(2);
  fault({ op: 'get', path: `users/${U}/media/${mediaId}_p1`, count: 1, code: 'unavailable' });
  await assert.rejects(heard(home, mediaId)); assert.equal(await heard(home, mediaId), `a ${PIECE + 10}`);
});
test('a sound of English that couldn’t be fetched is asked for again, and isn’t “no recording”', async () => {
  await fs.setDoc(fs.doc({}, 'phonemeAudio', 'RP_ship'), { data: 'data:audio/mpeg;base64,AA' });
  fault({ op: 'get', path: 'phonemeAudio/', count: 1, code: 'unavailable' });
  await assert.rejects(defaultSound('RP', 'ship')); assert.equal(await defaultSound('RP', 'ship'), 'data:audio/mpeg;base64,AA');
  assert.equal(await defaultSound('RP', 'none'), null);
});
test('a replaced sound in the bin closes to people without an account, with all its pieces', async () => {
  const { setOpen } = await import('../functions/media/public-media.js');
  const store = new Map([['classes/c1', { teacherId: U }], ['classes/c1/media/rec', { kind: 'audio', parts: 2, first: 1700, public: true }], ['classes/c1/media/rec_p1700', { part: 0, public: true }], ['classes/c1/media/rec_p1701', { part: 1, public: true }]]);
  const snap = (path) => ({ ref: ref(path), exists: store.has(path), data: () => store.get(path), get: (k) => store.get(path)?.[k] });
  const ref = (path) => ({ path, get: async () => snap(path), update: async (d) => void store.set(path, { ...store.get(path), ...d }), collection: (c) => ({ doc: (id) => ref(`${path}/${c}/${id}`) }) });
  const db = { doc: ref, getAll: async (...a) => a.filter((x) => x.path).map((x) => snap(x.path)), batch: () => { const l = []; return { update: (r, d) => l.push([r, d]), commit: async () => { for (const [r, d] of l) await r.update(d); } }; } };
  await setOpen(db, U, { home: { classId: 'c1', mediaId: 'rec' } }, false);
  assert.deepEqual([...store].filter(([k]) => k.includes('/media/')).map(([, v]) => v.public), [false, false, false]);
});
