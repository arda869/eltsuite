// The PDF screen's own thinking, without a browser: where pages go, and what stands on them; the
// exercises on a page; word boxes. node --test test/pdf-screen.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './pdf-edit-lib.mjs';
const P = await bundle('src/pdf/pagePlan.ts'), X = await bundle('src/pdf/screen/exercises.ts'), H = await bundle('src/pdf/screen/header.ts'), Ab = await bundle('src/pdf/screen/abPlan.ts'), Im = await bundle('src/pdf/screen/impose.ts'), L = await bundle('src/pdf/screen/largerPlan.ts');
const E = await bundle('src/pdf/screen/explain.ts');
const order = (n, op) => P.plan(n, op).map((s) => ('old' in s ? s.old + 1 + (s.copy ? 'c' : '') : 'blank' in s ? '-' : `f${s.from + 1}`)).join(' ');

test('pages: delete, move, copy, blank and pages from another file', () => {
  assert.equal(order(5, { kind: 'delete', pages: [1, 3] }), '1 3 5');
  assert.equal(order(5, { kind: 'move', pages: [0, 1], to: 4 }), '3 4 1 2 5');
  assert.equal(order(5, { kind: 'move', pages: [3], to: 0 }), '4 1 2 3 5');
  assert.equal(order(5, { kind: 'move', pages: [1, 3], to: 2 }), '1 2 4 3 5');
  assert.equal(order(3, { kind: 'copy', pages: [0, 1] }), '1 2 1c 2c 3');
  assert.equal(order(2, { kind: 'blank', after: 0 }), '1 - 2');
  assert.equal(order(2, { kind: 'insert', after: 1, pages: [2, 0] }), '1 2 f3 f1');
});
test('header and footer: a part the page already has words for is left off, on that page only', () => {
  const pages = [{ w: 595, h: 842 }, { w: 595, h: 842 }], h = { name: true, cls: 'B1 Evening', unit: 'Unit 6', number: true }, words = (l) => l.filter((s) => 't' in s).map((s) => `${s.page} ${s.t}`);
  const edges = { 0: [{ x: 42, y: 815, w: 120, h: 9 }], 1: [] };
  assert.deepEqual(words(H.headerStamps(h, pages)), ['0 Name', '0 B1 Evening', '0 Unit 6', '0 1', '1 Name', '1 B1 Evening', '1 Unit 6', '1 2']);
  assert.deepEqual(words(H.headerStamps(h, pages, undefined, edges)), ['0 Name', '0 B1 Evening', '0 1', '1 Name', '1 B1 Evening', '1 Unit 6', '1 2']);
  assert.deepEqual(H.noRoom(h, pages, edges), { unit: [0] });
  assert.equal(words(H.headerStamps({ ...h, over: true }, pages, undefined, edges)).length, 8, 'the teacher can put it there all the same');
  assert.deepEqual(words(H.headerStamps(h, pages, [1], edges)), ['0 Name', '0 B1 Evening', '0 Unit 6', '0 1'], 'the words belong to the page, wherever it is in the copy');
  const [a, b] = H.topLine('Teacher’s copy', pages, { 0: [{ x: 42, y: 20, w: 150, h: 10 }] }, []);
  assert.ok(a.x > 192 && b.x === 42, 'the teacher’s line finds a place of its own');
});
test('Learner A and B: each gets their own pages and never the other’s part, also after pages move', () => {
  const titles = { 0: 'Holiday plans', 1: 'Learner A', 2: 'Student B: your card', 3: 'Learner A and Learner B' }, all = [0, 1, 2, 3], ab = { parts: [{ id: 'x', page: 0, who: 'a', x: 0.1, y: 0.2, w: 0.3, h: 0.1 }, { id: 'y', page: 0, who: 'b', x: 0.5, y: 0.2, w: 0.3, h: 0.1 }] };
  const a = Ab.shareOf('a', ab, titles, all), b = Ab.shareOf('b', ab, titles, all);
  assert.deepEqual([a.keep, a.hide[0].map((p) => p.id)], [[0, 1, 3], ['y']]); assert.deepEqual([b.keep, b.hide[0].map((p) => p.id)], [[0, 2, 3], ['x']]);
  assert.deepEqual(Ab.shareOf('a', { parts: [], pages: { 1: 'b', 2: 'both' } }, titles, all).keep, [0, 2, 3], 'what the teacher chose goes before the title');
  const step = P.stepOf(4, { kind: 'move', pages: [0], to: 4 }, 1), moved = Ab.moveAb({ ...ab, pages: { 1: 'b' } }, step, []);
  assert.deepEqual([moved.parts.map((p) => p.page), moved.pages], [[3, 3], { 0: 'b' }]);
  const turned = Ab.moveAb(ab, P.stepOf(4, { kind: 'rotate', pages: [0], dir: 1 }, 1), []).parts[0];
  assert.deepEqual([turned.x, turned.y, turned.w, turned.h].map((v) => +v.toFixed(3)), [0.7, 0.1, 0.1, 0.3]);
  assert.equal(Ab.moveAb(ab, P.stepOf(4, { kind: 'delete', pages: [0] }, 1), []).parts.length, 0);
  assert.equal(new Set(Ab.moveAb(ab, P.stepOf(4, { kind: 'copy', pages: [0] }, 1), [{ from: 0, to: 1 }]).parts.map((p) => p.id)).size, 4, 'a copied page has marks of its own');
});
test('print savers: every page once, a booklet in the order it is folded, and how many sheets', () => {
  const one = (l) => l.map((s) => s.map((n) => (n === null ? '-' : n + 1)).join(' ')).join(' | ');
  assert.equal(one(Im.sidesOf(5, 'two')), '1 2 | 3 4 | 5 -');
  assert.equal(one(Im.sidesOf(8, 'booklet')), '8 1 | 2 7 | 6 3 | 4 5');
  assert.equal(one(Im.sidesOf(5, 'booklet')), '- 1 | 2 - | - 3 | 4 5');
  for (const n of [1, 2, 3, 4, 7, 12, 33]) for (const how of ['one', 'two', 'booklet']) assert.deepEqual(Im.sidesOf(n, how).flat().filter((x) => x !== null).sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
  assert.deepEqual([Im.sheetsOf(3, 'two', false), Im.sheetsOf(3, 'two', true), Im.sheetsOf(4, 'booklet', false)], [3, 2, 2]);
});
// A page drawn as boxes: [x, y, w, h] in points.
const maskOf = (boxes, w = 595, h = 842) => { const on = new Uint8Array(w * h); for (const [x, y, bw, bh] of boxes) for (let j = y; j < y + bh; j++) on.fill(1, j * w + x, j * w + x + bw); return { w, h, on }; };
const column = (x, w, y, n) => Array.from({ length: n }, (_, i) => [x, y + i * 16 + Math.floor(i / 6) * 14, w, 10]);
const shown = (boxes, sheets) => boxes.every(([x, y, w, h]) => sheets.sets.some((s) => s.from.x <= x && s.from.y <= y && s.from.x + s.from.w >= x + w && s.from.y + s.from.h >= y + h));
test('larger print: columns are read in order, every piece is on a page, and nothing is cut or on top of another', () => {
  const boxes = [[43, 50, 508, 30], ...column(43, 230, 110, 30), ...column(310, 240, 113, 28)], parts = L.partsOf(maskOf(boxes));
  assert.deepEqual(parts.map((p) => [p.x, p.w, p.rows.length]), [[43, 508, 1], [43, 230, 30], [310, 240, 28]]);
  for (const k of [1.25, 1.5, 2]) {
    const plan = L.largerPlan([parts], k), s = plan.pages[0];
    assert.ok(shown(boxes, s), `${k}: every line is there whole`); assert.ok(s.least >= Math.min(k, 1.5), `${k}: larger by ${s.least}`);
    const put = s.sets.map((q) => ({ page: q.page, x0: q.x, y0: q.y, x1: q.x + q.from.w * q.k, y1: q.y + q.from.h * q.k }));
    for (const a of put) { assert.ok(a.x0 >= 27 && a.x1 <= plan.W - 27 && a.y0 >= 27 && a.y1 <= plan.H - 27, `${k}: on the page ${JSON.stringify(a)}`); for (const b of put) if (a !== b && a.page === b.page) assert.ok(a.x1 <= b.x0 + 0.1 || b.x1 <= a.x0 + 0.1 || a.y1 <= b.y0 + 0.1 || b.y1 <= a.y0 + 0.1, `${k}: apart`); }
    // The first column is finished before the second starts.
    const lefts = s.sets.map((q) => q.from.x); assert.ok(lefts.lastIndexOf(43) < lefts.indexOf(310));
  }
});
test('larger print: a heading goes with what is under it', () => {
  // A paragraph, a heading alone with wide white on both sides, and lines to write on.
  const boxes = [...column(43, 508, 60, 11), [43, 270, 300, 12], ...Array.from({ length: 9 }, (_, i) => [43, 318 + i * 22, 508, 1])], s = L.largerPlan([L.partsOf(maskOf(boxes))], 1.5).pages[0];
  const at = (y) => s.sets.find((q) => q.from.y <= y && q.from.y + q.from.h > y).page;
  assert.equal(at(272), at(318), 'the heading and its first line'); assert.ok(shown(boxes, s));
});
test('explain words: they go in the white at the foot, above the page’s own number, or there is no room', () => {
  const s = { w: 595, h: 842 }, list = [['volunteer', 'a person who works for no money'], ['tool', 'a thing you use to do a job, for example a hammer or a brush'], ['wire', 'a thin piece of metal']].map(([word, meaning], i) => ({ id: String(i), page: 0, word, meaning, x: 0.1, y: 0.1 * i }));
  const m = maskOf([...column(60, 475, 60, 30), [290, 800, 12, 8]]), room = E.footRoom(m, s), p = E.placeAt(list, room, s), last = 590;
  assert.ok(room.y > last && room.y + room.h <= 800, JSON.stringify(room));
  const st = E.wordStamps({ list, end: null, foot: { 0: p } }, [s]), text = st.filter((x) => x.t).map((x) => x.t).join(' ');
  for (const w of list) for (const t of `${w.word} ${w.meaning}`.split(' ')) assert.ok(text.includes(t), t);
  for (const x of st) assert.ok(x.y > last && x.y < 800 && x.x >= 40 && x.x < 555, JSON.stringify(x));
  assert.equal(E.placeAt(list, E.footRoom(maskOf(column(60, 475, 40, 43)), s), s), null, 'a full page');
  assert.equal(E.footRoom(maskOf([[20, 20, 555, 2], [20, 820, 555, 2], [20, 20, 2, 800], [573, 20, 2, 800]]), s), null, 'a page in a frame');
});
test('explain words: they follow their page, and a page of their own fills its rows', () => {
  const list = [0, 1, 1].map((page, i) => ({ id: 'w' + i, page, word: 'w' + i, meaning: 'm' + i })), foot = { 0: { x: 1 }, 1: { x: 2 } }, w = { list, end: null, foot };
  const go = (op, words = w, n = 3) => E.moveWords(words, P.stepOf(n, op, 1), P.plan(n, op).flatMap((s, to) => (s.copy ? [{ from: s.old, to }] : [])));
  let r = go({ kind: 'delete', pages: [0] }); assert.deepEqual(r.list.map((x) => x.page), [0, 0]); assert.deepEqual(r.foot, { 0: { x: 2 } });
  r = go({ kind: 'copy', pages: [1] }); assert.equal(r.list.length, 5); assert.equal(new Set(r.list.map((x) => x.id)).size, 5); assert.deepEqual(r.foot[2], { x: 2 });
  r = go({ kind: 'rotate', pages: [1], dir: 1 }); assert.deepEqual(E.notPlaced(r), [1], 'a turned page asks for its place again');
  assert.equal(go({ kind: 'delete', pages: [2] }, { list, end: 2, foot: {} }), undefined, 'they go with their page');
  assert.equal(go({ kind: 'move', pages: [2], to: 0 }, { list, end: 2, foot: {} }).end, 0);
  const s = { w: 595, h: 842 }, many = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), page: 0, word: 'word ' + i, meaning: 'a meaning of some length '.repeat(3) }));
  assert.ok(E.fitsOnPage(many(20), s)); assert.ok(!E.fitsOnPage(many(80), s));
  const st = E.wordStamps({ list: many(20), end: 1, foot: {} }, [s, s]); assert.ok(st.every((x) => x.page === 1 && x.y < 810)); assert.equal(st.filter((x) => /^word \d+$/.test(x.t ?? '')).length, 20);
  assert.equal(E.wordStamps({ list: many(2), end: 1, foot: {} }, [s, s], [1])[0].page, 0, 'its place in a copy');
});
test('larger print: a page that is one big box says it can’t be larger, and a page number at the foot is left out', () => {
  assert.ok(L.largerPlan([L.partsOf(maskOf([[30, 30, 535, 780]]))], 1.5).pages[0].least < L.WELL);
  const m = maskOf([...column(43, 508, 50, 20), [500, 800, 20, 8]]), p = L.partsOf(L.withoutFoot(m));
  assert.equal(p[0].rows.length, 20); assert.equal(L.partsOf(m)[0].rows.length, 21);
  const note = maskOf([...column(43, 508, 50, 40), [43, 760, 300, 30]]); assert.equal(L.withoutFoot(note), note, 'a footnote stays');
});
test('a comment finds its page through later changes, on its spot when the page turns, and says when the page went', () => {
  const trail = { 2: P.stepOf(4, { kind: 'move', pages: [0], to: 4 }, 1), 3: P.stepOf(4, { kind: 'rotate', pages: [3], dir: 1 }, 2), 4: P.stepOf(4, { kind: 'delete', pages: [0] }, 3) };
  const at = P.follow(trail, 1, 4, { page: 0, x: 0.2, y: 0.1 });
  assert.equal(at.page, 2); assert.ok(Math.abs(at.x - 0.9) < 1e-9 && Math.abs(at.y - 0.2) < 1e-9);
  assert.equal(P.follow(trail, 1, 4, { page: 1, x: 0, y: 0 }), null, 'its page was deleted');
  const back = P.follow(trail, 4, 1, at);
  assert.equal(back.page, 0); assert.ok(Math.abs(back.x - 0.2) < 1e-9 && Math.abs(back.y - 0.1) < 1e-9, 'and back again');
});
test('what is on a page turns with it, and comes back when it is turned the other way', () => {
  for (const [name, a] of [['pdfMark', { x: 0.1, y: 0.2, w: 0.3, h: 0.05 }], ['pdfShape', { x1: 0.1, y1: 0.2, x2: 0.6, y2: 0.3 }], ['pdfInk', { pts: [[0.1, 0.2], [0.4, 0.8]] }]]) {
    const there = P.turnNote(name, a, 1), again = P.turnNote(name, there, -1);
    const flat = (o) => Object.values(o).flat(3);
    flat(again).forEach((v, i) => assert.ok(Math.abs(v - flat(a)[i]) < 1e-6, `${name} comes back`));
  }
});
test('units keep their pages when pages move or go', () => {
  const { map } = P.stepOf(6, { kind: 'delete', pages: [0, 3] }, 1);
  assert.deepEqual(P.moveUnits([{ name: 'Unit 1', from: 1, to: 1 }, { name: 'Unit 2', from: 2, to: 4 }, { name: 'Unit 3', from: 5, to: 6 }], map), [{ name: 'Unit 2', from: 1, to: 2 }, { name: 'Unit 3', from: 3, to: 4 }]);
});
const block = (id, text, x, y, o = {}) => ({ id, text, marker: '', bold: false, size: 11, words: [], gaps: [], view: { x, y, w: 0.4, h: 0.03, turn: 0 }, ...o });
test('exercises: each heading takes what is under it in its own column, and its gaps in reading order', () => {
  const g = (id, from) => ({ id, from, to: from + 4, answer: id, view: { x: 0, y: 0, w: 0.1, h: 0.01, turn: 0 } });
  const page = { page: 0, blocks: [
    block('t', 'The repair café', 0.05, 0.03, { size: 22, bold: true }),
    block('h1', 'Read the story.', 0.05, 0.1, { marker: '1', bold: true }), block('p1', 'Rosa found the radio.', 0.05, 0.15), block('h3', 'Complete the sentences.', 0.55, 0.1, { marker: '3', bold: true }),
    block('s1', 'Last Saturday I brought my lamp.', 0.55, 0.15, { marker: '1.', gaps: [g('two', 20), g('one', 4)] }), block('h2', 'Answer the questions.', 0.05, 0.3, { marker: '2', bold: true }), block('q', 'How old was the radio?', 0.05, 0.35, { marker: '1.' }),
    block('f', 'Unit 6', 0.05, 0.96, { size: 7 })] };
  const e = X.exercisesOf(page), by = Object.fromEntries(e.map((x) => [x.name, x]));
  assert.deepEqual(Object.keys(by).sort(), ['Exercise 1', 'Exercise 2', 'Exercise 3']);
  assert.deepEqual(by['Exercise 1'].blocks.map((b) => b.id), ['h1', 'p1']);
  assert.deepEqual(by['Exercise 2'].blocks.map((b) => b.id), ['h2', 'q'], 'the foot of the page is nobody’s');
  assert.deepEqual(by['Exercise 3'].gaps.map((x) => x.answer), ['one', 'two']);
  for (const x of e) for (const b of page.blocks) if (!x.blocks.includes(b) && Math.abs(b.view.x - x.view.x) < 0.1) assert.ok(b.view.y >= x.view.y + x.view.h || b.view.y + b.view.h <= x.view.y + 0.012, `${x.name} doesn’t show part of “${b.text}”`);
  assert.equal(X.titleOf(page), 'The repair café');
});
test('a page with no exercises is one, under the page’s number', () => {
  const [one, ...more] = X.exercisesOf({ page: 2, blocks: [block('a', 'Just a text', 0.1, 0.1)] });
  assert.equal(one.name, 'Page 3'); assert.equal(more.length, 0);
});
test('word box: each word once, never in the order of the gaps, the same for everyone', () => {
  const G = (...w) => w.map((answer) => ({ answer }));
  for (const w of [['brought', 'gave', 'fixed', 'broke', 'rang', 'held'], ['a', 'b', 'c'], ['went', 'saw', 'had', 'came'], ['zoo', 'yes', 'x-ray']]) {
    const box = X.boxWords(G(...w), 'mixed');
    assert.deepEqual([...box].sort(), [...w].sort()); assert.notDeepEqual(box, w); assert.deepEqual(X.boxWords(G(...w), 'mixed'), box);
  }
  assert.deepEqual(X.boxWords(G('went', 'saw', 'went', 'Had'), 'az'), ['Had', 'saw', 'went']);
});
test('a teacher’s page is known by its title', () => {
  for (const t of ['Teacher’s notes', 'Answer key', "Teachers' guide"]) assert.ok(X.isTeachersPage(t), t);
  for (const t of ['What did you keep?', 'Our teacher', 'A monkey']) assert.ok(!X.isTeachersPage(t), t);
});

// A made-up photo: a page of lines and a grey picture, turned, on a dark desk, with a shadow at its spine.
const S = await bundle('src/pdf/screen/cleanScanCore.ts');
function photo(lean, { desk = true, W = 840, H = 1188 } = {}) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255), a = (lean * Math.PI) / 180, m = desk ? 36 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = W / 2 + (x - W / 2) * Math.cos(a) + (y - H / 2) * Math.sin(a), v = H / 2 - (x - W / 2) * Math.sin(a) + (y - H / 2) * Math.cos(a), k = (y * W + x) * 4;
    let c = 255, on = !desk || (u > m && u < W - m && v > m && v < H - m);
    if (on && u > 120 && u < W - 120 && v > 130 && v < H - 120) { const row = Math.floor(v / 30); if (v > 300 && v < 460) c = u < 480 ? 150 : 255; else if (v % 30 < 9 && (u * 7 + row * 131) % 60 < 44 && u < W - 120 - ((row * 53) % 160)) c = 30; }
    const light = 0.62 + 0.2 * (u / W) - 0.28 * Math.exp(-u / 90);
    const px = on ? c * light : 62;
    data[k] = px; data[k + 1] = px * (on ? 0.99 : 0.9); data[k + 2] = px * (on ? 0.95 : 0.8);
  }
  return { data, width: W, height: H };
}
const grey = (p, x, y) => { const k = (Math.round(y * p.height) * p.width + Math.round(x * p.width)) * 4; return p.data[k]; };
const share = (p, test) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) n += test(p.data[i], p.data[i + 2]) ? 1 : 0; return n / (p.data.length / 4); };
test('clean up a scan: the lean is measured, the desk goes, and the paper is white', () => {
  for (const lean of [2, -3.2, 0, 6]) {
    const p = photo(lean), f = S.look(p);
    assert.ok(Math.abs(f.lean - lean) <= 0.4, `leans ${lean}, found ${f.lean}`);
    assert.equal(f.edges, 4, 'the four edges of the page'); assert.ok(f.grey);
    const out = S.cleaned(p, f, { straighten: true, light: true, cut: true });
    assert.ok(Math.abs(out.height / out.width - Math.SQRT2) < 0.01, `an A4 page stays A4: ${out.width} × ${out.height}, ${JSON.stringify(f)}`);
    for (const [x, y] of [[0.03, 0.05], [0.97, 0.05], [0.03, 0.95], [0.97, 0.95], [0.5, 0.05], [0.04, 0.5]]) assert.ok(grey(out, x, y) >= 250, `white at ${x}, ${y} (lean ${lean}): ${grey(out, x, y)}`);
    assert.ok(share(out, (r, b) => r > 249 && b > 244) > 0.7, 'white paper, no yellow');
    assert.ok(share(out, (r) => r < 60) > 0.04, 'the ink is dark');
    const pic = grey(out, 0.35, 0.32); assert.ok(pic > 60 && pic < 215, `a grey picture stays grey: ${pic}`);
    assert.ok(Math.abs(S.look(out).lean) <= 0.3, 'nothing leans now');
  }
});
test('clean up a scan: each part can be left out, and a page without a desk keeps all of itself', () => {
  const p = photo(2, { desk: false }), f = S.look(p);
  assert.equal(f.edges, 0); assert.ok(Math.abs(f.lean - 2) <= 0.4);
  const as = S.cleaned(p, f, { straighten: false, light: false, cut: false });
  assert.deepEqual([as.width, as.height, as.data.join() === p.data.join()], [p.width, p.height, true]);
  const lit = S.cleaned(p, f, { straighten: false, light: true, cut: false });
  assert.deepEqual([lit.width, lit.height], [p.width, p.height]); assert.ok(grey(lit, 0.05, 0.05) >= 250);
  const cut = S.cleaned(photo(2), S.look(photo(2)), { straighten: false, light: false, cut: true });
  assert.ok(share(cut, (r) => r > 55 && r < 65) < 0.01, 'no desk left');
});

test('a phone: a box is moved in on until its words are 16 px, and one as wide as the page only until it fills the screen', async () => {
  const { closeUp } = await bundle('src/pdf/given/closeUp.ts');
  const gap = closeUp(36, .17, 390, 1), page = closeUp(30, .84, 390, 1);
  assert.ok(Math.abs(36 * 390 * gap.zoom / 1280 - 16) < .01 && !gap.grow); assert.ok(.84 * 390 * page.zoom <= 366.01 && page.zoom >= 1 && page.grow);
  assert.equal(closeUp(36, .17, 390, 3).zoom, 3, 'larger already'); assert.equal(closeUp(60, .1, 390, 1).zoom, 1);
});
test('Show in class: a page whose words run sideways is shown whole, never a strip of it', () => {
  const sideways = (id, text, x, y, o = {}) => { const b = block(id, text, x, y, o); return { ...b, view: { ...b.view, turn: 90 } }; };
  const page = { page: 1, blocks: [sideways('h', 'Green Lane', 0.9, 0.05, { bold: true, marker: '1' }), sideways('a', 'Our summer courses', 0.5, 0.05), sideways('b', 'Please bring', 0.4, 0.05)] };
  const [one, ...more] = X.toShowOf(X.exercisesOf(page));
  assert.equal(more.length, 0); assert.deepEqual([one.view.x, one.view.y, one.view.w, one.view.h], [0, 0, 1, 1]); assert.equal(one.whole, true); assert.equal(one.name, 'Page 2');
  const upright = X.exercisesOf({ page: 2, blocks: [block('a', 'Just a text', 0.1, 0.1), sideways('s', 'Copyright', 0.97, 0.5)] });
  assert.deepEqual(X.toShowOf(upright), upright, 'a page that reads the right way is as it was');
});
const Hp = await bundle('src/pdf/hitPlaces.ts'), Mv = await bundle('src/pdf/edit/moveMarks.ts');
test('search: a word read from a scan with no place of its own has its line, and the others keep theirs', () => {
  const hit = (before, h, after) => ({ line: { before, hit: h, after } }), q = 'the';
  assert.deepEqual(Hp.placesOf([hit('Use ', 'the', ' past.')], 'use the past.', q), [{ at: 4, near: null }]);
  const text = '1 i (go) last week. 2 she (not like) the film.';
  const at = Hp.placesOf([hit('1 I (go) to', 'the', 'beach last week. 2 She'), hit('(not like) ', 'the', ' film.')], text, q);
  assert.equal(at[0].at, null); assert.equal(text.slice(at[0].near).startsWith('last week'), true); assert.equal(at[1].at, text.indexOf('the film'));
});
test('a highlight stays on its words when the words before them change', () => {
  const words = (l) => l.map(([t, x, y]) => ({ t, views: [{ x, y, w: 0.08, h: 0.02, turn: 0 }] })), mark = { x: 0.3, y: 0.2, w: 0.18, h: 0.02 };
  const before = words([['at', 0.1, 0.1], ['seven', 0.2, 0.1], ['She', 0.2, 0.2], ['never', 0.3, 0.2], ['drives', 0.4, 0.2]]);
  const after = words([['at', 0.1, 0.1], ['six', 0.2, 0.1], ['She', 0.3, 0.1], ['never', 0.1, 0.2], ['drives', 0.2, 0.2]]);
  const [row, ...more] = Mv.followWords(before, after, [mark]);
  assert.equal(more.length, 0); assert.ok(Math.abs(row.x - 0.1) < 0.01 && Math.abs(row.x + row.w - 0.28) < 0.01 && Math.abs(row.y - 0.2) < 0.01);
  assert.equal(Mv.followWords(before, after, [{ x: 0.3, y: 0.7, w: 0.2, h: 0.02 }]), null, 'a highlight somewhere else is left alone');
  assert.equal(Mv.followWords(before, before, [mark]), null, 'nothing moved');
  assert.deepEqual(Mv.followWords(before, words([['at', 0.1, 0.1], ['seven', 0.2, 0.1], ['She', 0.2, 0.2]]), [mark]), [], 'its words were deleted');
});
const Pl = await bundle('src/lib/pdfPlace.ts');
test('Follow me: the place is the page at the middle of the view, and a small move is no move', () => {
  const pages = [{ top: -900, bottom: 100 }, { top: 120, bottom: 1120 }];
  assert.deepEqual(Pl.placeIn(pages, 320), { page: 1, y: 0.2 }); assert.deepEqual(Pl.placeIn(pages, 110), { page: 1, y: 0 }, 'between two pages is the next one'); assert.equal(Pl.placeIn(pages, 1300), null);
  const at = { taskId: 't', n: 0, page: 1, y: 0.2 };
  assert.equal(Pl.samePlace(at, { ...at, y: 0.25 }), true); assert.equal(Pl.samePlace(at, { ...at, page: 0 }), false); assert.equal(Pl.samePlace(undefined, at), false);
});
const Of = await bundle('src/pdf/offerUndo.ts');
test('Undo in a notice: it goes when something newer was done, and when the change was undone another way', async () => {
  const Y = await import('yjs');
  for (const then of ['newer', 'undone']) {
    const doc = new Y.Doc(), m = doc.getMap('m'), um = new Y.UndoManager(m); let gone = 0;
    m.set('a', 1); Of.whileNewest(um, () => { gone++; });
    assert.equal(gone, 0);
    if (then === 'newer') { m.set('b', 2); assert.equal(gone, 1); um.undo(); assert.equal(m.get('a'), 1); } else um.undo();
    assert.equal(gone, 1, then); um.destroy();
  }
});
const Bx = await bundle('src/pdf/answerBox.ts');
test('a new answer box clicked just under one that is there stands clear of it', () => {
  const old = { page: 0, x: .6, y: .3, w: .2, h: .03 }, put = (y) => ({ page: 0, x: .6, y: y - .015, w: .2, h: .03 });
  assert.ok(Bx.clearOf(put(.335), .335, [old]).y >= .33); assert.ok(Bx.clearOf(put(.295), .295, [old]).y + .03 <= .3);
  assert.deepEqual(Bx.clearOf(put(.5), .5, [old]), put(.5)); assert.deepEqual(Bx.clearOf({ ...put(.335), page: 1 }, .335, [old]), { ...put(.335), page: 1 });
});
