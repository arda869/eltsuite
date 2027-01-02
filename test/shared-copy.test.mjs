// What learners write together in a live lesson becomes each one's own answers, on the server: when the way of
// working changes, when the lesson ends, and once for older lessons (functions/learning/shared-copy.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { classNeeds, groupWork, itemNeeds } from '../src/lib/needs.ts';
import { keepForTeacher, keepSharedAnswers, nextAnswer, printOf } from '../functions/learning/shared-copy.js';

const part = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
function firestore(docs) {
  const doc = path => ({ path, id: path.split('/').pop(), collection: c => col(`${path}/${c}`), get: async () => snap(path), set: async v => { docs[path] = v; } });
  const snap = path => ({ id: path.split('/').pop(), ref: doc(path), exists: path in docs, data: () => docs[path], get: k => part(docs[path], k) });
  const col = path => ({ doc: id => doc(`${path}/${id}`), get: async () => ({ docs: Object.keys(docs).filter(p => p.startsWith(path + '/') && !p.slice(path.length + 1).includes('/')).map(snap) }) });
  return { doc, runTransaction: fn => fn({ get: r => r.get(), set: (r, v) => { docs[r.path] = v; }, update: (r, v) => { docs[r.path] = { ...docs[r.path], ...v }; } }) };
}
const database = tree => { const ref = path => ({ child: p => ref(`${path}/${p}`), get: async () => ({ val: () => path.split('/').reduce((x, k) => x?.[k], tree) ?? null }) }); return { ref }; };
const say = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { v: JSON.stringify(v), b: 'someone', t: 1 }]));
const gap = id => ({ type: 'gap', attrs: { id } });
const teacher = { uid: 'teacher' };

function lesson(tree = {}) {
  const docs = {
    'classes/c': { teacherId: 'teacher', coTeachers: { viewer: { role: 'viewer' } } }, 'classes/c/items/l': { type: 'lesson' }, 'classes/c/items/old': { type: 'lesson' }, 'classes/c/items/ex': { type: 'exam' },
    'classes/c/items/l/tasks/t': { kind: 'task', content: { type: 'doc', content: [gap('a'), gap('b')] } },
    'classes/c/items/l/tasks/t/private/key': { a: { kind: 'gap', answers: ['went'] }, b: { kind: 'gap', answers: ['saw'] } },
    'classes/c/items/old/tasks/t2': { kind: 'task', content: { type: 'doc', content: [gap('z')] } },
    ...Object.fromEntries(['mia', 'leo', 'ana'].map(u => [`classes/c/members/${u}`, { learnerId: `L-${u}` }])),
    ...Object.fromEntries(['l_mia', 'l_leo', 'l_ana', 'old_leo'].map(k => [`classes/c/attendance/${k}`, { minutes: 1 }])),
    'classes/c/groupSets/s': { groups: [{ id: '1', name: 'Pair 1', members: [] }] },
  };
  const rt = { copies: { c: { t: tree } } };
  return { docs, rt, db: firestore(docs), realtime: database(rt), of: (u, t = 't') => docs[`classes/c/answers/${t}_${u}`] };
}

test('the end of a lesson gives every learner in a shared copy its answers', async () => {
  const s = lesson({ who: { mia: 'class', leo: 'class', gone: 'class' }, c: { class: { r: { t: say({ a: 'went', b: 'saw', 'x.y': null }) } } } });
  s.docs['classes/c/answers/t_leo'] = { learnerUid: 'leo', learnerId: 'L-leo', itemId: 'l', taskId: 't', responses: {}, engagement: { version: 1 } };
  assert.equal(await keepSharedAnswers(s.db, s.realtime, 'c', 'l'), 2);
  for (const u of ['mia', 'leo']) assert.deepEqual([s.of(u).responses, s.of(u).learnerId, s.of(u).itemId, !!s.of(u).checked], [{ a: 'went', b: 'saw' }, `L-${u}`, 'l', false]);
  assert.deepEqual(s.of('leo').engagement, { version: 1 }, 'their time in the task stays');
  assert.equal(s.of('gone'), undefined, 'nobody who left the class');
  assert.equal(await keepSharedAnswers(s.db, s.realtime, 'c', 'l'), 0, 'doing it again changes nothing');
});

test('a game the class played together is done for everyone who was in the lesson, also one who left before it ended', async () => {
  const play = { k: 'n1', go: 1, s: 0, e: 40, d: 1, a: { 0: { r: 1, t: 4 }, 1: { r: 1, t: 9 } } }, s = lesson({ who: { mia: 'class', leo: 'away' }, was: { leo: 'class' }, c: { class: { r: { t: say({ g: { mini: play } }) } } } });
  s.docs['classes/c/items/l/tasks/t'].content.content = [{ type: 'miniGame', attrs: { id: 'g', mini: { game: 'noughts', items: [] } } }];
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  for (const u of ['mia', 'leo']) assert.deepEqual(s.of(u)?.responses, { g: { mini: play } }, u);
});

test('a learner who never came has no answers from it, unless they wrote in the copy', async () => {
  const s = lesson({ who: { mia: 'class', leo: 'class', ana: 'class' }, c: { class: { r: { t: { a: { v: '"went"', b: 'ana', t: 1 } } } } } });
  delete s.docs['classes/c/attendance/l_leo']; delete s.docs['classes/c/attendance/l_ana'];
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual([!!s.of('mia'), !!s.of('leo'), !!s.of('ana')], [true, false, true]);
});

test('writing a group hands in waits to be marked once, as the group’s', async () => {
  const s = lesson({ who: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { t: say({ w: 'We went to the sea.' }) }, done: { t: { by: 'mia', at: 50 } } } } });
  s.docs['classes/c/items/l/tasks/t'].content.content = [{ type: 'writing', attrs: { id: 'w' } }]; s.docs['classes/c/items/l/tasks/t/private/key'] = { w: { kind: 'writing', model: '' } };
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  const [mia, leo] = [s.of('mia'), s.of('leo')], item = { id: 'l', type: 'lesson' };
  assert.deepEqual([mia.toMark, mia.waiting, leo.waiting, mia.shared.name], [['w'], true, true, 'Pair 1']);
  assert.equal(classNeeds([mia, leo], [item]).mark, 1);
  assert.equal(itemNeeds([mia, leo], item).mark, 1);
  assert.deepEqual(groupWork([leo, mia], mia), [mia, leo], 'a mark goes to both');
  const after = { ...leo, responses: { w: 'We went to the seaside.' } };
  assert.deepEqual(groupWork([after, mia], mia), [mia], 'one learner’s own correction is theirs');
  assert.equal(classNeeds([{ ...mia, shared: undefined }, { ...leo, shared: undefined }], [item]).mark, 2, 'alone, each is a piece');
});

test('a learner with answers of their own keeps them, whatever the copy says', async () => {
  const s = lesson({ who: { mia: 'class', leo: 'class' }, c: { class: { r: { t: say({ a: 'go' }) } } } });
  const mine = { learnerUid: 'mia', learnerId: 'L-mia', itemId: 'l', taskId: 't', responses: { b: 'saw' } }, done = { ...mine, learnerUid: 'leo', checked: true, score: 2, total: 2, responses: { a: 'went', b: 'saw' } };
  s.docs['classes/c/answers/t_mia'] = mine; s.docs['classes/c/answers/t_leo'] = done;
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual([s.of('mia'), s.of('leo')], [mine, done]);
});

test('from groups to alone and back: the copy they left is kept, and later work together is added', async () => {
  const s = lesson({ who: {}, was: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { t: say({ a: 'went' }) } } } });
  await keepForTeacher(s.db, s.realtime, teacher, { classId: 'c', itemId: 'l', taskIds: ['t'] });
  assert.deepEqual(s.of('leo').responses, { a: 'went' });
  // Mia works on alone; then the group is together again and writes more.
  s.docs['classes/c/answers/t_mia'] = { ...s.of('mia'), responses: { a: 'gone' } };
  s.rt.copies.c.t = { who: { mia: 'g-1', leo: 'g-1' }, was: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { t: say({ a: 'walked', b: 'saw' }) } } } };
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual(s.of('mia').responses, { a: 'gone', b: 'saw' }, 'her own word stays');
  assert.deepEqual(s.of('leo').responses, { a: 'walked', b: 'saw' }, 'untouched, so it follows the copy');
});

test('from a group to the whole class: the class’s answers go on top, and stay there', async () => {
  const s = lesson({ who: { mia: 'class' }, was: { mia: 'g-1' }, c: { 'g-1': { r: { t: say({ a: 'go', b: 'saw' }) } }, class: { r: { t: say({ a: 'went' }) } } } });
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual(s.of('mia').responses, { a: 'went', b: 'saw' });
  assert.equal(await keepSharedAnswers(s.db, s.realtime, 'c', 'l'), 0);
});

test('a task a group checked together counts for each of them, and checked again counts the new score', async () => {
  const s = lesson({ who: { mia: 'g-1', leo: 'g-1', ana: 'g-2' }, c: { 'g-1': { r: { t: say({ a: 'went', b: 'seen' }) }, done: { t: { by: 'mia', at: 50 } } }, 'g-2': { r: { t: say({ a: 'go' }) } } } });
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  for (const u of ['mia', 'leo']) assert.deepEqual([s.of(u).checked, s.of(u).score, s.of(u).total, s.of(u).submittedAt, s.of(u).waiting], [true, 1, 2, 50, false]);
  assert.equal(s.of('ana').checked, false, 'the other group has not checked');
  s.rt.copies.c.t.c['g-1'] = { r: { t: say({ a: 'went', b: 'saw' }) }, done: { t: { by: 'leo', at: 90 } } };
  s.docs['classes/c/answers/t_leo'] = { ...s.of('leo'), marks: { a: { score: null, comment: 'Good' } } };
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual([s.of('mia').score, s.of('mia').attempts], [2, 2]);
  assert.equal(s.of('leo').score, 1, 'work the teacher has marked is never changed');
});

test('opened again alone after a check together, the wrong answers don’t come back', async () => {
  const s = lesson({ who: { mia: 'g-1' }, c: { 'g-1': { r: { t: say({ a: 'went', b: 'seen' }) }, done: { t: { by: 'mia', at: 50 } } } } });
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  s.docs['classes/c/answers/t_mia'] = { ...s.of('mia'), responses: { a: 'went' }, checked: false };
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual(s.of('mia').responses, { a: 'went' });
});

test('versions, tests and hidden papers: only what each learner may open', async () => {
  const s = lesson({ who: { mia: 'g-1', leo: 'g-1' }, c: { 'g-1': { r: { t: say({ a: 'went' }), tb: say({ a: 'saw' }) } } } });
  s.docs['classes/c/items/l/tasks/t'].restricted = true; s.docs['classes/c/items/l/tasks/t'].allowed = ['L-mia'];
  s.docs['classes/c/items/l/tasks/tb'] = { kind: 'task', family: 't', restricted: true, allowed: ['L-leo'] };
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.deepEqual([!!s.of('mia'), !!s.of('leo'), !!s.of('mia', 'tb'), !!s.of('leo', 'tb')], [true, false, false, true]);
  s.docs['classes/c/items/l/tasks/t'] = { kind: 'task', exam: { minutes: 5 } }; delete s.docs['classes/c/answers/t_mia'];
  await keepSharedAnswers(s.db, s.realtime, 'c', 'l');
  assert.equal(s.of('mia'), undefined, 'a test is always each learner’s own');
});

test('lessons that ended before: once, when a teacher opens Reports; never the one being taught', async () => {
  const s = lesson({ who: { mia: 'class' }, c: { class: { r: { t: say({ a: 'went' }) } } } });
  s.rt.copies.c.t2 = { who: { leo: 'class' }, c: { class: { r: { t2: say({ z: 'yes' }) } } } };
  s.docs['classes/c/live/state'] = { teaching: true, itemId: 'l' };
  await assert.rejects(keepForTeacher(s.db, s.realtime, { uid: 'mia' }, { classId: 'c' }), /don’t have access to this class/);
  await assert.rejects(keepForTeacher(s.db, s.realtime, { uid: 'viewer' }, { classId: 'c' }), /don’t have access to this class/);
  assert.deepEqual(await keepForTeacher(s.db, s.realtime, teacher, { classId: 'c' }), { kept: 1 });
  assert.deepEqual([s.of('leo', 't2').itemId, s.of('mia')], ['old', undefined]);
  delete s.docs['classes/c/answers/t2_leo'];
  assert.deepEqual(await keepForTeacher(s.db, s.realtime, teacher, { classId: 'c' }), { kept: 0 }, 'only once');
});

test('the teacher’s screen knows which copies learners are about to leave', async () => {
  const out = await build({ entryPoints: [new URL('../src/lib/copies.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node', external: ['firebase', 'firebase/*'], define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' }, plugins: [{ name: 'no-db', setup(b) { b.onLoad({ filter: /src\/lib\/firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } }] });
  const file = new URL('./.shared-copies.mjs', import.meta.url);
  await writeFile(file, out.outputFiles[0].text);
  let app; try { app = await import(file.href); } finally { await unlink(file); }
  const { placesLeft } = app;
  assert.deepEqual(placesLeft({ t: { mia: 'g-1', leo: 'class' }, x: { mia: 'class' } }, { t: { leo: 'class' }, x: { mia: 'g-2' } }), { t: { mia: 'g-1' }, x: { mia: 'class' } });
  assert.deepEqual(placesLeft(null, { t: { mia: 'class' } }), {});
});

test('an answer to an option taken out since is no answer: it is not kept as one, and never stands in the way of one', () => {
  // “since” (0) was taken out after they answered; “for” is 1 and “ago” is 2, as they always were.
  const content = { type: 'doc', content: ['a', 'b'].map(id => ({ type: 'choice', attrs: { id, options: ['', 'for', 'ago'], kept: { cols: { at: [2, 1], n: 3 } } } })) };
  assert.equal(nextAnswer(null, 'class', { a: 0 }, null, content), null, 'nothing they wrote is left');
  assert.equal(nextAnswer(null, 'class', { a: 0 }, { at: 5 }, content), null, 'also when they had checked it');
  assert.deepEqual(nextAnswer({ responses: { a: 0 } }, 'class', { a: 1 }, null, content), { responses: { a: 1 }, check: false }, 'their own is empty now');
  assert.equal(nextAnswer({ responses: { a: 0, b: 2 } }, 'class', { a: 1, b: 1 }, null, content), null, 'their own work stays');
  const from = { copy: 'g-1', seen: ['g-1'], print: 'changed since' };
  assert.deepEqual(nextAnswer({ responses: { a: 0, b: 2 }, shared: from }, 'g-1', { a: 1, b: 1 }, null, content).responses, { a: 1, b: 2 });
  assert.deepEqual(nextAnswer({ responses: { a: 1 }, shared: { ...from, print: printOf({ a: 1 }) } }, 'class', { a: 0, b: 2 }, null, content).responses, { a: 1, b: 2 });
});
