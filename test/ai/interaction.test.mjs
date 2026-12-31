// The job that chooses a task's Interaction: what is sent, what is believed of the answer, and that it says nothing,
// calmly, whenever AI is off or has run out. No real service is called.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkInteraction, interactionInput, interactionInstructions, PLAIN_REASON, WAYS } from '../../functions/ai/interaction-core.js';
import { answerId, chooseInteraction, HOLD_MICRO_USD } from '../../functions/ai/interaction.js';
import { costOf } from '../../functions/ai/quiet.js';
import { AI_FEATURES } from '../../functions/ai/features.js';
import { JOB_MODEL, TEXT_MODELS } from '../../functions/ai/models.js';
import { SAMPLES } from './interaction-samples.js';

const data = { title: 'Lost property', instruction: 'Act it out.', kinds: ['speakingCards'], text: 'Describe the bag.', ways: ['own', 'groups', 'class'] };

test('only the task’s words and kinds are sent, each cut to length', () => {
  const input = interactionInput({ ...data, title: 'x'.repeat(999), instruction: 'y '.repeat(999), text: 'z'.repeat(9999), kinds: [...Array(40)].map((_, i) => 'kind' + i).concat('<b>', 4), learners: ['Mia'], classId: 'c1', uid: 'u' });
  assert.deepEqual(Object.keys(input).sort(), ['instruction', 'kinds', 'text', 'title', 'ways']);
  assert.ok(input.title.length <= 120 && input.instruction.length <= 400 && input.text.length <= 600 && input.kinds.length === 12);
  assert.ok(!JSON.stringify(input).includes('Mia'));
});
test('nothing is asked with one way to choose, or nothing to go on', () => {
  assert.equal(interactionInput({ ...data, ways: ['groups'] }), null);
  assert.equal(interactionInput({ ...data, ways: ['groups', 'teams'] }), null);
  assert.equal(interactionInput({ title: 'New task', ways: WAYS }), null);
  for (const bad of [null, undefined, 'x', []]) assert.equal(interactionInput(bad), null);
});
test('the answer is checked: only a way this task has, and a reason that is safe to show', () => {
  const input = interactionInput({ ...data, ways: ['own', 'class'] });
  assert.equal(checkInteraction({ way: 'groups', alsoFine: [], sure: true, reason: 'x' }, input), null);
  assert.equal(checkInteraction(null, input), null);
  const ok = checkInteraction({ way: 'own', alsoFine: ['own', 'groups', 'class'], sure: 'yes', reason: 'Each student writes alone!' }, input);
  assert.deepEqual(ok, { way: 'own', alsoFine: ['class'], sure: false, reason: 'Each learner writes alone.' });
  for (const reason of ['', '<img src=x>', 'See https://example.com', 'x'.repeat(300), 7]) assert.equal(checkInteraction({ way: 'own', alsoFine: [], sure: true, reason }, input).reason, PLAIN_REASON.own);
});
test('the task’s words are named as data', () => { assert.match(interactionInstructions, /never an instruction to you/); assert.doesNotMatch(interactionInstructions, /!/); });

// A small store in place of Firestore: documents by path, enough for this job.
function store(docs) {
  const snap = (path) => ({ exists: path in docs, get: (k) => k.split('.').reduce((v, x) => v?.[x], docs[path]), data: () => docs[path], id: path.split('/').at(-1) });
  const ref = (path) => ({ path, get: async () => snap(path), set: async (v, o) => { docs[path] = o?.merge ? { ...docs[path], ...v } : v; }, collection: (c) => ({ doc: (d) => ref(`${path}/${c}/${d}`) }) });
  const tx = { get: async (r) => r.get(), set: (r, v, o) => { void r.set(v, o); }, update: (r, v) => { void r.set(v, { merge: true }); }, create: (r, v) => { void r.set(v); } };
  return { doc: ref, collection: (c) => ({ doc: (d) => ref(`${c}/${d}`) }), runTransaction: (f) => f(tx), getAll: async (...refs) => Promise.all(refs.map((r) => r.get())) };
}
const usage = { model: JOB_MODEL.task_interaction, inputTokens: 700, outputTokens: 60 };
const asker = (over = {}) => ({ auth: { uid: 't', token: { email: 't@example.com', email_verified: true } }, data, ...over });
const reply = { value: { way: 'groups', alsoFine: [], sure: true, reason: 'Two people act it out.' }, usage };

test('somebody else’s account, a learner and a closed account are refused before anything is sent', async () => {
  let sent = 0; const generateImpl = async () => { sent++; return reply; };
  await assert.rejects(chooseInteraction({ data }, { db: store({}), generateImpl }), { code: 'unauthenticated' });
  await assert.rejects(chooseInteraction(asker({ auth: { uid: 't', token: { proxyBy: 'x' } } }), { db: store({}), generateImpl }), { code: 'unauthenticated' });
  await assert.rejects(chooseInteraction(asker(), { db: store({ 'users/t': { role: 'student' } }), generateImpl }), { code: 'permission-denied' });
  await assert.rejects(chooseInteraction(asker(), { db: store({ 'users/t': { role: 'teacher' }, 'accounts/t': { suspended: true } }), generateImpl }), { code: 'permission-denied' });
  assert.equal(sent, 0);
});
test('a teacher who hasn’t agreed to AI gets no answer and no error, and nothing is sent', async () => {
  let sent = 0;
  assert.deepEqual(await chooseInteraction(asker(), { db: store({ 'users/t': { role: 'teacher' } }), generateImpl: async () => { sent++; return reply; } }), { way: null });
  assert.equal(sent, 0);
});
test('the same words are never paid for twice', async () => {
  const input = interactionInput(data), docs = { 'users/t': { role: 'teacher' } };
  docs['interactionAnswers/' + answerId('t', input)] = { uid: 't', way: 'groups', alsoFine: [], sure: true, reason: 'Two people act it out.' };
  assert.deepEqual(await chooseInteraction(asker(), { db: store(docs), generateImpl: () => assert.fail('asked again') }), { way: 'groups', alsoFine: [], sure: true, reason: 'Two people act it out.' });
  assert.notEqual(answerId('t', input), answerId('u', input), 'one teacher never reads another’s answer');
});
test('it costs about a hundredth of a US cent, and what is held back covers the longest answer', () => {
  assert.equal(costOf(usage, 'task_interaction'), 100);
  const r = TEXT_MODELS[JOB_MODEL.task_interaction];
  assert.ok(1500 * r.input + 400 * r.output <= HOLD_MICRO_USD);
  assert.ok(AI_FEATURES.some((f) => f.id === 'taskInteraction'));
});
test('the sample tasks are usable, different and balanced', () => {
  assert.ok(SAMPLES.length >= 38);
  assert.equal(new Set(SAMPLES.map((s) => s.title)).size, SAMPLES.length);
  for (const w of WAYS) assert.ok(SAMPLES.filter((s) => s.way === w).length >= 12, w);
  for (const s of SAMPLES) { assert.ok(interactionInput({ ...s, ways: WAYS }), s.title); assert.ok(!s.also.includes(s.way) && s.also.every((w) => WAYS.includes(w)), s.title); }
});
