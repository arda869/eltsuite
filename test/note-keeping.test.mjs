// Notes and codes a teacher is still putting on writing: src/lib/noteKeeping.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles: [file] } = await build({ entryPoints: ['src/lib/noteKeeping.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { asNote, forgetNotes, joinNotes, keepNotes, notIn, notesKept, sentId, settled } = await import(`data:text/javascript;base64,${Buffer.from(file.text).toString('base64')}`);

const note = (id, quote, start, more) => ({ id, qid: 'w', kind: 'code', code: 'T', quote, start, end: start + quote.length, replies: [], version: 0, ...more });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
const work = { classId: 'c', itemId: 'i', taskId: 't', uids: ['a', 'b'], seen: 'a', learnerId: 'l', about: 'Mia' };

test('a draft that is in already isn’t a draft', () => {
  const notes = [note('one', 'goed', 2), note('two', 'was', 9)];
  assert.deepEqual(notIn(notes, [{ id: sentId('one', 'a') }]).map((n) => n.id), ['two']);
  assert.equal(asNote(notes[0], 't', 'a').learnerUid, 'a');
});

test('when a new version comes in, notes follow their words, and the others are left where they were', () => {
  const same = note('a', 'goed', 2), moved = note('b', 'was', 9), gone = note('c', 'trane', 20);
  const d = { notes: [same, moved, gone], asks: {} }, next = settled(d, () => ({ text: 'I goed and it was late', version: 5 }));
  assert.deepEqual(next.notes.map((n) => [n.id, n.start, n.version]), [['a', 2, 5], ['b', 14, 5], ['c', 20, 0]]);
  assert.equal(settled(next, () => ({ text: 'I goed and it was late', version: 5 })).notes[0], next.notes[0], 'nothing changes twice');
});

test('without a connection they wait on the device, once each, for this teacher only', () => {
  const b = box();
  keepNotes(b, 'me', { ...work, notes: [note('a', 'goed', 2)], asks: {} }); keepNotes(b, 'me', { ...work, notes: [note('a', 'goed', 2), note('b', 'was', 9)], asks: { w: { status: 'open' } } });
  assert.deepEqual(notesKept(b, 'me')[0].notes.map((n) => n.id), ['a', 'b']); assert.deepEqual(notesKept(b, 'other'), []);
  forgetNotes(b, 'me', work, { notes: ['a'], asks: [] }); assert.deepEqual(notesKept(b, 'me')[0].notes.map((n) => n.id), ['b']);
  forgetNotes(b, 'me', work, { notes: ['b'], asks: ['w'] }); assert.equal(b.length, 0);
});

test('two lots of drafts are one, each note once', () => {
  assert.deepEqual(joinNotes({ notes: [note('a', 'x', 0)], asks: {} }, { notes: [note('a', 'x', 0), note('b', 'y', 1)], asks: { w: 1 } }).notes.map((n) => n.id), ['a', 'b']);
});
