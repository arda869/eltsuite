// What a page reads first is asked for with its code (src/lib/dataAhead.ts): only what the page itself asks, by the person
// signed in, once, and never before a link has let them in. And which links are got ready (src/lib/pageAhead.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const listens = globalThis.__asked = [];
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /firebase$|^firebase\/firestore$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onResolve({ filter: /\/(fetchAhead|sharedDocs)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: `
    export const db = {}, looksOf = new Map(), fetchPageAt = () => {}, fetchFilePage = () => {};
    export const doc = (_, path) => ({ type: 'document', path }), collection = (_, path) => ({ type: 'collection', path }), where = (...w) => w.join(' '), orderBy = (f) => 'by ' + f;
    export const query = (c, ...how) => ({ type: 'query', path: c.path, how });
    export const onSnapshot = (what, _o, got, no) => { const l = { what, got, no, on: true }; globalThis.__asked.push(l); return () => { l.on = false; }; };` }));
} };
const kept = new Map(); globalThis.localStorage = globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
globalThis.window = { setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout };
const out = await build({ stdin: { contents: "export * from './src/lib/dataAhead.ts'; export { getsReady } from './src/lib/pageAhead.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub] });
const D = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const paths = (at, who) => D.firstReads(at, who).map(([, w]) => [w.path, ...(w.how ?? [])].join(' ? '));
const teacher = { uid: 't', teacher: true }, learner = { uid: 'l', teacher: false, classId: 'c' };

test('a lesson: the class, the lesson, whether it is taught now and its tasks', () => {
  assert.deepEqual(paths('/class/c/lesson/i', teacher), ['classes/c', 'classes/c/items/i', 'classes/c/live/state', 'classes/c/items/i/tasks ? by order']);
  assert.deepEqual(paths('/learn/i', learner), ['classes/c', 'classes/c/items/i', 'classes/c/live/state', 'classes/c/items/i/tasks ? hidden == false ? locked == false']);
});
test('nothing for a learner whose class isn’t known, and nothing of a teacher’s', () => {
  assert.deepEqual(paths('/learn/i', { uid: 'l', teacher: false }), []);
  for (const at of ['/class/c', '/class/c/lesson/i', '/people', '/classes', '/timetable', '/doc/d', '/my-files']) assert.deepEqual(paths(at, learner), [], at);
  for (const [, w] of D.firstReads('/', learner)) assert.match(w.path, /^classes\/c(\/|$)/);
});
test('a list is always asked for by the person’s own id', () => {
  for (const at of ['/', '/classes', '/timetable', '/people', '/my-files']) { assert.ok(paths(at, teacher).length); for (const p of paths(at, teacher)) assert.match(p, /(==|array-contains) t$/); }
});
test('an address with anything odd in it asks for nothing', () => { for (const at of ['/class/a b', '/class/' + 'x'.repeat(200), '/doc/%2F', '/learn/i/more', '/class/c/lesson']) assert.deepEqual([...paths(at, teacher), ...paths(at, learner)], [], at); });
test('asked once, their answers after the tasks, and not from a link that has to let them in first', () => {
  listens.length = 0; D.readAhead('/doc/d', '?share=x', teacher); assert.equal(listens.length, 0);
  D.readAhead('/learn/i', '', learner); D.readAhead('/learn/i', '', learner); assert.equal(listens.length, 4);
  const tasks = listens[3], row = (id, more) => ({ id, data: () => more });
  tasks.got({ metadata: { fromCache: true }, docs: [] }); assert.equal(listens.length, 4);
  tasks.got({ metadata: { fromCache: false }, docs: [row('s', { kind: 'section', order: 0 }), row('b', { order: 2 }), row('a', { order: 1 })] });
  assert.equal(listens[4].what.path, 'classes/c/answers/a_l');
  listens[1].no(new Error('no')); D.readAhead('/learn/i', '', learner); assert.equal(listens.length, 6, 'only what was refused is asked for again');
});
// The page's own questions, so that one that changes there is changed here too.
test('the pages ask the same', () => {
  const src = (f) => readFileSync('src/' + f, 'utf8');
  for (const [f, words] of [
    ['pages/LessonEditor.tsx', ["query(tasksCol(classId, itemId), orderBy('order'))", "doc(db, 'classes', classId, 'items', itemId)", 'liveRef(cls)']],
    ['pages/LearnerLesson.tsx', ["query(tasksCol(classId, itemId), where('hidden', '==', false), where('locked', '==', false))", 'liveRef(classId)', 'answerRef(classId, current, user.uid)']],
    ['pages/LearnerHome.tsx', ["query(collection(db, 'classes', classId, 'topics'), where('hidden', '==', false))", "query(collection(db, 'classes', classId, 'items'), where('hidden', '==', false))"]],
    ['pages/ClassPage.tsx', ["['classes', classId, 'topics']", "['classes', classId, 'items']", "['classes', classId, 'learners']"]],
    ['lib/coteach.ts', ["where('teacherId', '==', uid)", "where('teacherIds', 'array-contains', uid)"]],
    ['lib/sharedDocs.ts', ["query(col, where('owner', '==', uid))", "query(col, where('memberIds', 'array-contains', uid))"]],
    ['lib/sessions.ts', ["query(col, where('owner', '==', uid))", "query(col, where('attendees', 'array-contains', uid))"]],
    ['lib/chat.ts', ["query(col, where('members', 'array-contains', me))"]],
    ['lib/live.ts', ["doc(db, 'classes', classId, 'live', 'state')"]],
  ]) for (const w of words) assert.ok(src(f).includes(w), `${f}: ${w}`);
});
test('two links at a time, and the same one not again for a while', () => {
  const asked = [];
  assert.deepEqual([D.getsReady('/a', 0, asked), D.getsReady('/a', 100, asked), D.getsReady('/b', 200, asked), D.getsReady('/c', 300, asked), D.getsReady('/c', 1600, asked), D.getsReady('/a', 21000, asked)], [true, false, true, false, true, true]);
});
