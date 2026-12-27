// The server's check of suggestions (functions/collab/suggest-check.js): whatever a page honestly makes of what people do
// while suggesting is saved, and anything that isn't only their own suggestions is not.
// Run: node --test test/collab-suggest-check.test.mjs (RUNS=500 for more, SEED=7 for one).
import assert from 'node:assert/strict';
import test from 'node:test';
import * as Y from 'yjs';
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import { build } from 'esbuild';
import { checkSuggestion } from '../functions/collab/suggest-check.js';

const made = new URL('../node_modules/.cache/collab-suggest-check-test.mjs', import.meta.url);
await build({ stdin: { contents: `export * from './src/collab/suggest.ts'; export { guardUndo, rebaseSuggestions } from './src/collab/onlySuggestions.ts'; export { Schema, Slice, Fragment } from '@tiptap/pm/model'; export { EditorState, TextSelection, AllSelection } from '@tiptap/pm/state';
  export * from '@tiptap/pm/commands'; export { wrapInList, splitListItem, liftListItem, sinkListItem } from '@tiptap/pm/schema-list'; export { deleteRow, addColumnAfter } from '@tiptap/pm/tables';`, resolveDir: process.cwd() },
  bundle: true, format: 'esm', platform: 'node', outfile: made.pathname, external: ['yjs', 'y-prosemirror', '@tiptap/*', 'prosemirror-*'], logLevel: 'silent' });
const K = await import(made);

const by = { by: { default: '' }, name: { default: '' }, color: { default: '' }, block: { default: null } }, look = { textAlign: { default: null }, indent: { default: 0 } };
const block = { group: 'block' }, schema = new K.Schema({
  nodes: {
    doc: { content: 'block+' }, paragraph: { ...block, content: 'inline*', attrs: look }, heading: { ...block, content: 'inline*', attrs: { ...look, level: { default: 1 } } },
    bulletList: { ...block, content: 'listItem+' }, orderedList: { ...block, content: 'listItem+', attrs: { start: { default: 1 }, listType: { default: '1' } } }, listItem: { content: 'paragraph block*', defining: true }, blockquote: { ...block, content: 'block+', defining: true },
    table: { ...block, content: 'tableRow+', tableRole: 'table', isolating: true }, tableRow: { content: 'tableCell+', tableRole: 'row' },
    tableCell: { content: 'block+', tableRole: 'cell', isolating: true, attrs: { colspan: { default: 1 }, rowspan: { default: 1 }, colwidth: { default: null } } },
    docPageBreak: { ...block, atom: true }, text: { group: 'inline' }, cite: { group: 'inline', inline: true, atom: true, attrs: { page: { default: '' } } }, hardBreak: { group: 'inline', inline: true, attrs: { sg: { default: null } } },
  },
  marks: { suggestIns: { attrs: by, inclusive: false, excludes: 'suggestDel' }, suggestDel: { attrs: { ...by, over: { default: null } }, inclusive: false, excludes: 'suggestIns' }, comment: { attrs: { id: { default: '' } }, inclusive: false, excludes: '' }, bold: {}, italic: {} },
});
const N = schema.nodes, M = schema.marks, t = (s, ...m) => schema.text(s, m), p = (...c) => N.paragraph.create(null, c.map((x) => (typeof x === 'string' ? t(x) : x))), li = (...c) => N.listItem.create(null, c.map((x) => (typeof x === 'string' ? p(...(x ? [x] : [])) : x)));
const cell = (...c) => N.tableCell.create(null, c.map((x) => p(...(x ? [x] : [])))), table = (...rows) => N.table.create(null, rows.map((r) => N.tableRow.create(null, r.map((c) => cell(c)))));

// Somebody with the document open: their own copy, as the editor keeps it.
class Person {
  constructor(uid, state, mode, id) { this.uid = uid; this.me = { by: uid, name: 'Person ' + uid, color: '#a33b20' }; this.mode = mode; this.doc = new Y.Doc(); this.doc.clientID = id; if (state) Y.applyUpdate(this.doc, state, 'far'); this.frag = this.doc.getXmlFragment('default'); this.out = []; this.doc.on('update', (u, from) => from !== 'far' && this.out.push(u)); this.undo = new Y.UndoManager(this.frag, { trackedOrigins: new Set([this]), captureTimeout: 0 }); K.guardUndo(this.undo, this.doc, uid, () => this.mode === 'suggest'); this.read(); }
  read(at = 1) {
    this.pm = yXmlFragmentToProseMirrorRootNode(this.frag, schema);
    if (!this.pm.childCount) this.pm = N.doc.create(null, p());
    this.state = K.EditorState.create({ doc: this.pm, plugins: [K.suggestionsPlugin(() => ({ mode: this.mode, author: this.me }))] });
    this.pick(Math.min(at, this.pm.content.size), Math.min(at, this.pm.content.size));
  }
  pick(a, b) { const d = this.state.doc, whole = (x) => { const $x = d.resolve(Math.min(x, d.content.size)), o = $x.textOffset; return o && /[\uDC00-\uDFFF]/.test($x.parent.child($x.index()).text[o]) ? x - 1 : x; }; a = whole(a); b = whole(b); const s = K.TextSelection.between(d.resolve(Math.min(a, d.content.size)), d.resolve(Math.min(b, d.content.size))); this.state = this.state.apply(this.state.tr.setSelection(s)); }
  do(tr) { this.state = this.state.applyTransaction(tr).state; this.write(); }
  // Some commands can’t do their work in odd places and say so by failing: then nothing happened.
  run(command) { let made = null; try { command(this.state, (tr) => (made = tr)); } catch { return; } if (made) this.do(made); }
  write() { this.doc.transact(() => updateYFragment(this.doc, this.frag, this.state.doc, { mapping: new Map(), isOMark: new Map() }), this); }
  take(u) { Y.applyUpdate(this.doc, u, 'far'); this.read(this.state.selection.from); }
  send() { const u = this.out.length ? Y.mergeUpdates(this.out) : null; this.out = []; return u; }
}
const shown = (state) => { const d = new Y.Doc(); Y.applyUpdate(d, state); return d.getXmlFragment('default').toString().replace(/ (name|color|by|block|indent|id)="[^"]*"/g, ''); };
const startOf = (d) => { const doc = new Y.Doc(); doc.clientID = 1; updateYFragment(doc, doc.getXmlFragment('default'), d, { mapping: new Map(), isOMark: new Map() }); doc.getMap('layout').set('pt', 11); return doc; };
const random = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

const STARTS = [
  N.doc.create(null, [p('The cat sat on the mat.'), p(), p('A ', t('bold', M.bold.create()), ' word', N.hardBreak.create(), 'and a line.'), N.heading.create({ level: 2 }, t('Title')), p('Last one.')]),
  N.doc.create(null, [p('Before.'), N.bulletList.create(null, [li('One'), li('Two', 'more of two'), li(''), li('Three', N.bulletList.create(null, [li('In')]))]), N.blockquote.create(null, [p('Said she.'), p('Said he.')]), p('After.')]),
  N.doc.create(null, [p('Top'), table(['a', 'b'], ['cat', '']), p('With ', N.cite.create({ page: '4' }), ' a source.'), N.docPageBreak.create(), N.orderedList.create(null, [li('First'), li('Second')])]),
  N.doc.create(null, [p()]),
];
const WORDS = ['a', 'cat', ' ', 'the end. ', 'é', '家', '😀', ' and', 's'];
function act(who, r, plain) {
  const size = who.state.doc.content.size, pos = () => Math.floor(r() * (size + 1)), a = pos(), near = r() < 0.6;
  who.pick(a, r() < 0.45 ? a : near ? Math.min(size, a + Math.floor(r() * 6)) : pos());
  // Only writing and crossing out, a line at a time.
  if (plain) { const { $from, to } = who.state.selection; who.pick($from.pos, Math.min(to, $from.end())); }
  const s = () => who.state, type = (w) => who.do(s().tr.insertText(w));
  const list = [
    () => type(WORDS[Math.floor(r() * WORDS.length)]), () => { for (let i = 0; i < 3; i++) type(WORDS[Math.floor(r() * WORDS.length)]); },
    () => who.run(K.deleteSelection), () => who.run(K.chainCommands(K.deleteSelection, K.joinBackward, K.selectNodeBackward)), () => who.run(K.chainCommands(K.deleteSelection, K.joinForward)),
    () => who.run(K.chainCommands(K.splitListItem(N.listItem), K.createParagraphNear, K.liftEmptyBlock, K.splitBlock)), () => { who.run(K.splitBlock); type('new'); },
    () => who.do(s().tr.replaceSelectionWith(N.hardBreak.create())), () => who.run(K.toggleMark(M.bold)), () => who.run(K.setBlockType(N.heading, { level: 3 })), () => who.run(K.setBlockType(N.paragraph)),
    () => who.run(K.wrapInList(N.bulletList)), () => who.run(K.liftListItem(N.listItem)), () => who.run(K.sinkListItem(N.listItem)), () => who.run(K.wrapIn(N.blockquote)), () => who.run(K.lift),
    () => who.run(K.deleteRow), () => who.run(K.addColumnAfter),
    () => who.do(s().tr.replaceSelection(new K.Slice(K.Fragment.from([p('pasted one'), p(t('two', M.italic.create()))]), 1, 1))), () => who.do(s().tr.replaceSelection(new K.Slice(K.Fragment.from([p('x'), table(['n', 'm']), N.bulletList.create(null, [li('item')])]), 0, 0))),
    () => who.do(s().tr.insert(s().selection.from, N.cite.create({ page: '9' }))),
    () => { who.undo.undo(); who.read(a); }, () => { who.undo.redo(); who.read(a); },
  ];
  if (who.mode === 'edit') list.push(...[true, false].map((yes) => () => { const all = K.listSuggestions(s().doc), one = all[Math.floor(r() * all.length)]; if (one) who.do(K.resolveSuggestion(s(), one, yes)); }));
  if (plain) list.splice(3);
  list[Math.floor(r() * list.length)]();
}
// People writing at once, each sending what they did in one go now and then. `apart`: how often somebody is behind the others.
function together(seed, people, apart, { steps = 24, plain = false } = {}) {
  const r = random(seed), server = startOf(STARTS[seed % STARTS.length]), state = () => Y.encodeStateAsUpdate(server), refused = [], all = people.map((mode, i) => new Person('p' + i, state(), mode, 100 + i)), late = new Map(all.map((w) => [w, []]));
  for (let k = 0; k < steps; k++) {
    const who = all[Math.floor(r() * all.length)];
    if (r() >= apart) { for (const u of late.get(who).splice(0)) who.take(u); }
    for (let n = 1 + Math.floor(r() * 4); n > 0; n--) act(who, r, plain);
    let u = who.send();
    if (!u) continue;
    if (who.mode === 'suggest') {
      const was = state(), check = () => checkSuggestion(was, u, who.uid, (id) => (id >= 100 ? all[id - 100]?.uid : 'start'));
      let why = check();
      if (why && apart) {
        // As the page does: the text as it is now, and what they wrote as suggestions on it (provider.ts).
        for (const x of late.get(who).splice(0)) who.take(x);
        const base = new Y.Doc(); Y.applyUpdate(base, was);
        u = K.rebaseSuggestions(base, who.doc, schema, who.me); who.read(who.state.selection.from); who.out = []; again.n++;
        why = check();
      }
      if (why) { refused.push({ seed, k, who: who.uid, why, before: shown(was), after: (Y.applyUpdate(server, u), shown(state())) }); break; }
    }
    Y.applyUpdate(server, u);
    for (const w of all) if (w !== who) late.get(w).push(u);
  }
  return refused;
}
const again = { n: 0 };
const RUNS = Number(process.env.RUNS) || 60, seeds = process.env.SEED ? [Number(process.env.SEED)] : Array.from({ length: RUNS }, (_, i) => i + 1);

test('what one person honestly suggests is always saved', () => { for (const s of seeds) assert.deepEqual(together(s, ['suggest'], 0), []); });
test('and what two or three do, one after the other', () => { for (const s of seeds) assert.deepEqual(together(s, ['suggest', 'suggest', 'suggest'], 0), []); });
test('and beside somebody who edits, accepts and turns down', () => { for (const s of seeds) assert.deepEqual(together(s, ['suggest', 'edit', 'suggest'], 0), []); });
// When what came of it takes somebody's words along, the page makes suggestions of it again (rebaseSuggestions), and that is saved.
test('and when they write at the same moment, each a little behind the others', () => { for (const s of seeds) for (const plain of [false, true]) assert.deepEqual(together(s, ['suggest', 'suggest', 'edit'], 0.5, { plain }), []); if (!process.env.SEED) assert.ok(again.n > RUNS / 10, String(again.n)); });

// ---- what isn’t only a person’s own suggestions

const theirs = { by: 'start', name: 'Teacher', color: '#445566' }, bob = { by: 'bob', name: 'Bob', color: '#a33b20' };
const FULL = N.doc.create(null, [p('The cat sat.'), p('Some ', t('added', M.suggestIns.create(theirs)), ' and ', t('crossed', M.suggestDel.create(theirs)), ' and ', t('mine', M.suggestIns.create(bob)), ' words ', t('gone', M.suggestDel.create(bob)), '.'), table(['a', 'b'], ['c', 'd']), N.bulletList.create(null, [li('One'), li('Two')]), p('With ', N.cite.create({ page: '4' }), ' a source.')]);
function bobWith(change, id = 200) {
  const server = startOf(FULL);
  server.getArray('tabList').push([{ id: 'two', title: 'Two' }]);
  server.getXmlFragment('tab-two').insert(0, [new Y.XmlElement('paragraph')]);
  const users = server.getMap('users'), teacher = new Y.Map(); users.set('start', teacher); teacher.set('ids', Y.Array.from([1])); teacher.set('ds', new Y.Array());
  const state = Y.encodeStateAsUpdate(server), mine = new Y.Doc(); mine.clientID = id; Y.applyUpdate(mine, state, 'far');
  const out = []; mine.on('update', (u) => out.push(u));
  const made = change(mine, mine.getXmlFragment('default'));
  return checkSuggestion(state, made instanceof Uint8Array ? made : out.length ? Y.mergeUpdates(out) : Y.encodeStateAsUpdate(mine), 'bob', (n) => ({ 1: 'start', 201: 'ann' })[n]);
}
// The text turned into another, as an editor’s page writes it.
const into = (f) => (doc, frag) => { const was = yXmlFragmentToProseMirrorRootNode(frag, schema); updateYFragment(doc, frag, f(K.EditorState.create({ doc: was }), was), { mapping: new Map(), isOMark: new Map() }); };
const find = (d, word) => { let at = 0; d.descendants((n, pos) => { if (n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word); }); return [at, at + word.length]; };
const INS = { ...bob }, insKey = 'suggestIns--AAAAAAAA', line = (doc, frag) => frag.get(0).get(0);

test('one’s own suggestions, in every tab', () => {
  assert.equal(bobWith((doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: INS })), '');
  assert.equal(bobWith((doc) => { const words = new Y.XmlText(); doc.getXmlFragment('tab-two').get(0).insert(0, [words]); words.insert(0, 'hello', { [insKey]: INS }); }), '');
  assert.equal(bobWith((doc, frag) => line(doc, frag).format(4, 3, { 'suggestDel--AAAAAAAA': INS })), '');
  assert.equal(bobWith(into((s, d) => s.tr.removeMark(...find(d, 'gone'), M.suggestDel).delete(...find(d, 'mine')).doc)), '');
});

const NOT = {
  'words with no mark': (doc, frag) => line(doc, frag).insert(3, ' black'),
  'words taken out': (doc, frag) => line(doc, frag).delete(0, 4),
  'one’s own suggestion accepted': into((s, d) => s.tr.removeMark(...find(d, 'mine'), M.suggestIns).doc),
  'words one crossed out taken out': into((s, d) => s.tr.delete(...find(d, 'gone')).doc),
  'somebody else’s suggestion accepted': into((s, d) => s.tr.removeMark(...find(d, 'added'), M.suggestIns).doc),
  'somebody else’s suggestion taken out': into((s, d) => s.tr.delete(...find(d, 'added')).doc),
  'somebody else’s crossing-out undone': into((s, d) => s.tr.removeMark(...find(d, 'crossed'), M.suggestDel).doc),
  'a suggestion under somebody else’s name': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: theirs }),
  'words crossed out under somebody else’s name': (doc, frag) => line(doc, frag).format(4, 3, { 'suggestDel--AAAAAAAA': theirs }),
  'somebody else’s name on their suggestion': into((s, d) => s.tr.addMark(...find(d, 'added'), M.suggestIns.create({ ...theirs, name: 'Bob' })).doc),
  'whose words somebody crossed out': into((s, d) => s.tr.addMark(...find(d, 'crossed'), M.suggestDel.create({ ...theirs, over: bob })).doc),
  'one’s own words under somebody else’s name too': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: INS, 'suggestIns--BBBBBBBB': theirs }),
  'one’s own words crossed out by somebody else': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: INS, 'suggestDel--BBBBBBBB': theirs }),
  'a suggestion with no name': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: { by: 'bob', color: '#fff' } }),
  'a suggestion with something else for a colour': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: { ...INS, color: 'url(x)' } }),
  'bold on words that are there': into((s, d) => s.tr.addMark(...find(d, 'cat'), M.bold.create()).doc),
  'a comment’s mark': into((s, d) => s.tr.addMark(...find(d, 'cat'), M.comment.create({ id: 'c1' })).doc),
  'a look nobody knows on one’s own words': (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: INS, glow: {} }),
  'a paragraph made a heading': into((s, d) => s.tr.setBlockType(1, 2, N.heading, { level: 1 }).doc),
  'a paragraph in the middle': into((s, d) => s.tr.setNodeMarkup(0, null, { textAlign: 'center' }).doc),
  'a paragraph taken out': into((s, d) => s.tr.delete(0, d.child(0).nodeSize).doc),
  'paragraphs in another order': into((s, d) => s.tr.delete(0, d.child(0).nodeSize).insert(s.doc.child(1).nodeSize, d.child(0)).doc),
  'a page break': into((s) => s.tr.insert(0, N.docPageBreak.create()).doc),
  'a table': into((s) => s.tr.insert(0, table(['x'])).doc),
  'a row taken out': (doc, frag) => frag.get(2).delete(1, 1),
  'a table’s setting': (doc, frag) => frag.get(2).setAttribute('look', 'grid'),
  'an empty cell with nothing to write in': (doc, frag) => { const c = new Y.XmlElement('tableCell'); frag.get(2).get(0).insert(2, [c]); },
  'a source’s page': into((s, d) => { let at; d.descendants((n, pos) => { if (n.type === N.cite) at = pos; }); return s.tr.setNodeMarkup(at, null, { page: '5' }).doc; }),
  'something the editor doesn’t have': (doc, frag) => frag.insert(0, [new Y.XmlElement('widget')]),
  'words outside a paragraph': (doc, frag) => { const x = new Y.XmlText(); frag.insert(0, [x]); x.insert(0, 'loose', { [insKey]: INS }); },
  'something in the words that isn’t words': (doc, frag) => line(doc, frag).insertEmbed(3, { image: 'x' }, { [insKey]: INS }),
  'a setting on the words themselves': (doc, frag) => line(doc, frag).setAttribute('x', '1'),
  'somebody else’s line break': into((s) => s.tr.insert(4, N.hardBreak.create({ sg: 'start' })).doc),
  'a line break nobody put in': into((s) => s.tr.insert(4, N.hardBreak.create()).doc),
  'the page': (doc) => doc.getMap('layout').set('pt', 20),
  'a new tab': (doc) => doc.getArray('tabList').push([{ id: 'three', title: 'Three' }]),
  'the tabs in another order': (doc) => { const list = doc.getArray('tabList'), two = list.toArray().find((t) => t.id === 'two'); list.insert(list.length, [{ id: 'default', title: 'Tab 1' }, { ...two, named: 1 }]); },
  'a tab’s text gone': (doc) => { doc.getArray('tabList').delete(0, 1); },
  'a header': (doc) => { doc.getXmlFragment('hf-header').insert(0, [new Y.XmlElement('paragraph')]); },
  'words for a tab that isn’t there': (doc) => { doc.getXmlFragment('tab-nine').insert(0, [new Y.XmlElement('paragraph')]); },
  'a part of the document nobody knows': (doc) => doc.getMap('extra').set('a', 1),
  'who somebody else is': (doc) => doc.getMap('users').get('start').get('ids').push([200]),
  'somebody else’s number as one’s own': (doc) => { const m = new Y.Map(); doc.getMap('users').set('bob', m); m.set('ids', Y.Array.from([1])); m.set('ds', new Y.Array()); },
  'a record of what one took out that can’t be read': (doc) => { const m = new Y.Map(); doc.getMap('users').set('bob', m); m.set('ids', Y.Array.from([200])); m.set('ds', Y.Array.from([new Uint8Array([9, 9, 9])])); },
  'something that isn’t a change at all': () => new Uint8Array([7, 7, 7, 7, 7]),
  'a change that builds on one that isn’t there': (doc, frag) => { const out = []; line(doc, frag).insert(3, 'a', { [insKey]: INS }); doc.on('update', (u) => out.push(u)); line(doc, frag).insert(4, 'b', { [insKey]: INS }); return out[0]; },
};
test('anything else is refused', async (all) => { for (const [name, change] of Object.entries(NOT)) await all.test(name, () => assert.notEqual(bobWith(change), '')); });
test('and so is somebody else’s number, whatever is written under it', () => {
  const write = (doc, frag) => line(doc, frag).insert(3, ' black', { [insKey]: INS });
  assert.equal(bobWith(write), ''); assert.notEqual(bobWith(write, 201), '');
});
test('nothing new is fine', () => assert.equal(bobWith(() => {}), ''));
