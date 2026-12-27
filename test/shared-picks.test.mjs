// Cards, a wheel and boxes played as a whole class: the score counts the questions on the cards the class has
// drawn, the same on the server as on the learner's screen (functions/learning/shared-picks.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessTaskForLearner } from '../functions/learning/assessment.js';
import { checkSubTaskForLearner } from '../functions/learning/check-subtask.js';
import { nextTurn } from '../src/lib/turns.ts';

const part = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
function firestore(docs) {
  const doc = path => ({ path, id: path.split('/').pop(), get parent() { return col(path.split('/').slice(0, -1).join('/')); }, collection: c => col(`${path}/${c}`), get: async () => snap(path) });
  const snap = path => ({ id: path.split('/').pop(), ref: doc(path), exists: path in docs, data: () => docs[path], get: k => part(docs[path], k) });
  const col = path => ({ doc: id => doc(`${path}/${id}`) });
  return { doc, runTransaction: fn => fn({ get: r => r.get(), update: (r, v) => { docs[r.path] = { ...docs[r.path], ...v }; }, set: (r, v) => { docs[r.path] = v; } }) };
}
const pack = (mode, play) => ({ type: 'randomPick', attrs: { id: 'k', mode, play }, content: ['a', 'b'].map(id => ({ type: 'pickCard', content: [{ type: 'gap', attrs: { id } }] })) });
const at = 'classes/c/items/l/tasks/';
function lesson(content, task, responses, drawn = [0]) {
  const docs = {
    'classes/c/members/mia': { learnerId: 'L' }, 'classes/c/items/l': { type: 'lesson' },
    [`${at}t`]: { kind: 'task', content: { type: 'doc', content }, ...task },
    [`${at}t/private/key`]: { a: { kind: 'gap', answers: ['goes'] }, b: { kind: 'gap', answers: ['saw'] } },
    'classes/c/answers/t_mia': { learnerUid: 'mia', learnerId: 'L', itemId: 'l', taskId: 't', responses },
  };
  if (drawn) docs['classes/c/picks/t_k'] = { h: drawn, b: [] };
  return docs;
}
const check = async (docs, run = assessTaskForLearner, more = {}) => {
  await run(firestore(docs), { uid: 'mia', token: {} }, { classId: 'c', itemId: 'l', taskId: 't', action: 'check', ...more });
  return docs['classes/c/answers/t_mia'];
};

for (const mode of ['cards', 'wheel', 'boxes']) test(`${mode}: “Whole class” counts what the class has drawn`, async () => {
  const a = await check(lesson([pack(mode, 'own')], { interaction: 'class' }, { a: 'goes' }));
  assert.deepEqual([a.score, a.total], [1, 1]);
});
test('an older pack that says it is the class’s is still the class’s, until the teacher chooses', async () => {
  let a = await check(lesson([pack('cards', 'class')], {}, { a: 'goes' }));
  assert.deepEqual([a.score, a.total], [1, 1]);
  a = await check(lesson([pack('cards', 'class')], { interaction: 'own' }, { b: 'saw', k: { h: [1], b: [] } }));
  assert.deepEqual([a.score, a.total], [1, 1], 'their own card, not the class’s');
});
test('on their own: only the cards the learner drew', async () => {
  const a = await check(lesson([pack('cards', 'own')], {}, { b: 'saw', k: { h: [1], b: [] } }));
  assert.deepEqual([a.score, a.total], [1, 1]);
});
test('a version follows the first task of its set', async () => {
  const docs = lesson([pack('cards', 'own')], { family: 'main' }, { a: 'goes' });
  docs[`${at}main`] = { kind: 'task', interaction: 'class', content: { type: 'doc', content: [] } };
  const a = await check(docs);
  assert.deepEqual([a.score, a.total], [1, 1]);
});
test('cards in a part of a task are counted when the part is checked', async () => {
  const docs = lesson([{ type: 'subTask', attrs: { id: 'p' }, content: [pack('cards', 'own')] }], { interaction: 'class' }, { a: 'goes' });
  const a = await check(docs, checkSubTaskForLearner, { partId: 'p' });
  assert.deepEqual([a.score, a.total], [1, 1]);
});

test('Pick a learner: everyone has a turn before anyone comes up twice, and nobody twice running', () => {
  const people = (...ids) => ids.map(id => ({ id, name: id })), all = people('ken', 'mia', 'sara', 'ana');
  let had = [], last = '';
  for (let round = 0; round < 60; round++) {
    const seen = new Set();
    for (let i = 0; i < all.length; i++) { const t = nextTurn(all, had); assert.notEqual(t.winner.id, last, 'the same learner twice running'); seen.add(last = t.winner.id); had = t.had; }
    assert.equal(seen.size, all.length, 'somebody came up twice before the others had a turn');
  }
  // Somebody who comes late is in this round, and somebody who has left isn't waited for.
  let t = nextTurn(people('ken', 'mia', 'leo'), ['ken', 'mia']); assert.equal(t.winner.id, 'leo'); assert.deepEqual(t.had, ['ken', 'mia', 'leo']);
  t = nextTurn(people('ken', 'mia'), ['sara', 'ken', 'mia']); assert.equal(t.winner.id, 'ken'); assert.deepEqual(t.had, ['ken']);
  assert.equal(nextTurn(people('ken'), ['ken']).winner.id, 'ken', 'the only one there'); assert.equal(nextTurn([], []), null);
});
