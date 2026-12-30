// Smooth typing (src/typing): a letter among letters changes nothing around the text, and everything else does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Schema } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { history, undo } from '@tiptap/pm/history';

const load = async (path) => import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: [path], bundle: true, platform: 'neutral', format: 'esm', write: false })).outputFiles[0].text).toString('base64'));
const { sameLook, undoable, sameParts } = await load('src/typing/look.ts');

const schema = new Schema({
  nodes: { doc: { content: 'block+' }, paragraph: { group: 'block', content: 'inline*', attrs: { align: { default: null } } }, heading: { group: 'block', content: 'inline*' }, quote: { group: 'block', content: 'block+' }, text: { group: 'inline' }, gap: { group: 'inline', inline: true } },
  marks: { bold: {} },
});
const text = (t, ...m) => schema.text(t, m.map((x) => schema.mark(x))), node = (type, ...c) => schema.node(type, null, c);
const doc = node('doc', node('heading', text('Weather')), node('paragraph', text('It was '), text('very', 'bold'), text(' cold.')), node('paragraph'), node('quote', node('paragraph', text('Go on.'))));
const start = EditorState.create({ doc, plugins: [history()] }), at = (s, pos) => s.apply(s.tr.setSelection(TextSelection.create(s.doc, pos)));
const inLine = at(start, 12); // It |was

test('letters typed or deleted in a line leave everything around it as it was', () => {
  assert.ok(sameLook(inLine, inLine.apply(inLine.tr.insertText('x'))));
  assert.ok(sameLook(inLine, inLine.apply(inLine.tr.delete(11, 12))));
  assert.ok(sameLook(inLine, at(inLine, 14)), 'the cursor moving along plain words');
});
test('a new kind of place, look or line does not count as a letter', () => {
  const no = (b, why) => assert.ok(!sameLook(inLine, b), why);
  no(at(inLine, 20), 'into bold words'); no(at(inLine, 3), 'into a heading'); no(at(start, 34), 'into a quote');
  no(inLine.apply(inLine.tr.split(12)), 'Enter'); no(inLine.apply(inLine.tr.addStoredMark(schema.mark('bold'))), 'Bold turned on for the next letter');
  no(inLine.apply(inLine.tr.setNodeMarkup(9, null, { align: 'right' })), 'aligned'); no(inLine.apply(inLine.tr.insert(12, node('gap'))), 'a gap put in');
  no(inLine.apply(inLine.tr.setSelection(TextSelection.create(inLine.doc, 11, 14))), 'words selected'); no(inLine.apply(inLine.tr.setSelection(NodeSelection.create(inLine.doc, 9))), 'a whole paragraph chosen');
  no(inLine.apply(inLine.tr.insertText('x', 2)), 'somebody else’s letter above: every place below it moves');
  const empty = at(start, 29); assert.equal(empty.selection.$from.parent.content.size, 0);
  assert.ok(!sameLook(empty, empty.apply(empty.tr.insertText('A'))), 'the first letter of an empty line');
});
test('Undo and Redo are known by whether there is anything for them', () => {
  assert.equal(undoable(start), 0);
  let s = inLine.apply(inLine.tr.insertText('x')); assert.equal(undoable(s), 1);
  undo(s, (tr) => { s = s.apply(tr); }); assert.equal(undoable(s), 2);
});
test('two texts of the same parts differ only in their letters', () => {
  const a = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'One' }, { type: 'gap', attrs: { id: 'a', answers: ['x'] } }] }] }, b = structuredClone(a);
  b.content[0].content[0].text = 'One more'; assert.ok(sameParts(a, b));
  b.content[0].content[1].attrs.answers = ['y']; assert.ok(!sameParts(a, b), 'an answer changed');
  const c = structuredClone(a); c.content.push({ type: 'paragraph' }); assert.ok(!sameParts(a, c), 'a line more');
  const d = structuredClone(a); d.content[0].content[0].marks = [{ type: 'bold' }]; assert.ok(!sameParts(a, d), 'made bold');
  assert.ok(!sameParts(null, a));
});
