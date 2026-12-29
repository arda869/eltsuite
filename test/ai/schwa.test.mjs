// Schwa's server: it can only choose one of our written answers, and keeps a question without who asked it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSchwa, checkMatch, keepQuestion, KEEP_DAYS, keptQuestion, schwaSchema } from '../../functions/schwa/index.js';
import { ANSWERS } from '../../functions/schwa/answers.js';
import { AI_FEATURES } from '../../functions/ai/features.js';
import { GATED_ACTIONS, JOB_MODEL, TEXT_ACTIONS } from '../../functions/ai/models.js';

const DAY = new Date().toISOString().slice(0, 10), DAILY = AI_FEATURES.find((f) => f.id === 'schwa').defaultLimit;
function fakeDb(docs = {}) {
  const store = { 'users/t1': { role: 'teacher' }, 'accounts/t1': {}, 'aiAgreements/t1': { answer: 'yes' }, ...docs };
  const at = (o, f) => f.split('.').reduce((x, k) => x?.[k], o);
  const snap = (path) => ({ exists: path in store, get: (f) => at(store[path], f), data: () => store[path] });
  const ref = (path) => ({ path, get: async () => snap(path) });
  const merge = (a, b) => Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map((k) => [k, b[k] && b[k].constructor === Object ? merge(a?.[k], b[k]) : k in b ? b[k] : a[k]]));
  return {
    store, doc: ref,
    runTransaction: async (fn) => { const writes = []; const out = await fn({ get: async (r) => snap(r.path), set: (r, v) => writes.push([r.path, v]), update: (r) => writes.push([r.path, { again: true }]) }); for (const [p, v] of writes) store[p] = merge(store[p], v); return out; },
  };
}
const auth = { uid: 't1', token: { email: 'teacher@example.org', email_verified: true } };
const says = (value) => async () => ({ value, usage: { inputTokens: 10, outputTokens: 5 } });
const ask = (question, db, value, more = {}) => answerSchwa({ auth, data: { question, uid: 'x', classId: 'c1' } }, { db, generateImpl: says(value), keep: async () => {}, ...more });

test('the job is listed, is not a task-making job, and its answers are ours', () => {
  assert.ok(JOB_MODEL.schwa_answer && TEXT_ACTIONS.some((a) => a.id === 'schwa_answer'));
  assert.equal(GATED_ACTIONS.has('schwa_answer'), false);
  assert.deepEqual(schwaSchema.properties.id.enum, [...ANSWERS.map((a) => a.id), '']);
});
test('only the question and our written answers are sent, and only an id comes back', async () => {
  let sent;
  const db = fakeDb();
  const out = await answerSchwa({ auth, data: { question: 'Where do I tick who came?', classId: 'c1', learners: ['Mia'] } }, { db, generateImpl: async (x) => { sent = x; return { value: { kind: 'answer', id: 'attendance', text: 'Words of its own' }, usage: { inputTokens: 1, outputTokens: 1 } }; } });
  assert.deepEqual(out, { kind: 'answer', id: 'attendance' });
  assert.deepEqual(Object.keys(sent.input).sort(), ['answers', 'question']);
  assert.doesNotMatch(JSON.stringify(sent.input), /Mia|teacher@example|"c1"|"t1"/);
  assert.equal(db.store[`aiFeatureUsage/t1/days/${DAY}`].counts.schwa, 1);
});
test('an id that isn’t ours, or anything else, is no answer', () => {
  assert.deepEqual(checkMatch({ kind: 'answer', id: 'made-up' }), { kind: 'none' });
  assert.deepEqual(checkMatch({ kind: 'off', id: 'print' }), { kind: 'off' });
  assert.deepEqual(checkMatch(null), { kind: 'none' });
});
test('teachers only, and calmly when the day’s number, the switch or the model says no', async () => {
  await assert.rejects(answerSchwa({ data: { question: 'x' } }, { db: fakeDb() }), /Sign in/);
  await assert.rejects(answerSchwa({ auth: { ...auth, token: { ...auth.token, proxyBy: 'a' } }, data: { question: 'x' } }, { db: fakeDb() }), /Sign in/);
  await assert.rejects(ask('Where is it?', fakeDb({ 'users/t1': { role: 'learner' } }), {}), /active teacher/);
  await assert.rejects(ask('Where is it?', fakeDb({ 'accounts/t1': { suspended: true } }), {}), /active teacher/);
  await assert.rejects(ask('  ', fakeDb(), {}), /Write a question/);
  await assert.rejects(ask('Where is it?', fakeDb({ 'admin/features': { apps: { schwa: false } } }), {}), /switched off/);
  await assert.rejects(ask('Where is it?', fakeDb({ 'accounts/t1': { org: 'o' }, 'orgs/o': { policy: { apps: { schwa: false } } } }), {}), /switched off/);
  const never = async () => assert.fail('the model must not be asked');
  assert.deepEqual(await ask('Where is it?', fakeDb({ [`aiFeatureUsage/t1/days/${DAY}`]: { counts: { schwa: DAILY } } }), {}, { generateImpl: never }), { kind: 'limit' });
  assert.deepEqual(await ask('Where is it?', fakeDb({ 'aiFeatureReleases/settings': { states: { schwa: 'off' } } }), {}, { generateImpl: never }), { kind: 'none' });
  assert.deepEqual(await ask('Where is it?', fakeDb(), {}, { generateImpl: async () => { throw Error('down'); } }), { kind: 'none' });
});
test('only a question with no answer is kept', async () => {
  const kept = [];
  const keep = async (_, q) => kept.push(q);
  await ask('Can I export to Moodle?', fakeDb(), { kind: 'none', id: '' }, { keep });
  await ask('When do I use since?', fakeDb(), { kind: 'off', id: '' }, { keep });
  await ask('Take the register', fakeDb(), { kind: 'answer', id: 'attendance' }, { keep });
  assert.deepEqual(kept, ['Can I export to Moodle?']);
});
test('what is kept has no address, number, link or name, is counted when repeated, and has its end', async () => {
  const q = keptQuestion('How do I move Mia Chan (mia.chan@school.org, 07700 900123) to B1 at https://x.org/a?');
  assert.doesNotMatch(q, /Mia|Chan|school|0770|900|x\.org/);
  assert.match(q, /How do I move/);
  assert.ok(keptQuestion('How do I ' + 'export '.repeat(80)).length <= 140);
  const db = fakeDb(), now = Date.now();
  await keepQuestion(db, 'Can I export my lessons somewhere?', now);
  await keepQuestion(db, 'can I export my lessons somewhere', now);
  await keepQuestion(db, 'Mia', now);
  const ids = Object.keys(db.store).filter((k) => k.startsWith('schwaQuestions/'));
  assert.equal(ids.length, 1);
  const d = db.store[ids[0]];
  assert.deepEqual(Object.keys(d).sort(), ['again', 'count', 'expiresAt', 'first', 'last', 'question']);
  assert.equal(d.expiresAt.toMillis(), now + KEEP_DAYS * 86_400_000);
});
test('the weekly allowance never stops a question and takes nothing for one; the daily limit stays', async () => {
  const usedUp = { 'aiWeeklySettings/control': { on: true, plans: { free: 0, teacher: 0, ai: 0, video: 0, school: 0 }, version: 1 } };
  const db = fakeDb(usedUp);
  assert.deepEqual(await ask('Where do I tick who came?', db, { kind: 'answer', id: 'attendance' }), { kind: 'answer', id: 'attendance' });
  assert.equal(Object.keys(db.store).some((k) => /^aiWeek(s|Holds|Use)\//.test(k)), false);
  // However many other things the teacher has started today, too.
  assert.equal((await ask('Where do I tick who came?', fakeDb({ ...usedUp, [`aiFeatureUsage/t1/days/${DAY}`]: { counts: { lessonImage: 500 } } }), { kind: 'answer', id: 'attendance' })).kind, 'answer');
  assert.deepEqual(await ask('Where is it?', fakeDb({ ...usedUp, [`aiFeatureUsage/t1/days/${DAY}`]: { counts: { schwa: DAILY } } }), {}, { generateImpl: async () => assert.fail('the model must not be asked') }), { kind: 'limit' });
});
