// Suggesting in a Collab document (src/collab/suggest.ts, suggestMerge.ts): whatever changes the text, every word that was
// there stays, crossed out, every new one is marked, and what isn't words doesn't change. Run: node --test test/collab-suggest.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ stdin: { contents: `export * from './src/collab/suggest.ts'; export { keepAsSuggestion } from './src/collab/suggestMerge.ts'; export { Schema, Slice, Fragment } from '@tiptap/pm/model'; export { EditorState, TextSelection, AllSelection, Plugin } from '@tiptap/pm/state'; export { splitBlock, joinBackward, deleteSelection } from '@tiptap/pm/commands'; export { deleteRow, addColumnAfter, deleteTable, tableNodes } from '@tiptap/pm/tables'; export { wrapIn } from '@tiptap/pm/commands';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const K = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const attrs = { by: { default: '' }, name: { default: '' }, color: { default: '' }, block: { default: null } };
const schema = new K.Schema({
  nodes: {
    doc: { content: 'block+' }, paragraph: { group: 'block', content: 'inline*', attrs: { textAlign: { default: null } }, toDOM: () => ['p', 0] }, heading: { group: 'block', content: 'inline*', attrs: { level: { default: 1 } } },
    bulletList: { group: 'block', content: 'listItem+' }, listItem: { content: 'paragraph block*' }, blockquote: { group: 'block', content: 'block+' },
    game: { group: 'block', atom: true, attrs: { words: { default: '' } } }, docPageBreak: { group: 'block', atom: true },
    ...K.tableNodes({ tableGroup: 'block', cellContent: 'block+', cellAttributes: {} }), text: { group: 'inline' }, footnote: { group: 'inline', inline: true, atom: true, attrs: { text: { default: '' } } }, hardBreak: { group: 'inline', inline: true, attrs: { sg: { default: null } } },
  },
  marks: { suggestIns: { attrs, inclusive: false, excludes: 'suggestDel' }, suggestDel: { attrs: { ...attrs, over: { default: null } }, inclusive: false, excludes: 'suggestIns' }, comment: { attrs: { id: { default: '' } }, inclusive: false, excludes: '' }, bold: {} },
});
const N = schema.nodes, M = schema.marks, me = { by: 'me', name: 'Lena', color: '#a33' };
const t = (s, ...marks) => schema.text(s, marks), p = (...c) => N.paragraph.create(null, c.map((x) => (typeof x === 'string' ? t(x) : x))), doc = (...c) => N.doc.create(null, c);
const own = (s, block) => t(s, M.suggestIns.create({ ...me, block: block ?? null })), theirs = (s) => t(s, M.suggestIns.create({ by: 'bob', name: 'Bob' }));
const table = (...rows) => N.table.create(null, rows.map((r) => N.table_row.create(null, r.map((c) => N.table_cell.create(null, p(...(c ? [c] : [])))))));
let refused = 0;
const start = (d, mode = 'suggest') => K.EditorState.create({ doc: d, plugins: [K.suggestionsPlugin(() => ({ mode, author: me }), () => { refused++; })] });
const pos = (d, words, off = 0) => { let at = -1; d.descendants((n, x) => { if (at < 0 && n.isTextblock) { const i = n.textBetween(0, n.content.size, '', '\ufffc').indexOf(words); if (i >= 0) at = x + 1 + i + off; } return at < 0; }); return at; };
const select = (s, words, off, len = 0) => s.apply(s.tr.setSelection(K.TextSelection.create(s.doc, pos(s.doc, words, off), pos(s.doc, words, off) + len)));
const run = (s, command) => { let out = s; command(s, (tr) => { out = s.applyTransaction(tr).state; }); return out; };
// How it reads: [-went-] and {+came+}, a line for each paragraph.
const read = (d) => { const out = []; d.descendants((n) => { if (!n.isTextblock) { if (n.isAtom && n.isBlock) out.push('<' + n.type.name + '>'); return true; } let s = ''; n.forEach((c) => { const x = c.isText ? c.text : '<' + c.type.name + '>'; const i = c.marks.find((m) => m.type === M.suggestIns), k = c.marks.find((m) => m.type === M.suggestDel); s += k ? `[-${x}-]` : i ? `{+${x}+}` : x; }); out.push(s); return false; }); return out.join('\n'); };
const settle = (s, accept) => s.apply(K.resolveAll(s, accept)).doc;
const plain = (d) => d.textBetween(0, d.content.size, '\n', '\ufffc');

test('typing over words crosses them out and keeps the cursor after the new ones', () => {
  let s = select(start(doc(p('The cat sat.'))), 'cat', 0, 3); s = s.applyTransaction(s.tr.insertText('dog')).state;
  assert.equal(read(s.doc), 'The [-cat-]{+dog+} sat.'); s = s.applyTransaction(s.tr.insertText('gy')).state; assert.equal(read(s.doc), 'The [-cat-]{+doggy+} sat.');
});
test('writing with an input method after a word leaves the word alone', () => {
  let s = select(start(doc(p('One two three.'))), 'two', 3);
  for (const [text, over] of [['k', 0], ['か', 1], ['かt', 1], ['かた', 2]]) { const at = s.selection.from; s = s.applyTransaction(s.tr.replaceWith(at - over, at, schema.text(text))).state; }
  assert.equal(read(s.doc), 'One two{+かた+} three.'); assert.equal(plain(settle(s, false)), 'One two three.');
});
test('Enter or cut over a selection loses nothing', () => {
  const s = select(start(doc(p('The cat sat on the mat.'))), 'cat', 0, 7);
  const cut = run(s, K.deleteSelection); assert.equal(read(cut.doc), 'The [-cat sat-] on the mat.');
  const enter = run(s, K.splitBlock); assert.equal(plain(settle(enter, false)), 'The cat sat on the mat.'); assert.equal(plain(settle(enter, true)), 'The \n on the mat.');
});
test('Enter: a new line at the end, the start and in the middle, and typing in it', () => {
  let s = run(select(start(doc(p('One two.'), p('Next.'))), '.', 1), K.splitBlock); assert.equal(read(s.doc), 'One two.\n\nNext.');
  s = s.applyTransaction(s.tr.insertText('New')).state; assert.equal(read(s.doc), 'One two.\n{+New+}\nNext.'); assert.equal(plain(settle(s, false)), 'One two.\nNext.');
  assert.equal(read(run(select(start(doc(p('One two.'))), 'One', 0), K.splitBlock).doc), '\nOne two.');
  s = run(select(start(doc(p('One two.'))), 'two', 0), K.splitBlock); s = s.applyTransaction(s.tr.insertText('X')).state; assert.equal(read(s.doc), 'One [-two.-]\n{+Xtwo.+}'); assert.equal(plain(settle(s, false)), 'One two.'); assert.equal(plain(settle(s, true)), 'One \nXtwo.');
});
test('joining two people’s lines doesn’t happen; taking out your own line does', () => {
  refused = 0; const s = run(select(start(doc(p('One.'), p('Two.'))), 'Two', 0), K.joinBackward); assert.equal(read(s.doc), 'One.\nTwo.'); assert.equal(refused, 1);
  assert.equal(read(run(select(start(doc(p('One.'), p(own('Two.', true)))), 'Two', 0), K.joinBackward).doc), 'One.{+Two.+}');
  const e = start(doc(p('One.'), p())); assert.equal(read(run(e.apply(e.tr.setSelection(K.TextSelection.create(e.doc, 7))), K.joinBackward).doc), 'One.');
});
test('a table keeps its shape', () => {
  const d = doc(p('Top'), table(['a', 'b'], ['c', 'd']), p('End'));
  for (const c of [K.deleteRow, K.addColumnAfter, K.deleteTable]) assert.ok(run(select(start(d), 'c', 0), c).doc.textContent === d.textContent, c.name);
  assert.equal(run(select(start(d), 'c', 0), K.deleteRow).doc.eq(d), true); assert.equal(run(select(start(d), 'c', 0), K.addColumnAfter).doc.eq(d), true);
  let s = select(start(d), 'c', 1); s = s.applyTransaction(s.tr.insertText('at')).state; assert.equal(read(s.doc), 'Top\na\nb\nc{+at+}\nd\nEnd');
});
test('a word changed by a tool is one change, wherever it is', () => {
  let s = start(doc(p('The cat sat.'), table(['cat', 'x']), p('A cat, a cat.'))); const tr = s.tr;
  const at = []; s.doc.descendants((n, x) => { if (n.isText) for (let i = n.text.indexOf('cat'); i >= 0; i = n.text.indexOf('cat', i + 1)) at.push(x + i); });
  at.reverse().forEach((x) => tr.insertText('CART', x, x + 3)); s = s.applyTransaction(tr).state;
  assert.equal(read(s.doc), 'The [-cat-]{+CART+} sat.\n[-cat-]{+CART+}\nx\nA [-cat-]{+CART+}, a [-cat-]{+CART+}.');
});
test('how it looks isn’t theirs, except on their own words', () => {
  refused = 0; let s = start(doc(p('The cat.', own(' Mine')))); const bold = (w, n) => s.applyTransaction(s.tr.addMark(pos(s.doc, w), pos(s.doc, w) + n, M.bold.create())).state;
  assert.equal(bold('cat', 3).doc.eq(s.doc), true); assert.equal(refused, 1); assert.equal(bold('Mine', 4).doc.rangeHasMark(10, 15, M.bold), true);
  assert.equal(s.applyTransaction(s.tr.setNodeMarkup(0, N.heading, { level: 2 })).state.doc.eq(s.doc), true);
  const list = start(doc(p('One'))); assert.equal(run(list, K.wrapIn(N.blockquote)).doc.eq(list.doc), true);
  const mine = start(doc(p('One'), p(own('Mine', true)))); assert.equal(mine.applyTransaction(mine.tr.setNodeMarkup(5, N.heading, { level: 2 })).state.doc.child(1).type.name, 'heading');
});
test('activities, page breaks and notes stay and can’t be put in', () => {
  const d = doc(p('One', N.footnote.create({ text: 'Note' }), ' end'), N.game.create({ words: 'keep' }), p('Two')), s = start(d);
  assert.equal(s.applyTransaction(s.tr.delete(0, d.content.size)).state.doc.child(1).type.name, 'game'); assert.match(read(s.applyTransaction(s.tr.delete(0, d.content.size)).state.doc), /\[-One-\]<footnote>\[- end-\]/);
  assert.equal(s.applyTransaction(s.tr.insert(0, N.docPageBreak.create())).state.doc.eq(d), true); assert.equal(s.applyTransaction(s.tr.setNodeAttribute(4, 'text', 'Changed')).state.doc.eq(d), true);
  assert.equal(s.applyTransaction(s.tr.setNodeAttribute(pos(d, 'end', 4), 'words', '')).state.doc.eq(d), true);
});
test('pasted lines are all marked, and go again as whole lines', () => {
  let s = select(start(doc(p('One two.'))), 'two', 0, 3); s = s.applyTransaction(s.tr.replaceSelection(new K.Slice(K.Fragment.from([p('A'), p('B'), p('C')]), 1, 1))).state;
  assert.equal(plain(settle(s, false)), 'One two.'); assert.equal(plain(settle(s, true)), 'One A\nB\nC.');
});
test('somebody else’s suggestion is never simply removed; your own is', () => {
  const s = start(doc(p('A ', theirs('bob '), own('me '), 'z'))); assert.equal(read(run(s.apply(s.tr.setSelection(new K.AllSelection(s.doc))), K.deleteSelection).doc), '[-A -][-bob -][-z-]');
  // Turned down, somebody’s crossed-out suggestion is a suggestion again; everything turned down, it goes.
  const c = run(s.apply(s.tr.setSelection(new K.AllSelection(s.doc))), K.deleteSelection), bob = K.listSuggestions(c.doc)[0]; assert.equal(read(c.apply(K.resolveSuggestion(c, bob, false)).doc), 'A {+bob +}z'); assert.equal(plain(settle(c, false)), 'A z'); assert.equal(plain(settle(c, true)), '');
});
test('editing and commenting are as they were', () => {
  let s = select(start(doc(p('The cat.')), 'edit'), 'cat', 0, 3); assert.equal(read(run(s, K.deleteSelection).doc), 'The .');
  s = select(start(doc(p('The cat.')), 'comment'), 'cat', 0, 3); assert.equal(read(run(s, K.deleteSelection).doc), 'The cat.');
});
test('one press takes an emoji whole, and Ctrl a word', () => {
  assert.equal(K.reach('Hi 👩‍🏫', 8, true, 'letter'), 5); assert.equal(K.reach('Hi 😀end', 5, true, 'letter'), 2); assert.equal(K.reach('on the mat', 10, true, 'word'), 3); assert.equal(K.reach('on the ', 7, true, 'word'), 4); assert.equal(K.reach('on the mat', 2, false, 'word'), 4); assert.equal(K.reach('it’s', 4, true, 'word'), 4); assert.equal(K.reach('on the', 6, true, 'line'), 6);
});
test('any change at all: rejected, the old words are there; no table or activity changes', () => {
  let seed = 11; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, word = () => ['cat ', 'dog', ' the ', 'a', '😀', 'çay ', ', '][rnd(7)];
  const line = () => p(...Array.from({ length: rnd(4) }, () => (rnd(5) === 0 ? own(word()) : rnd(6) === 0 ? theirs(word()) : rnd(9) === 0 ? N.footnote.create({ text: 'n' + rnd(9) }) : t(word()))));
  const block = () => [line, line, line, () => table([word(), word()], ['', word()]), () => N.game.create({ words: word() }), () => N.bulletList.create(null, [N.listItem.create(null, line()), N.listItem.create(null, [line(), N.bulletList.create(null, N.listItem.create(null, line()))])]), () => N.blockquote.create(null, [line(), line()])][rnd(7)]();
  // What isn't this person's: words, notes, tables and activities, in order.
  const kept = (d) => { let out = ''; d.descendants((n) => { if (n.isText) { if (!n.marks.some((m) => m.type === M.suggestIns && m.attrs.by === 'me')) out += n.text; } else if (n.isAtom || n.type.spec.tableRole) out += `<${n.type.name}${JSON.stringify(n.attrs)}>`; }); return out; };
  for (let k = 0; k < 6000; k++) {
    let s = start(doc(...Array.from({ length: 1 + rnd(5) }, block))); const was = kept(s.doc);
    for (let j = 0; j < 4; j++) {
      const size = s.doc.content.size, a = rnd(size + 1), b = Math.min(size, a + rnd(rnd(3) ? 8 : size)), from = K.TextSelection.between(s.doc.resolve(a), s.doc.resolve(b)); s = s.apply(s.tr.setSelection(from));
      const before = s; let tr = s.tr;
      try {
        const what = rnd(8);
        if (what === 0) tr.deleteSelection(); else if (what === 1) tr.insertText(word()); else if (what === 2) tr.replaceSelection(new K.Slice(K.Fragment.from([line(), line()]), 1, 1)); else if (what === 3) tr.replaceSelection(new K.Slice(K.Fragment.from(block()), 0, 0));
        else if (what === 4) tr.delete(a, b); else if (what === 5) K.splitBlock(s, (x) => { tr = x; }); else if (what === 6) K.joinBackward(s, (x) => { tr = x; }); else K.deleteRow(s, (x) => { tr = x; });
      } catch { continue; }
      s = s.applyTransaction(tr).state; s.doc.check();
      assert.equal(kept(s.doc), was, `change ${k}.${j} kept everything\n${read(before.doc)}\n=>\n${read(tr.doc)}\n=>\n${read(s.doc)}`);
      assert.ok(s.selection.head <= s.doc.content.size);
    }
  }
});
