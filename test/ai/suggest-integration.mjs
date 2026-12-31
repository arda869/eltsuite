// What an empty task could be, with the real handler and the Firestore emulator. The AI service is simulated, never billed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-suggest' }); const db = getFirestore();
process.env.OPENAI_API_KEY = 'test-only';
const { taskSuggestions } = await import('../../functions/ai/suggest.js');
const day = new Date().toISOString().slice(0, 10);
for (const uid of ['sg-teacher', 'sg-not-asked', 'sg-off', 'sg-capped', 'sg-learner']) await db.doc('users/' + uid).set({ role: uid === 'sg-learner' ? 'learner' : 'teacher' });
for (const uid of ['sg-teacher', 'sg-off', 'sg-capped']) await db.doc('aiAgreements/' + uid).set({ answer: 'yes' });
const idea = (kind, line) => ({ kind, line, direction: 'Six short questions.' });
// The month's money is shared with other small jobs, whose own test spends it all.
await db.doc('interactionBudgets/' + day.slice(0, 7)).delete();
let calls = 0, fail = false, answer = { suggestions: [idea('matching', 'Learners match six words with their meanings.'), idea('discussion', 'Learners talk about a weekend.')] }; const oldFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) !== 'https://api.openai.com/v1/responses') return oldFetch(url, options);
  calls++; const body = JSON.parse(options.body), input = JSON.parse(body.input);
  assert.equal(body.store, false); assert.deepEqual(Object.keys(input).sort(), ['after', 'ages', 'before', 'lesson', 'level']); assert.ok(!options.body.includes('sg-teacher') && !options.body.includes('secret'), 'more was sent than was said');
  if (fail) throw Error('Simulated failure');
  return { ok: true, json: async () => ({ status: 'completed', usage: { input_tokens: 900, output_tokens: 150 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] }) };
};
const near = { lesson: 'Weekends', level: 'A2', ages: 'teens', before: [{ title: 'Two weekends away', instruction: 'Read the text.', kinds: [], text: 'Mina drove to a lake.', secret: 'secret' }], after: [], classId: 'secret' };
const call = (data = near, uid = 'sg-teacher') => taskSuggestions.run({ auth: { uid, token: {} }, data }), none = { suggestions: [] };
const quiet = async (...a) => { try { return await call(...a); } catch { return none; } };
const count = async (uid) => (await db.doc(`aiFeatureUsage/${uid}/days/${day}`).get()).get('counts.taskSuggestions') ?? 0;
try {
  assert.deepEqual(await call(), answer); assert.equal(calls, 1); assert.equal(await count('sg-teacher'), 1);
  assert.deepEqual(await call(), answer); assert.equal(calls, 1, 'the same lesson was paid for twice'); assert.equal(await count('sg-teacher'), 1);
  assert.equal((await db.collection(`aiWeeks/sg-teacher/weeks`).get()).size, 0, 'it was taken from the teacher’s week');
  console.log('PASS suggestions are counted for the day, kept, and not taken from the week');
  answer = { suggestions: [idea('matching', 'One only.')] }; assert.deepEqual(await call({ ...near, lesson: 'Food' }), none);
  fail = true; assert.deepEqual(await call({ ...near, lesson: 'Travel' }), none); fail = false;
  const at = calls; assert.deepEqual(await call({ lesson: 'Lesson 4', before: [], after: [] }), none);
  console.log('PASS one idea, a failure, or nothing to go on: no cards and no error');
  assert.deepEqual(await quiet(near, 'sg-not-asked'), none); assert.deepEqual(await quiet(near, 'sg-learner'), none);
  await db.doc('aiAllowances/sg-off').set({ limits: { taskSuggestions: 0 } }); assert.deepEqual(await quiet(near, 'sg-off'), none);
  await db.doc(`aiFeatureUsage/sg-capped/days/${day}`).set({ counts: { taskSuggestions: 60 } }); assert.deepEqual(await quiet(near, 'sg-capped'), none);
  assert.equal(calls, at, 'something was sent for somebody with no AI');
  console.log('PASS not agreed to, a learner, turned off, or today’s used: nothing is sent');
} finally { globalThis.fetch = oldFetch; }
// A refusal lets go of what it read a moment after it answers. Leaving before that keeps those records locked for the next test,
// so this waits until the month's money can be written again.
await db.doc('interactionBudgets/' + day.slice(0, 7)).delete();
process.exit(0);
