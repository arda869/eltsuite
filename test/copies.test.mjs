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
const alias = { 'firebase/app': mock('app.ts'), 'firebase/auth': mock('auth.ts'), 'firebase/firestore': mock('firestore.ts'), 'firebase/database': mock('database.ts'), 'firebase/functions': mock('functions.ts'), 'firebase-functions/v2/https': mock('server-shims.ts'), 'firebase-functions/v2/firestore': mock('server-shims.ts'), 'firebase-admin/firestore': mock('server-shims.ts'), 'firebase-admin/database': mock('server-shims.ts'), 'firebase-admin/auth': mock('server-shims.ts') };
const out = await build({ stdin: { contents: `export { auth } from './src/lib/firebase.ts'; export * as copy from './src/lib/copy.ts'; export { addTask, loadKey, mergeKey, saveResponses } from './src/lib/tasks.ts'; export { applyAccess } from './src/lib/groups.ts'; export { gatherLesson } from './src/lib/transfer.ts'; export { lessonBundle, importBundle } from './src/lib/fullcopy.ts'; export { createShare, shareTasks, copyTasksInto, copyLessonInto } from './src/lib/sharing.ts'; export { saveLessonToFiles, addToClass } from './src/lib/lessonFiles.ts'; export { copySharedMaterial } from './src/lib/copySharedMaterial.ts'; export { resolveAccess } from './src/lib/groups.ts'; export * as fs from 'firebase/firestore';`, resolveDir: process.cwd() }, alias, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', packages: 'external' });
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
// Who learners talk to, and whether they read the words, are the teacher's choice: they go with every copy.
const talk = { ...first('speakingPractice'), attrs: { ...first('speakingPractice').attrs, bubbles: true, partner: 'beard' } };
const activity = first('communicativeActivity'), gap = { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'gap1', answers: ['went'] } }] };
const mixed = await addTask(C, L, 0, 'task', { title: 'Mixed', instructions: '', content: { type: 'doc', content: [first('survey'), first('flashDeck'), talk, activity, gap] } });
const some = await addTask(C, L, 1, 'task', { title: 'For Mia', instructions: '', content: { type: 'doc', content: [gap] } });
await fs.updateDoc(fs.doc(db, 'classes', C, 'items', L, 'tasks', some), { audience: { mode: 'learners', learnerIds: ['mia'] } });
await applyAccess(C, L, (await fs.getDocs(fs.collection(db, 'classes', C, 'items', L, 'tasks'))).docs.map((d) => ({ id: d.id, ...d.data() })), [], ['mia', 'leo']);
const before = await whole(C, L, mixed);
const same = (content) => {
  assert.equal(nodes(content).filter((n) => n.type === 'pickCard').length, nodes(before.content).filter((n) => n.type === 'pickCard').length, 'the cards of its activity came along');
  assert.ok(nodes(content).some((n) => n.type === 'pickCard') || JSON.stringify(content).includes('pickCard'));
  assert.deepEqual(nodes(content).find((n) => n.type === 'gap').attrs.answers, ['went']);
  const said = nodes(content).find((n) => n.type === 'speakingPractice').attrs; assert.deepEqual([said.bubbles, said.partner], [true, 'beard'], 'the AI conversation as the teacher set it');
};
const fresh = (content) => { for (const type of ['survey', 'flashDeck', 'speakingPractice']) { assert.ok(idOf(content, type)); assert.notEqual(idOf(content, type), idOf(before.content, type), `${type}: its own answers`); } };
const forMia = (content) => assert.deepEqual(nodes(content).find((n) => n.type === 'gap')?.attrs.answers, ['went'], 'a task for some learners keeps its content');

test('the lesson that is copied is as it should be', async () => {
  const t = (await fs.getDoc(fs.doc(db, 'classes', C, 'items', L, 'tasks', some))).data();
  assert.equal(t.restricted, true); assert.equal(t.content, null); forMia((await whole(C, L, some)).content); same(before.content);
});
test('Duplicate on a task', async () => {
  const got = await tasksOf(C, L), rows = [mixed, some].map((id) => ({ id, ...got.find((t) => t.anchor === id || t.title === (id === mixed ? 'Mixed' : 'For Mia')) }));
  const copies = copy.copiesOf(C, L, rows, 0.5), [a, b] = copies.to;
  // What the list shows at once is where the copy is then kept.
  assert.deepEqual(copies.tasks.map((t) => [t.id, t.title, t.order]), [[a, 'Mixed (copy)', 0.5], [b, 'For Mia (copy)', 0.5]]);
  await copy.duplicateTasks(C, L, [copies]); const one = await whole(C, L, a);
  assert.deepEqual([one.title, one.order], ['Mixed (copy)', 0.5]);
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

// Versions of a task are one set in every copy, with ids of their own: a learner has one of them, never two and never none.
const V = 'versions', row = (c, id) => fs.doc(db, 'classes', c, 'items', V, 'tasks', id);
await fs.setDoc(fs.doc(db, 'classes', C, 'items', V), { title: 'Versions', type: 'lesson', order: 1 });
const [vA, vB, after] = [await addTask(C, V, 0, 'task', { title: 'Role-play', instructions: '', content: { type: 'doc', content: [gap] } }), await addTask(C, V, 1, 'task', { title: 'Role-play', instructions: '', content: { type: 'doc', content: [gap] } }), await addTask(C, V, 2, 'task', { title: 'After', instructions: '', content: { type: 'doc', content: [gap] } })];
await fs.updateDoc(row(C, vA), { family: vA, variant: 'A', variants: [vB], dist: { mode: 'pick', picks: { mia: vA, leo: vB } } });
await fs.updateDoc(row(C, vB), { family: vA, variant: 'B' });
await applyAccess(C, V, (await tasksOf(C, V)).map((t, i) => ({ id: [vA, vB, after][i], ...t })), [], ['mia', 'leo']);
const listed = async (path) => (await fs.getDocs(fs.collection(db, ...path, 'tasks'))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.order - b.order);
const oneSet = (all, title = 'Role-play') => {
  const [a, b] = all.filter((t) => t.title === title);
  assert.equal(a.family, a.id, 'the first of the set'); assert.equal(b.family, a.id); assert.deepEqual(a.variants, [b.id]); assert.deepEqual([a.variant, b.variant], ['A', 'B']);
  assert.ok(![vA, vB].some((old) => JSON.stringify([a, b].map(({ anchor: _anchor, ...t }) => t)).includes(old)), 'nothing points at the lesson it came from');
  return [a, b];
};
const opens = (t, who) => !t.restricted || !!t.allowed?.includes(who);
const oneEach = (all, who) => { for (const w of who) assert.equal(all.filter((t) => t.title === 'Role-play' && opens(t, w)).length, 1, `${w} has one version`); };

test('versions stay a set: a lesson copied in its class', async () => {
  const all = await listed(['classes', C, 'items', await copy.copyLesson(C, V, C)]), [a, b] = oneSet(all);
  assert.deepEqual(a.dist.picks, { mia: a.id, leo: b.id }); assert.ok(opens(a, 'mia') && opens(b, 'leo')); oneEach(all, ['mia', 'leo']);
  const later = app.resolveAccess(all, [], ['mia', 'leo', 'nora']);
  assert.deepEqual([later[a.id], later[b.id]], [['mia', 'nora'], ['leo']], 'someone who joins later has a version too');
});
test('versions stay a set: another class, a task alone, a kept file, a share', async () => {
  const share = await app.createShare({ kind: 'lesson', title: 'Versions', from: 'teacher1', fromName: 'Arda', to: [], notes: true, src: { classId: C, itemId: V } }), sh = { ...(await fs.getDoc(fs.doc(db, 'shares', share))).data(), id: share };
  const ways = {
    'another class': await copy.copyLesson(C, V, 'class2'),
    'a file on the computer': await app.importBundle('class2', JSON.parse(JSON.stringify(await app.lessonBundle(C, V)))),
    'a share': await app.copyLessonInto(sh, await app.shareTasks(share), 'class2'),
  };
  for (const [way, id] of Object.entries(ways)) {
    const all = await listed(['classes', 'class2', 'items', id]), [a, b] = oneSet(all);
    oneEach(all, ['zoe']); assert.ok(!a.dist?.picks, `${way}: nobody of the old class is named`);
    assert.equal(b.content, null, `${way}: a version nobody has is kept from learners`); assert.deepEqual(nodes((await whole('class2', id, b.id)).content).find((n) => n.type === 'gap').attrs.answers, ['went']);
    assert.equal((await fs.getDoc(fs.doc(db, 'classes', 'class2', 'items', id))).data().taskCount ?? 2, 2, way);
  }
  await fs.setDoc(fs.doc(db, 'classes', 'class2', 'items', 'one'), { title: 'One', type: 'lesson', order: 9 });
  await copy.copyTask(C, V, vA, 'class2', 'one'); oneSet(await listed(['classes', 'class2', 'items', 'one']));
});
test('versions stay a set: My Files, and from there to a class', async () => {
  const me = { uid: 'teacher1', name: 'Arda' }, file = await app.saveLessonToFiles(me, C, V, 'Versions'), rows = await listed(['sharedDocs', file]);
  oneSet(rows);
  const item = await app.addToClass(file, rows, { id: 'class2' }, 'Versions'), all = await listed(['classes', 'class2', 'items', item]); oneSet(all); oneEach(all, ['zoe']);
  const share = await app.createShare({ kind: 'lesson', title: 'Versions', from: 'teacher1', fromName: 'Arda', to: [], notes: true, src: { classId: C, itemId: V } }), sh = { ...(await fs.getDoc(fs.doc(db, 'shares', share))).data(), id: share };
  oneSet(await listed(['sharedDocs', (await app.copySharedMaterial(sh, await app.shareTasks(share), me)).replace('/doc/', '')]));
});
test('a lesson from My Files brings its pictures and sounds into the class, where its learners can open them', async (t0) => {
  app.auth.currentUser = { uid: 'teacher1' }; t0.after(() => { app.auth.currentUser = null; }); // the teacher whose lesson it is: their pictures are read where they are
  const media = (...at) => fs.doc(db, ...at), id = 'pictures', me = 'teacher1';
  await fs.setDoc(media('sharedDocs', id), { kind: 'lesson', owner: me, title: 'At the beach' });
  await fs.setDoc(media('users', me, 'media', 'beach'), { data: 'data:image/jpeg;base64,AAAA', type: 'image/jpeg', size: 3 });
  await fs.setDoc(media('users', me, 'media', 'waves'), { kind: 'audio', title: 'Waves', type: 'audio/mpeg', size: 3, parts: 2, script: [{ text: 'The sea is calm.' }] });
  for (const k of [0, 1]) await fs.setDoc(media('users', me, 'media', `waves_p${k}`), { part: k, data: 'AAA' + k, size: 2 });
  const rows = [{ id: 'r1', order: 0, kind: 'task', title: 'Look', instructions: '', instrDoc: { type: 'doc', content: [{ type: 'image', attrs: { src: 'media:beach' } }] }, content: { type: 'doc', content: [{ type: 'image', attrs: { src: 'media:beach' } }, { type: 'media', attrs: { media: 'waves', kind: 'audio', title: 'Waves' } }] } }];
  const item = await app.addToClass(id, rows, { id: 'class2' }, 'At the beach'), [t] = await tasksOf('class2', item), [pic, sound] = t.content.content;
  assert.notEqual(pic.attrs.src, 'media:beach'); assert.equal(t.instrDoc.content[0].attrs.src, pic.attrs.src);
  assert.equal((await fs.getDoc(media('classes', 'class2', 'media', pic.attrs.src.slice(6)))).data()?.data, 'data:image/jpeg;base64,AAAA');
  const kept = (await fs.getDoc(media('classes', 'class2', 'media', sound.attrs.media))).data();
  assert.equal(kept.parts, 2); assert.equal(kept.script, undefined, 'its script stays out of what learners can read');
  assert.equal((await fs.getDoc(media('classes', 'class2', 'media', `${sound.attrs.media}_p1`))).data()?.data, 'AAA1');
  assert.ok((await fs.getDoc(media('users', me, 'media', 'beach'))).exists(), 'the lesson in My Files keeps its own');
});
test('a version copied without the others is a task of its own', async () => {
  await fs.setDoc(fs.doc(db, 'classes', C, 'items', 'alone'), { title: 'Alone', type: 'lesson', order: 9 });
  await copy.copyTask(C, V, vB, C, 'alone');
  const [t] = await listed(['classes', C, 'items', 'alone']);
  assert.equal(t.family, undefined); assert.equal(t.variants, undefined); assert.ok(opens(t, 'mia'), 'everyone can open it'); assert.ok(t.content);
});
test('a shared document: a class’s own in every copy that comes from a file or a colleague, a file from My Files the same file', async () => {
  const doc = (docKey, more = {}) => ({ type: 'collab', attrs: { id: docKey, docKey, kind: 'doc', title: 'Write together', scope: 'group', modes: ['edit'], ...more } });
  const D = 'docs1', keys = (list) => list.flatMap((t) => nodes(t.content)).filter((n) => n.type === 'collab').map((n) => n.attrs.docKey);
  await fs.setDoc(fs.doc(db, 'classes', C, 'items', D), { title: 'Documents', type: 'lesson', order: 9 });
  await addTask(C, D, 0, 'task', { title: 'One', instructions: '', content: { type: 'doc', content: [doc('first'), doc('picked', { fileDoc: 'file1' })] } });
  await addTask(C, D, 1, 'task', { title: 'Two', instructions: '', content: { type: 'doc', content: [doc('first')] } });
  const own = (list, what) => { const [a, picked, b] = keys(list); assert.ok(a && a !== 'first', `${what}: a document of its own`); assert.equal(b, a, `${what}: used twice, still one document`); assert.equal(picked, 'picked', what); return a; };
  const me = { uid: 'teacher1', name: 'Arda' }, file = await app.saveLessonToFiles(me, C, D, 'Documents');
  const rows = (await fs.getDocs(fs.collection(db, 'sharedDocs', file, 'tasks'))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.order - b.order);
  const made = [];
  for (const c of [C, 'class2']) made.push(own(await tasksOf(c, await app.addToClass(file, rows, { id: c }, 'Documents')), 'from My Files'));
  made.push(own(await tasksOf('class2', await app.importBundle('class2', JSON.parse(JSON.stringify(await app.lessonBundle(C, D))))), 'from a kept file'));
  const id = await app.createShare({ kind: 'lesson', title: 'Documents', from: 'teacher1', fromName: 'Arda', to: [], notes: true, src: { classId: C, itemId: D } }), sh = { ...(await fs.getDoc(fs.doc(db, 'shares', id))).data(), id };
  made.push(own(await tasksOf('class2', await app.copyLessonInto(sh, await app.shareTasks(id), 'class2')), 'from a colleague'));
  assert.equal(new Set(made).size, 4);
  assert.deepEqual(keys(await tasksOf(C, D)), ['first', 'picked', 'first'], 'the lesson that is copied stays as it is');
});
