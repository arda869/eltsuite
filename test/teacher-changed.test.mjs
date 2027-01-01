import assert from 'node:assert/strict';
import test from 'node:test';
import { changeSays, taughtNext, textChanged, wordsChanged } from '../src/lib/teacherChanged.ts';

test('the change is in whole words, and only what changed', () => {
  assert.deepEqual(wordsChanged('Yesterday I eated lunch.', 'Yesterday I ate lunch.'), { was: 'eated', now: 'ate' });
  assert.deepEqual(wordsChanged('I go home.', 'I go to home.'), { was: '', now: 'to' });
  assert.deepEqual(wordsChanged('I go to home.', 'I go home.'), { was: 'to', now: '' });
  assert.equal(wordsChanged('The same.', 'The same.'), null);
  assert.equal(wordsChanged('Two  spaces', 'Two spaces'), null);
});
test('writing with its looks is read as words, and an answer with boxes by the box that changed', () => {
  const doc = (...t) => ({ type: 'doc', content: [{ type: 'paragraph', content: t }] });
  assert.deepEqual(textChanged(doc({ type: 'text', text: 'I eated it.' }), doc({ type: 'text', text: 'I ate it.' })), { was: 'eated', now: 'ate' });
  assert.equal(textChanged(doc({ type: 'text', text: 'I ate' }), doc({ type: 'text', text: 'I ' }, { type: 'text', text: 'ate', marks: [{ type: 'bold' }] })), null);
  assert.deepEqual(textChanged({ a: 'one', b: 'too' }, { a: 'one', b: 'two' }), { was: 'too', now: 'two' });
  assert.equal(textChanged(1, 2), null); // a chosen option shows by itself
});
test('letter by letter it stays one change, until the learner writes again', () => {
  let t = taughtNext(null, 'w', 't', { w: 'I eated it' }, 'I  it');
  t = taughtNext(t, 'w', 't', { w: 'I  it' }, 'I ate it');
  assert.equal(t.from, 'I eated it');
  t = taughtNext(t, 'w', 't', { w: 'I ate it all' }, 'I ate it all up');
  assert.equal(t.from, 'I ate it all');
});
test('it is said in simple words, and a long part is shortened', () => {
  assert.equal(changeSays('Arda', { was: 'eated', now: 'ate' }), 'Arda changed “eated” to “ate”.');
  assert.equal(changeSays('Arda', { was: '', now: 'to' }), 'Arda added “to”.');
  assert.equal(changeSays('Arda', { was: 'to', now: '' }), 'Arda took out “to”.');
  assert.ok(changeSays('Arda', { was: '', now: 'word '.repeat(40) }).length < 80);
});
