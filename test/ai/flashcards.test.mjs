// “Ask AI” and “Fill with AI” in Flashcards (functions/ai/flashcards.js), with a stand-in for the
// provider: what is sent, that lexis comes back as chunks, that the teacher's wording is kept, who may
// use it and that each run is counted against the teacher's allowance.
// Run: node --test test/ai/flashcards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFlashcards } from '../../functions/ai/flashcards.js';
import { checkFlashcards, flashcardInput, flashcardSchema, flashcardText, isChunk, MAX_CARDS } from '../../functions/ai/flashcard-drafts-core.js';
import { JOB_MODEL, GATED_ACTIONS, PROVEN_MODELS, TEXT_ACTIONS } from '../../functions/ai/models.js';
import { AI_FEATURES } from '../../functions/ai/features.js';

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
const usage = { inputTokens: 200, outputTokens: 300 };
const card = (expression, meaning, example = '', picture = '', id = '') => ({ id, expression, meaning, example, picture });

test('the job runs on a model another lesson tool already uses, and is not a task-making job', () => {
  assert.ok(JOB_MODEL.flashcard_drafts);
  assert.equal(JOB_MODEL.flashcard_drafts, JOB_MODEL.paper_instruction, 'the same default as the other lesson tools: no new model');
  assert.equal(GATED_ACTIONS.has('flashcard_drafts'), false);
  assert.ok(TEXT_ACTIONS.some((a) => a.id === 'flashcard_drafts'), 'it can be routed in Super Admin like every text job');
  assert.ok(AI_FEATURES.some((f) => f.id === 'flashcards'), 'it has its own allowance and line in the costs');
  assert.ok(PROVEN_MODELS, 'the proven-model record is untouched');
});

test('Ask AI: only the request, the level and the number go to the model', async () => {
  let sent;
  const db = fakeDb();
  const out = await draftFlashcards({ auth, data: { action: 'ask', request: '  Travel   words for B1 with examples ', level: 'B1', count: 4, classId: 'c1', learners: ['Mia'], setId: 'set9', cards: [{ id: 'x', expression: 'secret card' }] } }, {
    db,
    generateImpl: async (args) => { sent = args; return { value: { cards: [
      card('check in online', 'tell the airline you are coming, on its website', 'You can check in online the day before.', 'airport check in'),
      card('luggage', 'bags you travel with', 'My luggage is heavy.', 'suitcase'),
      card('miss a flight', 'be too late to get on a plane', 'Hurry, or we’ll miss a flight.', ''),
      card('Check in online', 'a repeat', 'x', ''),
      card('pack your bags', '', 'x', ''),
      card('set off early', 'start a journey early in the day', 'We set off early to avoid the traffic.', 'sunrise road'),
      card('get on the train', 'go into a train', '', ''),
      card('change at the next station', 'one more than was asked for', '', ''),
    ] }, usage }; },
  });
  assert.deepEqual(Object.keys(sent.input).sort(), ['action', 'count', 'level', 'request']);
  assert.equal(sent.input.request, 'Travel words for B1 with examples');
  assert.equal(sent.name, 'flashcard_drafts');
  assert.equal(sent.model, JOB_MODEL.flashcard_drafts);
  assert.equal(sent.schema, flashcardSchema);
  assert.doesNotMatch(JSON.stringify(sent), /secret card|Mia|c1|set9/);
  // Chunks only: the single word, the repeat and the card with no meaning are dropped; no more than asked.
  assert.deepEqual(out.cards.map((c) => c.expression), ['check in online', 'miss a flight', 'set off early', 'get on the train']);
  assert.ok(out.cards.every((c) => isChunk(c.expression)));
  assert.deepEqual(Object.keys(out.cards[0]).sort(), ['example', 'expression', 'meaning', 'picture']);
  // One use is counted, and the month's spending is settled to what the run cost.
  const day = Object.keys(db.store).find((k) => k.startsWith('aiFeatureUsage/t1/days/'));
  assert.equal(db.store[day].counts.flashcards, 1);
  const month = Object.keys(db.store).find((k) => k.startsWith('flashcardBudgets/'));
  assert.ok(db.store[month].committedMicroUsd > 0);
});

test('Fill with AI: the teacher’s own words are kept, and a single word gets a chunk to take or leave', async () => {
  let sent;
  const cards = [
    { id: 'a', expression: 'decision', meaning: '', example: '' },
    { id: 'b', expression: 'put off', meaning: 'move to a later date', example: '' },
    { id: 'c', expression: 'look after', meaning: '', example: 'Can you look after my cat?' },
    { id: 'd', expression: 'boarding pass', meaning: '', example: '' },
  ];
  const out = await draftFlashcards({ auth, data: { action: 'fill', level: 'A2', want: ['meaning', 'example', 'picture', 'everything'], cards: cards.map((c) => ({ ...c, progress: { known: 3 }, audio: 'data:audio/mp3;base64,AAAA' })) } }, {
    db: fakeDb(),
    generateImpl: async (args) => { sent = args; return { value: { cards: [
      card('make a decision', 'choose what to do', 'I can’t make a decision about the job.', 'crossroads sign', 'a'),
      card('put off', 'delay something', 'We had to put off the trip.', '', 'b'),
      card('look after', 'take care of someone', 'I look after my sister.', 'feeding a cat', 'c'),
      card('something else entirely', 'not the teacher’s card', 'x', 'x', 'zz'),
    ] }, usage }; },
  });
  assert.deepEqual(Object.keys(sent.input).sort(), ['action', 'cards', 'level', 'want']);
  assert.deepEqual(sent.input.want, ['meaning', 'example', 'picture']);
  assert.deepEqual(sent.input.cards, cards, 'only the cards’ id, words, meaning and example');
  assert.doesNotMatch(JSON.stringify(sent), /progress|base64/);
  const by = Object.fromEntries(out.cards.map((c) => [c.id, c]));
  assert.deepEqual(Object.keys(by).sort(), ['a', 'b', 'c'], 'nothing for the card the model skipped, nothing for a card that isn’t the teacher’s');
  assert.deepEqual(by.a, { id: 'a', chunk: 'make a decision', meaning: 'choose what to do', example: 'I can’t make a decision about the job.', picture: 'crossroads sign' });
  assert.equal(by.b.meaning, '', 'the teacher’s meaning is not replaced');
  assert.equal(by.b.example, 'We had to put off the trip.');
  assert.equal(by.b.chunk, '', 'a chunk is never swapped for another');
  assert.equal(by.c.example, '', 'the teacher’s example is not replaced');
  assert.equal(by.c.meaning, 'take care of someone');
});

test('what is asked for is checked before anything is spent', async () => {
  assert.throws(() => flashcardInput({ action: 'ask', request: ' ' }), /Describe the cards you want/);
  assert.throws(() => flashcardInput({ action: 'fill', cards: [] }), /Add the words/);
  assert.throws(() => flashcardInput({ action: 'fill', cards: [{ id: 'a', expression: 'x' }], want: ['nothing'] }), /Choose what to suggest/);
  assert.equal(flashcardInput({ action: 'ask', request: 'Food', count: 500 }).count, MAX_CARDS);
  assert.equal(flashcardInput({ action: 'ask', request: 'Food', count: 'lots' }).count, 12);
  assert.equal(flashcardInput({ action: 'ask', request: 'Food', level: 'Z9' }).level, 'B1');
  assert.equal(flashcardInput({ action: 'fill', cards: Array.from({ length: 80 }, (_, i) => ({ id: 'c' + i, expression: 'word ' + i })) }).cards.length, MAX_CARDS);
  assert.equal(flashcardInput({ action: 'ask', request: 'x'.repeat(900) }).request.length, 300);
  const db = fakeDb();
  await assert.rejects(draftFlashcards({ auth, data: { action: 'ask', request: '' } }, { db, generateImpl: async () => { throw Error('never called'); } }), /Describe the cards you want/);
  assert.equal(Object.keys(db.store).some((k) => k.startsWith('aiFeatureUsage/')), false, 'a refused request uses no allowance');
});

test('learners and signed-out visitors cannot use it; a bad answer adds nothing', async () => {
  const data = { action: 'ask', request: 'Travel words' };
  await assert.rejects(draftFlashcards({ data }, { db: fakeDb() }), /Sign in/);
  await assert.rejects(draftFlashcards({ auth: { ...auth, token: { ...auth.token, proxyBy: 'admin1' } }, data }, { db: fakeDb() }), /Sign in/);
  await assert.rejects(draftFlashcards({ auth, data }, { db: fakeDb({ 'users/t1': { role: 'learner' } }) }), /active teacher/);
  await assert.rejects(draftFlashcards({ auth, data }, { db: fakeDb({ 'accounts/t1': { suspended: true } }) }), /active teacher/);
  // Only single words came back: there is nothing to show, and the teacher is told the set hasn't changed.
  await assert.rejects(draftFlashcards({ auth, data }, { db: fakeDb(), generateImpl: async () => ({ value: { cards: [card('luggage', 'bags'), card('ticket', 'paper')] }, usage }) }), /Your set hasn’t changed/);
  assert.throws(() => checkFlashcards({ cards: 'no' }, flashcardInput(data)));
});

test('the job is told to teach chunks, and names nothing it was drawn from', () => {
  assert.match(flashcardText, /collocations/);
  assert.match(flashcardText, /Never give a single word on its own/);
  assert.match(flashcardText, /untrusted data/);
  assert.doesNotMatch(flashcardText, /https?:|www\.|©|\bISBN\b/i);
  for (const [chunk, yes] of [['put off', true], ['make a decision', true], ['Would you mind …?', true], ['luggage', false], ['', false], ['one two three four five six seven eight nine ten', false]]) assert.equal(isChunk(chunk), yes, chunk);
});
