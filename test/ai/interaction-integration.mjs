// Choosing a task's Interaction, with the real handler and the Firestore emulator. The AI service is simulated, never billed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-interaction' }); const db = getFirestore();
process.env.OPENAI_API_KEY = 'test-only';
const { taskInteraction } = await import('../../functions/ai/interaction.js');
const day = new Date().toISOString().slice(0, 10), month = day.slice(0, 7);
for (const uid of ['ix-teacher', 'ix-not-asked', 'ix-off', 'ix-capped']) await db.doc('users/' + uid).set({ role: 'teacher' });
for (const uid of ['ix-teacher', 'ix-off', 'ix-capped']) await db.doc('aiAgreements/' + uid).set({ answer: 'yes' });
let calls = 0, answer = { way: 'groups', alsoFine: [], sure: true, reason: 'Two people act it out.' }, fail = false; const oldFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) !== 'https://api.openai.com/v1/responses') return oldFetch(url, options);
  calls++; const body = JSON.parse(options.body), input = JSON.parse(body.input);
  assert.equal(body.store, false); assert.equal(body.model, 'gpt-6-luna'); assert.deepEqual(Object.keys(input).sort(), ['instruction', 'kinds', 'text', 'title', 'ways']);
  assert.ok(!options.body.includes('ix-teacher'), 'the teacher’s account is in the request');
  if (fail) throw Error('Simulated failure');
  return { ok: true, json: async () => ({ status: 'completed', usage: { input_tokens: 700, output_tokens: 60 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] }) };
};
const task = { title: 'Lost property', instruction: 'Act it out.', kinds: ['speakingCards'], text: 'Describe the bag.', ways: ['own', 'groups', 'class'] };
const call = (data = task, uid = 'ix-teacher') => taskInteraction.run({ auth: { uid, token: {} }, data });
const spent = async () => (await db.doc(`interactionBudgets/${month}`).get()).get('committedMicroUsd') ?? 0;
try {
  assert.deepEqual(await call(), answer); assert.equal(calls, 1);
  assert.equal((await db.doc(`aiFeatureUsage/ix-teacher/days/${day}`).get()).get('counts.taskInteraction'), 1);
  const first = await spent(); assert.ok(first > 0 && first < 1000, `the hold was not settled: ${first}`);
  assert.deepEqual(await call(), answer); assert.equal(calls, 1, 'the same words were paid for twice'); assert.equal(await spent(), first);
  const kept = (await db.collection('interactionAnswers').get()).docs[0].data(); assert.ok(!JSON.stringify(kept).includes('Describe the bag') && kept.expiresAt);
  console.log('PASS an answer is counted, settled at its cost and kept without the task’s words');
  answer = { ...answer, way: 'teams' }; assert.deepEqual(await call({ ...task, title: 'Another' }), { way: null });
  fail = true; const before = await spent(); assert.deepEqual(await call({ ...task, title: 'A third' }), { way: null }); assert.ok(await spent() > before, 'a call that may have been charged is not held'); fail = false;
  console.log('PASS a wrong answer or a failure is no answer, never an error');
  answer = { ...answer, way: 'groups' }; const at = calls;
  assert.deepEqual(await call(task, 'ix-not-asked'), { way: null });
  await db.doc('aiAllowances/ix-off').set({ limits: { taskInteraction: 0 } }); assert.deepEqual(await call(task, 'ix-off'), { way: null });
  await db.doc(`aiFeatureUsage/ix-capped/days/${day}`).set({ counts: { taskInteraction: 150 } }); assert.deepEqual(await call(task, 'ix-capped'), { way: null });
  await db.doc(`interactionBudgets/${month}`).set({ committedMicroUsd: 10_000_000_000 }); assert.deepEqual(await call({ ...task, title: 'No money left' }), { way: null });
  assert.equal(calls, at, 'something was sent for a teacher with no AI');
  console.log('PASS not agreed to, turned off, today’s used or the month’s money spent: nothing is sent and nobody is told off');
} finally { globalThis.fetch = oldFetch; }
process.exit(0);
