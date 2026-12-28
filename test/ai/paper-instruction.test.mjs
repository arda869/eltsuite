import test from 'node:test';
import assert from 'node:assert/strict';
import { writePaperInstruction, paperInstructionInput, checkPaperInstruction, PRINTS_AS } from '../../functions/ai/paper-instruction.js';
import { JOB_MODEL, GATED_ACTIONS } from '../../functions/ai/models.js';

function fakeDb(docs = {}) {
  const store = { 'users/t1': { role: 'teacher' }, 'accounts/t1': {}, 'aiAgreements/t1': { answer: 'yes' }, ...docs };
  const snap = (path) => ({ exists: path in store, get: (f) => f.split('.').reduce((o, k) => o?.[k], store[path]), data: () => store[path] });
  const ref = (path) => ({ path, get: async () => snap(path) });
  return {
    store,
    doc: ref,
    runTransaction: async (fn) => fn({ get: async (r) => snap(r.path), set: (r, v) => { store[r.path] = { ...(store[r.path] ?? {}), ...v }; } }),
  };
}
const auth = { uid: 't1', token: { email: 'teacher@example.org', email_verified: true } };

test('the job has its own model entry and is not a task-making job', () => {
  assert.ok(JOB_MODEL.paper_instruction);
  assert.equal(GATED_ACTIONS.has('paper_instruction'), false);
});

test('only the instruction, element kinds and level go to the model', async () => {
  let sent;
  const db = fakeDb();
  const out = await writePaperInstruction({ auth, data: { instruction: 'Click the right word.', kinds: ['dropdown', 'nonsense', 'dropdown'], level: 'A2', content: 'secret task text', classId: 'c1', learners: ['Mia'] } }, {
    db,
    generateImpl: async (args) => { sent = args; return { value: { paper: 'Circle the right word!', same: false }, usage: { inputTokens: 10, outputTokens: 5 } }; },
  });
  assert.deepEqual(Object.keys(sent.input).sort(), ['instruction', 'kinds', 'level', 'printsAs']);
  assert.deepEqual(sent.input.kinds, ['dropdown']);
  assert.equal(sent.input.printsAs.dropdown, PRINTS_AS.dropdown);
  assert.equal(sent.name, 'paper_instruction');
  assert.doesNotMatch(JSON.stringify(sent), /secret task text|Mia|c1/);
  assert.deepEqual(out, { paper: 'Circle the right word.', same: false });
});

test('learners and signed-out visitors cannot use it, and empty instructions are refused', async () => {
  await assert.rejects(writePaperInstruction({ data: { instruction: 'Click.' } }, { db: fakeDb() }), /Sign in/);
  await assert.rejects(writePaperInstruction({ auth, data: { instruction: 'Click.' } }, { db: fakeDb({ 'users/t1': { role: 'learner' } }) }), /active teacher/);
  assert.throws(() => paperInstructionInput({ instruction: '   ' }), /screen instruction first/);
  assert.equal(paperInstructionInput({ instruction: 'Type it.', level: 'Z9' }).level, 'B1');
  assert.throws(() => checkPaperInstruction({ paper: '' }, { instruction: 'Type.' }));
});
