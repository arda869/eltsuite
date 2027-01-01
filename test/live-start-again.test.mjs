// Teaching a lesson again starts afresh, and the recap afterwards says what each learner did.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const saved = (globalThis.__savedLive = []);
const NAMES = ['useSyncExternalStore', 'onValue', 'rtdb', 'app', 'getFunctions', 'httpsCallable', 'collection', 'doc', 'getDoc', 'getDocFromCache', 'getDocs', 'noteFeature', 'onDisconnect', 'remove', 'onSnapshot', 'query', 'serverTimestamp', 'updateDoc', 'useEffect', 'useState', 'where', 'writeBatch', 'addDoc', 'deleteDoc', 'orderBy', 'limit', 'runTransaction', 'useMemo', 'useRef', 'useCallback', 'createContext', 'useContext', 'increment', 'arrayUnion', 'arrayRemove', 'documentId'];
const stand = { name: 'stand-ins', setup(b) {
  b.onResolve({ filter: /^firebase\/|\/firebase$|\/discovery\/store$|\/site$|^react$/ }, () => ({ path: 'stand', namespace: 'stand' }));
  b.onLoad({ filter: /.*/, namespace: 'stand' }, () => ({ loader: 'js', contents: `
    export class FieldPath {} export const auth = { currentUser: null }, deleteField = () => 'gone', setDoc = async (_r, d, o) => { globalThis.__savedLive.push([d, o]); };
    const no = () => ({}); export const get = async () => ({ val: () => globalThis.__signals ?? null }), ref = (_d, path) => path, update = async (path, d) => { (globalThis.__put ??= {})[String(path).split('/').at(-1)] = d; }; export const db = {}, learnOrigin = '';
    export { ${NAMES.map((n) => 'no as ' + n).join(', ')} };` }));
} };
const load = async (file) => {
  const out = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', plugins: [stand], outdir: 'unused', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}' } });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
const { setLive } = await load('src/lib/live.ts');
const { buildRecaps } = await load('src/lib/recap.ts');

test('starting to teach clears the answers shown, the poll, the clock and where rooms were last time', async () => {
  saved.length = 0;
  await setLive('c', { teaching: true, itemId: 'i', taskId: 't', sync: false });
  const [d, how] = saved[0];
  for (const k of ['revealed', 'revealedQs', 'timer', 'picked', 'spotlight', 'poll', 'syncRoom', 'roomTask']) assert.equal(d[k], 'gone', k);
  assert.equal(d.teaching, true); assert.equal(d.taskId, 't'); assert.equal(how.merge, true);
});

test('anything else said during a lesson leaves them alone', async () => {
  saved.length = 0;
  await setLive('c', { taskId: 't2' });
  await setLive('c', { teaching: false, sync: false });
  for (const [d] of saved) for (const k of ['revealed', 'timer', 'poll']) assert.ok(!(k in d), k);
});

test('a hand up goes when the lesson ends, and is not there at the start of the next', async () => {
  for (const patch of [{ teaching: false }, { teaching: true, itemId: 'i', taskId: 't' }]) {
    globalThis.__signals = { u1: { hand: 5 }, u2: { stuck: 6 }, u3: { react: 'clap' } }; globalThis.__put = null;
    await setLive('c', patch); await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(globalThis.__put, { u1: { hand: false, stuck: false }, u2: { hand: false, stuck: false } }, JSON.stringify(patch));
  }
  globalThis.__put = null; await setLive('c', { taskId: 't2' }); await new Promise((r) => setTimeout(r, 5));
  assert.equal(globalThis.__put, null, 'moving to another task leaves the hands up');
});

const task = (id, ...content) => ({ id, title: id, order: 0, content: { type: 'doc', content } });
const survey = (id, anonymous) => ({ type: 'survey', attrs: { id, anonymous, questions: [] } });
const recaps = (tasks, more = {}) => buildRecaps({ classId: 'c', className: 'C', item: { id: 'i', title: 'L', type: 'lesson' }, tasks, roster: [{ id: 'mia', uid: 'u1', name: 'Mia' }, { id: 'leo', uid: 'u2', name: 'Leo' }], answers: [], entries: [], attendance: [], items: [], teacherName: 'Arda', ...more }, {}).map((r) => r.tasks[0]);

test('a survey with names is done for a learner who answered it, and not for one who didn’t', () => {
  const [mia, leo] = recaps([task('warm', survey('s1', false))], { surveys: [{ id: 's1_u1', surveyId: 's1', uid: 'u1', answers: {} }] });
  assert.equal(mia.done, true); assert.ok(!mia.talk);
  assert.equal(leo.done, false); assert.ok(!leo.talk);
});

test('a survey that hides names, and a task with nothing to answer, stay “in class”', () => {
  for (const t of [task('warm', survey('s1', true)), task('talk', { type: 'paragraph' })])
    for (const x of recaps([t], { surveys: [{ id: 'r', surveyId: 's1', answers: {} }] })) { assert.equal(x.done, false); assert.equal(x.talk, true); }
});

const allTasks = (tasks, more) => buildRecaps({ classId: 'c', className: 'C', item: { id: 'i', title: 'L', type: 'lesson' }, tasks, roster: [{ id: 'mia', uid: 'u1', name: 'Mia' }], entries: [], attendance: [], items: [], teacherName: 'Arda', ...more }, {})[0].tasks;
const choice = (id) => ({ type: 'choice', attrs: { id, options: ['a', 'b'] } });
const wrote = (taskId, more = {}) => ({ itemId: 'i', taskId, learnerUid: 'u1', learnerId: 'mia', responses: { ['q' + taskId]: 1 }, checked: false, ...more });

test('the recap counts a task as done only when Results does: answers that were never checked don’t count', async () => {
  const { itemResult } = await load('src/lib/reports.ts'), { lessonWork } = await load('src/lib/lessonWork.ts');
  const tasks = [task('1', choice('q1')), task('2', choice('q2'))], answers = [wrote('1', { checked: true, score: 1, total: 1 }), wrote('2')];
  const mia = allTasks(tasks, { answers }), item = { id: 'i', title: 'L', type: 'lesson', taskCount: 2, work: lessonWork('i', 2, tasks) };
  assert.deepEqual(mia.map((t) => t.done), [true, false]);
  assert.equal(mia.filter((t) => t.done).length, itemResult(item, answers, 'mia').tasksDone);
});

test('a learner’s own version of a task is the one the recap counts and scores', () => {
  const tasks = [{ ...task('1', choice('q1')), family: '1' }, { ...task('1b', choice('q1b')), family: '1' }];
  const mia = allTasks(tasks, { answers: [wrote('1b', { checked: true, score: 1, total: 1 })] });
  assert.equal(mia.length, 1); assert.equal(mia[0].done, true); assert.equal(mia[0].score, 1);
});
