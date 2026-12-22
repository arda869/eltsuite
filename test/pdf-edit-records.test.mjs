// The changes to a PDF's words as shared records: two people, undo, pages moved, and what is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { bundle, open, fixture, swap, textOf, saveWith } from './pdf-edit-lib.mjs';
const { movedEdits } = await bundle('src/pdf/edit/moved.ts');
const { dress, join, textOf: words, within, wordChanges } = await bundle('src/pdf/edit/runs.ts');

const editOf = async (ed, find, to, edits = []) => { const { blocks } = await ed.listBlocks(0, edits), b = blocks.find((x) => x.text.includes(find)); return (await ed.makeEdit(0, b.id, { runs: swap(b.runs, find, to) }, 0, edits)).edit; };

test('two people change different paragraphs at once: both changes are kept', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes);
  const a = new Y.Doc(), b = new Y.Doc();
  a.getMap('pdfEdits').set('x', 0); Y.applyUpdate(b, Y.encodeStateAsUpdate(a)); a.getMap('pdfEdits').delete('x');
  const e1 = await editOf(ed, 'quick breakfast', 'very slow breakfast'), e2 = await editOf(ed, 'Homework for Monday', 'Homework for Thursday');
  a.getMap('pdfEdits').set(e1.id, e1); b.getMap('pdfEdits').set(e2.id, e2);
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b)); Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const list = [...a.getMap('pdfEdits').values()];
  assert.deepEqual(new Set(list.map((e) => e.id)), new Set([...b.getMap('pdfEdits').keys()]));
  const t = await textOf(await saveWith(bytes, list));
  assert.match(t, /very slow breakfast/); assert.match(t, /Homework for Thursday/); assert.doesNotMatch(t, /quick breakfast|Monday/);
});
test('undo takes back your own change and leaves a colleague’s', async () => {
  const d = new Y.Doc(), other = new Y.Doc(), m = d.getMap('pdfEdits'), um = new Y.UndoManager(d.getXmlFragment('default'), { trackedOrigins: new Set(['y']) });
  um.addToScope(m); um.trackedOrigins.add('pdf-edits');
  d.transact(() => m.set('0:a', { v: 1 }), 'pdf-edits'); um.stopCapturing();
  other.getMap('pdfEdits').set('0:b', { v: 9 }); Y.applyUpdate(d, Y.encodeStateAsUpdate(other), 'far');
  d.transact(() => m.set('0:a', { v: 2 }), 'pdf-edits');
  um.undo(); assert.deepEqual(m.toJSON(), { '0:a': { v: 1 }, '0:b': { v: 9 } });
  um.undo(); assert.deepEqual(m.toJSON(), { '0:b': { v: 9 } });
  um.redo(); assert.deepEqual(m.get('0:a'), { v: 1 });
});
test('changes go with their page when pages move, and go when it is deleted', () => {
  const list = [{ id: '0:12', page: 0, base: 3 }, { id: '1:4', page: 1, base: 3 }, { id: '2:p1', page: 2, base: 3 }];
  assert.deepEqual(movedEdits(list, [1, null, 0], 4), [{ id: '1:12', page: 1, base: 4 }, { id: '0:p1', page: 0, base: 4 }]);
});
test('the same changes fit the file after its page is turned', async () => {
  const { PDFDocument, degrees } = await import('pdf-lib');
  const bytes = await fixture('worksheet'), e = await editOf(await open(bytes), 'quick breakfast', 'slow breakfast');
  const doc = await PDFDocument.load(bytes); doc.getPage(0).setRotation(degrees(90));
  const turned = await doc.save(), t = await textOf(await saveWith(turned, movedEdits([e], [0], 1)));
  assert.match(t, /slow breakfast/); assert.doesNotMatch(t, /quick breakfast/);
});
test('one page drawn on its own reads as the whole file does, and the editor can go on', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes), e = await editOf(ed, 'quick breakfast', 'żółty șef breakfast');
  const one = await ed.pageAlone(0, [e]), again = await ed.pageAlone(0, [e]), plain = await ed.pageAlone(0, []);
  assert.equal(await textOf(one), await textOf(await saveWith(bytes, [e])));
  assert.equal(await textOf(again), await textOf(one));
  assert.match(await textOf(plain), /quick breakfast/);
});
test('the words being typed: a new look for some of them, and what changed', () => {
  const runs = [{ t: 'one two ', s: 1 }, { t: 'three', s: 2 }];
  assert.deepEqual(dress(runs, 4, 10, { b: true }), [{ t: 'one ', s: 1 }, { t: 'two ', s: 1, b: true }, { t: 'th', s: 2, b: true }, { t: 'ree', s: 2 }]);
  assert.equal(words(dress(runs, 0, 0, { c: '#fff' })), 'one two three');
  assert.deepEqual(join([{ t: 'a', s: 1 }, { t: '', s: 3 }, { t: 'b', s: 1 }]), [{ t: 'ab', s: 1 }]);
  assert.equal(within(runs, 8, 9)[0].s, 2);
  assert.deepEqual(wordChanges('It was sixty years old on Mill Street now', 'It was seventy years old on Market Road now'), [{ old: 'sixty', now: 'seventy' }, { old: 'Mill Street', now: 'Market Road' }]);
});
