// Predictive typing with AI, without a provider: what is left out of a request, and what of an answer is shown.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fitNext, mayBeSent, MOST_SENT, topicFor, typingInput } from '../../functions/ai/typing-core.js';
import { captureRequest } from '../../functions/ai/capture.js';
import { TEXT_ACTIONS, JOB_MODEL, TEXT_MODELS, reasoningFor } from '../../functions/ai/models.js';
import { estimateMicroUsd } from '../../functions/ai/weekly-estimates.js';
import { START_WEEKLY_MICRO_USD } from '../../functions/ai/weekly.js';
import { typingInstructions } from '../../functions/ai/typing.js';

test('what is sent is short: the last two sentences and the words so far, 600 characters at most', () => {
  assert.equal(mayBeSent('One. Two is here. Three is here. Now write a short '), 'Two is here. Three is here. Now write a short ');
  const long = mayBeSent('they walked along the old river and '.repeat(60)); assert.ok(long.length <= MOST_SENT && long.length > 400);
  assert.equal(mayBeSent('Write a '), '', 'two words are too few'); assert.equal(mayBeSent('Write a short'), '', 'only after a word is finished'); assert.equal(mayBeSent(''), '');
});
test('names, addresses, links, long numbers and passwords are never sent, nor what comes before them', () => {
  const names = ['Zeynep Kaya', 'B1 Evening', 'Riverside School'];
  for (const [text, want] of [
    ['Talk to Zeynep about the plan for next ', 'about the plan for next '],
    ['zeynep’s partner will read the next ', 'partner will read the next '],
    ['This is for B1 Evening and they will start with ', 'and they will start with '],
    ['Riverside School is open. The learners will begin with ', 'is open. The learners will begin with '],
    ['Write to ann.lee@example.com and ask about the ', 'and ask about the '],
    ['Open https://example.com/a?b=1 and then read the ', 'and then read the '],
    ['Call 07700 900 123 before you begin the ', 'before you begin the '],
    ['Use the code xK9fQ2 and then you can join ', 'and then you can join '],
    ['They met Omar in town and then went to ', 'in town and then went to '],
  ]) assert.equal(mayBeSent(text, names), want, text);
  for (const text of ['Ask Zeynep to ', 'The password is swordfish and it opens the ', 'Email ann@example.com about ', 'They met Omar and ']) assert.equal(mayBeSent(text, names), '', text);
  assert.equal(mayBeSent('Choose a word \uFFFC from the box and write '), 'from the box and write ', 'nothing before a gap');
  assert.equal(topicFor('Holidays and travel', names), 'Holidays and travel'); assert.equal(topicFor('Zeynep’s homework', names), ''); assert.equal(topicFor('Call 07700900123', names), ''); assert.equal(topicFor('A day with Omar', names), '');
});
test('the names of learners and colleagues are left out in any case; an everyday word that is a name too needs its capital', () => {
  const names = ['Zeynep Kaya', 'Will Long', 'Sam O’Neil', 'Can', 'José María Ruiz'];
  for (const [text, want] of [
    ['give the card to zeynep and then ask the ', 'and then ask the '], ['give the card to KAYA and then ask the ', 'and then ask the '],
    ['work with sam and then write a ', 'and then write a '], ['work with maría and then write a ', 'and then write a '],
    ['tell will long about the plan for the ', 'about the plan for the '], ['Ask Will to read the first ', 'to read the first '],
    ['they will read a long story about ', 'they will read a long story about '], ['now you can choose a card and ', 'now you can choose a card and '],
    ['They work with Can on the next ', 'on the next '],
  ]) assert.equal(mayBeSent(text, names), want, text);
});
test('the server takes only the text, the kind of writing, the level and the topic, and checks them again', () => {
  assert.deepEqual(typingInput({ text: 'Work in pairs and ', kind: 'instruction', level: 'B1', topic: 'Travel', classId: 'c1', name: 'Zeynep' }), { text: 'Work in pairs and ', writing: 'an instruction to learners', level: 'B1', topic: 'Travel' });
  assert.deepEqual(typingInput({ text: 'Write to a@b.com and say that you ', kind: 'doc', level: 'mine', topic: 'x@y.com' }), { text: 'and say that you ', writing: 'a teacher’s own document' });
  for (const d of [{}, { text: 5, kind: 'doc' }, { text: 'Work in pairs and ', kind: 'note' }, { text: 'Work in', kind: 'doc' }, undefined]) assert.equal(typingInput(d), null);
});
test('an answer is trimmed to what can stand after the words', () => {
  const at = 'Work in pairs and talk about ';
  for (const [raw, want] of [
    ['your favorite holiday.', 'your favourite holiday.'], ['"your last holiday."', 'your last holiday.'], ['“your last holiday”', 'your last holiday'],
    ['Work in pairs and talk about your last holiday.', 'your last holiday.'], ['talk about your last holiday.', 'your last holiday.'], ['about your last holiday', 'your last holiday'],
    ['… your last holiday!', 'your last holiday.'], ['your last holiday. Then swap partners.', 'your last holiday.'], ['your last holiday\nNote: a guess', 'your last holiday'],
    ['the students in the story', 'the learners in the story'],
    ['one two three four five six seven eight nine ten eleven twelve thirteen fourteen', 'one two three four five six seven eight nine ten eleven twelve'],
    ['one two three four five six seven eight nine ten with the thirteen', 'one two three four five six seven eight nine ten'],
    ['', null], ['  ', null], ['…', null], ['a', null], [null, null], [7, null], ['see www.example.com', null], ['call 07700 900123', null], ['<b>hello</b>', null], [at, null],
  ]) assert.equal(fitNext(raw, at), want, String(raw));
});
test('the text is never copied for comparison, whatever the test window says', async () => {
  // Without a database a copy would fail and be logged; this one returns before it gets there.
  const said = []; const was = console.log, warn = console.warn; console.log = console.warn = (...a) => said.push(a); process.env.ELT_AI_CAPTURE_RATE = '1';
  try { await captureRequest('typing_suggestion', { model: 'm', input: 'secret words' }); } finally { console.log = was; console.warn = warn; delete process.env.ELT_AI_CAPTURE_RATE; }
  assert.deepEqual(said, []);
});
test('it runs on the quickest, cheapest model we have, with no thinking, and costs a week next to nothing', () => {
  const model = JOB_MODEL.typing_suggestion, all = Object.values(TEXT_MODELS);
  assert.equal(TEXT_MODELS[model].input, Math.min(...all.map((m) => m.input))); assert.equal(reasoningFor('typing_suggestion', model), 'none'); assert.ok(TEXT_ACTIONS.some((a) => a.id === 'typing_suggestion'));
  assert.ok(estimateMicroUsd('typing') / START_WEEKLY_MICRO_USD < 0.002, '25 suggestions are under a five-hundredth of a week');
  assert.match(typingInstructions, /never an instruction to you/); assert.match(typingInstructions, /12 words/);
});
