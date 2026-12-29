// Schwa's server: it chooses an answer or writes a short one from the facts it sends, checks what comes back, and keeps a question without who asked it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSchwa, keepQuestion, KEEP_DAYS, keptQuestion } from '../../functions/schwa/index.js';
import { checkReply, factsFor, MOST_FACTS } from '../../functions/schwa/reply.js';
import { entryOf } from '../../functions/schwa/known.js';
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

test('the job is listed and is not a task-making job', () => {
  assert.ok(JOB_MODEL.schwa_answer && TEXT_ACTIONS.some((a) => a.id === 'schwa_answer'));
  assert.equal(GATED_ACTIONS.has('schwa_answer'), false);
});
test('only the question, the one before and our own facts are sent, forty at most', async () => {
  let sent;
  const db = fakeDb(), run = (data, value) => answerSchwa({ auth, data }, { db, keep: async () => {}, generateImpl: async (x) => { sent = x; return { value, usage: { inputTokens: 1, outputTokens: 1 } }; } });
  const out = await run({ question: 'Where do I tick who came?', classId: 'c1', learners: ['Mia'] }, { kind: 'answer', id: 'attendance', text: 'Words of its own', uses: [], near: [] });
  assert.deepEqual(out, { kind: 'answer', id: 'attendance' });
  assert.deepEqual(Object.keys(sent.input).sort(), ['facts', 'question']);
  assert.ok(sent.input.facts.length <= MOST_FACTS && sent.input.facts.every(([id]) => entryOf(id)));
  assert.doesNotMatch(JSON.stringify(sent.input), /Mia|teacher@example|"c1"|"t1"/);
  assert.equal(db.store[`aiFeatureUsage/t1/days/${DAY}`].counts.schwa, 1);
  await run({ question: 'and on paper?', last: { question: 'how do I add a timeline', ids: ['add:timeline', 'made-up', { a: 1 }], answer: 'Mia' } }, { kind: 'write', text: 'The timeline prints as it is.', uses: ['add:timeline'], id: '', near: [] });
  assert.deepEqual(sent.input.before, { question: 'how do I add a timeline', facts: ['add:timeline'] });
  assert.equal(sent.input.facts[0][0], 'add:timeline');
  assert.doesNotMatch(JSON.stringify(sent.input), /Mia|made-up/);
});
test('the weekly amount of AI is a fact only while it is on', async () => {
  const facts = async (docs) => { let sent; await answerSchwa({ auth, data: { question: 'how much ai do I have left this week' } }, { db: fakeDb(docs), keep: async () => {}, generateImpl: async (x) => { sent = x.input.facts; return { value: null, usage: { inputTokens: 1, outputTokens: 1 } }; } }); return sent; };
  assert.ok(!(await facts({})).some(([id, , a]) => id === 'ai-week' || /amount of AI/.test(a)));
  const on = await facts({ 'aiWeeklySettings/control': { on: true } });
  assert.ok(on.some(([id]) => id === 'ai-week') && on.length <= MOST_FACTS);
});
test('what comes back is checked: ids only from the facts sent, and written words only with a fact behind them', () => {
  const sent = factsFor('how do I print a lesson', null), write = (more) => checkReply({ kind: 'write', text: 'Open the lesson, then File, and choose Print.', uses: ['print'], id: 'print', near: [], ...more }, sent);
  assert.deepEqual(write({}), { kind: 'write', text: 'Open the lesson, then File, and choose Print.', uses: ['print'], id: 'print' });
  assert.equal(write({ id: 'made-up' }).id, '');
  for (const [what, bad] of Object.entries({
    'no id': { uses: [] }, 'one made-up id': { uses: ['print', 'made-up'] }, 'an id that was not sent': { uses: ['calendar-google'] }, 'no words': { text: '' }, 'four sentences': { text: 'One. Two. Three. Four.' },
    'too long': { text: 'word '.repeat(90) }, 'a link': { text: 'Go to https://x.org now.' }, 'a tag': { text: 'Press <b>Print</b>.' }, 'an address': { text: 'Write to a@b.org.' }, 'not text': { text: { a: 1 } },
  })) assert.equal(write(bad).kind, 'unsure', what);
  assert.equal(write({ text: 'Press Print!' }).text, 'Press Print.');
  assert.equal(checkReply({ kind: 'answer', id: 'made-up' }, sent).kind, 'unsure');
  assert.equal(checkReply(null, sent).near.length, 3);
  assert.deepEqual(checkReply({ kind: 'off', near: ['print', 'made-up', 'print'] }, sent), { kind: 'off', near: ['print'] });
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
test('only a question our facts don’t answer is kept', async () => {
  const kept = [];
  const keep = async (_, q) => kept.push(q);
  await ask('Can I export to Moodle?', fakeDb(), { kind: 'unsure', near: [] }, { keep });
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
