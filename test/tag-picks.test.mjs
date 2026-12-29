// Two people with the same name: only the one who was picked is told.
import test from 'node:test';
import assert from 'node:assert/strict';
const kept = new Map();
globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
const { apart, namedWhole, picked, picksLeft, picksSent, whoPicked } = await import('../src/lib/tagPicks.ts');
const mias = [{ id: 'a', name: 'Mia Chan' }, { id: 'b', name: 'Mia Chan' }], leo = { id: 'c', name: 'Leo Park' }, all = [mias[0], leo, mias[1]];
const ids = (tag, found, text = '') => whoPicked(text, tag, found, (p) => p.id).map((p) => p.id);

test('typed by hand, a name means everyone who has it, as before', () => assert.deepEqual(ids('mia chan', mias), ['a', 'b']));
test('picked, it means that person, until the text is sent', () => {
  picked('Mia Chan', 'b');
  assert.deepEqual(ids('mia chan', mias), ['b']);
  assert.deepEqual(ids('Leo Park', [leo]), ['c']);
  picksSent('Hello @Leo Park'); assert.deepEqual(ids('mia chan', mias), ['b'], 'another text was sent');
  picksSent('Hello @Mia Chan!'); assert.deepEqual(ids('mia chan', mias), ['a', 'b']);
});
test('both can be picked, and somebody who has left the class changes nothing', () => {
  picked('Mia', 'a'); picked('Mia', 'b'); assert.deepEqual(ids('mia', mias), ['a', 'b']); picksSent('@Mia');
  picked('Mia', 'z'); assert.deepEqual(ids('mia', mias), ['a', 'b']); picksSent('@mia');
});
test('only the same names get a word to tell them apart', () => {
  assert.deepEqual(all.map((p) => apart(p, all)), ['Number 1 in the class list', '', 'Number 3 in the class list']);
  assert.deepEqual(all.map((p) => apart(p, all, true)), ['1 of 2 with this name', '', '2 of 2 with this name']);
});
test('a text that was sent keeps who was picked in it, however long it takes to be saved', () => {
  picked('Mia Chan', 'b'); picksSent('Look, @Mia Chan');
  assert.deepEqual(namedWhole('Look, @Mia Chan', all, (p) => p.id).map((p) => p.id), ['b']);
  assert.deepEqual(namedWhole('And @Mia Chan', all, (p) => p.id).map((p) => p.id), ['a', 'b'], 'the next text is another one');
});
test('a name taken out of the box is nobody’s any more', () => {
  picked('Mia', 'a'); picksLeft('@Mi', '@Mia '); assert.deepEqual(ids('mia', mias), ['a']);
  picksLeft('@Mia ', ''); assert.deepEqual(ids('mia', mias), ['a', 'b']);
});
