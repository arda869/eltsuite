// Designer 5.02 first build (D01–D05): resized copies, print boxes and bleed, page choice for
// downloads, print and accessibility checks, and making in bulk. Pure logic, no browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/design/resize.ts'; export * from './src/design/exportPlan.ts'; export * from './src/design/checks.ts'; export * from './src/design/bulk.ts'; export * from './src/design/textFit.ts'; export * from './src/design/units.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.designer-print.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const D = await import(target.href);
await unlink(target);

// A stand-in for the browser's text layout: every letter is half the text size wide.
const measure = (e, width) => {
  const size = e.size ?? 22;
  const per = Math.max(1, Math.floor(width / (size * 0.5)));
  const lines = [];
  for (const para of String(e.upper ? (e.text ?? '').toUpperCase() : e.text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word;
      if (next.length > per && line) (lines.push(line), (line = word));
      else line = next;
    }
    lines.push(line);
  }
  return { lines, lh: size * (e.lh ?? 1.4) };
};
const ids = () => { let n = 0; return () => 'n' + ++n; };

// ------------------------------------------------------------------ D01 a resized copy

const square = { id: 'sq', order: 0, w: 1080, h: 1080, bg: '#ffffff', name: 'Picture prompt', guides: { x: [540], y: [100] } };
const chart = { kind: 'chart', chart: 'bars', title: 'Weather this week', categories: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Rain', values: [3, 7, 1], color: '#3667a6' }] };
const squareEls = [
  { id: 'photo', page: 'sq', t: 'image', z: 1, x: 0, y: 0, w: 1080, h: 1080, img: 'm1', iw: 2000, ih: 1500, crop: { x: 0.125, y: 0, w: 0.75, h: 1 }, alt: 'A beach in the sun', locked: true },
  { id: 'bubble', page: 'sq', t: 'shape', shape: 'speech', z: 2, x: 600, y: 80, w: 400, h: 220, fill: '#ffffff', text: 'What a lovely day for the beach! Shall we go swimming after lunch?', size: 30, valign: 'middle', group: 'g1' },
  { id: 'cap', page: 'sq', t: 'text', z: 3, x: 80, y: 960, w: 920, h: 60, text: 'Talk about the picture with a partner.', size: 24, group: 'g1' },
  { id: 'chart', page: 'sq', t: 'figure', z: 4, x: 80, y: 380, w: 500, h: 400, figure: chart },
  { id: 'lab', page: 'sq', t: 'label', z: 5, x: 620, y: 560, w: 200, h: 44, text: 'Tuesday', ax: 330, ay: 520, size: 20 },
  { id: 'map', page: 'sq', t: 'figure', z: 6, x: 700, y: 700, w: 300, h: 200, rot: 30, figure: { kind: 'map', backgroundImage: 'm2', symbols: [{ id: 's', icon: 'tree', x: 0.5, y: 0.5 }] } },
];

test('D01 · a square page becomes an A4 copy: arrow on its subject, chart values unchanged, new ids, source untouched', () => {
  const before = structuredClone([square, squareEls]);
  const copy = D.resizedCopy([square], squareEls, { w: 794, h: 1123, minText: 12, fill: false, newId: ids(), measure });
  assert.deepEqual([square, squareEls], before, 'the source design is never changed');
  const k = 794 / 1080, dy = (1123 - 1080 * k) / 2;
  const page = copy.pages[0];
  assert.equal(page.w, 794); assert.equal(page.h, 1123);
  assert.notEqual(page.id, 'sq');
  assert.deepEqual(page.guides, { x: [397], y: [Math.round((dy + 100 * k) * 100) / 100] });
  const by = (id) => copy.els[squareEls.findIndex((e) => e.id === id)];
  // New ids for everything, the group kept together under a new id.
  assert.equal(new Set(copy.els.map((e) => e.id)).size, squareEls.length);
  for (const e of copy.els) { assert.ok(!squareEls.some((s) => s.id === e.id)); assert.equal(e.page, page.id); }
  assert.equal(by('bubble').group, by('cap').group); assert.notEqual(by('bubble').group, 'g1');
  // The label still points at the same place on the chart.
  const rel = (e, c) => [((e.ax - c.x) / c.w).toFixed(3), ((e.ay - c.y) / c.h).toFixed(3)];
  assert.deepEqual(rel(by('lab'), by('chart')), rel(squareEls[4], squareEls[3]));
  // The chart's numbers and the map's symbols are exactly the same; the map's picture travels with it.
  assert.deepEqual(by('chart').figure, chart);
  assert.deepEqual(by('map').figure, squareEls[5].figure);
  assert.deepEqual(copy.media.sort(), ['m1', 'm2']);
  // Faces and diagrams keep their shape: one scale for width and height; the crop stays.
  for (const id of ['photo', 'chart', 'map']) assert.ok(Math.abs(by(id).w / by(id).h - squareEls.find((e) => e.id === id).w / squareEls.find((e) => e.id === id).h) < 0.01);
  assert.deepEqual(by('photo').crop, squareEls[0].crop);
  by('photo').crop.x = 0;
  assert.equal(squareEls[0].crop.x, 0.125, 'the copy has its own objects');
  assert.equal(by('photo').locked, true, 'a protected picture stays protected');
  assert.equal(by('map').rot, 30);
});

test('D01 · a cut-out picture keeps its original and its mask in a resized copy', () => {
  const page = { id: 'cp', order: 0, w: 1080, h: 1080, bg: '#ffffff' };
  const pic = { id: 'ball', page: 'cp', t: 'image', z: 1, x: 100, y: 100, w: 400, h: 300, img: 'cutpng', iw: 400, ih: 300, cut: { src: 'source', iw: 400, ih: 300, mask: 'maskpng' } };
  const copy = D.resizedCopy([page], [pic], { w: 794, h: 1123, minText: 12, fill: false, newId: ids(), measure });
  assert.deepEqual(copy.media.sort(), ['cutpng', 'maskpng', 'source'], 'the original picture and its mask travel with the copy, so it can be put back');
});

test('D01 · text never shrinks below the smallest size; every line that would be cut off is reported', () => {
  const copy = D.resizedCopy([square], squareEls, { w: 1280, h: 720, minText: 22, fill: false, newId: ids(), measure });
  const k = 720 / 1080;
  const bubble = copy.els[1];
  assert.equal(bubble.size, 22, '30 × 0.67 would be 20: kept at 22');
  const caption = copy.els[2];
  assert.equal(caption.size, 22);
  assert.equal(caption.h, Math.ceil(measure(caption, caption.w).lines.length * 22 * 1.4 + 2), 'the caption wraps again at its new width');
  assert.ok(copy.warnings.some((w) => w.id === bubble.id && w.rule === 'min-text'));
  const clip = copy.warnings.find((w) => w.id === bubble.id && w.rule === 'clip');
  assert.ok(clip, 'the bubble is too small for its words now');
  const area = { h: bubble.h * 0.8 - 2 * Math.max(8, Math.min(bubble.w, bubble.h) * 0.08) };
  const laid = measure(bubble, bubble.w - 2 * Math.max(8, Math.min(bubble.w, bubble.h) * 0.08) - bubble.w * 0.08);
  const fit = Math.floor((area.h + laid.lh * 0.5) / laid.lh);
  assert.ok(clip.lines.length >= laid.lines.length - fit && clip.lines.length < laid.lines.length);
  for (const l of clip.lines) assert.ok(laid.lines.includes(l));
  assert.ok(k < 1);
});

test('D01 · full-page pictures and bands fill the new page when asked, cropped and never stretched', () => {
  const band = { id: 'band', page: 'sq', t: 'shape', shape: 'rect', z: 7, x: 0, y: 0, w: 1080, h: 120, fill: '#ecebe7' };
  const copy = D.resizedCopy([square], [...squareEls, band], { w: 1280, h: 720, minText: 12, fill: true, newId: ids(), measure });
  const photo = copy.els[0];
  assert.deepEqual([photo.x, photo.y, photo.w, photo.h], [0, 0, 1280, 720]);
  const shown = (photo.crop.w * 2000) / (photo.crop.h * 1500);
  assert.ok(Math.abs(shown - 1280 / 720) < 0.01, 'the picture is cropped to the new shape');
  const b = copy.els.at(-1);
  assert.equal(b.x, 0); assert.equal(b.w, 1280);
  const fit = D.resizedCopy([square], [...squareEls, band], { w: 1280, h: 720, minText: 12, fill: false, newId: ids(), measure });
  assert.deepEqual(fit.els[0].crop, squareEls[0].crop);
  assert.ok(fit.els[0].x > 0, 'proportional fit leaves room at the sides');
});

test('D01 · an empty page, a rotated thing, refused ids and sizes', () => {
  const empty = D.resizedCopy([{ id: 'e', order: 0, w: 500, h: 500, bg: '#fff' }], [], { w: 794, h: 1123, minText: 12, fill: false, newId: ids(), measure });
  assert.equal(empty.pages.length, 1); assert.equal(empty.els.length, 0);
  // The reference case: anchors scale, crops and versions stay, groups are remapped.
  const page = { id: 'a', w: 500, h: 500, order: 1, bg: '#fff' };
  const els = [{ id: 'e', page: 'a', z: 1, x: 0, y: 50, w: 400, h: 400, group: 'g', t: 'image', crop: { x: 0.3, y: 0.2, w: 0.6, h: 0.6 } },
    { id: 'l', page: 'a', z: 2, x: 200, y: 20, w: 150, h: 40, group: 'g', t: 'label', ax: 100, ay: 200, size: 18, ver: 'B', text: 'sun' }];
  const c = D.resizedCopy([page], els, { w: 500, h: 250, minText: 12, fill: false, newId: ids(), measure });
  assert.equal(c.els[1].ax, 175); assert.equal(c.els[1].ay, 100); assert.equal(c.els[1].ver, 'B');
  assert.equal(c.els[0].group, c.els[1].group); assert.notEqual(c.els[1].group, 'g');
  assert.equal(c.els[0].w, 200); assert.deepEqual(c.els[0].crop, els[0].crop);
  assert.ok(c.warnings.some((w) => w.rule === 'min-text'));
  const turned = D.resizedCopy([page], [{ ...els[0], id: 'r', rot: 90, x: 200, y: 20, w: 150, h: 40 }], { w: 500, h: 500, minText: 12, fill: false, newId: ids(), measure });
  assert.equal(turned.warnings[0].rule, 'outside');
  assert.throws(() => D.resizedCopy([page], els, { w: 500, h: 250, minText: 12, fill: false, newId: () => 'a', measure }), /fresh ID/);
  for (const [w, h] of [[10, 500], [500.5, 500], [9000, 500]]) assert.throws(() => D.resizedCopy([page], els, { w, h, minText: 12, fill: false, newId: ids(), measure }), /size/);
  assert.deepEqual(D.RESIZE_SIZES.map((s) => s.k), ['a4', 'a4l', 'a3', 'square', 'slide']);
});

test('D01 · a cover hides as much on a larger page: blur, pixels, writing lines and drawn lines scale from their usual sizes', () => {
  const page = { id: 'p', order: 0, w: 794, h: 1123, bg: '#fff' };
  const els = [
    { id: 'blur', page: 'p', t: 'cover', z: 1, x: 100, y: 100, w: 300, h: 80 },
    { id: 'pix', page: 'p', t: 'cover', mode: 'pixel', z: 2, x: 100, y: 200, w: 300, h: 80 },
    { id: 'own', page: 'p', t: 'cover', mode: 'blur', amount: 30, radius: 0, z: 3, x: 100, y: 300, w: 300, h: 80 },
    { id: 'plain', page: 'p', t: 'cover', mode: 'solid', z: 4, x: 100, y: 400, w: 300, h: 80 },
    { id: 'lines', page: 'p', t: 'lines', z: 5, x: 100, y: 500, w: 500, h: 140 },
    { id: 'pen', page: 'p', t: 'path', z: 6, x: 100, y: 700, w: 200, h: 100, pts: [0, 0, 0.5, 1, 1, 0.5] },
  ];
  // A4 to A3: every length grows by the same amount (about 1.414).
  const a3 = D.resizedCopy([page], els, { w: 1123, h: 1587, minText: 12, fill: false, newId: ids(), measure });
  const k = Math.min(1123 / 794, 1587 / 1123);
  const near = (got, want) => assert.ok(Math.abs(got - want) < 0.01, `${got} is not ${want}`);
  const [blur, pix, own, plain, lines, pen] = a3.els;
  near(blur.amount, 14 * k); near(blur.radius, 8 * k);
  near(pix.amount, 16 * k);
  near(own.amount, 30 * k); assert.equal(own.radius, 0);
  assert.equal(plain.amount, undefined, 'a plain cover has no strength to scale');
  near(lines.gap, 28 * k); near(lines.sw, k);
  near(pen.sw, 6 * k);
  // The blur is the same share of the cover's height as before, so the answer is hidden as well as it was.
  near(blur.amount / blur.h, 14 / 80);
  // The same size again changes nothing, and the source is never touched.
  const same = D.resizedCopy([page], els, { w: 794, h: 1123, minText: 12, fill: false, newId: ids(), measure });
  assert.equal(same.els[0].amount, undefined); assert.equal(same.els[4].gap, undefined);
  assert.equal(els[0].amount, undefined); assert.equal(els[4].gap, undefined);
});

// ------------------------------------------------------------------ D02 print boxes and bleed

test('D02 · an A4 page trims to 210 × 297 mm; a 3 mm bleed adds 3 mm each side; crop marks stay outside the bleed', () => {
  assert.deepEqual(D.printBox(210, 297, 3), { trimMm: [210, 297], bleedMm: [216, 303], mediaMm: [216, 303], offsetMm: 3, bleed: 3, marks: false });
  assert.deepEqual(D.pagePrintBox({ w: 794, h: 1123 }).trimMm, [210, 297]);
  assert.deepEqual(D.pagePrintBox({ w: 1123, h: 1587 }, 3).bleedMm, [303, 426]);
  assert.deepEqual(D.pagePrintBox({ w: 794, h: 1123 }, 0).mediaMm, [210, 297], 'a classroom PDF is just the page');
  assert.deepEqual(D.cropMarks(D.printBox(210, 297, 3)), [], 'no crop marks unless asked');
  const b = D.printBox(210, 297, 3, true);
  assert.deepEqual(b.trimMm, [210, 297]);
  assert.equal(b.mediaMm[0], 210 + 2 * (3 + D.MARK_SLUG));
  const marks = D.cropMarks(b);
  assert.equal(marks.length, 8);
  const o = b.offsetMm;
  const inBleed = (x, y) => x > o - 3 + 1e-9 && x < o + 213 - 1e-9 && y > o - 3 + 1e-9 && y < o + 300 - 1e-9;
  for (const [x1, y1, x2, y2] of marks) {
    assert.ok(!inBleed(x1, y1) && !inBleed(x2, y2), 'a mark never reaches into the bleed');
    for (const v of [x1, x2]) assert.ok(v >= 0 && v <= b.mediaMm[0]);
    for (const v of [y1, y2]) assert.ok(v >= 0 && v <= b.mediaMm[1]);
  }
  assert.throws(() => D.printBox(210, 297, -1));
  assert.equal(D.fmtMm(794), '210');
});

test('D02 · in the print PDF the trim and bleed boxes are exact, and the background and edge pictures reach the bleed', () => {
  const mm = D.PT_PER_MM;
  const L = D.pdfLayout(D.pagePrintBox({ w: 794, h: 1123 }, 3, true));
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≈ ${b}`);
  near(L.trimBox.topRightX - L.trimBox.bottomLeftX, 210 * mm);
  near(L.trimBox.topRightY - L.trimBox.bottomLeftY, 297 * mm);
  near(L.bleedBox.bottomLeftX, L.trimBox.bottomLeftX - 3 * mm);
  near(L.bleedBox.topRightY, L.trimBox.topRightY + 3 * mm);
  near(L.picture.w, 216 * mm); near(L.picture.h, 303 * mm);
  near(L.picture.x, L.bleedBox.bottomLeftX);
  near(L.media[0], (210 + 2 * (3 + D.MARK_SLUG)) * mm);
  assert.equal(L.marks.length, 8);
  // A classroom PDF: no bleed, no marks, the trim is the whole page.
  const plain = D.pdfLayout(D.pagePrintBox({ w: 794, h: 1123 }));
  assert.deepEqual(plain.marks, []);
  near(plain.media[0], 210 * mm); near(plain.trimBox.bottomLeftX, 0);
  // 3 mm of an A4 page drawn at its paper size.
  near(D.bleedPx({ w: 794, h: 1123 }, 3), 3 * 794 / 210);
  assert.equal(D.bleedPx({ w: 794, h: 1123 }, 0), 0);
  const page = { w: 794, h: 1123 };
  const b = D.bleedPx(page, 3);
  const band = { id: 'band', page: 'p', t: 'shape', shape: 'rect', z: 1, x: 0, y: 0, w: 794, h: 200, fill: '#ecebe7' };
  const framed = { ...band, id: 'framed', sw: 2, stroke: '#262420' };
  const middle = { id: 'mid', page: 'p', t: 'image', z: 2, x: 100, y: 300, w: 300, h: 200, img: 'm', crop: { x: 0, y: 0, w: 1, h: 1 } };
  const photo = { id: 'photo', page: 'p', t: 'image', z: 3, x: 0, y: 900, w: 794, h: 223, img: 'm', crop: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 } };
  const full = { id: 'full', page: 'p', t: 'image', z: 4, x: 0, y: 0, w: 794, h: 1123, img: 'm' };
  const out = D.bleedEls(page, [band, framed, middle, photo, full], b);
  const by = (id) => out.find((e) => e.id === id);
  assert.deepEqual([by('band').x, by('band').y, by('band').w], [-b, -b, 794 + 2 * b], 'a band touching the edges runs into the bleed');
  assert.equal(by('band').h, 200 + b, 'but not past its own bottom edge');
  assert.equal(by('framed'), framed, 'a band with an outline stops at the edge');
  assert.equal(by('mid'), middle, 'things away from the edges are untouched');
  // A photo with picture to spare shows more of itself at the same size: what is on the page doesn't move.
  const p2 = by('photo');
  near((p2.crop.w / p2.w) * 1e4, (photo.crop.w / photo.w) * 1e4);
  near(p2.crop.x + (b * p2.crop.w) / p2.w, photo.crop.x);
  // A whole picture with nothing to spare zooms in just enough, about its middle, keeping its shape.
  const f2 = by('full');
  assert.ok(f2.crop.x >= 0 && f2.crop.x + f2.crop.w <= 1 + 1e-9 && f2.crop.y >= 0 && f2.crop.y + f2.crop.h <= 1 + 1e-9);
  near((f2.crop.w / f2.w) / (f2.crop.h / f2.h), (1 / 794) / (1 / 1123));
  near(f2.crop.x + f2.crop.w / 2, 0.5);
  assert.deepEqual(D.bleedEls(page, [band], 0), [band]);
});

// ------------------------------------------------------------------ D03 choosing pages

test('D03 · pages 1 and 3 of three: nothing from page 2 (the key) or hidden things reaches the download', () => {
  const pages = [{ id: 'a', order: 0, w: 100, h: 100, bg: '#fff', name: 'Cover' }, { id: 'b', order: 1, w: 100, h: 100, bg: '#fff', name: 'Answer key' }, { id: 'c', order: 2, w: 100, h: 100, bg: '#fff' }];
  const els = [
    { id: 't1', page: 'a', t: 'text', z: 1, x: 0, y: 0, w: 10, h: 10, text: 'Question 1' },
    { id: 'key', page: 'b', t: 'text', z: 1, x: 0, y: 0, w: 10, h: 10, text: 'KEY: b, c, a' },
    { id: 'keypic', page: 'b', t: 'image', z: 2, x: 0, y: 0, w: 10, h: 10, img: 'answers' },
    { id: 'secret', page: 'a', t: 'text', z: 2, x: 0, y: 0, w: 10, h: 10, text: 'teacher note', hidden: true },
    { id: 'onlyB', page: 'c', t: 'text', z: 1, x: 0, y: 0, w: 10, h: 10, text: 'learner B only', ver: 'B' },
  ];
  const picks = D.parseRange('1, 3, 1', pages.length);
  assert.deepEqual(picks, [0, 2]);
  const out = D.pickPages(pages, els, picks);
  assert.deepEqual(out.map((p) => [p.page.id, p.n]), [['a', 1], ['c', 3]]);
  assert.doesNotMatch(JSON.stringify(out), /KEY|answers|Answer key|teacher note/);
  assert.doesNotMatch(JSON.stringify(D.pickPages(pages, els, picks, 'A')), /learner B only/, 'learner A’s copy has nothing of B’s');
  out[0].els[0].text = 'changed';
  assert.equal(els[0].text, 'Question 1', 'what is drawn is a copy');
  assert.deepEqual(D.parseRange('2–3', 3), [1, 2]);
  assert.equal(D.pickPages(pages, [], D.parseRange('1-3', 3)).length, 3);
  for (const range of ['3-2', '0', '4', '1.2', '1,', 'two', '']) assert.throws(() => D.parseRange(range, 3), undefined, range);
  assert.equal(D.rangeText([0, 2, 3, 4]), '1, 3–5');
  assert.equal(D.pictureName(out[0], 3, 'png'), '01 Cover.png');
  assert.equal(D.pictureName(out[1], 3, 'jpg'), '03.jpg');
  assert.equal(D.sizeText(1_420_000), '1.4 MB');
  assert.equal(D.sizeText(820_400), '820 KB');
  const big = D.pixelSize({ w: 1123, h: 1587 }, D.PRINT_SCALE, D.mmToPx(3));
  assert.ok(big.w * big.h <= D.MAX_PIXELS);
});

// ------------------------------------------------------------------ D04 checks

const a4 = { id: 'p', order: 0, w: 794, h: 1123, bg: '#ffffff' };
const opts = (extra = {}) => ({ measure, picture: (id) => (id === 'gone' ? 'missing' : 'ok'), safeMm: D.SAFE_MM, accent: '#c8764a', ...extra });
const rules = (r) => r.checks.map((c) => `${c.rule}:${c.el}`).sort();

test('D04 · a grey caption outside the safe area is flagged, and the warning goes once it is moved', () => {
  const caption = { id: 'cap', page: 'p', t: 'text', z: 1, x: 6, y: 1080, w: 400, h: 32, text: 'Photo: the harbour', size: 14, color: '#a9a49d' };
  const r = D.checkDesign([a4], [caption], opts());
  assert.deepEqual(rules(r), ['contrast:cap', 'outside-safe:cap']);
  assert.ok(r.checks.find((c) => c.rule === 'contrast').ratio < 4.5);
  const fixed = { ...caption, x: 60, y: 1040, color: '#66615b' };
  assert.deepEqual(rules(D.checkDesign([a4], [fixed], opts())), []);
  // The quick fixes in the Check drawer do the same: the least move into the safe area, and ink.
  const moved = { ...caption, ...D.safeFix(caption, a4, D.SAFE_MM), ...D.contrastFix(caption, [caption], a4) };
  assert.equal(moved.color, '#262420');
  assert.ok(Math.abs(moved.x - 5 * 96 / 25.4) < 0.01, 'moved just inside the left margin');
  assert.ok(Math.abs(moved.y - (1123 - 5 * 96 / 25.4 - 32)) < 0.01, 'and just above the bottom margin');
  assert.deepEqual(rules(D.checkDesign([a4], [moved], opts())), []);
  // White words on a dark band become white again, not ink; a label gets a white box.
  const dark = { id: 'band', page: 'p', t: 'shape', shape: 'rect', z: 0, x: 0, y: 0, w: 794, h: 200, fill: '#262420' };
  assert.deepEqual(D.contrastFix({ ...caption, y: 60, x: 60, color: '#444444' }, [dark, { ...caption, y: 60, x: 60 }], a4), { color: '#ffffff' });
  assert.deepEqual(D.contrastFix({ id: 'l', page: 'p', t: 'label', z: 2, x: 60, y: 60, w: 100, h: 30, fill: '#262420', text: 'cat' }, [], a4), { fill: '#ffffff' });
});

test('D04 · cut-off words, missing and low-resolution pictures, off-page labels, missing descriptions; decoration apart', () => {
  const els = [
    { id: 'bub', page: 'p', t: 'shape', shape: 'speech', z: 1, x: 100, y: 100, w: 160, h: 90, fill: '#ffffff', text: 'This sentence is much too long for such a small speech bubble', size: 22 },
    { id: 'pic', page: 'p', t: 'image', z: 2, x: 100, y: 300, w: 600, h: 400, img: 'ok', iw: 1800, ih: 1200, alt: 'A market stall' },
    { id: 'small', page: 'p', t: 'image', z: 3, x: 100, y: 720, w: 600, h: 300, img: 'ok', iw: 300, ih: 150, alt: 'A map' },
    { id: 'gone', page: 'p', t: 'image', z: 4, x: 300, y: 300, w: 100, h: 100, img: 'gone', alt: 'Lost' },
    { id: 'frame', page: 'p', t: 'image', z: 5, x: 300, y: 500, w: 100, h: 100 },
    { id: 'noalt', page: 'p', t: 'image', z: 6, x: 400, y: 500, w: 100, h: 100, img: 'ok', iw: 600, ih: 600 },
    { id: 'deco', page: 'p', t: 'image', z: 7, x: 500, y: 500, w: 100, h: 100, img: 'ok', iw: 600, ih: 600, decorative: true },
    { id: 'lab', page: 'p', t: 'label', z: 8, x: 600, y: 200, w: 150, h: 40, text: 'stall', ax: 900, ay: 210, size: 18 },
  ];
  const r = D.checkDesign([a4], els, opts());
  assert.deepEqual(rules(r), ['clip:bub', 'empty-frame:frame', 'low-res:small', 'missing-picture:gone', 'no-alt:noalt', 'off-page:lab']);
  assert.equal(r.checks.find((c) => c.rule === 'low-res').ppi, 48);
  assert.deepEqual(r.decorative.map((e) => e.id), ['deco']);
  assert.ok(r.checks.find((c) => c.rule === 'clip').lines.length > 0);
  // Ink on white is fine; ink on the accent band is too; white on pale grey is not.
  const band = { id: 'band', page: 'p', t: 'shape', shape: 'rect', z: 1, x: 0, y: 0, w: 794, h: 200, fill: '#ecebe7' };
  const white = { id: 'w', page: 'p', t: 'text', z: 2, x: 60, y: 60, w: 400, h: 40, text: 'Unit 4', size: 30, color: '#ffffff' };
  assert.deepEqual(rules(D.checkDesign([a4], [band, white], opts())), ['contrast:w']);
  assert.deepEqual(rules(D.checkDesign([a4], [band, { ...white, color: '#262420' }], opts())), []);
  assert.ok(D.contrastRatio('#262420', '#ffffff') > 14);
  assert.equal(D.contrastRatio('rgba(0,0,0,0.5)', '#fff'), null);
});

test('D04 · words read in a different order from how they look are flagged, and the fix keeps everything else in place', () => {
  const title = { id: 'title', page: 'p', t: 'text', z: 3, x: 60, y: 60, w: 600, h: 60, text: 'The weather', size: 40 };
  const body = { id: 'body', page: 'p', t: 'text', z: 1, x: 60, y: 200, w: 600, h: 60, text: 'It’s sunny today.', size: 22 };
  const pic = { id: 'pic', page: 'p', t: 'image', z: 2, x: 60, y: 300, w: 300, h: 300, img: 'ok', iw: 900, ih: 900, alt: 'Sun' };
  const r = D.checkDesign([a4], [title, body, pic], opts());
  assert.deepEqual(rules(r), ['reading-order:title']);
  const fix = D.readingOrderFix([title, body, pic]);
  assert.deepEqual(fix, { title: { z: 1 }, body: { z: 3 } });
  const after = [title, body, pic].map((e) => ({ ...e, ...(fix[e.id] ?? {}) }));
  assert.deepEqual(rules(D.checkDesign([a4], after, opts())), []);
  assert.equal(after.find((e) => e.id === 'pic').z, 2, 'the picture keeps its layer');
  assert.equal(D.pageDescription(a4, after), 'The weather. Sun. It’s sunny today.');
});

// ------------------------------------------------------------------ D05 making in bulk

const CSV = [
  'word,definition,picture',
  'apple,A round fruit with red or green skin.,apple.png',
  'café,A small place where you can buy drinks and simple meals.,cafe.png',
  'bicycle,A vehicle with two wheels that you ride by pushing pedals.,bicycle.png',
  '"kettle","An electric pot for boiling water, to make tea or coffee.",kettle.png',
  'umbrella,You hold it over your head when it rains.,umbrella.png',
  'owl,A bird that hunts at night.,owl.png',
  'library,"A building where you can read and borrow books, use the computers, study quietly, meet a reading group, ask the librarian for help and find newspapers from all over the world.",library.png',
  'Apple,A company that also makes phones.,apple2.png',
  'scarf,You wear it round your neck when it is cold.,scarf.png',
  'tent,A shelter made of cloth that you sleep in when you go camping.,tent.png',
  'ladder,You climb it to reach high places.,ladder.png',
  'lemon,A sour yellow fruit.,lemon.png',
].join('\r\n');
const card = { id: 'tpl', order: 0, w: 559, h: 397, bg: '#ffffff', name: 'Word card' };
const cardEls = [
  { id: 'f-pic', page: 'tpl', t: 'image', z: 1, x: 24, y: 24, w: 200, h: 349, name: 'Word picture' },
  { id: 'f-word', page: 'tpl', t: 'text', z: 2, x: 248, y: 70, w: 290, h: 60, text: 'umbrella', size: 44, field: 'word' },
  { id: 'f-def', page: 'tpl', t: 'text', z: 3, x: 264, y: 206, w: 255, h: 120, text: 'Take an umbrella.', size: 16, lh: 1.45 },
  { id: 'kick', page: 'tpl', t: 'text', z: 4, x: 248, y: 40, w: 280, h: 22, text: 'Noun · B1', size: 14 },
];

test('D05 · twelve records: café, a missing picture, a duplicate and a long definition; one card per accepted row', () => {
  const table = D.toTable(D.parseTable(CSV));
  assert.deepEqual(table.head, ['word', 'definition', 'picture']);
  assert.equal(table.rows.length, 12);
  assert.equal(table.rows[3][1], 'An electric pot for boiling water, to make tea or coffee.');
  const fields = D.fieldsOf(cardEls);
  assert.deepEqual(fields.map((f) => [f.id, f.kind]), [['f-pic', 'picture'], ['kick', 'text'], ['f-word', 'text'], ['f-def', 'text']]);
  const binding = { ...D.autoBind(fields, cardEls, table.head), 'f-def': 'definition' };
  assert.deepEqual(binding, { 'f-word': 'word', 'f-pic': 'picture', 'f-def': 'definition' });
  const key = D.keyColumn(fields, binding);
  assert.equal(key, 'word');
  const files = new Set(['apple', 'cafe', 'bicycle', 'kettle', 'umbrella', 'library', 'apple2', 'scarf', 'tent', 'ladder', 'lemon']); // no owl.png
  const picture = (cell) => (files.has(D.pictureKey(cell)) ? 'ok' : 'missing');
  const rows = D.reviewRows(table, fields, binding, { key, picture, made: new Set() });
  assert.deepEqual(rows.filter((r) => r.state === 'attention').map((r) => [r.row, r.reasons[0]]), [
    [5, 'We can’t find the picture “owl.png”. Add it, or change the cell.'],
    [7, 'Same “word” as row 1. Change one of them.'],
  ]);
  const ready = rows.filter((r) => r.state === 'ready');
  assert.equal(ready.length, 10);
  assert.equal(D.longestRow(table, binding), 6, 'the long definition is the row to preview');
  // One card per accepted row, each with its own row's words and picture.
  const newId = ids();
  const cards = ready.map((r) => D.rowPage(card, cardEls, table, r.row, binding, { newId, picture: (c) => ({ img: 'media-' + D.pictureKey(c), iw: 400, ih: 600 }), measure, key }));
  for (const [i, c] of cards.entries()) {
    const row = table.rows[ready[i].row];
    assert.equal(c.page.name, row[0]);
    assert.deepEqual(c.page.bulk, { from: 'tpl', key: D.keyOf(row[0]), row: ready[i].row });
    const words = c.els.find((e) => e.text === row[0]);
    assert.ok(words, 'the word is on its own card');
    assert.equal(c.els.find((e) => e.t === 'image').img, 'media-' + D.pictureKey(row[2]));
    assert.equal(c.els.find((e) => e.t === 'image').alt, row[0]);
    const others = table.rows.filter((_, j) => j !== ready[i].row).map((r) => r[1]);
    for (const other of others) assert.ok(!c.els.some((e) => e.text === other), 'no other row’s words on this card');
    assert.ok(c.els.every((e) => !e.field && e.page === c.page.id));
    assert.equal(c.els.find((e) => e.text === 'Noun · B1')?.text, 'Noun · B1', 'unbound things stay as on the template');
  }
  const cafe = cards.find((c) => c.page.name === 'café');
  assert.ok(cafe && cafe.page.bulk.key === 'café'.normalize('NFC'));
  const long = cards.find((c) => c.page.name === 'library').els.find((e) => e.text?.startsWith('A building'));
  assert.ok(long.h > 120, 'a long definition wraps and its box grows');
});

test('D05 · repairing the two problem rows adds their cards without touching the ten already made, in row order', () => {
  const table = D.toTable(D.parseTable(CSV));
  const fields = D.fieldsOf(cardEls);
  const binding = { 'f-word': 'word', 'f-pic': 'picture', 'f-def': 'definition' };
  const made = new Set(['apple', 'café', 'bicycle', 'kettle', 'umbrella', 'library', 'scarf', 'tent', 'ladder', 'lemon'].map(D.keyOf));
  table.rows[7][0] = 'pineapple';
  const all = new Set(['owl', 'apple2', 'apple', 'cafe', 'bicycle', 'kettle', 'umbrella', 'library', 'scarf', 'tent', 'ladder', 'lemon']);
  const rows = D.reviewRows(table, fields, binding, { key: 'word', picture: (c) => (all.has(D.pictureKey(c)) ? 'ok' : 'missing'), made });
  assert.equal(rows.filter((r) => r.state === 'made').length, 10, 'the approved cards are left alone');
  assert.deepEqual(rows.filter((r) => r.state === 'ready').map((r) => r.row), [5, 7]);
  // Pages: other, template, the ten cards (made in an earlier order), then the two new ones at the end.
  const existing = [...made].map((k, i) => ({ id: 'card-' + k, order: 10 + i, w: 1, h: 1, bg: '', bulk: { from: 'tpl', key: k, row: table.rows.findIndex((r) => D.keyOf(r[0]) === k) } }));
  const pages = [{ id: 'cover', order: 0 }, { id: 'tpl', order: 1 }, { id: 'end', order: 2 }, ...existing.reverse(), { id: 'card-owl', order: 30, bulk: { from: 'tpl', key: 'owl', row: 5 } }, { id: 'card-pineapple', order: 31, bulk: { from: 'tpl', key: 'pineapple', row: 7 } }];
  const rowOf = (p) => { const i = table.rows.findIndex((r) => D.keyOf(r[0]) === p.bulk.key); return i >= 0 ? i : p.bulk.row ?? 1e9; };
  const order = D.bulkOrder(pages, 'tpl', rowOf);
  assert.deepEqual(order.slice(0, 2), ['cover', 'tpl']);
  assert.deepEqual(order.slice(2, 14).map((id) => id.slice(5)), table.rows.map((r) => D.keyOf(r[0])));
  assert.equal(order.at(-1), 'end');
});

test('D05 · a cell starting with = stays text; quotes, tabs, semicolons and line breaks are read as written', () => {
  assert.deepEqual(D.parseTable('word\tnote\r\n=SUM(A1:A3)\t"two\nlines"\n'), [['word', 'note'], ['=SUM(A1:A3)', 'two\nlines']]);
  assert.deepEqual(D.parseTable('\uFEFFa;b\n"=1+1";"say ""hi"""'), [['a', 'b'], ['=1+1', 'say "hi"']]);
  assert.deepEqual(D.parseTable('a,b\n x , y \n\n'), [['a', 'b'], ['x', 'y']]);
  const t = D.toTable([['word', 'word', ''], ['=HYPERLINK("x")', 'b', 'c'], ['', '', '']]);
  assert.deepEqual(t, { head: ['word', 'word (2)', 'Column 3'], rows: [['=HYPERLINK("x")', 'b', 'c']] });
  const card2 = D.rowPage(card, cardEls, t, 0, { 'f-word': 'word' }, { newId: ids(), picture: () => null, measure, key: 'word' });
  assert.equal(card2.els.find((e) => e.text?.startsWith('=')).text, '=HYPERLINK("x")');
  assert.equal(D.keyOf('Cafe\u0301 '), D.keyOf('café'));
  assert.ok(D.isLink('https://example.org/owl.png'));
});
