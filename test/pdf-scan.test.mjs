// Changing the words of a scanned page: which words are written again, what covers the old ones, what
// can be found and copied afterwards, and which page is read next. node --test test/pdf-scan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle, engine, lib, assets, open, saveWith, textOf } from './pdf-edit-lib.mjs';
const S = await bundle('src/pdf/edit/scan.ts'), P = await bundle('src/pdf/readingPlan.ts'), M = await bundle('src/pdf/edit/moved.ts');

const page = { w: 600, h: 800 };
// Words set from x points on, 6 points a letter, 9 high, on lines 24 apart.
const row = (t, x, y) => { let u = x; return t.split(' ').map((w) => { const o = { t: w, x: u / 600, y: y / 800, w: (w.length * 6) / 600, h: 9 / 800 }; u += (w.length + 1) * 6; return o; }); };
const words = [...row('Last summer Maria went to Lisbon', 60, 100), ...row('They took the train from Madrid', 60, 124), ...row('1 Where did she go', 60, 148), { t: '_____', x: 0.4, y: 148 / 800, w: 0.2, h: 0.002 }, ...row('Column two', 420, 100)];
const lineAt = (k = 0) => S.roughLine(0, S.linesOf(words, page)[k], page);
const run = (t, o = {}) => [{ t, s: -1, ...o }];
const ed = new engine.PdfEditor(lib, await lib.PDFDocument.create(), assets);
const make = (l, t, at = {}, o) => ed.makeScan({ ...l, sx: 1 }, run(t, o), { mx: 0, my: 0, ...at }, 0);

test('words read in order become lines; a gap to write in and another column end one', () => {
  assert.deepEqual(S.linesOf(words, page).map((l) => l.map((w) => w.t).join(' ')), ['Last summer Maria went to Lisbon', 'They took the train from Madrid', '1 Where did she go', 'Column two']);
});
test('a number in a circle, read as something tall, isn’t part of the line beside it', () => {
  const tall = { t: '[4]', x: 0.05, y: 90 / 800, w: 0.04, h: 28 / 800 };
  assert.deepEqual(S.linesOf([tall, ...row('Match the words', 60, 100)], page).map((l) => l.map((w) => w.t).join(' ')), ['Match the words']);
});
test('a crooked line is found, with the way it leans', () => {
  const lean = row('one two three four five six', 60, 100).map((w) => ({ ...w, y: w.y + (w.x * 600 * Math.tan(Math.PI / 60)) / 800 }));
  assert.ok(Math.abs(S.roughLine(0, lean, page).a - 3) < 0.05);
  assert.equal(S.scanBlocks(0, lean, [], page)[0].locked, '');
  assert.equal(S.scanBlocks(0, row('a b c d e f', 60, 100).map((w) => ({ ...w, y: w.y + (w.x * 600 * 0.2) / 800 })), [], page)[0].locked, 'crooked');
});
test('only the words that changed are written again; those after them stay when the new ones fit', async () => {
  const l = lineAt(), { scan } = await make(l, 'Last summer Marta went to Lisbon');
  assert.equal(scan.runs[0].t.slice(scan.from, scan.to), 'Marta');
  assert.equal(scan.tail, 3);
  assert.ok(scan.cover[0] > l.words[1][1] + l.words[1][2] - 1 && scan.cover[1] <= l.words[3][1], 'nothing else is covered');
  const far = (await make(l, 'Last summer Maria and Elena went to Lisbon')).scan;
  assert.equal(far.runs[0].t.slice(far.from, far.to), 'Maria and Elena went to Lisbon'.replace('Maria ', ''));
  assert.equal(far.tail, null);
  assert.ok(far.cover[1] >= l.w);
});
test('nothing changed is no change; no words is a cover alone; a new look counts as a change', async () => {
  const l = lineAt();
  assert.equal((await make(l, 'Last summer Maria went to Lisbon')).scan, null);
  const gone = (await make(l, '')).scan;
  assert.deepEqual([gone.runs, gone.cover[0] < 0, gone.cover[1] > l.w], [[], true, true]);
  const bold = await ed.makeScan(l, [{ t: 'Last summer ', s: -1 }, { t: 'Maria', s: -1, b: true }, { t: ' went to Lisbon', s: -1 }], { mx: 0, my: 0 }, 0);
  assert.equal(bold.scan.from, 12);
  const moved = (await make(l, 'Last summer Maria went to Lisbon', { mx: 5 })).scan;
  assert.deepEqual([moved.from, moved.to], [0, 32]);
});
test('a letter none of our fonts has is said, not dropped', async () => {
  assert.deepEqual((await make(lineAt(), 'Last summer 漢 went')).noLetters, ['漢']);
  assert.ok((await make(lineAt(), 'Geçen yaz Ayşe İzmir’e gitti')).scan, 'Turkish letters are fine');
});
test('search, copying and reading aloud follow the change: old words go, new ones are in their place', async () => {
  const { scan } = await make(lineAt(), 'Last summer Marta went to Lisbon');
  assert.equal(S.wordsText(S.wordsNow(words, [scan], page)).slice(0, 33), 'Last summer Marta went to Lisbon ');
  assert.ok(!S.wordsLeft(words, [scan], page).some((w) => w.t === 'Maria'));
  assert.equal(S.wordsLeft(words, [scan], page).length, words.length - 1);
  const blocks = S.scanBlocks(0, words, [scan], page);
  assert.equal(blocks.length, 4);
  assert.equal(blocks.filter((b) => /Mari?a/.test(b.text)).length, 0, 'the old line isn’t offered again');
});
test('a line that runs over its neighbour, or off the page, says so', async () => {
  const over = (await make(lineAt(), 'Last summer Maria went to Lisbon with all of her sisters and brothers')).scan;
  assert.equal(S.scanClash(over, S.scanBlocks(0, words, [], page), page), 'text');
  const off = (await make(lineAt(1), 'They took the train from Madrid ' + 'and then another one '.repeat(5))).scan;
  assert.equal(S.scanClash(off, S.scanBlocks(0, words, [], page), page), 'page');
  assert.equal(S.scanClash((await make(lineAt(), 'Last summer Marta went to Lisbon')).scan, S.scanBlocks(0, words, [], page), page), null);
});
test('a turned page takes the change with it, and four turns bring it back', async () => {
  const { scan } = await make(lineAt(), 'Last summer Marta went to Lisbon'), once = M.movedEdits([scan], [2], 7, () => 1)[0];
  assert.deepEqual([once.page, once.base, once.line.a, once.id, once.line.id], [2, 7, 90, scan.id.replace(/^0/, '2'), scan.id.replace(/^0/, '2')]);
  let e = scan;
  for (let k = 0; k < 4; k++) e = M.movedEdits([e], [0], k, () => 1)[0];
  assert.ok(Math.abs(e.line.p[0] - scan.line.p[0]) < 1e-9 && e.line.a === 0);
});

// A saved file: a picture for a page, with the words a scanner hid under it.
async function scanned(rotate = 0, hidden = false) {
  const d = await lib.PDFDocument.create(), side = rotate % 180 !== 0, p = d.addPage(side ? [800, 600] : [600, 800]);
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAG7buVgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  p.drawImage(await d.embedPng(png), { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
  if (hidden) { p.pushOperators(lib.PDFOperator.of('Tr', [lib.PDFNumber.of(3)])); let u = 60; for (const w of 'Last summer Maria went'.split(' ')) { p.drawText(w, { x: u, y: 689, size: 10 }); u += (w.length + 1) * 6; } }
  p.setRotation(lib.degrees(rotate));
  return d.save();
}
test('the saved file has the new words as real text, and none of the hidden old ones', async () => {
  const { scan } = await make(lineAt(), 'Last summer Marta went to Lisbon');
  const plainScan = await saveWith(await scanned(), [scan]);
  assert.match(await textOf(plainScan), /Marta/);
  const had = await scanned(0, true);
  assert.match(await textOf(had), /Maria/);
  const now = await textOf(await saveWith(had, [scan]));
  assert.match(now, /Marta/); assert.doesNotMatch(now, /Maria/); assert.match(now, /Last.*summer/);
  const alone = await (await open(had)).pageAlone(0, [scan]);
  assert.match(await textOf(alone), /Marta/);
});
test('on a page kept turned in the file, the new words sit where the old ones were seen', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { scan } = await make(lineAt(), 'Last summer Marta went to Lisbon');
  for (const r of [0, 90, 180, 270]) {
    const pdf = await getDocument({ data: await saveWith(await scanned(r), [scan]), verbosity: 0 }).promise, pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 1 });
    const it = (await pg.getTextContent()).items.find((i) => i.str === 'Marta'), [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]), [ex, ey] = S.onPage(scan.line, page, scan.x, 0);
    assert.ok(Math.hypot(x - ex * 600, y - ey * 800) < 0.1, `${r}: ${x},${y}`);
    const [x2] = vp.convertToViewportPoint(it.transform[4] + it.transform[0], it.transform[5] + it.transform[1]);
    assert.ok(x2 > x, 'and read from left to right');
    await pdf.destroy();
  }
});

test('the page on the screen is read first, then those near it; a very long scan only near the teacher until asked', () => {
  const all = (n) => Array.from({ length: n }, (_, k) => k), order = (unread, cur) => { const out = []; let left = unread; while (out.length < 5) { const n = P.nextToRead(left, cur, [], false); if (n === null) break; out.push(n); left = left.filter((x) => x !== n); } return out; };
  assert.deepEqual(order(all(12), 5), [5, 6, 4, 7, 3]);
  assert.equal(P.nextToRead([3, 4], 3, [3], false), 4, 'a colleague has that page');
  assert.deepEqual(order(all(200), 50), [50, 51, 49, 52, 53]);
  assert.equal(P.nextToRead([0, 1, ...all(100).map((k) => k + 80)], 40, [], false), null);
  assert.equal(P.nextToRead([0, 1, ...all(100).map((k) => k + 80)], 40, [], true), 80);
});

test('search reads a scanned page with its changed lines, and nothing is lost when a line isn’t found', () => {
  const words = [...row('The cat sat', 60, 100), ...row('on the mat', 60, 130)], line = S.roughLine(0, S.linesOf(words, page)[0], page);
  const edit = { k: 'scan', page: 0, line, runs: [{ t: 'The dog sat', s: -1 }] };
  assert.equal(S.textNow('The cat\nsat\non the mat\n', [edit]).trim(), 'The dog sat on the mat');
  assert.equal(S.textNow('Other words', [edit]), 'Other words\nThe dog sat');
  assert.equal(S.textNow('The cat\nsat', []), 'The cat\nsat');
});

test('words read well turn with their page, and give the same lines to change; words read badly are read again', () => {
  const words = [...row('The cat sat', 60, 100), ...row('on the mat', 60, 130)], side = { w: page.h, h: page.w }, had = S.scanBlocks(0, words, [], page);
  const once = S.turnRead({ text: '', words, conf: 90 }, 1), back = S.turnRead(once, -1);
  assert.equal(once.turn, 1); assert.equal(back.turn, 0);
  assert.ok(once.words[0].x > 0.8 && once.words[0].h > once.words[0].w / 3);
  back.words.forEach((w, i) => { for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(w[k] - words[i][k]) < 0.0003); });
  const now = S.scanBlocks(0, once.words, [], side, once.turn);
  assert.deepEqual(now.map((b) => [b.text, b.view.turn]), had.map((b) => [b.text, 90]));
  assert.ok(Math.abs(now[0].width - had[0].width) < 0.3);
  assert.equal(S.turnRead({ text: '', words, conf: 35 }, 1), null);
});

test('a short line leans as the longer lines on its page do', () => {
  const lean = (list, by) => list.map((w) => ({ ...w, y: w.y + ((w.x + w.w / 2) * page.w * Math.tan((by * Math.PI) / 180)) / page.h }));
  const words = [...lean(row('Read the text then answer the questions', 60, 100), 9), ...lean(row('The end', 60, 200), 9)];
  const [long, short] = S.scanBlocks(0, words, [], page);
  assert.ok(Math.abs(long.scan.a - 9) < 0.4 && Math.abs(short.scan.a - 9) < 0.4, `${long.scan.a} ${short.scan.a}`);
  assert.deepEqual([long.locked, short.locked], ['crooked', 'crooked']);
});
test('a badly read page offers words to click, not specks', () => {
  const words = [...row('m', 60, 100), ...row('the train', 60, 200)];
  assert.deepEqual(S.scanBlocks(0, words, [], page, 0, 36).map((b) => b.text), ['the train']);
  assert.equal(S.scanBlocks(0, words, [], page, 0, 90).length, 2);
});
