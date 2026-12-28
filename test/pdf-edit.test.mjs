// Edit text for PDFs: lines and paragraphs, wrapping, the choice of font, and what is really in a
// saved file. The test PDFs are ours (test/fixtures/pdf-edit/make.py). node --test test/pdf-edit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assets, bundle, engine, fixture, lib, open, saveWith, swap, textOf } from './pdf-edit-lib.mjs';
import { CASES, editFor, everything } from './pdf-edit-proof.mjs';
const B = await bundle('src/pdf/edit/blocks.ts'), Wr = await bundle('src/pdf/edit/wrap.ts'), F = await bundle('src/pdf/edit/fontChoice.ts');

// Letters set in lines, each 0.5 of the size wide.
const squash = (t) => t.replace(/[\s\u00ad-]/g, '');
let id = 0;
const line = (t, u, v, o = {}) => [...t].map((c, k) => ({ i: id++, uni: c, u: u + k * (o.size ?? 10) * 0.5, v, w: (o.size ?? 10) * 0.5, size: o.size ?? 10, look: o.look ?? 'a' })).filter((l) => !(o.noSpaces && l.uni === ' '));
const paras = (...ls) => B.toParas(B.toLines(ls.flat()), { left: 0, right: 600 });
const say = (p) => B.toRuns(p).map((r) => r.t).join('');

test('lines are read in order, however the letters were drawn, and spaces come from gaps', () => {
  const ls = line('The quick brown fox', 50, 700, { noSpaces: true });
  assert.equal(say(paras(ls.reverse())[0]), 'The quick brown fox');
});
test('lines under each other are one paragraph; a gap, a bold heading or an early end start another', () => {
  const p = paras(line('Unit one heading', 50, 730, { look: 'bold' }), line('This is a paragraph with a few', 50, 700), line('lines that all belong together', 50, 686), line('here.', 50, 672), line('A new one starts after that end', 50, 658), line('and goes on.', 50, 644));
  assert.deepEqual(p.map(say), ['Unit one heading', 'This is a paragraph with a few lines that all belong together here.', 'A new one starts after that end and goes on.']);
});
test('two columns stay apart', () => {
  const rows = [['When Lena arrived she', 'Lena bought a ticket'], ['did not expect to stay', 'from a woman with a'], ['for long.', 'yellow umbrella.']];
  const p = paras(...rows.flatMap(([a, b], k) => [line(a, 50, 700 - k * 14), line(b, 320, 700 - k * 14)]));
  assert.deepEqual(p.map(say).sort(), ['Lena bought a ticket from a woman with a yellow umbrella.', 'When Lena arrived she did not expect to stay for long.']);
});
test('list numbers and bullets belong to their line but not to its words', () => {
  const p = paras(line('1.', 50, 700), line('What time is it?', 68, 700), line('2.', 50, 686), line('Where is the station?', 68, 686), line('• a point', 50, 640));
  assert.deepEqual(p.map((x) => [x.lines[0].markerText, say(x)]), [['1.', 'What time is it?'], ['2.', 'Where is the station?'], ['•', 'a point']]);
});
test('indents, alignment and line spacing are noticed', () => {
  const j = paras(line('This line runs right to the end', 60, 700), line('and this one is just as long too.', 50, 686), line('The last is short', 50, 672));
  assert.equal(j[0].indent, 10); assert.equal(Math.round(j[0].lead), 14);
  const c = paras(line('A centred title of', 100, 700), line('three lines', 117.5, 686), line('here', 135, 672));
  assert.equal(c[0].align, 'center');
  const r = paras(line('Ranged to the right', 100, 700), line('like this', 150, 686), line('one', 180, 672));
  assert.equal(r[0].align, 'right');
});
test('short whole lines are lines of their own', () => {
  assert.equal(paras(line('Have you ever eaten octopus?', 50, 700), line('No, I have never tried it.', 50, 686)).length, 2);
});

const cells = (t) => [...t].map((ch) => ({ ch, w: 1 }));
const shown = (t, w, o = { align: 'left' }) => Wr.wrap(cells(t), w, o).map((l) => t.slice(l.from, l.to));
test('wrapping: at spaces, at the lines the teacher made, and inside a word only when it must', () => {
  assert.deepEqual(shown('one two three four', 8), ['one two', 'three', 'four']);
  assert.deepEqual(shown('one\n\ntwo', 8), ['one', '', 'two']);
  assert.deepEqual(shown('extraordinarily', 6), ['extrao', 'rdinar', 'ily']);
  assert.deepEqual(shown('a well-known one', 7), ['a well-', 'known', 'one']);
  assert.deepEqual(shown('', 7), ['']);
});
test('justified lines reach both edges, except the last; centred ones sit in the middle; the first can be indented', () => {
  const j = Wr.wrap(cells('one two three four'), 8, { align: 'justify' });
  assert.equal(j[0].width, 8); assert.equal(j[2].stretch, 0);
  assert.equal(Wr.wrap(cells('abc'), 9, { align: 'center' })[0].x, 3);
  assert.deepEqual(shown('one two three', 8, { align: 'left', indent: 3 }), ['one', 'two', 'three'].length && ['one', 'two', 'three']);
});
test('Make the text fit takes the biggest size that fits, and gives up below 60%', () => {
  assert.equal(Wr.fitScale((s) => s <= 0.85), 0.84);
  assert.equal(Wr.fitScale(() => false), null);
});

const font = (letters, bold = false, italic = false) => ({ bold, italic, missing: (t) => [...t].filter((c) => c.trim() && !letters.includes(c)) });
test('font choice: the page’s own, then the same family, then ours for the whole paragraph', () => {
  const own = font('abc'), fam = font('abcdef'), bold = font('abcdef', true);
  const part = (text, b = false) => ({ want: { text, bold: b, italic: false }, own, family: [bold, fam] });
  assert.equal(F.fromFile([part('cab')])[0], own);
  assert.equal(F.fromFile([part('bed')])[0], fam);
  assert.equal(F.fromFile([part('bed', true)])[0], bold);
  assert.equal(F.fromFile([part('cab'), part('gone')]), null, 'one part without its letters: the whole paragraph changes font');
  assert.equal(F.closest('CalibriMT', 'sans')[0].key, 'carlito');
  assert.equal(F.closest('TimesNewRomanPS', 'serif')[0].key, 'serif');
  assert.equal(F.closest('MinionPro', 'serif')[0].key, 'serif');
  assert.deepEqual(F.fromOurs(['x'], 'ab', () => ['b']), { font: null, missing: ['b'] });
});

for (const name of Object.keys(CASES)) test(`${name}: old words leave the file, new ones are real text, the rest reads as before`, async () => {
  const r = await editFor(name), before = name === 'hard' ? (await (await open(r.bytes)).listBlocks(0)).blocks.map((b) => b.text).join(' ') : await textOf(r.bytes), after = (await textOf(r.saved)) + (name === 'hard' ? ' ' + (await (await open(r.saved)).listBlocks(0)).blocks.map((b) => b.text).join(' ') : ''), all = name === 'forms' ? '' : await everything(r.saved);
  for (const g of r.gone) { assert.ok(before.includes(g), `the test looks for words that were there: ${g}`); assert.ok(!after.includes(g), `“${g}” can still be read`); assert.ok(!all.includes(g), `“${g}” is still in the file`); }
  for (const e of r.edits) for (const w of e.runs.map((x) => x.t).join('').split(/\s+/)) assert.ok(squash(after).includes(squash(w)), `“${w}” is on the page`);
  const ed = await open(r.saved), again = await ed.listBlocks(0);
  assert.ok(again.blocks.length > 0, 'the saved page can be edited again');
});
test('words shared by several pages change only on the page being edited', async () => {
  const r = await editFor('forms');
  assert.match(await textOf(r.saved, 1), /School of English/);
  assert.match(await textOf(r.saved, 2), /Language School/);
});
test('changed on every page that shows them, shared words leave the file', async () => {
  const bytes = await fixture('forms'), ed = await open(bytes), edits = [];
  for (const n of [0, 1]) for (const b of (await ed.listBlocks(n)).blocks) if (/Language School|starts on the first/.test(b.text)) edits.push((await ed.makeEdit(n, b.id, { runs: [] }, 0)).edit);
  assert.ok(edits.length >= 2);
  const saved = await saveWith(bytes, edits), all = await everything(saved);
  assert.ok((await everything(bytes)).includes('Language School'));
  assert.ok(!all.includes('Language School') && !all.includes('starts on the first'), 'no old copy is left behind in the page’s lists');
});
test('lines before and after a change keep their own letters', async () => {
  const ed = await open(await fixture('coursebook')), l = await ed.listBlocks(0), b = l.blocks.find((x) => x.text.startsWith('Would you like'));
  const { edit, note } = await ed.makeEdit(0, b.id, { runs: swap(b.runs, 'two things', 'one thing') }, 0);
  assert.equal(note, null, 'joined letters (fi) don’t count as missing');
  const text = edit.runs.map((r) => r.t).join('').slice(edit.from, edit.to);
  assert.ok(text.startsWith('two') || text.startsWith('one') || text.startsWith('this'), `only the end is set again: “${text}”`);
  assert.ok(edit.keep.length, 'the first lines stay');
});
test('hidden second copies of the words (for screen readers) go too', async () => {
  const d = await lib.PDFDocument.load(await fixture('tagged'), { updateMetadata: false }), N = lib.PDFName;
  let put = 0;
  for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof lib.PDFDict && o.get(N.of('S')) === N.of('Standard')) { o.set(N.of('ActualText'), lib.PDFHexString.fromText('Teacher: Deniz Kaya, 0532 555 01 23')); put++; }
  const page = d.getPage(0), body = new TextDecoder('latin1').decode(lib.decodePDFRawStream(d.context.lookup(page.node.get(N.of('Contents')))).decode());
  const spoken = body.replace('/Standard<</MCID 2>>BDC', '/Standard<</MCID 2/ActualText(Deniz Kaya, 0532 555 01 23)>>BDC');
  assert.notEqual(spoken, body); assert.ok(put > 3);
  page.node.set(N.of('Contents'), d.context.register(d.context.flateStream(spoken)));
  const bytes = await d.save();
  assert.ok((await everything(bytes)).includes('0532'));
  const ed = await open(bytes), b = (await ed.listBlocks(0)).blocks.find((x) => x.text.startsWith('Teacher'));
  const { edit } = await ed.makeEdit(0, b.id, { runs: [] }, 0);
  const all = await everything(await saveWith(bytes, [edit]));
  assert.ok(!all.includes('0532'), 'in the page’s own marks');
  const back = await lib.PDFDocument.load(await saveWith(bytes, [edit]));
  const tagged = [...back.context.enumerateIndirectObjects()].filter(([, o]) => o instanceof lib.PDFDict && o.get(N.of('ActualText')));
  assert.ok(tagged.length <= put - 1, 'and in the structure of the page');
});
test('a block that can’t be changed safely says why and is left alone; the rest of its page can be edited', async () => {
  const ed = await open(await fixture('hard')), { blocks } = await ed.listBlocks(0);
  assert.deepEqual(blocks.map((b) => b.locked).sort(), ['', '', '', '', '', '', 'rtl', 'script', 'unreadable', 'unreadable']);
  for (const b of blocks.filter((x) => x.locked)) await assert.rejects(ed.makeEdit(0, b.id, { runs: [] }, 0), (e) => e.why === 'locked');
});
test('hyphens at line ends: gone when the word is one word, kept when it is two', async () => {
  const t = (await (await open(await fixture('hard'))).listBlocks(0)).blocks.map((b) => b.text).join('\n');
  assert.match(t, /sum\u00admer/); assert.match(t, /infor\u00admation/); assert.match(t, /well-known/); assert.match(t, /The café was .*Zoë in June/);
});
test('a bold heading stays bold, also when the font’s name doesn’t say so', async () => {
  const bytes = await fixture('coursebook'), ed = await open(bytes), b = (await ed.listBlocks(0)).blocks.find((x) => x.text.startsWith('Think'));
  assert.equal(Object.values(b.styles)[0].bold, true);
  const { edit, note } = await ed.makeEdit(0, b.id, { runs: [{ ...b.runs[0], t: 'Talk about it' }] }, 0);
  assert.equal(note, null, 'the same design: nothing to tell');
  const after = (await (await open(await saveWith(bytes, [edit]))).listBlocks(0)).blocks.find((x) => x.text === 'Talk about it');
  assert.equal(Object.values(after.styles)[0].bold, true);
});
test('too much for a table cell: said, not left to run over the lines', async () => {
  const ed = await open(await fixture('worksheet')), { blocks } = await ed.listBlocks(0), b = blocks.find((x) => x.text === 'I always eat fruit.');
  const r = await ed.makeEdit(0, b.id, { runs: [{ ...b.runs[0], t: 'I always eat fruit and I always drink a lot of water in the morning.' }] }, 0);
  assert.equal(r.clash, 'line');
  assert.equal((await ed.makeEdit(0, b.id, { runs: [{ ...b.runs[0], t: 'I always eat plums.' }] }, 0)).clash, null);
});
test('a scan says it is a picture; protected PDFs are refused, with the reason', async () => {
  assert.equal((await (await open(await fixture('scan'))).listBlocks(0)).kind, 'scan');
  await assert.rejects(async () => open(await fixture('restricted')), (e) => e.why === 'restricted');
  await assert.rejects(async () => open(await fixture('locked')), (e) => ['restricted', 'encrypted'].includes(e.why));
});
test('gaps: the words leave the file, and come back exactly when the gap is taken away', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes), b = (await ed.listWords(0)).blocks.find((x) => x.text.startsWith('Maria'));
  const from = b.text.indexOf('quick breakfast'), gap = { id: 'g1', from, to: from + 'quick breakfast'.length };
  assert.deepEqual(b.words.filter((w) => w.from >= gap.from && w.to <= gap.to).map((w) => w.t), ['quick', 'breakfast']);
  const same = await ed.setGaps(0, b.id, [gap], 'same', 0), set = await ed.setGaps(0, b.id, [gap], 120, 0);
  const wide = (r) => r.edit.runs.find((x) => x.gw).gw;
  assert.equal(same.clash, null); assert.equal(wide(set), 120); assert.ok(wide(same) > 40 && wide(same) < 110, `about as long as the words: ${wide(same)}`);
  const saved = await saveWith(bytes, [same.edit]);
  assert.ok(!(await textOf(saved)).includes('quick'));
  assert.match((await textOf(saved)).replace(/\s+/g, ' '), /has a with her brother/);
  assert.equal((await ed.setGaps(0, b.id, [], 'same', 0, [same.edit])).edit, null, 'no gaps: nothing left to change');
  const [g] = (await ed.listWords(0, [same.edit])).blocks.find((x) => x.id === b.id).gaps;
  assert.equal(g.answer, 'quick breakfast'); assert.ok(g.view.w > 0);
});
test('gaps: the teacher’s copy has the answers, a first letter shows, and words round a gap can still be changed', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes), b = (await ed.listWords(0)).blocks.find((x) => x.text.startsWith('Maria'));
  const from = b.text.indexOf('quick'), gap = { id: 'g1', from, to: from + 5, also: ['small'], first: true };
  const { edit } = await ed.setGaps(0, b.id, [gap], 90, 0);
  const pupil = (await textOf(await saveWith(bytes, [edit]))).replace(/\s+/g, ' ');
  assert.ok(!pupil.includes('quick') && !pupil.includes('small')); assert.match(pupil, /has a q\s?breakfast/);
  assert.match((await textOf(await saveWith(bytes, await ed.answersIn(0, [edit])))).replace(/\s+/g, ' '), /has a quick \/ small breakfast/);
  const block = (await ed.listBlocks(0, [edit])).blocks.find((x) => x.id === b.id);
  const next = await ed.makeEdit(0, b.id, { runs: block.runs.map((r) => ({ ...r, t: r.t.replace('Maria', 'Marianna') })) }, 0, [edit]);
  const again = (await ed.listWords(0, [next.edit])).blocks.find((x) => x.id === b.id);
  assert.match(again.text, /^Marianna .*has a quick breakfast/); assert.deepEqual(again.gaps.map((x) => [x.answer, x.also, x.first]), [['quick', ['small'], true]]);
});
// A page like a worksheet: a narrow column, a last sentence of one line, and a heading close under it.
const column = async (last, under = 24) => {
  const d = await lib.PDFDocument.create(), f = await d.embedFont('Helvetica'), page = d.addPage([595, 842]);
  const write = (t, y, size = 12) => page.drawText(t, { x: 60, y, size, font: f });
  ['Last summer Lena stayed with her grandmother,', 'who lived in a small house near the sea and', 'who never wanted a telephone of her own.'].forEach((t, k) => write(t, 700 - k * 16));
  write(last, 640); write('2 Answer the questions', 640 - under, 14);
  return d.save();
};
const MM15 = (15 * 72) / 25.4;
test('gaps: never too short to write in, and clear of what follows: a line more, then shorter, then smaller letters', async () => {
  const text = 'She rang her and held the phone near it.', wides = (e) => e.runs.filter((r) => r.gw).map((r) => r.gw);
  const make = async (under, length) => {
    const bytes = await column(text, under), ed = await open(bytes), b = (await ed.listWords(0)).blocks.find((x) => x.text.startsWith('She rang')), at = (w) => b.text.indexOf(w), gap = (w) => ({ id: w, from: at(w), to: at(w) + w.length });
    const made = await ed.setGaps(0, b.id, [gap('rang'), gap('held')], length, 0), now = (await ed.listBlocks(0, [made.edit])).blocks, me = now.find((x) => x.id === b.id), head = now.find((x) => x.text.includes('Answer'));
    assert.ok(!/rang|held/.test(await textOf(await saveWith(bytes, [made.edit]))));
    return { ...made, lines: me.lines, clear: (head.view.y - me.view.y - me.view.h) * 842 };
  };
  const roomy = await make(60, 120);
  assert.deepEqual([roomy.lines, roomy.clash, roomy.edit.long, ...wides(roomy.edit)], [2, null, undefined, 120, 120], 'with room under it, a line more');
  for (const length of [120, 60, 'same']) {
    const full = await make(24, length), w = wides(full.edit);
    assert.deepEqual([full.lines, full.clash, full.edit.long], [1, null, undefined], `${length}: with none, the lines it had`);
    assert.ok(w.every((x) => x >= MM15 - 0.01), `${length}: long enough to write in`); assert.equal(w[0], w[1], 'the gaps are alike');
    assert.ok((full.edit.fit ?? 1) >= 0.94);
  }
});
test('gaps: a paragraph too full for them says so, and its gaps can still be written in', async () => {
  const ed = await open(await column('She rang her and he held it by a red box as I sat.', 40)), b = (await ed.listWords(0)).blocks.find((x) => x.text.startsWith('She rang'));
  // Every short word is a gap: at their shortest they are still wider than the words.
  const gaps = []; for (const m of b.text.matchAll(/\S+/g)) gaps.push({ id: 'g' + gaps.length, from: m.index, to: m.index + m[0].length });
  const made = await ed.setGaps(0, b.id, gaps, 90, 0);
  assert.equal(made.edit.long, true, 'it is said'); assert.ok(made.edit.runs.filter((r) => r.gw).every((r) => r.gw >= MM15 - 0.01)); assert.equal((await ed.listWords(0, [made.edit])).blocks.find((x) => x.id === b.id).long, made.edit.long);
});
test('too long: it says what it touches, and Make the text fit ends that', async () => {
  const ed = await open(await fixture('worksheet')), b = (await ed.listBlocks(0)).blocks.find((x) => x.text.startsWith('Maria'));
  const ch = { runs: [...b.runs, { t: ' She also likes to visit her grandmother at the weekend, when the two of them bake bread and talk for hours about the old days.', s: b.runs[0].s }] };
  const r = await ed.makeEdit(0, b.id, ch, 0);
  assert.equal(r.clash, 'text');
  const f = await ed.makeFit(0, b.id, ch, 0);
  assert.equal(f.clash, null); assert.ok(f.edit.fit < 1 && f.edit.fit >= 0.6);
});
test('letters no font has are named, and nothing is changed', async () => {
  const ed = await open(await fixture('worksheet')), b = (await ed.listBlocks(0)).blocks[0];
  const r = await ed.makeEdit(0, b.id, { runs: [{ ...b.runs[0], t: 'Daily 日本' }] }, 0);
  assert.equal(r.edit, null); assert.deepEqual(r.noLetters, ['日', '本']);
});
test('bold, colour, size and alignment', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes), b = (await ed.listBlocks(0)).blocks.find((x) => x.text.startsWith('Name:') === false && x.text.startsWith('Read the'));
  const { edit } = await ed.makeEdit(0, b.id, { runs: [{ ...b.runs[0], b: false, c: '#aa2200', z: 14 }], align: 'right' }, 0);
  const again = (await ed.listBlocks(0, [edit])).blocks.find((x) => x.id === b.id);
  assert.ok(again.view.x + again.view.w > 0.8, 'it moved to the right edge');
  const out = await open(await saveWith(bytes, [edit])), n = (await out.listBlocks(0)).blocks.find((x) => x.text === b.text), st = Object.values(n.styles)[0];
  assert.deepEqual([st.color, st.size, st.bold], ['#aa2200', 14, false]);
});
test('a picture is replaced by another, in the same place, and the old one leaves the file', async () => {
  const bytes = await fixture('press'), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGM4YaMBRAwQCgAjXgSxbgN+HAAAAABJRU5ErkJggg==', 'base64');
  const ed = await engine.PdfEditor.open(lib, bytes, { ...assets, picture: async () => ({ type: 'image/png', bytes: new Uint8Array(png) }) }), [p] = (await ed.listBlocks(0)).pictures;
  await ed.apply([{ k: 'picture', id: p.id, page: 0, base: 0, n: p.n, src: 'img-1' }]);
  const saved = await ed.save(), again = (await (await open(saved)).listBlocks(0)).pictures;
  assert.equal(again.length, 1);
  // Fitted into the old one's place, in the middle, keeping its own shape (this one is square).
  const [l, b, r, t] = again[0].m, mid = (a, z) => (a + z) / 2;
  assert.ok(l >= p.m[0] - 0.6 && b >= p.m[1] - 0.6 && r <= p.m[2] + 0.6 && t <= p.m[3] + 0.6);
  assert.ok(Math.abs(mid(l, r) - mid(p.m[0], p.m[2])) < 0.6 && Math.abs(mid(b, t) - mid(p.m[1], p.m[3])) < 0.6 && Math.abs(r - l - (t - b)) < 0.6);
  assert.ok(saved.length < bytes.length, 'the old picture is not kept in the file');
});
test('pictures: moved, made smaller, deleted', async () => {
  const bytes = await fixture('press'), ed = await open(bytes), [p] = (await ed.listBlocks(0)).pictures;
  const base = { k: 'picture', id: p.id, page: 0, base: 0, n: p.n };
  const moved = (await (await open(await saveWith(bytes, [{ ...base, m: [60, 100, 175, 176.5] }]))).listBlocks(0)).pictures[0];
  assert.deepEqual(moved.m.map(Math.round), [60, 100, 175, 177]);
  const gone = await saveWith(bytes, [{ ...base, del: true }]);
  assert.equal((await (await open(gone)).listBlocks(0)).pictures.length, 0);
  const images = async (b) => [...(await lib.PDFDocument.load(b)).context.enumerateIndirectObjects()].filter(([, o]) => o instanceof lib.PDFRawStream && o.dict.get(lib.PDFName.of('Subtype')) === lib.PDFName.of('Image')).length;
  assert.ok((await images(bytes)) > 0); assert.equal(await images(gone), 0, 'and its data leaves the file');
});
void assets; void engine;
test('the clearer font: every paragraph that can be edited, gaps kept, and nothing on top of its neighbours', async () => {
  const bytes = await fixture('worksheet'), ed = await open(bytes), words = await ed.listWords(0), b = words.blocks.find((x) => /quick breakfast/.test(x.text)), w = b.words.find((x) => x.t === 'quick');
  const gap = (await ed.setGaps(0, b.id, [{ id: 'g', from: w.from, to: w.to }], 60, 0)).edit, { edits, left } = await ed.clearer(0, [gap]);
  assert.ok(edits.length >= 8, `${edits.length} changed, ${left} left`);
  const after = await ed.listBlocks(0, edits), before = await ed.listBlocks(0, [gap]);
  assert.deepEqual(after.blocks.map((x) => x.text.replace(/\n/g, ' ')), before.blocks.map((x) => x.text.replace(/\n/g, ' ')), 'the same words');
  assert.ok(after.blocks.every((x) => x.lines <= before.blocks.find((y) => y.id === x.id).lines + 1)); assert.ok(after.blocks.every((x) => !x.clash || x.clash === before.blocks.find((y) => y.id === x.id).clash));
  assert.equal(edits.find((e) => e.id === b.id).gaps.length, 1);
  const out = await saveWith(bytes, edits), text = await textOf(out); assert.match(text, /walks to the station/); assert.doesNotMatch(text, /quick/);
  const doc = await lib.PDFDocument.load(out); assert.ok(doc.context.enumerateIndirectObjects().some(([, o]) => /Atkinson/.test(String(o))), 'drawn in Atkinson');
});
test('a copy of some pages holds nothing of the others, also when a link leads to one', async () => {
  const d = await lib.PDFDocument.create(), f = await d.embedFont('Helvetica'), one = d.addPage([400, 400]), two = d.addPage([400, 400]);
  one.drawText('For learners', { x: 40, y: 300, size: 14, font: f }); two.drawText('SECRETKEY', { x: 40, y: 300, size: 14, font: f });
  const link = (more) => d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], ...more }));
  one.node.set(lib.PDFName.of('Annots'), d.context.obj([link({ Dest: [two.ref, lib.PDFName.of('Fit')] }), link({ A: { S: 'GoTo', D: [two.ref, lib.PDFName.of('Fit')] } }), link({ P: two.ref, A: { S: 'URI', URI: lib.PDFString.of('https://example.com/web') } })]));
  const copy = await engine.finish(lib, await d.save(), [0], [], assets), doc = await lib.PDFDocument.load(copy), all = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) { all.push(o.toString()); if (o instanceof lib.PDFRawStream) all.push(Buffer.from(lib.decodePDFRawStream(o).decode()).toString('latin1')); }
  const text = all.join('\n'), hex = Buffer.from('SECRETKEY').toString('hex');
  assert.ok(!text.includes('SECRETKEY') && !text.toLowerCase().includes(hex), 'the other page isn’t in it');
  assert.ok(text.includes('example.com/web'), 'a link to the web stays');
});

const Sm = await bundle('src/pdf/edit/smaller.ts');
test('smaller file: each way of saving a picture’s points is read back exactly', () => {
  const w = 5, h = 5, comps = 3, row = w * comps, px = Uint8Array.from({ length: row * h }, (_, i) => (i * 37 + (i >> 3) * 11) & 255), out = [];
  for (let y = 0; y < h; y++) { out.push(y); for (let x = 0; x < row; x++) { const i = y * row + x, l = x >= comps ? px[i - comps] : 0, u = y ? px[i - row] : 0, c = x >= comps && y ? px[i - row - comps] : 0, p = l + u - c, d = [l, u, c].map((v) => Math.abs(p - v)), pa = d[0] <= d[1] && d[0] <= d[2] ? l : d[1] <= d[2] ? u : c; out.push((px[i] - [0, l, u, (l + u) >> 1, pa][y]) & 255); } }
  assert.deepEqual(Sm.unfilter(Uint8Array.from(out), w, h, comps), px);
  assert.equal(Sm.unfilter(Uint8Array.from(out.slice(0, 20)), w, h, comps), null, 'a broken one is left alone');
});
test('smaller file: only photos are made again, at the size their largest place needs, and the words stay', async () => {
  const doc = await lib.PDFDocument.load(await fixture('worksheet')), ctx = doc.context, N = (k) => lib.PDFName.of(k);
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const w = 1200, h = 800, noise = Uint8Array.from({ length: w * h * 3 }, () => rnd() * 255), flat = Uint8Array.from({ length: w * h * 3 }, (_, i) => (((i / 3) | 0) % 7 < 3 && rnd() > 0.5 ? 200 : 30));
  const pic = (data, o = {}) => ctx.register(ctx.flateStream(data, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', ...o }));
  const photo = pic(noise), drawing = pic(flat), turned = pic(noise, { Decode: [1, 0, 1, 0, 1, 0] }), pages = doc.getPages();
  const put = (pg, name, ref, x, y, bw, bh) => { pg.node.setXObject(N(name), ref); pg.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(bw, 0, 0, bh, x, y), lib.drawObject(name), lib.popGraphicsState()); };
  put(pages[0], 'P1', photo, 400, 40, 90, 60); put(pages[0], 'P3', drawing, 40, 40, 90, 60); put(pages[0], 'P4', turned, 200, 40, 90, 60);
  const extra = doc.addPage([595, 842]); put(extra, 'P1', photo, 40, 400, 180, 120);
  const before = await doc.save(), asked = [];
  const r = await Sm.smaller(lib, before, 'print', async (from, tw, th) => { asked.push([from.w, tw, th]); return new Uint8Array(5000).fill(1); }, (b) => open(b));
  assert.deepEqual(asked, [[1200, 500, 333]], '180 pt wide at 200 dpi'); assert.equal(r.done, 1); assert.equal(r.left, 2); assert.equal(r.from, before.length); assert.equal(r.to, r.bytes.length); assert.ok(r.to < r.from - 2e6);
  assert.equal(await textOf(r.bytes), await textOf(before), 'the same words');
  // Nothing to gain: the same file back.
  const plain = await fixture('worksheet'), same = await Sm.smaller(lib, plain, 'screen', async () => assert.fail('no pictures here'), (b) => open(b));
  assert.equal(same.to, plain.length); assert.equal(same.bytes, plain);
});
