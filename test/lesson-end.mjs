// The end of a lesson, with the real functions in the Firebase emulators: the teacher's screen writes one change,
// and what learners did together becomes each one's own (functions/learning/reports.js, shared-copy.js).
//   node test/lesson-end.mjs            starts the emulators itself, from a folder of its own outside the repository
//   LESSON_END_COST=1 node test/lesson-end.mjs   also counts the reads and writes of a big class
// Only the functions the end of a lesson needs are loaded. It never reaches a live project and needs no keys.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(import.meta.url), ROOT = fileURLToPath(new URL('..', import.meta.url));
const PROJECT = 'demo-lesson-end', PORTS = { auth: 9161, firestore: 8161, database: 9162, functions: 5161 };

if (!process.env.LESSON_END_INSIDE) {
  const dir = mkdtempSync(join(tmpdir(), 'lesson-end-'));
  let status = 1;
  try {
    mkdirSync(join(dir, 'functions'));
    for (const f of ['firestore.rules', 'database.rules.json']) copyFileSync(join(ROOT, f), join(dir, f));
    symlinkSync(realpathSync(join(ROOT, 'functions/node_modules')), join(dir, 'functions/node_modules'));
    writeFileSync(join(dir, 'functions/package.json'), JSON.stringify({ name: 'lesson-end', type: 'module', main: 'index.js', engines: { node: '22' }, dependencies: { 'firebase-admin': '*', 'firebase-functions': '*' } }));
    writeFileSync(join(dir, 'functions/.env'), 'ELT_AI_MODEL=none\n'); // asked for at the start; nobody here may use AI
    const from = (f) => JSON.stringify(new URL(`../functions/learning/${f}`, import.meta.url).href);
    writeFileSync(join(dir, 'functions/index.js'), `import { initializeApp } from 'firebase-admin/app';\ninitializeApp();\n`
      + `export { reportEndedLesson, buildLearningReport } from ${from('reports.js')};\nexport { observeLearnerResponses } from ${from('observations.js')};\nexport { assessTask, manageExam } from ${from('assessment.js')};\n`);
    writeFileSync(join(dir, 'firebase.json'), JSON.stringify({
      firestore: { rules: 'firestore.rules' }, database: { rules: 'database.rules.json' }, functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22' }],
      emulators: { ...Object.fromEntries(Object.entries(PORTS).map(([k, port]) => [k, { port }])), hub: { port: 4461 }, logging: { port: 4561 }, ui: { enabled: false }, singleProjectMode: false },
    }));
    // The app looks for the database by its live address: the emulator answers for it, and nothing else is running.
    ({ status } = spawnSync('npx', ['--yes', 'firebase-tools@14', 'emulators:exec', '--only', 'functions,firestore,database,auth', '--project', PROJECT, `"${process.execPath}" "${HERE}"`],
      { cwd: dir, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, LESSON_END_INSIDE: '1' } }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  process.exit(status ?? 1);
}

for (const k of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_DATABASE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) if (!process.env[k]) throw Error(`${k} is missing: this only runs against emulators.`);
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore, Timestamp, FieldValue } = require('firebase-admin/firestore'), { getDatabaseWithUrl } = require('firebase-admin/database');
initializeApp({ projectId: PROJECT });
const db = getFirestore(), rt = getDatabaseWithUrl('https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app');
const client = await import('firebase/app'), store = await import('firebase/firestore');
const { reportEndedLesson } = await import('../functions/learning/reports.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, look, ms = 45000) { const end = Date.now() + ms; for (;;) { const v = await look(); if (v) return v; if (Date.now() > end) throw Error(`Waited too long for ${what}`); await wait(150); } }

// The teacher: signed in to the emulators, so her writes go through the rules and her calls through the real functions.
const HOST = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=any`;
const signUp = async (email) => { const r = await (await fetch(HOST, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'not-a-real-one', returnSecureToken: true }) })).json(); return { uid: r.localId, token: r.idToken }; };
const teacher = await signUp('teacher@example.test'), stranger = await signUp('stranger@example.test');
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
const app = client.initializeApp({ projectId: PROJECT }), screen = store.getFirestore(app);
store.connectFirestoreEmulator(screen, host, Number(port), { mockUserToken: { sub: teacher.uid, email: 'teacher@example.test' } });
/** What the lesson's screen writes (setLive in src/lib/live.ts). */
const setLive = (classId, patch) => store.setDoc(store.doc(screen, 'classes', classId, 'live', 'state'), { ...patch, ...(patch.teaching && patch.itemId ? { startedAt: store.serverTimestamp() } : {}), updatedAt: store.serverTimestamp() }, { merge: true });
const teach = (classId, itemId) => setLive(classId, { sync: false, teaching: true, itemId, taskId: `${itemId}1`, teacherName: 'Arda', teacherUid: teacher.uid });
/** The change End the lesson makes (toggleTeaching in src/pages/LessonEditor.tsx), and nothing else. */
const END = { teaching: false, sync: false, board: null, notebook: null, groupsOn: null, compare: null };
const keep = async (who, data) => { const r = await (await fetch(`http://127.0.0.1:${PORTS.functions}/${PROJECT}/us-central1/assessTask`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${who.token}` }, body: JSON.stringify({ data: { ...data, action: 'keep', shared: true } }) })).json(); return r.result ?? r.error; };

const gap = (id) => ({ type: 'gap', attrs: { id } }), body = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const said = (by, answers) => Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, { v: JSON.stringify(v), b: by, t: Date.now() }]));
/** A class whose learners came to each lesson, except those in `away`. */
async function makeClass(classId, learners, lessons, away = []) {
  const root = db.doc(`classes/${classId}`), all = [];
  const put = (path, v) => all.push(db.doc(`classes/${classId}${path}`).set(v));
  put('', { teacherId: teacher.uid, name: classId });
  put('/groupSets/s', { groups: [{ id: '1', name: 'Pair 1', members: [] }] });
  for (const u of learners) { put(`/members/${u}`, { learnerId: `L-${u}` }); put(`/learners/L-${u}`, { authUid: u, displayName: u }); }
  for (const [l, tasks] of Object.entries(lessons)) {
    put(`/items/${l}`, { type: 'lesson', title: l });
    for (const u of learners) if (!away.includes(u)) put(`/attendance/${l}_${u}`, { itemId: l, uid: u, learnerId: `L-${u}`, minutes: 1 });
    Object.entries(tasks).forEach(([t, { content, key }], order) => { put(`/items/${l}/tasks/${t}`, { kind: 'task', title: t, order, content }); put(`/items/${l}/tasks/${t}/private/key`, key); });
  }
  await Promise.all(all);
  return { root, copies: rt.ref(`copies/${classId}`), answers: async () => Object.fromEntries((await root.collection('answers').get()).docs.map((d) => [d.id, { ...d.data(), at: d.updateTime.toMillis() }])), reports: async () => (await root.collection('learningReports').get()).docs.map((d) => d.data()) };
}
const gaps = { content: body(gap('a'), gap('b')), key: { a: { kind: 'gap', answers: ['went'] }, b: { kind: 'gap', answers: ['saw'] } } };
const reported = (c, n) => until(`report ${n}`, async () => { const r = await c.reports(); return r.length >= n && r.every((x) => x.status === 'completed') ? r : null; });
/** Long enough for a trigger that has something to do to have done it. */
const quiet = () => wait(2500);
const passed = (what) => console.log('✓', what);

// 1 and 2. The trigger does it by itself, for everyone who was there and nobody else; own answers stay.
const own = { learnerUid: 'sara', learnerId: 'L-sara', itemId: 'l', taskId: 'l1', responses: { a: 'goed' }, checked: false, updatedAt: Timestamp.fromMillis(1000) };
const A = await makeClass('one', ['mia', 'leo', 'ana', 'sara', 'zoe'], { l: {
  l1: gaps,
  l2: { content: body(gap('a'), { type: 'writing', attrs: { id: 'w' } }), key: { a: { kind: 'gap', answers: ['went'] }, w: { kind: 'writing', model: '' } } },
  l3: gaps,
} }, ['zoe']);
await A.root.collection('answers').doc('l1_sara').set(own);
await teach('one', 'l');
await A.copies.set({
  l1: { who: Object.fromEntries(['mia', 'leo', 'ana', 'sara', 'zoe', 'gone'].map((u) => [u, 'class'])), c: { class: { r: { l1: said('mia', { a: 'went', b: 'seen' }) } } } },
  l2: { who: { mia: 'g-1', leo: 'g-1', ana: 'g-1' }, c: { 'g-1': { r: { l2: said('leo', { a: 'went', w: 'We went to the sea.' }) }, done: { l2: { by: 'leo', at: Date.now() } } } } },
});
await until('the lesson to be known as live', async () => (await db.doc('learningLiveSessions/one').get()).exists);
assert.deepEqual(Object.keys(await A.answers()), ['l1_sara'], 'nothing before the end');
await setLive('one', END);
const [report] = await reported(A, 1), first = await A.answers();
assert.deepEqual(Object.keys(first).sort(), ['l1_ana', 'l1_leo', 'l1_mia', 'l1_sara', 'l2_ana', 'l2_leo', 'l2_mia']);
for (const u of ['mia', 'leo', 'ana']) {
  assert.deepEqual([first[`l1_${u}`].responses, first[`l1_${u}`].checked, first[`l1_${u}`].learnerId], [{ a: 'went', b: 'seen' }, false, `L-${u}`]);
  const w = first[`l2_${u}`];
  assert.deepEqual([w.responses, w.checked, w.score, w.total, w.toMark, w.waiting, w.shared.copy, w.shared.name], [{ a: 'went', w: 'We went to the sea.' }, true, 1, 1, ['w'], true, 'g-1', 'Group 1']);
}
passed('the trigger gives answers, score and the group’s writing to all three, one of them away, and to nobody who never came');
{ const { at, takenIn, submittedAt, late, toMark, ungradedIds, waiting, handedIn, bothForms, ...sara } = first.l1_sara; // eslint-disable-line @typescript-eslint/no-unused-vars
  assert.deepEqual(sara, own); assert.deepEqual([takenIn > 0, bothForms, handedIn, waiting], [true, true, { responses: { a: 'goed' }, score: 0, total: 2 }, false]); }
passed('a learner’s own answers are left exactly as they were');
const records = JSON.parse(report.reportsJson);
assert.deepEqual(records.find((x) => x.name === 'ana').records.map((x) => x.taskId).sort(), ['l1', 'l2']);
passed('the lesson’s report has the work done together in it');

// 3. Ending twice, and the trigger more than once at the same moment.
await setLive('one', END); await quiet();
assert.deepEqual(await A.answers(), first, 'ending again writes nothing');
assert.equal((await A.reports()).length, 1);
const B = await makeClass('two', ['mia', 'leo', 'ana'], { l: { l1: gaps, l2: gaps } });
await teach('two', 'l');
await B.copies.set({ l1: { who: { mia: 'class', leo: 'class', ana: 'class' }, c: { class: { r: { l1: said('mia', { a: 'went' }) } } } }, l2: { who: { mia: 'g-1', leo: 'g-1', ana: 'g-1' }, c: { 'g-1': { r: { l2: said('leo', { a: 'went', b: 'saw' }) }, done: { l2: { by: 'leo', at: 5 } } } } } });
const state = db.doc('classes/two/live/state'), before = await state.get();
await setLive('two', END);
const again = { params: { classId: 'two' }, data: { before, after: await state.get() } };
await Promise.all([reportEndedLesson.run(again), reportEndedLesson.run(again)]);
await reported(B, 1); await quiet();
const twice = await B.answers();
assert.equal(Object.keys(twice).length, 6);
for (const u of ['mia', 'leo', 'ana']) assert.deepEqual([twice[`l1_${u}`].responses, twice[`l2_${u}`].score, twice[`l2_${u}`].attempts], [{ a: 'went' }, 2, 1]);
assert.equal((await B.reports()).length, 1);
await reportEndedLesson.run(again); await quiet();
assert.deepEqual(await B.answers(), twice, 'a late second go writes nothing');
passed('ending twice, and the trigger three times at once, count once');

// 4. The way of working changes in the middle, then the lesson ends.
const C = await makeClass('three', ['mia', 'leo'], { l: { l1: gaps, l2: gaps } });
await teach('three', 'l');
await C.copies.set({ l1: { who: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { l1: said('mia', { a: 'went' }) } } } } });
assert.equal((await keep(stranger, { classId: 'three', itemId: 'l', taskIds: ['l1'] })).status, 'PERMISSION_DENIED');
assert.deepEqual(await keep(teacher, { classId: 'three', itemId: 'l', taskIds: ['l1'] }), { kept: 2 });
await C.copies.child('l1').update({ 'was/mia': 'g-1', 'was/leo': 'g-1', 'who/mia': 'class', 'who/leo': 'class', 'c/class/r/l1': said('leo', { b: 'saw' }) });
await setLive('three', END); await reported(C, 1);
for (const u of ['mia', 'leo']) assert.deepEqual((await C.answers())[`l1_${u}`].responses, { a: 'went', b: 'saw' });
passed('a change from groups to the whole class keeps both');

// 5. The same lesson taught again, a learner's own change since, and then another lesson started without End.
await C.root.collection('answers').doc('l1_leo').update({ 'responses.a': 'goes', updatedAt: FieldValue.serverTimestamp() });
await teach('three', 'l');
await C.copies.child('l2').set({ who: { mia: 'class', leo: 'class' }, c: { class: { r: { l2: said('mia', { a: 'went' }) } } } });
await C.copies.child('l1/c/class/r/l1').update(said('mia', { a: 'gone' }));
await setLive('three', END); await reported(C, 2);
let c = await C.answers();
assert.deepEqual([c.l1_mia.responses, c.l1_leo.responses, c.l2_mia.responses, c.l2_leo.responses], [{ a: 'gone', b: 'saw' }, { a: 'goes', b: 'saw' }, { a: 'went' }, { a: 'went' }]);
await teach('three', 'l');
await C.copies.child('l2/c/class/r/l2').update(said('leo', { b: 'saw' }));
await C.root.collection('items').doc('m').set({ type: 'lesson', title: 'm' });
await teach('three', 'm'); await reported(C, 3);
c = await C.answers();
assert.deepEqual([c.l2_mia.responses, c.l1_leo.responses.a], [{ a: 'went', b: 'saw' }, 'goes']);
passed('taught again and ended again, or left for another lesson: the new work is added and a learner’s own change stays');

// 6. A lesson that ended before any of this.
const D = await makeClass('four', ['mia', 'leo'], { old: { old1: gaps } });
await D.copies.set({ old1: { who: { mia: 'class', leo: 'class' }, c: { class: { r: { old1: said('mia', { a: 'went' }) } } } } });
assert.deepEqual(await keep(teacher, { classId: 'four' }), { kept: 2 });
const old = await D.answers();
await D.copies.child('old1/c/class/r/old1').update(said('mia', { b: 'later' }));
assert.deepEqual(await keep(teacher, { classId: 'four' }), { kept: 0 });
assert.deepEqual(await D.answers(), old);
passed('Reports fills an old lesson once');

// 7. After a group and a class have answered, the teacher takes an option out and moves another; then the lesson
// ends. The task is saved as the editor saves it: the same question, and where its options were before.
const bundle = await (await import('esbuild')).build({ stdin: { contents: "export * from './src/lib/questions.ts'; export * from './src/lib/keptPlaces.ts';", resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'error' });
const { splitKey } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const pick = (id, options, right) => ({ type: 'choice', attrs: { id, options, correct: options.indexOf(right), multi: false, display: 'radio' } });
const plain = (v) => JSON.parse(JSON.stringify(v)), saved = (content, before) => { const x = plain(splitKey(content, false, before)); return { content: x.content, key: x.key }; };
const asked = saved(body(pick('a', ['since', 'for', 'ago'], 'for'), pick('b', ['since', 'for', 'ago'], 'ago')));
const changed = saved(body(pick('a', ['ago', 'for'], 'for'), pick('b', ['ago', 'for'], 'ago')), asked.content);
const change = (path) => { const b = db.batch(); b.update(db.doc(path), { content: changed.content }); b.set(db.doc(`${path}/private/key`), changed.key); return b.commit(); };
const F = await makeClass('six', ['mia', 'leo', 'ana', 'zed'], { l: { l1: asked, l2: asked, l3: asked } });
// Zed had answered one of them by himself before, with the option that goes; Ana with one that stays.
await F.root.collection('answers').doc('l2_zed').set({ learnerUid: 'zed', learnerId: 'L-zed', itemId: 'l', taskId: 'l2', responses: { a: 0 }, checked: false, updatedAt: Timestamp.fromMillis(1000) });
await F.root.collection('answers').doc('l2_ana').set({ learnerUid: 'ana', learnerId: 'L-ana', itemId: 'l', taskId: 'l2', responses: { a: 2 }, checked: false, updatedAt: Timestamp.fromMillis(1000) });
await teach('six', 'l');
await F.copies.set({
  l1: { who: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { l1: said('mia', { a: 1, b: 0 }) }, done: { l1: { by: 'mia', at: 5 } } } } }, // “for”, and “since”, which goes
  l2: { who: { mia: 'class', leo: 'class', ana: 'class', zed: 'class' }, c: { class: { r: { l2: said('leo', { a: 1, b: 2 }) } } } },
  l3: { who: { mia: 'class', leo: 'class' }, c: { class: { r: { l3: said('leo', { a: 0 }) } } } }, // only “since”
});
await until('the lesson to be known as live', async () => (await db.doc('learningLiveSessions/six').get()).exists);
await Promise.all(['l1', 'l2', 'l3'].map((t) => change(`classes/six/items/l/tasks/${t}`)));
await setLive('six', END);
const [sixth] = await reported(F, 1), six = await F.answers();
for (const u of ['mia', 'leo']) {
  assert.deepEqual([six[`l1_${u}`].responses, six[`l1_${u}`].score, six[`l1_${u}`].total, six[`l1_${u}`].checked], [{ a: 1, b: 0 }, 1, 2, true], '“for” is still right, “since” is no answer');
  assert.deepEqual(six[`l2_${u}`].responses, { a: 1, b: 2 });
  assert.equal(six[`l3_${u}`], undefined, 'nothing is left of what they wrote there');
}
assert.deepEqual(six.l2_zed.responses, { a: 1, b: 2 }, 'his only answer had gone, so the class’s is his');
assert.deepEqual(six.l2_ana.responses, { a: 2 }, 'her own answer stays');
const mia6 = JSON.parse(sixth.reportsJson).find((x) => x.name === 'mia').records.find((x) => x.taskId === 'l1');
assert.deepEqual(mia6.questions.map((q) => [q.id, q.answered, q.correct]), [['a', true, 1], ['b', false, 0]]);
passed('an option taken out and another moved while they work: every answer means what it meant, one to the option that went is none');

// 8. The same in an exam that closes by itself, and in one where nothing else was answered.
const call = async (who, name, data) => { const r = await (await fetch(`http://127.0.0.1:${PORTS.functions}/${PROJECT}/us-central1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${who.token}` }, body: JSON.stringify({ data }) })).json(); return r.result ?? r.error; };
const G = await makeClass('seven', ['half', 'gone', 'none'], { ex: { e1: { ...asked, content: body(...asked.content.content[0].content, { type: 'writing', attrs: { id: 'w', points: 10 } }), key: { ...asked.key, w: { kind: 'writing', model: '' } } } } });
await G.root.collection('items').doc('ex').set({ type: 'exam', title: 'Exam', exam: { minutes: 10 } });
const started = Date.now() - 60 * 60000;
for (const [u, responses] of [['half', { a: 1, b: 0 }], ['gone', { a: 0, b: 0 }], ['none', null]]) {
  await G.root.collection('examRuns').doc(`i_ex_${u}`).set({ scope: 'i_ex', uid: u, learnerId: `L-${u}`, name: u, startMs: started, submittedMs: null });
  if (responses) await G.root.collection('answers').doc(`e1_${u}`).set({ learnerUid: u, learnerId: `L-${u}`, itemId: 'ex', taskId: 'e1', responses, checked: false, updatedAt: Timestamp.fromMillis(started) });
}
const w = { type: 'writing', attrs: { id: 'w', points: 10 } }, withWriting = saved(body(pick('a', ['ago', 'for'], 'for'), pick('b', ['ago', 'for'], 'ago'), w), body(...asked.content.content[0].content, w));
await db.doc('classes/seven/items/ex/tasks/e1').update({ content: withWriting.content }); await db.doc('classes/seven/items/ex/tasks/e1/private/key').set(withWriting.key);
assert.deepEqual(await call(teacher, 'manageExam', { classId: 'seven', scope: 'i_ex', action: 'settle' }), { closed: 3, marked: 3 });
const marks = Object.fromEntries((await G.root.collection('examMarks').get()).docs.map((d) => [d.get('learnerUid'), d.get('tasks').e1]));
assert.deepEqual([marks.half.score, marks.half.total, marks.half.blank], [1, 2, { w: 10 }]);
assert.deepEqual(marks.gone, marks.none, 'an exam with only such answers is marked as one handed in empty');
assert.deepEqual([marks.none.score, marks.none.total, marks.none.blank], [0, 2, { w: 10 }]);
await G.root.collection('items').doc('ex').update({ examReleased: true });
assert.equal((await call(teacher, 'manageExam', { classId: 'seven', scope: 'i_ex', action: 'settle', again: true })).marked, 3);
const released = await G.answers();
for (const u of ['half', 'gone', 'none']) assert.deepEqual([released[`e1_${u}`].checked, released[`e1_${u}`].score, released[`e1_${u}`].total, released[`e1_${u}`].responses], [true, marks[u].score, 2, u === 'half' ? { a: 1, b: 0 } : u === 'gone' ? { a: 0, b: 0 } : {}]);
passed('an exam that closes by itself after an option was taken out: the same meaning, before the results and when they are released');

// 9. What learners answered by themselves goes to the teacher when the lesson ends, without Check answers or Hand in
// (taken-in.js). They can go on: their page still writes to it through the rules, and sends its last words.
const H = await makeClass('eight', ['mia', 'leo', 'zoe'], { l: { l1: gaps, l2: { content: body({ type: 'writing', attrs: { id: 'w' } }), key: { w: { kind: 'writing', model: '' } } } } }, ['zoe']);
const pupil = await signUp('mia@example.test');
await Promise.all([H.root.collection('members').doc(pupil.uid).set({ learnerId: 'L-pupil' }), H.root.collection('attendance').doc(`l_${pupil.uid}`).set({ itemId: 'l', uid: pupil.uid, minutes: 1 }), H.root.collection('items').doc('l').update({ hidden: false, locked: false }), ...['l1', 'l2'].map((t) => H.root.collection('items').doc('l').collection('tasks').doc(t).update({ hidden: false, locked: false })),
  db.doc(`users/${pupil.uid}`).set({ role: 'learner' })]);
const pupilApp = client.initializeApp({ projectId: PROJECT }, 'pupil'), pupilScreen = store.getFirestore(pupilApp);
store.connectFirestoreEmulator(pupilScreen, host, Number(port), { mockUserToken: { sub: pupil.uid, email: 'mia@example.test' } });
const mine = (t) => store.doc(pupilScreen, 'classes', 'eight', 'answers', `${t}_${pupil.uid}`), blank = (t, responses) => ({ learnerUid: pupil.uid, learnerId: 'L-pupil', itemId: 'l', taskId: t, responses, checked: false, updatedAt: store.serverTimestamp() });
await teach('eight', 'l');
await until('the eighth lesson to be known as live', async () => (await db.doc('learningLiveSessions/eight').get()).exists);
await store.setDoc(mine('l1'), blank('l1', { a: 'went' })); await store.setDoc(mine('l2'), blank('l2', { w: 'We went' }));
assert.deepEqual(await call(pupil, 'assessTask', { classId: 'eight', itemId: 'l', action: 'end' }), { taken: 0 }, 'not while it is being taught');
await setLive('eight', END);
const key = `l1_${pupil.uid}`, text = `l2_${pupil.uid}`;
let h = await until('the answers to be taken in', async () => { const x = await H.answers(); return x[key]?.takenIn && x[text]?.takenIn ? x : null; });
assert.deepEqual([h[key].checked, h[key].attempts, h[key].handedIn.score, h[key].handedIn.total, h[text].toMark, h[text].waiting], [false, undefined, 1, 2, ['w'], true]);
await assert.rejects(store.updateDoc(mine('l1'), { takenIn: 5 }), /permission/i, 'only the server takes work in');
// Still in the middle of a sentence when it ended.
await store.updateDoc(mine('l2'), { responses: { w: 'We went to the sea.' }, updatedAt: store.serverTimestamp() });
assert.deepEqual(await call(pupil, 'assessTask', { classId: 'eight', itemId: 'l', action: 'end' }), { taken: 1 });
assert.equal((await call(stranger, 'assessTask', { classId: 'eight', itemId: 'l', action: 'end' })).status, 'PERMISSION_DENIED');
await store.updateDoc(mine('l1'), { responses: { a: 'went', b: 'saw' }, updatedAt: store.serverTimestamp() });
assert.equal((await call(pupil, 'assessTask', { classId: 'eight', itemId: 'l', taskId: 'l1' })).checked, true);
h = await H.answers();
assert.deepEqual([h[text].handedIn.responses.w, h[text].earlier ?? {}, h[key].checked, h[key].attempts, h[key].score, h[key].takenIn, h[key].handedIn], ['We went to the sea.', {}, true, 1, 2, undefined, undefined]);
await client.deleteApp(pupilApp);
passed('answers nobody checked or handed in are the teacher’s when the lesson ends, and the learner goes on and has a first try');

// A class of 30 with 20 tasks, half as a whole class and half in groups of three that checked their work.
const people = Array.from({ length: 30 }, (_, i) => `p${i}`), tasks = Array.from({ length: 20 }, (_, i) => `big${i}`);
const questions = Array.from({ length: 8 }, (_, i) => `q${i}`), page = { content: body(...questions.map(gap)), key: Object.fromEntries(questions.map((q) => [q, { kind: 'gap', answers: ['yes'] }])) };
const E = await makeClass('big', people, { big: Object.fromEntries(tasks.map((t) => [t, page])) });
const full = (by) => said(by, Object.fromEntries(questions.map((q) => [q, 'yes'])));
await teach('big', 'big');
await E.copies.set(Object.fromEntries(tasks.map((t, n) => [t, n % 2
  ? { who: Object.fromEntries(people.map((u) => [u, 'class'])), c: { class: { r: { [t]: full('p0') } } } }
  : { who: Object.fromEntries(people.map((u, i) => [u, `g-${Math.floor(i / 3)}`])), c: Object.fromEntries(Array.from({ length: 10 }, (_, g) => [`g-${g}`, { r: { [t]: full(`p${g * 3}`) }, done: { [t]: { by: `p${g * 3}`, at: 5 } } }])) }])));
await until('the big lesson to be known as live', async () => (await db.doc('learningLiveSessions/big').get()).exists);
if (process.env.LESSON_END_COST) {
  const count = { reads: 0, writes: 0 }, { DocumentReference, Query, Transaction } = require('@google-cloud/firestore');
  const wrap = (P, k, f) => { const was = P[k]; P[k] = function (...a) { return f(was.apply(this, a)); }; return () => { P[k] = was; }; };
  const back = [wrap(DocumentReference.prototype, 'get', (r) => (count.reads++, r)), wrap(Transaction.prototype, 'get', (r) => (count.reads++, r)), wrap(Query.prototype, 'get', async (r) => { const n = (await r).size; count.reads += Math.max(1, n); return r; }), wrap(Transaction.prototype, 'set', (r) => (count.writes++, r)), wrap(Transaction.prototype, 'update', (r) => (count.writes++, r))];
  const { keepSharedAnswers } = await import('../functions/learning/shared-copy.js');
  for (const turn of ['first', 'again']) { const t = Date.now(), n = await keepSharedAnswers(db, rt, 'big', 'big'); console.log(turn, { answers: n, ms: Date.now() - t, ...count, rssMB: Math.round(process.memoryUsage().rss / 1e6) }); count.reads = count.writes = 0; }
  back.forEach((f) => f());
  await db.recursiveDelete(E.root.collection('answers'));
}
const began = Date.now();
await setLive('big', END);
await until('600 answers', async () => (await E.root.collection('answers').count().get()).data().count === 600, 60000);
const took = Date.now() - began;
await until('the big report', async () => (await E.reports()).length === 1);
console.log(`  30 learners, 20 tasks: 600 answers in ${(took / 1000).toFixed(1)} s`);
passed('a class of 30 with 20 tasks is done well inside the function’s time');
await store.terminate(screen); await client.deleteApp(app);
process.exit(0);
