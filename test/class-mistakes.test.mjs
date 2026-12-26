// “For your next lesson”: the most common mistakes in a class, counted in code.
// Run: node --test test/class-mistakes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMistakes, classMistakes, lineOf } from '../functions/ai/class-mistakes.js';

const m = (label, quote, fix = '') => ({ label, quote, fix });
test('the mistakes most learners made come first, then the ones made most often', () => {
  const out = classMistakes([
    { uid: 'mia', name: 'Mia', mistakes: [m('Articles', 'go to cinema'), m('Verb tense', 'I have went'), m('Verb tense', 'I seen'), m('Verb tense', 'he goed')] },
    { uid: 'leo', name: 'Leo', mistakes: [m('articles', 'in morning')] },
    { uid: 'leo', name: 'Leo', mistakes: [m('Articles', 'a homework')] },
    { uid: 'zoe', name: 'Zoe', mistakes: [] },
  ]);
  assert.deepEqual(out.map((x) => [x.label, x.learners, x.times]), [['Articles', 2, 3], ['Verb tense', 1, 3]]);
  assert.deepEqual(out[0].examples.map((e) => [e.name, e.quote]), [['Mia', 'go to cinema'], ['Leo', 'in morning'], ['Leo', 'a homework']], 'a first example from each learner before a second');
  assert.deepEqual(out[0].who.map((w) => w.name), ['Mia', 'Leo']);
  assert.equal(out[1].examples.length, 3);
});
test('only mistakes that are in the learner’s words are kept, each once', () => {
  const find = (q) => (q === 'I goed' ? q : '');
  assert.deepEqual(checkMistakes([{ kind: 'Verb form', quote: 'I goed', fix: 'I went' }, { kind: 'Verb form', quote: 'I goed', fix: 'I went' }, { kind: 'Articles', quote: 'the sun', fix: 'sun' }, { kind: 'Articles', quote: 'I goed', fix: '' }], find), [{ label: 'Verb form', quote: 'I goed', fix: 'I went' }]);
});
test('an example shows the sentence it was in', () => assert.equal(lineOf('It was good. I have went there! Bye.', 'have went'), 'I have went there!'));
