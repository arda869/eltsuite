// The task comes first in every kind of feedback, words are counted in code, and what AI says is held to the text.
// Run: node --test test/task-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTask, countWords, findIn, lengthOf, shortCap, shortNote, talkLength, taskTip } from '../functions/ai/task-check.js';
import { alreadyThere, checkUses, safeWords, saysACount, saysAllRight } from '../functions/ai/feedback-check.js';
import { checkChoice, givenFeedback } from '../functions/speaking/feedback.js';
import { guideForTask, readyGuide } from '../functions/ai/guides.js';

const general = { kind: 'general', areas: [], guide: null }, areas = { kind: 'areas', areas: ['Articles'], guide: null };
const said = (text) => [{ role: 'learner', text, at: 1 }];
const reply = (p = {}) => ({ well: 'You say what you want.', next: 'Say why you want it.', nextUse: '', quotes: [], fix: null, task: { parts: [], tip: '' }, mistakes: [], ...p });

test('words are counted here, and a text is short under four fifths of what was asked', () => {
  assert.equal(countWords('It’s 5 o’clock — time to go.  '), 6);
  const of = (n) => lengthOf('word '.repeat(n), 250).state;
  assert.deepEqual([of(250), of(240), of(200), of(199)], ['ok', 'under', 'under', 'short']);
  assert.equal(lengthOf('two words', 0).state, 'ok');
  assert.equal(talkLength(said('I want coffee.'), 120).state, 'short');
});
test('a text that is well short is never marked as if it were complete', () => {
  const task = { parts: [], tip: '', length: lengthOf('word '.repeat(166), 250) };
  assert.match(shortNote(task), /166 of the 250/);
  assert.equal(shortCap(9, task), 5);
  assert.equal(shortCap(9, { length: lengthOf('word '.repeat(250), 250) }), 9);
  assert.match(taskTip(task), /at least 250 words, and you wrote 166/);
});
test('a part of the task said to be there must be there', () => {
  const text = 'I think cars are bad.', task = checkTask({ parts: [{ asks: 'Your opinion', done: 'yes', quote: 'I think cars are bad' }, { asks: 'A reason', done: 'yes', quote: 'because of noise' }, { asks: 'An example', done: 'no', quote: 'x' }], tip: 'Add an example.' }, findIn([text]), lengthOf(text, 5));
  assert.deepEqual(task.parts.map((p) => p.done), ['yes', 'look', 'no']);
  assert.equal(taskTip(task), 'Add an example.');
  assert.equal(checkTask({ parts: [{ asks: 'Your opinion', done: 'yes', quote: 'I think' }], tip: 'Add more.' }, findIn([text]), lengthOf(text, 5)).tip, '');
});
test('the task check is there in all three kinds of feedback', () => {
  const guide = guideForTask(readyGuide('b2-speaking') ?? readyGuide('ielts-speaking'));
  for (const c of [general, areas, { kind: 'mark', areas: [], guide }]) assert.equal(checkChoice(reply({ checked: [{ area: 'Articles', uses: [] }] }), said('I want a coffee.'), c, 120).task.length.state, 'short', c.kind);
});
test('every area is gone through before anything is said about it, and never called right when a use is wrong', () => {
  const turns = said('I want a coffee and sandwich.'), find = findIn([turns[0].text]);
  assert.throws(() => checkUses([], ['Articles'], find), /not checked/);
  assert.throws(() => checkChoice(reply(), turns, areas), /not checked/);
  const checked = [{ area: 'Articles', uses: [{ quote: 'a coffee', right: true, better: '', why: '' }, { quote: 'sandwich', right: false, better: 'a sandwich', why: 'One sandwich.' }, { quote: 'the cake', right: false, better: 'a cake', why: '' }] }];
  assert.throws(() => checkChoice(reply({ well: 'You use all your articles correctly.', checked }), turns, areas), /isn’t/);
  const out = checkChoice(reply({ checked, quotes: ['I want a coffee and sandwich.'] }), turns, areas);
  assert.deepEqual(out.fix, { said: 'sandwich', better: 'a sandwich', why: 'One sandwich.' });
  assert.equal(out.checked[0].uses.length, 2, 'a use that isn’t in the words is dropped');
  assert.deepEqual(out.quotes, [], 'words with a mistake in them aren’t praised');
});
test('AI never says how many of something there were', () => {
  for (const s of ['You used four linking words.', 'You said it twice.', 'There are three mistakes.']) assert.equal(saysACount(s), true, s);
  assert.throws(() => checkChoice(reply({ well: 'You used four linking words.' }), said('And so on.'), general), /counted/);
  assert.doesNotThrow(() => checkChoice(reply({ next: 'Give two reasons for your choice.' }), said('And so on.'), general));
  assert.equal(saysAllRight('Every verb is correct.'), true);
  assert.doesNotThrow(() => safeWords(['You write “three times” well.'], { texts: ['three times'], mark: false }));
});
test('what to try next is never what is there already', () => {
  assert.equal(alreadyThere('on the other hand', ['On the other hand, it is free.']), true);
  assert.throws(() => checkChoice(reply({ next: 'Try “could you”.', nextUse: 'could you' }), said('Could you help me?'), general), /there already/);
});
test('the learner gets what the teacher sends, and nothing meant for the teacher', () => {
  const draft = checkChoice(reply({ quotes: ['I want a coffee'], fix: { said: 'gived', better: 'gave', why: 'Past.' }, mistakes: [{ kind: 'Verb form', quote: 'gived', fix: 'gave' }] }), said('I want a coffee. He gived me tea.'), general, 60);
  assert.deepEqual(draft.mistakes, [{ label: 'Verb form', quote: 'gived', fix: 'gave' }]);
  const given = givenFeedback(draft, { well: ' You are polite. ', quotes: ['I want a coffee', 'Something the learner never said'], fix: { better: 'gave' }, extra: 'x' });
  assert.equal(given.well, 'You are polite.');
  assert.deepEqual(given.quotes, ['I want a coffee']);
  assert.deepEqual(Object.keys(given).sort(), ['areas', 'fix', 'guide', 'kind', 'next', 'quotes', 'tip', 'well']);
  assert.equal(givenFeedback(draft, { fix: null }).fix, null);
  assert.throws(() => givenFeedback(draft, { next: '  ' }), /Write what went well/);
  const old = givenFeedback({ focusFeedback: 'Good.', evidence: ['a', 'b'], communication: 'Clear.', nextStep: 'More.', retryPrompt: 'And…' }, { evidence: ['b'], nextStep: 'Ask back.' });
  assert.deepEqual(old, { evidence: ['b'], focusFeedback: 'Good.', communication: 'Clear.', nextStep: 'Ask back.', retryPrompt: 'And…' });
});
