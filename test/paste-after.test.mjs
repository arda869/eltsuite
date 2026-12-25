// Pasting with a whole question, picture or box chosen puts the words after it, and one Undo takes only them away.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: `export { afterChosen } from './src/editor/pasteAfter.ts';
export { Schema, Slice, Fragment } from '@tiptap/pm/model'; export { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state'; export { history, undo } from '@tiptap/pm/history';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const schema = new m.Schema({ nodes: {
  doc: { content: 'block+' }, paragraph: { group: 'block', content: 'inline*' }, text: { group: 'inline' },
  gap: { group: 'inline', inline: true, atom: true }, choice: { group: 'block', atom: true },
} });
const { doc, paragraph, gap, choice } = schema.nodes, T = (x) => schema.text(x);
const words = (d) => { const out = []; d.descendants((n) => { if (n.isText) out.push(n.text); else if (n.isAtom) out.push('[' + n.type.name + ']'); }); return out.join(''); };
const at = (d, name) => { let p = -1; d.descendants((n, pos) => { if (n.type.name === name) p = pos; }); return p; };

for (const [name, d, after] of [
  ['gap', doc.create(null, [paragraph.create(null, [T('I '), gap.create(), T(' home.')])]), 'I [gap]new home.'],
  ['choice', doc.create(null, [paragraph.create(null, T('One')), choice.create(), paragraph.create(null, T('Two'))]), 'One[choice]newTwo'],
  ['choice', doc.create(null, [paragraph.create(null, T('One')), choice.create()]), 'One[choice]new'],
]) test(`words pasted on a ${name} go after it: ${after}`, () => {
  let s = m.EditorState.create({ doc: d, plugins: [m.history()] });
  // Something done just before stays when the paste is undone.
  s = s.apply(s.tr.insertText('X', 1));
  s = s.apply(s.tr.setSelection(m.NodeSelection.create(s.doc, at(s.doc, name))));
  s = s.apply(m.afterChosen(s));
  s = s.apply(s.tr.replaceSelection(name === 'gap' ? new m.Slice(m.Fragment.from(T('new')), 0, 0) : new m.Slice(m.Fragment.from(paragraph.create(null, T('new'))), 0, 0)));
  assert.equal(words(s.doc), 'X' + after);
  m.undo(s, (tr) => { s = s.apply(tr); });
  assert.equal(words(s.doc), 'X' + words(d), 'one Undo');
});

test('with words chosen, or only the cursor, pasting works as it did', () => {
  const s = m.EditorState.create({ doc: doc.create(null, paragraph.create(null, T('One two'))) });
  assert.equal(m.afterChosen(s), null);
  assert.equal(m.afterChosen(s.apply(s.tr.setSelection(m.TextSelection.create(s.doc, 1, 4)))), null);
});
