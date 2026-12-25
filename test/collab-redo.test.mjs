// Undo until the page is empty, then Redo: every word comes back. Run: node --test test/collab-redo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
await build({ entryPoints: ['src/collab/keepRedo.ts'], bundle: true, outfile: 'node_modules/.cache/collab-redo-test.mjs', format: 'esm', platform: 'node', external: ['yjs', 'y-prosemirror', '@tiptap/*'], logLevel: 'silent' });
const { keepRedo } = await import(new URL('../node_modules/.cache/collab-redo-test.mjs', import.meta.url)), Y = await import('yjs');
const ME = 'editor', line = (text) => { const p = new Y.XmlElement('paragraph'); if (text) p.insert(0, [new Y.XmlText(text)]); return p; };
const page = (watch = true) => {
  const doc = new Y.Doc(), f = doc.getXmlFragment('default'), undo = new Y.UndoManager(f, { trackedOrigins: new Set([ME]), captureTimeout: 0 });
  if (watch) keepRedo(undo);
  const write = (...x) => doc.transact(() => f.insert(f.length, x.map(line)), ME), read = () => f.toArray().map((p) => p.toArray().join(''));
  return { doc, f, undo, write, read };
};
test('undo to an empty page keeps what Redo needs, and leaves no empty line behind', () => {
  const p = page();
  p.write('One'); p.write('Two', 'Three');
  p.undo.undo(); p.undo.undo(); assert.deepEqual(p.read(), []);
  p.write(''); // the editor puts its empty paragraph there
  p.undo.redo(); p.undo.redo();
  assert.deepEqual(p.read(), ['One', 'Two', 'Three']);
  p.undo.undo(); assert.deepEqual(p.read(), ['One']);
});
test('anything somebody writes is still a step of its own', () => {
  const p = page();
  p.write('One'); p.undo.undo(); p.write('New'); assert.equal(p.undo.redoStack.length, 0); p.undo.undo(); assert.deepEqual(p.read(), []);
  p.write('One'); p.write(''); assert.equal(p.undo.undoStack.length, 2, 'an empty line after words counts');
});
