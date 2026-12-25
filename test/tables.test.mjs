// Tables: what their settings mean, what the buttons do to them, and every way out (print, Word, text
// file, SuiteScript). The browser journey is test/tables-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';
import { getSchema, Node } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { CellSelection, TableMap } from '@tiptap/pm/tables';
import * as docx from 'docx';
import * as Y from 'yjs';
import { prosemirrorJSONToYDoc, yDocToProsemirrorJSON } from 'y-prosemirror';
import JSZip from 'jszip';

const built = await build({
  stdin: { contents: "export * from './src/lib/tableModel.ts'; export * from './src/lib/tableDocx.ts'; export * as ops from './src/editor/tableOps.ts'; export { parseSuiteScript } from './src/lib/suiteScript.ts'; export { toSuiteScript } from './test/old-suitescript.ts'; export { TABLE_NODES } from './src/editor/tableKit.ts'; export { exportLesson, importLesson } from './src/lib/textformat.ts'; export { hexOf } from './src/editor/pasteTable.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, loader: { '.css': 'empty' },
});
const target = new URL('./.tables.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const T = await import(target.href);
await unlink(target);
const O = T.ops;

const schema = getSchema([Document, Paragraph, Text, ...T.TABLE_NODES]);
const P = (t) => ({ type: 'paragraph', ...(t ? { content: [{ type: 'text', text: t }] } : {}) });
const cell = (t, attrs, type = 'tableCell') => ({ type, ...(attrs ? { attrs } : {}), content: [P(t)] });
const table = (rows, attrs, head = true) => ({ type: 'table', ...(attrs ? { attrs } : {}), content: rows.map((r, i) => ({ type: 'tableRow', content: r.map((c) => (typeof c === 'string' ? cell(c, null, head && !i ? 'tableHeader' : 'tableCell') : c)) })) });
// An editor as far as these need one: a state, and somewhere to send changes.
function edit(...content) {
  const e = { state: EditorState.create({ doc: schema.nodeFromJSON({ type: 'doc', content }) }), schema, metas: [], view: { dispatch(tr) { e.state = e.state.apply(tr); e.metas.push(tr.getMeta('collab-ok')); e.state.doc.check(); }, hasFocus: () => true, focus() {} } };
  return e;
}
const tablePos = (e) => { let p = -1; e.state.doc.descendants((n, pos) => { if (p < 0 && n.type.name === 'table') p = pos; return p < 0; }); return p; };
function pick(e, r, c, r2, c2) {
  const pos = tablePos(e), map = TableMap.get(e.state.doc.nodeAt(pos)), at = (y, x) => pos + 1 + map.map[y * map.width + x];
  const sel = r2 === undefined ? TextSelection.near(e.state.doc.resolve(at(r, c) + 1)) : CellSelection.create(e.state.doc, at(r, c), at(r2, c2));
  e.state = e.state.apply(e.state.tr.setSelection(sel));
  return e;
}
const node = (e) => e.state.doc.nodeAt(tablePos(e));
const words = (e) => node(e).toJSON().content.map((r) => r.content.map((c) => (c.content ?? []).map((p) => (p.content ?? []).map((t) => t.text).join('')).join('/')));
const whole = (e) => { const n = node(e); assert.equal(TableMap.get(n).problems, null, 'the table has no holes or overlaps'); return n; };
const ABC = () => table([['a', 'b', 'c'], ['1', '2', '3'], ['4', '5', '6']]);

// ------------------------------------------------------------------ settings
test('a table saved before the new settings reads and draws as it always did', () => {
  const old = table([['a', 'b'], ['1', cell('2', { bg: 'sage', align: 'center' })]], { striped: true, lines: 'rows' });
  const t = T.resolveTable(old);
  assert.equal(t.set, false);
  assert.equal(t.fit, null);
  assert.equal(t.cols, null);
  assert.equal(T.tableClass(t), '');
  assert.deepEqual(T.tableCss(t), {});
  assert.equal(T.cellCss(t.rows[1].cells[1])['background-color'], '#e8f0e6', 'the soft fills keep their colour');
  assert.equal(T.cellCss(t.rows[1].cells[0]).padding, undefined);
  const saved = schema.nodeFromJSON({ type: 'doc', content: [old] }).firstChild.attrs;
  for (const k of T.TABLE_SETTINGS) assert.equal(saved[k], null, `${k} is not written for an older table`);
});
test('every older cell colour is still in the palette', () => {
  const keys = T.PALETTE.flat().map((c) => c.key);
  for (const k of ['grey', 'dark', 'sand', 'sage', 'sky', 'rose', 'lilac']) assert.ok(keys.includes(k), k);
  assert.equal(new Set(keys).size, 32);
  for (const k of keys) assert.match(T.tone(k, '#975f40'), /^#[0-9a-f]{6}$/i, `${k} is a plain colour in files`);
});
test('words on a strong cell colour can be read', () => {
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
  for (const { key } of T.PALETTE.flat()) {
    const bg = lum(T.tone(key, '#2f6f9f')), ink = lum(T.inkOn(key) ?? '#262420');
    assert.ok((Math.max(bg, ink) + 0.05) / (Math.min(bg, ink) + 0.05) >= 4.5, key);
  }
});
test('width: the page, the content or a fixed size', () => {
  const at = (w) => ({ colwidth: [w] }), rows = [[cell('a', at(100)), cell('b', at(300))]];
  const page = T.resolveTable(table(rows, { fit: 'page' })), fixed = T.resolveTable(table(rows, { fit: 'fixed' })), content = T.resolveTable(table(rows, { fit: 'content' }));
  assert.deepEqual(page.cols, [25, 75]);
  assert.equal(T.tableCss(page)['--tbl-w'], '100%');
  assert.equal(fixed.width, 400);
  assert.equal(T.tableCss(fixed)['--tbl-w'], '400px');
  assert.equal(content.cols, null);
  assert.equal(T.tableClass(content), 'tbl-content');
});
test('two neighbours agree on the line between them, and every style draws', () => {
  const t = T.resolveTable(table([[cell('a', { br: '3 dashed rose-4' }), cell('b')]], null, false));
  assert.deepEqual(t.rows[0].cells[0].lines[1], t.rows[0].cells[1].lines[3]);
  assert.deepEqual(t.rows[0].cells[1].lines[3], { w: 3, s: 'dashed', c: 'rose-4' });
  assert.equal(T.TABLE_STYLES.length, 8);
  for (const s of T.TABLE_STYLES) {
    const r = T.resolveTable({ ...ABC(), attrs: { look: s.key, striped: true, firstCol: true, lastCol: true, bandCols: true } });
    assert.match(T.tableHtml(r, () => 'x', { accent: '#2f6f9f' }), /<td/);
    assert.doesNotMatch(T.tableHtml(r, () => 'x', { accent: '#2f6f9f' }), /var\(|undefined/);
  }
});

// ------------------------------------------------------------------ rows and columns
test('a new row or column looks like the one beside it, as many as are chosen', () => {
  const e = pick(edit(table([[cell('a', { colwidth: [120] }, 'tableHeader'), cell('b', { colwidth: [200] }, 'tableHeader')], [cell('1', { bg: 'sand', align: 'right', colwidth: [120] }), cell('2', { colwidth: [200] })]])), 1, 0);
  O.addLines(e, 'row', true);
  const row = whole(e).child(2);
  assert.equal(row.child(0).attrs.bg, 'sand');
  assert.equal(row.child(0).attrs.align, 'right');
  assert.deepEqual(row.child(1).attrs.colwidth, [200]);
  pick(e, 0, 0, 2, 1);
  O.addLines(e, 'column', false);
  assert.deepEqual(words(e), [['', '', 'a', 'b'], ['', '', '1', '2'], ['', '', '', '']]);
  assert.equal(whole(e).child(0).child(0).type.name, 'tableHeader', 'the heading row stays a heading row');
});
test('the outer line moves out with a new row at the edge', () => {
  const line = '3 solid ink', e = pick(edit(table([[cell('a', { bb: '0.5 solid line' })], [cell('b', { bt: '0.5 solid line', bb: line })]], null, false)), 1, 0);
  O.addLines(e, 'row', true);
  const n = whole(e);
  assert.equal(n.child(1).child(0).attrs.bb, '0.5 solid line');
  assert.equal(n.child(2).child(0).attrs.bb, line);
});
test('rows and columns move, with merged cells kept in one piece', () => {
  const e = edit(ABC());
  O.moveLine(e, 0, 'column', 0, 3);
  assert.deepEqual(words(e)[0], ['b', 'c', 'a']);
  O.moveLine(e, 0, 'row', 2, 1);
  assert.deepEqual(words(e)[1], ['5', '6', '4']);
  const m = edit(table([[cell('tall', { rowspan: 2 }), 'x'], ['y'], ['p', 'q']], null, false));
  assert.deepEqual(O.movedWith(node(m), 'row', 1), [0, 2]);
  O.moveLine(m, 0, 'row', 0, 3);
  assert.deepEqual(words(m), [['p', 'q'], ['tall', 'x'], ['y']]);
  whole(m);
  assert.equal(O.moveLine(m, 0, 'row', 0, 2), false, 'nothing lands in the middle of a merged cell');
  // A table’s shape isn’t for somebody who can only suggest: nothing here steps round the suggesting rule (suggest.ts).
  assert.ok(m.metas.every((x) => !x), 'moving a row goes through the suggesting rule');
});
test('duplicate, sort and split', () => {
  const e = edit(table([['Name', 'Score'], ['Cem', '9'], ['Ada', '10'], ['Bo', ''], ['Élan', '1,200']]));
  pick(e, 1, 1); O.sortRows(e);
  assert.deepEqual(words(e).map((r) => r[1]), ['Score', '9', '10', '1,200', ''], 'numbers by size, empty last, the heading stays');
  pick(e, 1, 0); O.sortRows(e, true);
  assert.deepEqual(words(e).map((r) => r[0]), ['Name', 'Élan', 'Cem', 'Bo', 'Ada']);
  O.duplicateLine(e, 0, 'row', 1);
  assert.equal(whole(e).childCount, 6);
  pick(e, 3, 0); O.splitTable(e);
  assert.deepEqual(e.state.doc.content.content.map((n) => [n.type.name, n.childCount]), [['table', 3], ['paragraph', 0], ['table', 3]]);
});
test('a row or column that is duplicated gets questions of its own', () => {
  const Gap = Node.create({ name: 'gap', group: 'inline', inline: true, atom: true, addAttributes: () => ({ id: { default: null } }), renderHTML: () => ['span'] });
  const withGaps = getSchema([Document, Paragraph, Text, Gap, ...T.TABLE_NODES]);
  const gapCell = (id) => ({ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id } }] }] });
  for (const what of ['row', 'column']) {
    const e = edit(table([['x', 'y']]));
    e.state = EditorState.create({ doc: withGaps.nodeFromJSON({ type: 'doc', content: [table([[gapCell('g1'), gapCell('g2')], [gapCell('g3'), gapCell('g4')]], null, false)] }) }); e.schema = withGaps;
    O.duplicateLine(e, 0, what, 1);
    const ids = []; e.state.doc.descendants((n) => { if (n.type.name === 'gap') ids.push(n.attrs.id); });
    assert.equal(ids.length, 6); assert.equal(new Set(ids).size, 6, what);
  }
});
test('a cell splits into columns and rows, and merged ones come apart evenly', () => {
  const e = pick(edit(table([['a', 'b'], [cell('1', { colwidth: [200] }), cell('2', { colwidth: [100] })]])), 1, 0);
  O.splitInto(e, 2, 2);
  assert.deepEqual(words(e), [['a', 'b'], ['1', '', '2'], ['', '']]);
  const n = whole(e);
  assert.equal(n.child(0).child(0).attrs.colspan, 2);
  assert.deepEqual(n.child(1).child(0).attrs.colwidth, [100]);
  const m = pick(edit(table([[cell('wide', { colspan: 3 })], ['x', 'y', 'z']], null, false)), 0, 0);
  O.splitInto(m, 3, 1);
  assert.deepEqual(whole(m).child(0).content.content.map((c) => c.attrs.colspan), [1, 1, 1]);
});
test('borders go on the side asked for, on both cells they lie between', () => {
  const e = pick(edit(ABC()), 1, 1, 2, 2), pen = { w: 2.25, s: 'solid', c: 'accent-4' };
  O.setBorders(e, 'outside', pen);
  const n = whole(e), L = T.lineText(pen);
  assert.equal(n.child(1).child(1).attrs.bt, L);
  assert.equal(n.child(0).child(1).attrs.bb, L);
  assert.equal(n.child(1).child(1).attrs.br, null);
  assert.equal(n.child(1).child(0).attrs.br, L);
  O.setBorders(e, 'none', pen);
  assert.equal(node(e).child(1).child(1).attrs.br, 'none');
  O.setLook(e, 'rules');
  assert.equal(node(e).child(1).child(1).attrs.bt, null, 'choosing a style shows the style');
});
test('choosing a part', () => {
  const e = pick(edit(ABC()), 1, 1);
  for (const part of ['row', 'column', 'table']) { pick(e, 1, 1); O.choose(e, part); assert.equal(O.partChosen(e.state), part); }
  O.choose(e, 'row', { pos: 0, r: 0, c: 0 }); O.choose(e, 'row', { pos: 0, r: 2, c: 0, extend: true });
  assert.equal(O.partChosen(e.state), 'table');
});

// ------------------------------------------------------------------ out and back
const DRESSED = () => table([[cell('A', { colspan: 2, colwidth: [100, 100], bg: 'accent-4', valign: 'middle' }, 'tableHeader'), cell('B', { colwidth: [200] }, 'tableHeader')], [cell('1', { rowspan: 2, bb: '1.5 double rose-4' }), cell('2', { ink: 'blue', align: 'right' }), '3'], ['4', '5']].map((r) => r), { fit: 'fixed', look: 'heading', striped: true, tableAlign: 'center', padY: 4, padX: 8 }, false);
test('a lesson’s text file keeps a table’s settings both ways', () => {
  const lesson = T.exportLesson('Lesson', [{ title: 'T', content: { type: 'doc', content: [DRESSED()] } }]);
  const back = T.importLesson(lesson);
  assert.deepEqual(back.errors, []);
  const got = back.tasks[0].content.content.find((n) => n.type === 'table');
  const norm = (t) => { const j = schema.nodeFromJSON({ type: 'doc', content: [t] }).toJSON(); return j; };
  assert.deepEqual(norm(got), norm(DRESSED()));
  const plain = T.exportLesson('Lesson', [{ title: 'T', content: { type: 'doc', content: [ABC()] } }]);
  assert.doesNotMatch(plain, /\[\[table/, 'a plain table is written as it always was');
});
test('SuiteScript keeps a table’s settings both ways', () => {
  const back = T.parseSuiteScript(T.toSuiteScript([DRESSED()]));
  assert.deepEqual(back.errors, []);
  const norm = (t) => schema.nodeFromJSON({ type: 'doc', content: [t] }).toJSON();
  assert.deepEqual(norm(back.content.find((n) => n.type === 'table')), norm(DRESSED()));
});

test('two people work on one table at once: a colour here and a word there both stay', () => {
  const full = getSchema([Document, Paragraph, Text, ...T.TABLE_NODES]);
  const one = prosemirrorJSONToYDoc(full, { type: 'doc', content: [DRESSED()] }, 'default'), two = new Y.Doc();
  Y.applyUpdate(two, Y.encodeStateAsUpdate(one));
  const table = (d) => d.getXmlFragment('default').get(0);
  table(one).setAttribute('fit', 'content'); table(one).get(1).get(0).setAttribute('bg', 'accent-3');
  table(two).get(1).get(1).get(0).insert(0, [new Y.XmlText('Hello ')]);
  Y.applyUpdate(two, Y.encodeStateAsUpdate(one)); Y.applyUpdate(one, Y.encodeStateAsUpdate(two));
  const a = yDocToProsemirrorJSON(one, 'default'), b = yDocToProsemirrorJSON(two, 'default');
  assert.deepEqual(a, b);
  const t = full.nodeFromJSON(a).child(0);
  assert.equal(t.attrs.fit, 'content');
  assert.equal(t.child(1).child(0).attrs.bg, 'accent-3');
  assert.match(t.child(1).child(1).textContent, /^Hello /);
  // Everything else is as it was dressed.
  assert.equal(t.attrs.look, full.nodeFromJSON(DRESSED()).attrs.look);
});

test('a Word download keeps widths, merged cells, shading, lines and the heading row', async () => {
  const t = T.resolveTable({ ...DRESSED(), attrs: { ...DRESSED().attrs } });
  const made = T.docxTable(docx, t, { accent: '#2f6f9f', room: 640, children: (c) => { const w = T.cellWords(c, '#2f6f9f'); return [new docx.Paragraph({ alignment: w.align, children: [new docx.TextRun({ text: 'x', color: w.color, bold: w.bold })] })]; } });
  const file = await docx.Packer.toBuffer(new docx.Document({ sections: [{ children: [made] }] }));
  const xml = await (await JSZip.loadAsync(file)).file('word/document.xml').async('string');
  assert.match(xml, /<w:tblHeader\/>/);
  assert.match(xml, /<w:gridSpan w:val="2"\/>/);
  assert.match(xml, /<w:vMerge w:val="restart"\/>/);
  assert.match(xml, /<w:tblW w:type="dxa" w:w="6000"\/>/);
  assert.match(xml, /<w:gridCol w:w="1500"\/><w:gridCol w:w="1500"\/><w:gridCol w:w="3000"\/>/);
  assert.match(xml, /<w:shd [^>]*w:fill="[0-9A-F]{6}"/);
  assert.match(xml, /w:val="double"/);
  assert.match(xml, /<w:jc w:val="center"\/>/);
  assert.match(xml, /<w:vAlign w:val="center"\/>/);
});
test('colours from other programs are read however they are written', () => {
  assert.equal(T.hexOf('rgb(255, 242, 204)'), '#fff2cc');
  assert.equal(T.hexOf('#FC0'), '#ffcc00');
  assert.equal(T.hexOf('solid windowtext 1.0pt'), '#000000');
  assert.equal(T.hexOf('transparent'), null);
});
