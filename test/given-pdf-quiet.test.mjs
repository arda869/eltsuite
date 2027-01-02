// A PDF given to a class: the server says which answers are right, never the right ones, and with No checking it says neither.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessTaskForLearner } from '../functions/learning/assessment.js';

const part = (o, path) => path.split('.').reduce((x, k) => x?.[k], o), at = 'classes/c/items/l';
function firestore(docs) {
  const doc = (path) => ({ path, id: path.split('/').pop(), get parent() { return col(path.split('/').slice(0, -1).join('/')); }, collection: (c) => col(`${path}/${c}`), get: async () => snap(path) });
  const snap = (path) => ({ id: path.split('/').pop(), ref: doc(path), exists: path in docs, data: () => docs[path], get: (k) => part(docs[path], k) });
  const col = (path) => ({ doc: (id) => doc(`${path}/${id}`) });
  return { doc, runTransaction: (fn) => fn({ get: (r) => r.get(), update: (r, v) => { docs[r.path] = { ...docs[r.path], ...v }; }, set: (r, v) => { docs[r.path] = v; } }) };
}
async function handIn(given) {
  const docs = {
    'classes/c/members/mia': { learnerId: 'L' }, [at]: { type: 'practice', givenPdf: { file: 'f', task: 't', say: '', by: 'x', at: 1, ...given } },
    [`${at}/tasks/t`]: { kind: 'task', givenPdf: true, afterCheck: 'none', content: { type: 'doc', content: [{ type: 'paragraph', content: ['a', 'b'].map((id) => ({ type: 'gap', attrs: { id } })) }] } },
    [`${at}/tasks/t/private/key`]: { a: { kind: 'gap', answers: ['goes'] }, b: { kind: 'gap', answers: ['saw'] } },
    'classes/c/answers/t_mia': { learnerUid: 'mia', learnerId: 'L', itemId: 'l', taskId: 't', responses: { a: 'goes', b: 'seen' } },
  };
  const run = () => assessTaskForLearner(firestore(docs), { uid: 'mia', token: {} }, { classId: 'c', itemId: 'l', taskId: 't', action: 'check' });
  return { first: await run(), again: await run(), answer: docs['classes/c/answers/t_mia'] };
}

test('the learner is told which of theirs are right, and never the right answers', async () => {
  const { first, again } = await handIn({});
  assert.equal(first.key, null); assert.deepEqual(Object.keys(first.right).sort(), ['a', 'b']); assert.notDeepEqual(first.right.a, first.right.b); assert.deepEqual(again, first);
});
test('No checking: nothing about right or wrong leaves the server, now or when the PDF is opened again, and the teacher still has the score', async () => {
  const { first, again, answer } = await handIn({ quiet: true });
  assert.deepEqual(first, { key: null, checked: true }); assert.deepEqual(again, first); assert.deepEqual([answer.score, answer.total], [1, 2]);
});
