// “/” typed over selected words keeps the words for that “/” only (src/editor/heldSlash.ts): a later “/” in
// the same paragraph never deletes what was written in between.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { heldAfter, slashToClear } from '../src/editor/heldSlash.ts';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*' },
    text: { group: 'inline' },
    gap: { group: 'inline', inline: true, atom: true },
  },
});
const para = (text) => schema.node('paragraph', null, text ? [schema.text(text)] : []);
const stateOf = (...texts) => EditorState.create({ schema, doc: schema.node('doc', null, texts.map(para)) });
const textOf = (state) => state.doc.textBetween(0, state.doc.content.size, '\n');

// As the editor does it: the selected word, then “ /” after it with the caret behind the “/”.
function slashOver(state, word) {
  const from = 1 + textOf(state).indexOf(word), to = from + word.length;
  const tr = state.tr.insertText(' /', to);
  tr.setSelection(TextSelection.create(tr.doc, to + 2));
  return { state: state.apply(tr), held: { from, to } };
}
// One change, and what is held after it.
function step(at, change) {
  const tr = change(at.state.tr);
  return { state: at.state.apply(tr), held: heldAfter(tr, at.held) };
}
const type = (text) => (tr) => tr.insertText(text);
const caret = (pos) => (tr) => tr.setSelection(TextSelection.create(tr.doc, pos));

test('the words stay held while their “/” and its search are typed', () => {
  let at = slashOver(stateOf('She goes to school every day.'), 'goes');
  assert.deepEqual(at.held, { from: 5, to: 9 });
  assert.equal(textOf(at.state), 'She goes / to school every day.');
  for (const letter of 'gap fill') at = step(at, type(letter));
  assert.deepEqual(at.held, { from: 5, to: 9 });
});

test('typing on past the menu lets the words go', () => {
  let at = slashOver(stateOf('word'), 'word');
  for (const letter of 'or the other one') at = step(at, type(letter));
  assert.deepEqual(at.held, { from: 1, to: 5 }, 'still the menu’s own search');
  at = step(at, type(','));
  assert.equal(at.held, null);
  // Nothing brings them back.
  at = step(at, type(' then write three sentences. /'));
  assert.equal(at.held, null);
});

test('a search longer than the menu takes lets the words go', () => {
  let at = slashOver(stateOf('word'), 'word');
  for (const letter of 'a'.repeat(20)) at = step(at, type(letter));
  assert.ok(at.held);
  at = step(at, type('a'));
  assert.equal(at.held, null);
});

test('a click later in the same paragraph lets the words go', () => {
  let at = slashOver(stateOf('She goes to school every day.'), 'goes');
  at = step(at, caret(at.state.doc.content.size - 1));
  assert.equal(at.held, null);
});

test('a second “/” in the paragraph is never the held words’ own', () => {
  let at = slashOver(stateOf('word'), 'word');
  for (const letter of 'or /') at = step(at, type(letter));
  assert.equal(at.held, null);
});

test('leaving the “/”, selecting, another paragraph or something put in after it lets the words go', () => {
  const start = slashOver(stateOf('She goes to school.', 'Next line.'), 'goes');
  assert.equal(step(start, caret(start.held.to + 1)).held, null, 'before the “/”');
  assert.equal(step(start, caret(2)).held, null, 'before the words');
  assert.equal(step(start, (tr) => tr.setSelection(TextSelection.create(tr.doc, start.held.to + 1, start.held.to + 2))).held, null, 'a selection');
  assert.equal(step(start, caret(start.state.doc.content.size - 2)).held, null, 'the next paragraph');
  assert.equal(step(start, (tr) => tr.replaceSelectionWith(schema.node('gap'))).held, null, 'a gap after the “/”');
  assert.equal(heldAfter(start.state.tr, null), null);
});

test('the held words move with writing before them', () => {
  const start = slashOver(stateOf('She goes to school.'), 'goes');
  const tr = start.state.tr.insertText('Yes. ', 1);
  assert.deepEqual(heldAfter(tr, start.held), { from: 10, to: 14 });
});

test('closing the menu takes away only its own “/”', () => {
  const held = { from: 5, to: 9 };
  // The menu gives the place of the “/”, one space after the words; Backspace gives the space.
  assert.deepEqual(slashToClear(held, 10, 14), { from: 9, to: 14, select: held });
  assert.deepEqual(slashToClear(held, 9, 11), { from: 9, to: 11, select: held });
  // Another “/” further on: only that “/” and its search go, and the words are not selected.
  assert.deepEqual(slashToClear(held, 31, 32), { from: 31, to: 32, select: null });
  assert.deepEqual(slashToClear(null, 31, 35), { from: 31, to: 35, select: null });
});

test('the sentence written since is kept when a later “/” is closed', () => {
  // Held words that outlived their menu, as they could before: the delete still starts at the later “/”.
  const text = 'She goes / to school every day. /';
  const state = stateOf(text);
  const gone = slashToClear({ from: 5, to: 9 }, text.length, text.length + 1);
  assert.equal(textOf(state.apply(state.tr.delete(gone.from, gone.to))), 'She goes / to school every day. ');
});

test('An editor that has just closed is left alone: nothing is added to it, and letting go does nothing', async () => {
  const { build } = await import('esbuild');
  // Only this file: the rest of the editor isn't needed, and is left out.
  const alone = { name: 'alone', setup(b) { b.onResolve({ filter: /^\./ }, (a) => (a.kind === 'entry-point' || /fromWords|heldSlash/.test(a.path) ? null : { path: a.path, namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = {};', loader: 'js' })); } };
  const out = await build({ stdin: { contents: "export { holdWordsForSlash } from './src/editor/fromWords.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [alone] });
  const { holdWordsForSlash } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  let added = 0;
  const letGo = holdWordsForSlash({ isDestroyed: true, registerPlugin: () => { added++; throw new Error('the view is gone'); }, unregisterPlugin: () => { added++; } });
  letGo();
  assert.equal(added, 0);
});
