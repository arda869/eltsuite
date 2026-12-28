// Copying, sharing and reading a whole lesson: its tasks go side by side, so a long lesson takes few trips to the
// database that wait for each other, everything still arrives in its order, and a failure leaves no half lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const kept = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = kept(); globalThis.sessionStorage = kept();
globalThis.window ??= Object.assign(new EventTarget(), { localStorage, setInterval: (...a) => setInterval(...a).unref(), clearInterval, setTimeout, clearTimeout, location: { search: '', hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } });
globalThis.location ??= window.location;
globalThis.document ??= Object.assign(new EventTarget(), { documentElement: { dataset: {}, style: {} }, createElement: () => ({ style: {} }), visibilityState: 'visible' });
globalThis.BroadcastChannel = class { postMessage() {} addEventListener() {} close() {} };
const mock = (f) => new URL(`./mock/${f}`, import.meta.url).pathname;
const alias = { 'firebase/app': mock('app.ts'), 'firebase/auth': mock('auth.ts'), 'firebase/firestore': mock('firestore.ts'), 'firebase/database': mock('database.ts'), 'firebase/functions': mock('functions.ts'), 'firebase-functions/v2/https': mock('server-shims.ts'), 'firebase-functions/v2/firestore': mock('server-shims.ts'), 'firebase-admin/firestore': mock('server-shims.ts'), 'firebase-admin/database': mock('server-shims.ts'), 'firebase-admin/auth': mock('server-shims.ts') };
const out = await build({ stdin: { contents: `export { saveUpload } from './src/lib/uploadToFiles.ts'; export { atOnce, inOrder, oneByOne } from './src/lib/atOnce.ts'; export { importBundle, lessonBundle } from './src/lib/fullcopy.ts'; export { addLearners } from './src/lib/learners.ts'; export { takeRooms } from './src/lib/calls.ts'; export { auth } from './src/lib/firebase.ts'; export { copying, jobOf, jobsNow, NOT_COPIED } from './src/lib/fileJobs.ts'; export { copyLesson, copyTasks } from './src/lib/copy.ts'; export { gatherLesson, appendTasksFromImport } from './src/lib/transfer.ts'; export { createShare, refreshShare, shareTasks, stopShare, readShare, copyLessonInto } from './src/lib/sharing.ts'; export { addToClass } from './src/lib/lessonFiles.ts'; export { copySharedMaterial } from './src/lib/copySharedMaterial.ts'; export { prefetchKeys, cachedKey } from './src/lib/tasks.ts'; export * as fs from 'firebase/firestore';`, resolveDir: process.cwd() }, alias, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', packages: 'external' });
const file = new URL(`./.side-${process.pid}.mjs`, import.meta.url);
await writeFile(file, out.outputFiles[0].text);
let app; try { app = await import(file.href); } finally { await unlink(file); }
const { fs } = app, db = {}, at = (...p) => fs.doc(db, ...p), N = 12, LAG = 80;
const gap = (i, answers) => ({ type: 'doc', content: [{ type: 'image', attrs: { src: `media:pic${i}` } }, { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g' + i, ...(answers ? { answers: ['a' + i] } : {}) } }] }] });
for (const c of ['one', 'two', 'three', 'four']) await fs.setDoc(at('classes', c), { name: c, teacherId: 'teacher1' });
await fs.setDoc(at('classes', 'one', 'items', 'long'), { title: 'Long', type: 'lesson', order: 0 });
for (let i = 0; i < N; i++) {
  const t = ['classes', 'one', 'items', 'long', 'tasks', 't' + i];
  await fs.setDoc(at('classes', 'one', 'media', 'pic' + i), { data: 'data:image/png;base64,' + i, type: 'image/png', size: 9 });
  await fs.setDoc(at(...t), { kind: 'task', title: 'Task ' + i, instructions: '', content: gap(i), order: i, hidden: false, locked: false });
  await fs.setDoc(at(...t, 'private', 'key'), { ['g' + i]: { kind: 'gap', answers: ['a' + i] } });
  await fs.setDoc(at(...t, 'private', 'notes'), { text: 'Note ' + i, doc: null });
}
/** Runs it with a slow database: what it gave, and how many trips had to wait for one before them. */
async function rounds(run) {
  globalThis.__trips = []; sessionStorage.setItem('mockfs-lag', String(LAG));
  let gave; try { gave = await run(); } finally { sessionStorage.setItem('mockfs-lag', '0'); }
  let n = 0, last = -Infinity;
  for (const t of globalThis.__trips.map((x) => x.at).sort((a, b) => a - b)) if (t - last > LAG * 0.6) { n++; last = t; }
  return { gave, n, trips: globalThis.__trips.length };
}
const few = (r, most, what, t) => { t.diagnostic(`${what}: ${r.n} trips one after another, ${r.trips} in all`); assert.ok(r.n <= most, `${what}: ${r.n} trips one after another, ${most} at most`); };
/** Every task is there once, in order, with its own answer, note and picture. */
async function whole(c, item, notes = true) {
  const { tasks } = await app.gatherLesson(c, item);
  assert.deepEqual(tasks.map((t) => t.title), Array.from({ length: N }, (_, i) => 'Task ' + i));
  for (const [i, t] of tasks.entries()) {
    const [img, p] = t.content.content;
    assert.deepEqual(p.content[0].attrs.answers, ['a' + i]); if (notes) assert.equal(t.notes, 'Note ' + i);
    assert.equal((await fs.getDoc(at('classes', c, 'media', img.attrs.src.slice(6)))).data()?.data, 'data:image/png;base64,' + i, 'its own picture');
  }
}

test('several at once: in order, never too many, and nothing goes on after a failure is told', async () => {
  let now = 0, most = 0;
  const got = await app.atOnce([5, 1, 3, 2, 4], async (x, i) => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, x)); now--; return [i, x]; }, 2);
  assert.deepEqual(got, [[0, 5], [1, 1], [2, 3], [3, 2], [4, 4]]); assert.equal(most, 2); assert.deepEqual(await app.atOnce([], async () => 1), []);
  const done = [];
  await assert.rejects(app.atOnce([1, 2, 3, 4, 5], async (x) => { await new Promise((r) => setTimeout(r, x * 5)); if (x === 1) throw new Error('no'); done.push(x); }, 2), /no/);
  assert.deepEqual(done, [2], 'the one already going is waited for, and no more start');
});
test('the answers of a lesson’s other tasks are read ahead a few at a time, and no more once the teacher has gone', async (t) => {
  const ids = Array.from({ length: N }, (_, i) => 't' + i); let left = false;
  const gone = await rounds(async () => { const read = app.prefetchKeys('one', 'long', ids, () => left); await new Promise((r) => setTimeout(r, LAG / 2)); left = true; await read; });
  assert.equal(gone.trips, 10, 'five tasks, their answers and their cards'); assert.equal(app.cachedKey('one', 'long', 't5'), undefined);
  const r = await rounds(() => app.prefetchKeys('one', 'long', ids, () => false)); few(r, 2, 'answers ahead', t); assert.equal(r.trips, 14, 'none is read twice');
  for (const [i, id] of ids.entries()) assert.deepEqual(app.cachedKey('one', 'long', id), { ['g' + i]: { kind: 'gap', answers: ['a' + i] } });
});
test('a lesson read to print', async (t) => few(await rounds(() => app.gatherLesson('one', 'long')), 5, 'read', t));
test('a lesson copied to another class', async (t) => { const r = await rounds(() => app.copyLesson('one', 'long', 'two')); await whole('two', r.gave); few(r, 18, 'copy', t); });
test('tasks copied into another lesson keep their order', async () => {
  const ids = await app.copyTasks('one', 'long', ['t3', 't1', 't7'], 'three', 'other');
  assert.deepEqual((await app.gatherLesson('three', 'other')).tasks.map((x) => [x.id, x.title]), [[ids[0], 'Task 3'], [ids[1], 'Task 1'], [ids[2], 'Task 7']]);
});
test('a picture that can’t be read: no lesson is made', async () => {
  const before = (await fs.getDocs(fs.collection(db, 'classes', 'three', 'items'))).size;
  sessionStorage.setItem('mockfs-lag', '5'); sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'classes/one/mediaScripts/pic5', count: 1, delay: 0, code: 'unavailable' }]));
  try { await assert.rejects(app.copyLesson('one', 'long', 'three'), (e) => e.code === 'unavailable' && /couldn’t copy “Task 5”, so there is no copy yet/.test(e.message)); } finally { sessionStorage.removeItem('mockfs-faults'); sessionStorage.setItem('mockfs-lag', '0'); }
  assert.equal((await fs.getDocs(fs.collection(db, 'classes', 'three', 'items'))).size, before);
});
test('shared as a link, copied by a colleague, and no longer shared', async (t) => {
  const r = await rounds(() => app.createShare({ owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Long', mode: 'link', people: [], notes: true, src: { classId: 'one', itemId: 'long' }, item: { type: 'lesson' } }));
  const tasks = await app.shareTasks(r.gave); assert.deepEqual(tasks.map((x) => x.order), Array.from({ length: N }, (_, i) => i)); few(r, 20, 'share', t);
  const share = await app.readShare(r.gave); assert.equal(share.count, N);
  const c = await rounds(() => app.copyLessonInto(share, tasks, 'four')); await whole('four', c.gave); few(c, 14, 'copy of a share', t);
  few(await rounds(() => app.stopShare(r.gave)), 9, 'stop sharing', t);
  for (const sub of ['tasks', 'media']) assert.ok((await fs.getDocs(fs.collection(db, 'shares', r.gave, sub))).empty);
  assert.equal(await app.readShare(r.gave), null);
});
test('a lesson file added to a class', async (t) => {
  const rows = Array.from({ length: N }, (_, i) => ({ id: 'r' + i, order: i, kind: 'task', title: 'Task ' + i, instructions: '', content: { type: 'doc', content: gap(i, true).content.slice(1) }, teacherNotes: 'Note ' + i }));
  const r = await rounds(() => app.addToClass('file1', rows, { id: 'three', name: 'three' }, 'Long', 'lesson', 'online'));
  const { tasks } = await app.gatherLesson('three', r.gave); assert.deepEqual(tasks.map((x) => [x.title, x.notes]), rows.map((x) => [x.title, x.teacherNotes])); few(r, 11, 'add', t);
});

const fault = async (f, run) => {
  sessionStorage.setItem('mockfs-lag', '5'); sessionStorage.setItem('mockfs-faults', JSON.stringify([{ count: 1, delay: 0, code: 'unavailable', ...f }]));
  try { return await run(); } finally { sessionStorage.removeItem('mockfs-faults'); sessionStorage.setItem('mockfs-lag', '0'); }
};
const under = (c) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(`classes/${c}/items/`)).sort();
test('a write that fails half way: nothing of the copy is left, and Try again makes it whole', async () => {
  const c = 'five'; await fs.setDoc(at('classes', c), { name: c, teacherId: 'teacher1' });
  const parts = [], open = [];
  await fault({ op: 'batch', path: `classes/${c}/items` }, async () => {
    const made = await app.copying('Long', (at) => app.copyLesson('one', 'long', c, { at: (p) => (parts.push(p), at(p)) }), (id) => open.push(id), app.NOT_COPIED);
    assert.equal(made, null, 'it says it could not be made');
  });
  assert.deepEqual(under(c), []);
  const job = app.jobsNow().find((j) => j.name === 'Long'); assert.equal(job.state, 'failed'); assert.match(job.why, /^We couldn’t copy “Task \d+”, so there is no copy yet\. The original hasn’t changed\. Check your connection and try again\.$/);
  job.again(); for (let k = 0; k < 200 && app.jobOf(job.id).state !== 'done'; k++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(app.jobOf(job.id).state, 'done'); assert.equal(open.length, 1); await whole(c, open[0]);
  assert.equal(parts.at(-1), 1); assert.ok(parts.some((p) => p > 0.2 && p < 0.9), 'and it says how far it is');
});
test('a picture that can’t be reached is never left out without a word', async () => {
  const id = await app.createShare({ owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Long', mode: 'link', people: [], notes: true, src: { classId: 'one', itemId: 'long' }, item: { type: 'lesson' } });
  const share = await app.readShare(id), tasks = await app.shareTasks(id), before = under('four');
  await fault({ op: 'get', path: `shares/${id}/media/pic7` }, () => assert.rejects(app.copyLessonInto(share, tasks, 'four')));
  assert.deepEqual(under('four'), before);
  // And a link is not left to half a lesson.
  const links = () => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => /^shares\/[^/]+$/.test(k)).length, had = links();
  await fault({ op: 'get', path: 'classes/one/media/pic3' }, () => assert.rejects(app.createShare({ owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Long', mode: 'link', people: [], notes: true, src: { classId: 'one', itemId: 'long' }, item: { type: 'lesson' } })));
  assert.equal(links(), had);
});
test('updating what is shared: the link has the lesson as it was or as it is now, never some of each', async (t) => {
  const c = 'six', lesson = ['classes', c, 'items', await app.copyLesson('one', 'long', (await fs.setDoc(at('classes', c), { name: c, teacherId: 'teacher1' }), c))];
  const id = await app.createShare({ owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Long', mode: 'link', people: [], notes: true, src: { classId: c, itemId: lesson[3] }, item: { type: 'lesson' } });
  const read = async () => ({ tasks: (await app.shareTasks(id)).map((x) => x.data.title), count: (await app.readShare(id)).count }), was = await read(); assert.equal(was.tasks.length, N);
  // Since then: two tasks renamed, one deleted, one more.
  const rows = (await fs.getDocs(fs.query(fs.collection(db, ...lesson, 'tasks'), fs.orderBy('order')))).docs;
  for (const i of [0, 9]) await fs.updateDoc(rows[i].ref, { title: 'Newer ' + i });
  await fs.deleteDoc(rows[4].ref); await fs.setDoc(at(...lesson, 'tasks', 'more'), { kind: 'task', title: 'One more', instructions: '', content: { type: 'doc', content: [] }, order: 40 });
  const now = was.tasks.map((x, i) => (i === 0 || i === 9 ? 'Newer ' + i : x)).filter((_, i) => i !== 4).concat('One more');
  for (const f of [{ op: 'batch', path: `shares/${id}` }, { op: 'get', path: `classes/${c}/media` }]) {
    await fault(f, async () => assert.rejects(app.refreshShare(await app.readShare(id)))); assert.deepEqual(await read(), was, 'as it was when the update fails');
  }
  // Whoever opens the link while it is updated.
  const seen = new Set(), stop = fs.onSnapshot(fs.collection(db, 'shares', id, 'tasks'), (x) => seen.add(x.docs.map((d) => d.data()).sort((a, b) => a.order - b.order).map((d) => d.data.title).join('|')));
  await new Promise((r) => setTimeout(r, 20)); const r = await rounds(async () => app.refreshShare(await app.readShare(id))); await new Promise((r) => setTimeout(r, 20)); stop();
  assert.deepEqual(await read(), { tasks: now, count: N }); assert.deepEqual([...seen], [was.tasks.join('|'), now.join('|')]); few(r, 18, 'update', t);
});
test('what a colleague shared, into My Files: all of it, or no file', async (t) => {
  const id = await app.createShare({ owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Long', mode: 'link', people: [], notes: true, src: { classId: 'one', itemId: 'long' }, item: { type: 'lesson' } });
  const share = await app.readShare(id), tasks = await app.shareTasks(id), me = { uid: 'mia', name: 'Mia' };
  const mine = () => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, d]) => /^sharedDocs\/[^/]+$/.test(k) && d.owner === 'mia' && !d.deletedAt).map(([k]) => k);
  await fault({ op: 'batch', path: 'sharedDocs' }, () => assert.rejects(app.copySharedMaterial(share, tasks, me), /couldn’t copy “Task/)); assert.deepEqual(mine(), []);
  const r = await rounds(() => app.copySharedMaterial(share, tasks, me)); assert.deepEqual(mine().map((k) => k.replace('sharedDocs', '/doc')), [r.gave]); few(r, 18, 'into My Files', t);
  const { tasks: got } = await app.gatherLesson('file:' + r.gave.slice(5), ''); assert.deepEqual(got.map((x) => [x.title, x.notes]), Array.from({ length: N }, (_, i) => ['Task ' + i, 'Note ' + i]));
});
test('pictures three at a time are listed in the order they were chosen', async () => {
  let now = 0, most = 0; const listed = [];
  await app.inOrder([30, 5, 20, 1, 10, 2], async (ms, i, turn) => {
    most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, ms));
    if (i === 1) { now--; throw new Error('not a picture'); }
    await turn(); listed.push(i); now--;
  }).catch(() => {});
  assert.equal(most, 3); assert.deepEqual(listed.slice(0, 2), [0, 2]);
});
test('a list where one fails: with `strict`, nothing after it is put in', async () => {
  const listed = [];
  await assert.rejects(app.inOrder([20, 5, 1, 1], async (ms, i, turn) => { await new Promise((r) => setTimeout(r, ms)); await turn(); if (i === 1) throw new Error('full'); listed.push(i); }, 4, true), /full/);
  assert.deepEqual(listed, [0]);
});
test('a lesson kept as a file, and put in a class from one', async (t) => {
  const kept = await rounds(() => app.lessonBundle('one', 'long')); few(kept, 13, 'keep as a file', t);
  assert.deepEqual(kept.gave.tasks.map((x) => x.data.title), Array.from({ length: N }, (_, i) => 'Task ' + i));
  await fs.setDoc(at('classes', 'filed'), { name: 'filed', teacherId: 'teacher1' });
  const r = await rounds(() => app.importBundle('filed', JSON.parse(JSON.stringify(kept.gave)))); await whole('filed', r.gave); few(r, 10, 'put in from a file', t);
});
test('a class’s learners are added a few at a time, in the teacher’s order, each with an account', async (t) => {
  const c = { id: 'names', name: 'names', classCode: 'NAMES1', teacherId: 'teacher1' }; await fs.setDoc(at('classes', c.id), { ...c, learnerCount: 0 }); await fs.setDoc(at('classCodes', c.classCode), { classId: c.id, roster: [] });
  const names = Array.from({ length: 12 }, (_, i) => 'Learner ' + i), r = await rounds(() => app.addLearners(c, names));
  assert.deepEqual(r.gave.map((x) => x.name), names); assert.deepEqual((await fs.getDoc(at('classCodes', c.classCode))).data().roster.map((x) => x.name), names);
  assert.equal((await fs.getDoc(at('classes', c.id))).data().learnerCount, 12); few(r, 16, 'twelve learners', t);
});
test('group rooms are asked for together', async () => {
  for (let i = 0; i < 9; i++) await fs.setDoc(at('callRooms', 'g' + i), { state: 'free', url: 'https://example.test/g' + i });
  app.auth.currentUser ??= { uid: 'teacher1' };
  const whats = ['a', 'b', 'c'].map((g) => `breakout:one:${g}`), r = await rounds(() => app.takeRooms(whats));
  assert.equal(new Set(r.gave.map((x) => x.name)).size, 3);
  assert.deepEqual(await Promise.all(r.gave.map(async (x) => (await fs.getDoc(at('callRooms', x.name))).data().for)), whats);
});
test('files go up together, but take their names one after another, also past one that fails or needs none', async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), names = app.oneByOne(5), named = []; let now = 0;
  await app.inOrder([20, 1, 1, 10, 1], async (ms, i) => {
    try { await wait(ms); if (i === 1 || i === 2) return; await names.step(i, async () => { assert.equal(now++, 0, 'one at a time'); await wait(3); now--; named.push(i); }); } finally { names.past(i); }
  });
  assert.deepEqual(named, [0, 3, 4]);
  const all = app.oneByOne(4), said = [];
  await Promise.all([9, 1, 5, 1].map(async (ms, i) => { await wait(ms); if (i === 1) return all.past(i); await all.step(i, async () => { said.push(i); if (i === 0) throw new Error('no name'); }).catch(() => {}); }));
  assert.deepEqual(said, [0, 2, 3]);
});
test('twelve files into My Files: three at a time, listed in the order they were chosen, two of the same name numbered in it', async (t) => {
  const me = { uid: 'filer', name: 'F' }, how = { me, folder: '', picture: 'standard', sound: 'standard' }, size = (i) => (i % 3 ? 2000 : 1500000);
  const file = (i) => new File([new Uint8Array(size(i))], i === 1 || i === 3 ? 'Same.zip' : `File ${i}.zip`), all = Array.from({ length: 12 }, (_, i) => file(i)), names = app.oneByOne(12), listed = [];
  const one = await rounds(async () => { for (const f of all) await app.saveUpload(f, 'other', { ...how, me: { uid: 'before', name: 'B' } }); });
  // How many are on their way at once is counted, not timed: a busy machine starts the three a little apart.
  let now = 0, most = 0;
  const r = await rounds(() => app.inOrder(all, (f, i, turn) => (most = Math.max(most, ++now), app.saveUpload(f, 'other', { ...how, turn, make: (create) => names.step(i, create) }).then((id) => (listed.push(i), id)).finally(() => { now--; names.past(i); }))));
  t.diagnostic(`one after another: ${one.n} trips, ${one.trips} in all; three at a time: ${r.n}, ${r.trips} in all`);
  assert.deepEqual(listed, all.map((_, i) => i)); assert.ok(r.trips <= one.trips + 2, 'nothing is done twice'); assert.equal(most, 3, 'three files at a time'); assert.ok(r.n < one.n, 'and it saves waiting');
  const title = async (i) => (await fs.getDoc(at('sharedDocs', r.gave[i]))).data().title; assert.equal(await title(1), 'Same.zip'); assert.notEqual(await title(3), 'Same.zip');
});
