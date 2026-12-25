// A copied task, lesson or share brings everything in it: the cards of its activities and the content of a task only
// some learners may open. What the class keeps by an element's own id (surveys, flashcards, conversations) starts fresh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile, writeFile, unlink } from 'node:fs/promises';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k), clear: () => store.clear() };
globalThis.window ??= Object.assign(new EventTarget(), { localStorage, location: { search: '', hash: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' } });
globalThis.location ??= window.location;
globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= Object.assign(new EventTarget(), { documentElement: { dataset: {}, style: {} }, createElement: () => ({ style: {} }), visibilityState: 'visible' });
globalThis.BroadcastChannel = class { postMessage() {} addEventListener() {} close() {} };

const mock = (f) => new URL(`./mock/${f}`, import.meta.url).pathname;
const alias = { 'firebase/app': mock('app.ts'), 'firebase/auth': mock('auth.ts'), 'firebase/firestore': mock('firestore.ts'), 'firebase/database': mock('database.ts'), 'firebase/functions': mock('functions.ts'), 'firebase-functions/v2/https': mock('server-shims.ts'), 'firebase-admin/firestore': mock('server-shims.ts'), 'firebase-admin/database': mock('server-shims.ts') };
const out = await build({ stdin: { contents: `export * as copy from './src/lib/copy.ts'; export { addTask, loadKey, mergeKey, saveResponses } from './src/lib/tasks.ts'; export { applyAccess } from './src/lib/groups.ts'; export { gatherLesson } from './src/lib/transfer.ts'; export { lessonBundle, importBundle } from './src/lib/fullcopy.ts'; export { createShare, shareTasks, copyTasksInto, copyLessonInto } from './src/lib/sharing.ts'; export * as fs from 'firebase/firestore';`, resolveDir: process.cwd() }, alias, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', packages: 'external' });
const file = new URL('./.copies.mjs', import.meta.url);
await writeFile(file, out.outputFiles[0].text);
let app; try { app = await import(file.href); } finally { await unlink(file); }
const { addTask, loadKey, mergeKey, applyAccess, copy, fs } = app;
const ADD = JSON.parse(await readFile(new URL('./fixtures/add-contents.json', import.meta.url), 'utf8'));
const first = (type) => Object.values(ADD).flatMap((x) => x.content).find((n) => n.type === type);
const C = 'class1', L = 'lesson1', db = {};
const nodes = (n, all = []) => { if (n) { if (n.attrs?.id) all.push(n); (n.content ?? []).forEach((c) => nodes(c, all)); } return all; };
const idOf = (content, type) => nodes(content).find((n) => n.type === type)?.attrs.id;
/** A task as its teacher sees it: with its answers, its cards and the content only some learners may open. */
async function whole(c, l, id) {
  const t = (await fs.getDoc(fs.doc(db, 'classes', c, 'items', l, 'tasks', id))).data();
  const body = t.restricted ? (await fs.getDoc(fs.doc(db, 'classes', c, 'items', l, 'tasks', id, 'private', 'body'))).data()?.content : t.content;
  return { ...t, content: mergeKey(body ?? { type: 'doc', content: [] }, await loadKey(c, l, id)) };
}
const tasksOf = async (c, l) => Promise.all((await fs.getDocs(fs.collection(db, 'classes', c, 'items', l, 'tasks'))).docs.sort((a, b) => a.data().order - b.data().order).map((d) => whole(c, l, d.id)));
store.clear();
for (const c of [C, 'class2']) { await fs.setDoc(fs.doc(db, 'classes', c), { name: c, teacherId: 'teacher1' }); await fs.setDoc(fs.doc(db, 'classes', c, 'items', L), { title: 'Travel', type: 'lesson', order: 0 }); }
const activity = first('communicativeActivity'), gap = { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'gap1', answers: ['went'] } }] };
const mixed = await addTask(C, L, 0, 'task', { title: 'Mixed', instructions: '', content: { type: 'doc', content: [first('survey'), first('flashDeck'), first('speakingPractice'), activity, gap] } });
const some = await addTask(C, L, 1, 'task', { title: 'For Mia', instructions: '', content: { type: 'doc', content: [gap] } });
await fs.updateDoc(fs.doc(db, 'classes', C, 'items', L, 'tasks', some), { audience: { mode: 'learners', learnerIds: ['mia'] } });
await applyAccess(C, L, (await fs.getDocs(fs.collection(db, 'classes', C, 'items', L, 'tasks'))).docs.map((d) => ({ id: d.id, ...d.data() })), [], ['mia', 'leo']);
const before = await whole(C, L, mixed);
const same = (content) => {
  assert.equal(nodes(content).filter((n) => n.type === 'pickCard').length, nodes(before.content).filter((n) => n.type === 'pickCard').length, 'the cards of its activity came along');
  assert.ok(nodes(content).some((n) => n.type === 'pickCard') || JSON.stringify(content).includes('pickCard'));
  assert.deepEqual(nodes(content).find((n) => n.type === 'gap').attrs.answers, ['went']);
};
const fresh = (content) => { for (const type of ['survey', 'flashDeck', 'speakingPractice']) { assert.ok(idOf(content, type)); assert.notEqual(idOf(content, type), idOf(before.content, type), `${type}: its own answers`); } };
const forMia = (content) => assert.deepEqual(nodes(content).find((n) => n.type === 'gap')?.attrs.answers, ['went'], 'a task for some learners keeps its content');

test('the lesson that is copied is as it should be', async () => {
  const t = (await fs.getDoc(fs.doc(db, 'classes', C, 'items', L, 'tasks', some))).data();
  assert.equal(t.restricted, true); assert.equal(t.content, null); forMia((await whole(C, L, some)).content); same(before.content);
});
test('Duplicate on a task', async () => {
  const [a, b] = await copy.duplicateTask(C, L, [mixed, some]), one = await whole(C, L, a);
  same(one.content); fresh(one.content); forMia((await whole(C, L, b)).content);
});
test('a task copied to another lesson or class', async () => {
  for (const c of [C, 'class2']) {
    const one = await whole(c, L, await copy.copyTask(C, L, mixed, c, L)); same(one.content); fresh(one.content);
    forMia((await whole(c, L, await copy.copyTask(C, L, some, c, L))).content);
  }
});
test('a lesson copied in its class and to another', async () => {
  for (const c of [C, 'class2']) {
    const list = await tasksOf(c, await copy.copyLesson(C, L, c)), one = list.find((t) => t.title === 'Mixed');
    same(one.content); fresh(one.content); forMia(list.find((t) => t.title === 'For Mia').content);
  }
});
test('a lesson kept as a file and brought back', async () => {
  const list = await tasksOf('class2', await app.importBundle('class2', JSON.parse(JSON.stringify(await app.lessonBundle(C, L))))), one = list.find((t) => t.title === 'Mixed');
  same(one.content); fresh(one.content); forMia(list.find((t) => t.title === 'For Mia').content);
});
test('a lesson shared with a colleague, copied twice into one class', async () => {
  const id = await app.createShare({ kind: 'lesson', title: 'Travel', from: 'teacher1', fromName: 'Arda', to: [], notes: true, src: { classId: C, itemId: L } });
  const sh = { ...(await fs.getDoc(fs.doc(db, 'shares', id))).data(), id }, tasks = await app.shareTasks(id), decks = [];
  for (let n = 0; n < 2; n++) {
    const list = await tasksOf('class2', await app.copyLessonInto(sh, tasks, 'class2')), one = list.find((t) => t.title === 'Mixed');
    same(one.content); fresh(one.content); forMia(list.find((t) => t.title === 'For Mia').content); decks.push(idOf(one.content, 'flashDeck'));
  }
  assert.notEqual(decks[0], decks[1]);
});

test('answers are saved whole: nothing undefined, and what a learner takes away stays away', async () => {
  const base = { learnerUid: 'u1', learnerId: 'mia', itemId: L, taskId: mixed }, at = fs.doc(db, 'classes', C, 'answers', `${mixed}_u1`);
  const save = async (r) => { await app.saveResponses(C, base, r); return (await fs.getDoc(at)).data(); };
  await save({ odd: { pick: 2, reason: 'It is a fruit' }, sort: { cat: 1, dog: 0 }, 'a.b': 'one' });
  const d = await save({ odd: { pick: undefined, reason: 'It is a fruit' }, sort: { cat: 1 }, list: [undefined, 1], none: undefined });
  assert.deepEqual(d.responses, { odd: { reason: 'It is a fruit' }, sort: { cat: 1 }, 'a.b': 'one', list: [null, 1], none: null });
  assert.equal(d.itemId, L);
});
