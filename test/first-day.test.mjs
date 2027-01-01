import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstSaid, teacherSaid } from '../src/lib/teacherName.ts';
import { sameNames } from '../src/lib/sameNames.ts';

test('a teacher with no name is “Your teacher”, never a part of an email', () => {
  assert.equal(teacherSaid({ displayName: ' Elif Kaya ' }), 'Elif Kaya');
  assert.equal(teacherSaid({ displayName: '', email: 'elif.kaya@example.com' }, { displayName: 'Elif' }), 'Elif');
  for (const u of [null, undefined, {}, { displayName: null, email: 'elif.kaya@example.com' }, { displayName: '  ' }]) assert.equal(teacherSaid(u), 'Your teacher');
  assert.equal(firstSaid('Elif Kaya'), 'Elif');
  assert.equal(firstSaid('Your teacher'), 'Your teacher');
  assert.equal(firstSaid(''), 'Your teacher');
});

test('the same full name twice is said, whether it is in the list or in the class', () => {
  assert.equal(sameNames(['Hana Sato', 'Pablo Ruiz'], ['Omar Haddad']), '');
  assert.match(sameNames(['Hana Sato', 'hana  sato'], []), /is in your list twice.*a middle name/);
  assert.match(sameNames(['Hana Sato'], ['Hana Sato']), /^Hana Sato is already in the class\./);
  assert.match(sameNames(['Hana'], ['Hana']), /the first letter of the surname/);
});
