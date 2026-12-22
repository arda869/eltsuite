// A star is saved as a field of the teacher's profile (`stars.<key>`), and Firestore refuses a field name
// with “/” in it: a class lesson's star used its path and could never be saved (src/lib/starKey.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonStar } from '../src/lib/starKey.ts';

// The check the Firestore SDK makes on `stars.<key>` before it saves (fieldPathFromDotSeparatedString).
const firestoreTakes = (field) => field.search(/[~*/[\]]/) < 0 && field.split('.').every((part) => part.length > 0);

test('a class lesson’s star is a key Firestore saves', () => {
  const key = lessonStar('Qm3xVt8cLd0aPz5sWe7r', 'b2Nf6yHk1uJo9iGt4RcX');
  assert.equal(key, 'l:Qm3xVt8cLd0aPz5sWe7r:b2Nf6yHk1uJo9iGt4RcX');
  assert.ok(firestoreTakes(`stars.${key}`));
  // One field under `stars`, not a field inside another.
  assert.equal(`stars.${key}`.split('.').length, 2);
});

test('the key it had before is one Firestore refuses, so no star was ever saved under it', () => {
  const old = 'l:Qm3xVt8cLd0aPz5sWe7r/b2Nf6yHk1uJo9iGt4RcX';
  assert.equal(firestoreTakes(`stars.${old}`), false);
});

test('two lessons never share a star, and other stars are told apart from lessons', () => {
  assert.notEqual(lessonStar('c1', 'i1'), lessonStar('c1', 'i2'));
  assert.notEqual(lessonStar('c1', 'i1'), lessonStar('c2', 'i1'));
  // A file's own id, a recording ('a:') and a class document ('k:') keep their keys.
  for (const other of ['Qm3xVt8cLd0aPz5sWe7r', 'a:Qm3xVt8cLd0aPz5sWe7r', 'k:Qm3xVt8cLd0aPz5sWe7r']) {
    assert.ok(firestoreTakes(`stars.${other}`));
    assert.notEqual(other, lessonStar('Qm3xVt8cLd0aPz5sWe7r', 'i1'));
  }
});
