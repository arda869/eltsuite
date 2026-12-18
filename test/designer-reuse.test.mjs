// Designer 5.02 second and third builds (D06–D10): text styles and team templates, layers and pages,
// saved versions and comments, PDF pages brought in, and cutting out a picture's subject. Pure logic,
// no browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/design/styles.ts'; export * from './src/design/pageOrder.ts'; export * from './src/design/versions.ts'; export * from './src/design/pdfImport.ts'; export * as cut from './src/design/cutout.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.designer-reuse.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const D = await import(target.href);
await unlink(target);
const ids = (p = 'n') => { let n = 0; return () => p + ++n; };

// ------------------------------------------------------------------ D06 styles and templates

// Six pages, each with a heading, body words and a locked logo; one heading is fixed by a template.
const six = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, order: i, w: 794, h: 1123, bg: '#ffffff' }));
const sixEls = six.flatMap((p, i) => [
  { id: 'h' + i, page: p.id, t: 'text', z: 1, x: 60, y: 60, w: 600, h: 50, text: `Unit ${i + 1}`, style: 'heading', font: 'Karla', size: 34, bold: true, color: '#262420' },
  { id: 'b' + i, page: p.id, t: 'text', z: 2, x: 60, y: 140, w: 600, h: 200, text: 'Read and answer.', style: 'body', font: 'Fraunces', size: 20, color: '#262420' },
  { id: 'l' + i, page: p.id, t: 'image', z: 3, x: 640, y: 40, w: 100, h: 100, img: 'logo', locked: true, fixed: true, name: 'School logo' },
]);

test('D06 · changing the heading style changes every heading on six pages, and nothing else', () => {
  const s = { ...D.BASE_STYLES.heading, font: 'Fraunces', size: 40, color: '#3667a6' };
  const p = D.restyle(sixEls, 'heading', s, (e) => Math.round(e.size * 1.3));
  assert.deepEqual(Object.keys(p).sort(), six.map((_, i) => 'h' + i).sort(), 'only the headings change');
  for (const v of Object.values(p)) {
    assert.equal(v.font, 'Fraunces');
    assert.equal(v.size, 40);
    assert.equal(v.color, '#3667a6');
    assert.equal(v.h, 52, 'a text box’s height follows its new size');
  }
  // A heading a template fixed is left as its owner set it.
  const fixedHead = sixEls.map((e) => (e.id === 'h0' ? { ...e, fixed: true } : e));
  assert.equal(D.restyle(fixedHead, 'heading', s).h0, undefined);
  // Body words and logos are never touched; the change is one set of patches (one Undo).
  assert.equal(Object.keys(p).some((k) => k.startsWith('b') || k.startsWith('l')), false);
});

test('D06 · a style taken from a box, matched, and saved under a key of its own', () => {
  const st = D.styleFrom(sixEls[0], 'Unit heading');
  assert.equal(st.name, 'Unit heading');
  assert.equal(D.matchesStyle(sixEls[0], st), true);
  assert.equal(D.matchesStyle({ ...sixEls[0], size: 30 }, st), false);
  assert.equal(D.styleKey('Unit heading', {}), 'st-unit-heading');
  assert.equal(D.styleKey('Unit heading', { 'st-unit-heading': 1 }), 'st-unit-heading-2');
  assert.equal(D.styleKey('Café titles', {}), 'st-cafe-titles');
});

test('D06 · a type pair gives headings one face and other words the other, leaving fixed things', () => {
  const p = D.applyPair(sixEls.slice(0, 3), { heading: 'Lexend', body: 'Andika' });
  assert.equal(p.h0.font, 'Lexend');
  assert.equal(p.b0.font, 'Andika');
  assert.equal(p.l0, undefined);
});

test('D06 · a template copied for a teacher: new ids, fixed things locked, and the template is never changed', () => {
  const tpl = structuredClone({ pages: six.slice(0, 2), els: sixEls.filter((e) => e.page === 'p0' || e.page === 'p1').map((e, i) => ({ ...e, group: i < 2 ? 'g' : undefined, locked: e.t === 'image' ? false : e.locked })) });
  const before = structuredClone(tpl);
  const c = D.copyTemplate(tpl.pages, tpl.els, { newId: ids('c'), order: 4 });
  assert.deepEqual(tpl, before, 'the template is unchanged');
  assert.equal(c.pages.length, 2);
  assert.deepEqual(c.pages.map((p) => p.order), [4, 5]);
  assert.equal(c.els.length, 6);
  assert.ok(c.els.every((e) => e.id.startsWith('c') && c.pages.some((p) => p.id === e.page)), 'every thing has a new id on a new page');
  const logos = c.els.filter((e) => e.fixed);
  assert.ok(logos.length === 2 && logos.every((e) => e.locked), 'fixed things are locked in the copy');
  const g = c.els.filter((e) => e.group);
  assert.equal(new Set(g.map((e) => e.group)).size, 1);
  assert.notEqual(g[0].group, 'g', 'groups get new ids');
  assert.deepEqual(c.media, ['logo']);
  // In a copy (it remembers the template it came from) a fixed thing stays locked; the template
  // itself can unlock it, and so can its owner after they stop sharing it as a template.
  const copyMeta = { from: { file: 't', title: 'Unit pages', at: 1 } };
  assert.equal(D.canUnlock(logos[0], copyMeta), false);
  assert.equal(D.canUnlock(logos[0], { ...copyMeta, template: { name: 'Unit pages', at: 1 } }), true);
  assert.equal(D.canUnlock(logos[0], {}), true, 'the former template is its owner’s to change');
  assert.equal(D.canUnlock(c.els[0], copyMeta), true);
  // The template changing later is noticed, never copied over.
  assert.equal(D.templateChanged({ file: 't', title: 'Unit pages', at: 10 }, { name: 'Unit pages', at: 20 }), true);
  assert.equal(D.templateChanged({ file: 't', title: 'Unit pages', at: 20 }, { name: 'Unit pages', at: 20 }), false);
});

// ------------------------------------------------------------------ D07 layers and pages

const page = [
  { id: 'pic', page: 'a', t: 'image', z: 1, x: 0, y: 0, w: 794, h: 600, img: 'm', name: '' },
  { id: 't1', page: 'a', t: 'text', z: 2, x: 40, y: 40, w: 300, h: 40, text: 'Café menu' },
  { id: 't2', page: 'a', t: 'text', z: 3, x: 40, y: 100, w: 300, h: 40, text: 'Prices today' },
];
const nameOf = (e) => e.name || e.text || 'Picture';

test('D07 · finding things by name, with accents and capitals ignored', () => {
  assert.deepEqual(D.findLayers(page, 'cafe', nameOf).map((e) => e.id), ['t1']);
  assert.deepEqual(D.findLayers(page, 'PRICES tod', nameOf).map((e) => e.id), ['t2']);
  assert.deepEqual(D.findLayers(page, '  ', nameOf).length, 3);
  assert.deepEqual(D.findLayers(page, 'menu prices', nameOf), [], 'every word must match');
});

test('D07 · moving one layer up or down with the keyboard', () => {
  assert.deepEqual(D.moveLayer(page, 'pic', 1), { pic: { z: 2 }, t1: { z: 1 } });
  assert.deepEqual(D.moveLayer(page, 'pic', 5), { pic: { z: 3 }, t1: { z: 1 }, t2: { z: 2 } });
  assert.deepEqual(D.moveLayer(page, 'pic', -1), {}, 'the back one can’t go further back');
  assert.deepEqual(D.moveLayer(page, 'nope', 1), {});
});

const pages5 = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, order: i, w: 794, h: 1123, bg: '#fff' }));
test('D07 · pages chosen in the overview move together', () => {
  assert.deepEqual(D.movePages(pages5, ['b', 'd'], { dir: -1 }), ['b', 'a', 'd', 'c', 'e']);
  assert.deepEqual(D.movePages(pages5, ['b', 'd'], { dir: 1 }), ['a', 'c', 'b', 'e', 'd']);
  assert.deepEqual(D.movePages(pages5, ['a', 'b'], { dir: -1 }), ['a', 'b', 'c', 'd', 'e'], 'pages at the start stay');
  assert.deepEqual(D.movePages(pages5, ['d', 'e'], { to: 0 }), ['d', 'e', 'a', 'b', 'c']);
  assert.deepEqual(D.movePages(pages5, ['a'], { to: 99 }), ['b', 'c', 'd', 'e', 'a']);
  assert.deepEqual(D.movePages(pages5, [], { to: 0 }), ['a', 'b', 'c', 'd', 'e']);
});

test('D07 · a copied page is its own: unlocking the copy leaves the original locked', () => {
  const els = [
    { id: 'pic', page: 'b', t: 'image', z: 1, x: 10, y: 10, w: 400, h: 300, img: 'm', name: 'Market photo', locked: true, group: 'g1' },
    { id: 'w1', page: 'b', t: 'text', z: 2, x: 20, y: 20, w: 200, h: 40, text: 'apples', group: 'g1' },
    { id: 'w2', page: 'b', t: 'text', z: 3, x: 20, y: 80, w: 200, h: 40, text: 'pears' },
  ];
  const c = D.copyPages(pages5, els, ['b'], ids('x'));
  assert.equal(c.pages.length, 1);
  assert.deepEqual(c.order, ['a', 'b', c.pages[0].id, 'c', 'd', 'e'], 'the copy comes straight after the original');
  assert.equal(c.pages[0].order, 2);
  const copyPic = c.els.find((e) => e.name === 'Market photo');
  assert.ok(copyPic.locked && copyPic.id !== 'pic');
  copyPic.locked = false;
  assert.equal(els[0].locked, true, 'the original stays locked');
  const gs = c.els.filter((e) => e.group).map((e) => e.group);
  assert.equal(gs.length, 2);
  assert.equal(gs[0], gs[1], 'the group stays together');
  assert.notEqual(gs[0], 'g1', 'with its own id');
});

// ------------------------------------------------------------------ D08 versions and comments

test('D08 · a saved version is every page and thing, kept in parts, and opens as a new copy', () => {
  const pages = [{ id: 'p1', order: 0, w: 794, h: 1123, bg: '#fff' }, { id: 'p2', order: 1, w: 794, h: 1123, bg: '#fff' }];
  const long = 'é'.repeat(300_000);
  const els = [
    { id: 'e1', page: 'p1', t: 'text', z: 1, x: 0, y: 0, w: 10, h: 10, text: long },
    { id: 'e2', page: 'p2', t: 'image', z: 1, x: 0, y: 0, w: 10, h: 10, img: 'pic', cut: { src: 'orig', iw: 5, ih: 5, mask: 'mask' }, group: 'g' },
    { id: 'e3', page: 'gone', t: 'text', z: 1, x: 0, y: 0, w: 10, h: 10, text: 'left behind' },
  ];
  const s = D.snapshot(pages, els, { accent: '#3667a6', styles: { st: { name: 'X' } }, template: { name: 'no', at: 1 } });
  assert.equal(s.els.length, 2, 'things on pages that have gone aren’t kept');
  assert.equal(s.meta.template, undefined, 'a version keeps the look, not the sharing');
  const ofCopy = D.snapshot(pages, els, { from: { file: 't', title: 'Unit pages', at: 1 } });
  assert.deepEqual(ofCopy.meta.from, { file: 't', title: 'Unit pages', at: 1 }, 'a version of a copy still knows its template, so fixed things stay fixed in a copy of it');
  const parts = D.packVersion(s);
  assert.ok(parts.length >= 2 && parts.every((p) => p.length <= D.PART_CHARS), 'long words are kept in parts');
  const back = D.unpackVersion(parts);
  assert.deepEqual(back, s);
  const copy = D.versionCopy(back, ids('v'));
  assert.equal(copy.pages.length, 2);
  assert.ok(copy.els.every((e) => !['e1', 'e2'].includes(e.id) && copy.pages.some((p) => p.id === e.page)));
  assert.deepEqual(copy.media.sort(), ['mask', 'orig', 'pic']);
  assert.throws(() => D.unpackVersion(['{"x":1}']));
});

test('D08 · a comment on a thing follows it when it moves and turns, and stays on its page when it goes', () => {
  const pages = [{ id: 'p1', order: 0, w: 794, h: 1123, bg: '#fff' }, { id: 'p2', order: 1, w: 794, h: 1123, bg: '#fff' }];
  const box = { id: 'b', page: 'p2', t: 'shape', z: 1, x: 100, y: 100, w: 200, h: 100 };
  const a = D.anchorFor('p2', { x: 250, y: 125 }, box, 2);
  assert.deepEqual([a.fx, a.fy, a.el], [0.75, 0.25, 'b']);
  // Moved 300 to the right and 50 down.
  let pin = D.pinOf(a, [{ ...box, x: 400, y: 150 }], pages);
  assert.deepEqual([pin.page, Math.round(pin.x), Math.round(pin.y), pin.gone, pin.pageNo], ['p2', 550, 175, '', 2]);
  // Turned half way round: the point is now on the other side of the middle.
  pin = D.pinOf(a, [{ ...box, rot: 180 }], pages);
  assert.deepEqual([Math.round(pin.x), Math.round(pin.y)], [150, 175]);
  // Deleted: the comment stays where it was on page 2.
  pin = D.pinOf(a, [], pages);
  assert.deepEqual([pin.page, pin.x, pin.y, pin.gone, pin.pageNo], ['p2', 250, 125, 'thing', 2]);
  // The page deleted too: it says which page it was on.
  pin = D.pinOf(a, [], [pages[0]]);
  assert.deepEqual([pin.page, pin.gone, pin.pageNo], [null, 'page', 2]);
  // A comment on the page itself.
  const onPage = D.anchorFor('p1', { x: 10.4, y: 20.6 });
  assert.deepEqual(D.pinOf(onPage, [], pages), { page: 'p1', x: 10, y: 21, gone: '', pageNo: 1 });
  const th = D.threads([{ id: 'r', parent: 't', at: 3 }, { id: 't', at: 1 }, { id: 'u', at: 2 }, { id: 'r0', parent: 't', at: 2 }]);
  assert.deepEqual(th.map((t) => [t.top.id, t.replies.map((r) => r.id)]), [['t', ['r0', 'r']], ['u', []]]);
});

// ------------------------------------------------------------------ D09 PDF pages

// A page's words as pdf.js gives them: a heading, two lines of a paragraph, and a two-column table.
const runs = [
  { str: 'At the market', x: 72, base: 100, w: 200, size: 24, font: 'ABCDEF+Times-Bold', bold: true },
  { str: 'Read the prices and', x: 72, base: 150, w: 180, size: 12, font: 'Helvetica' },
  { str: 'answer the questions.', x: 72, base: 166, w: 190, size: 12, font: 'Helvetica' },
  { str: 'Word', x: 72, base: 220, w: 40, size: 12, font: 'Helvetica', bold: true },
  { str: 'Price', x: 240, base: 220, w: 40, size: 12, font: 'Helvetica', bold: true },
  { str: 'café', x: 72, base: 238, w: 30, size: 12, font: 'Helvetica' },
  { str: '£2', x: 240, base: 238, w: 20, size: 12, font: 'Helvetica' },
  { str: '  ', x: 300, base: 238, w: 6, size: 12, font: 'Helvetica' },
];

test('D09 · the PDF’s words become lines, then boxes; a table’s columns stay apart', () => {
  const lines = D.toLines(runs);
  assert.deepEqual(lines.map((l) => l.text), ['At the market', 'Read the prices and', 'answer the questions.', 'Word', 'Price', 'café', '£2']);
  const blocks = D.toBlocks(lines);
  assert.deepEqual(blocks.map((b) => b.text), ['At the market', 'Read the prices and\nanswer the questions.', 'Word', 'Price', 'café', '£2']);
  const para = blocks[1];
  assert.equal(para.lh, 1.33, 'the line spacing is the PDF’s');
  const el = D.blockEl(blocks[0]);
  assert.equal(el.font, 'Fraunces');
  assert.equal(el.bold, true);
  assert.ok(el.w > blocks[0].w, 'a little wider, so the stand-in font doesn’t wrap');
  assert.equal(D.blockEl(para).font, 'Karla');
  // Pieces of one line with a small gap become one line with a space.
  assert.deepEqual(D.toLines([{ str: 'Good', x: 0, base: 10, w: 30, size: 10, font: 'F' }, { str: 'morning', x: 33, base: 10.5, w: 40, size: 10, font: 'F' }]).map((l) => l.text), ['Good morning']);
});

test('D09 · fonts that stand in, named as a teacher knows them', () => {
  assert.equal(D.fontFor('ABCDEF+TimesNewRomanPS-BoldMT'), 'Fraunces');
  assert.equal(D.fontFor('Georgia'), 'Fraunces');
  assert.equal(D.fontFor('ArialMT'), 'Karla');
  assert.equal(D.fontFor('NotoSans-Regular'), 'Karla');
  assert.equal(D.fontName('ABCDEF+Times-Bold'), 'Times');
  assert.equal(D.fontName('ArialMT'), 'Arial');
  assert.equal(D.isBold('Helvetica-Bold'), true);
  assert.equal(D.isItalic('Times-Italic'), true);
});

test('D09 · words on plain paper can be lifted off; words on a picture stay in the picture', () => {
  const w = 60, h = 40;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const pic = x >= 30;
    px.set(pic ? [(x * 37) % 255, (y * 53) % 255, ((x + y) * 29) % 255, 255] : [250, 250, 248, 255], i);
  }
  const plain = D.plainAround(px, w, h, { x: 5, y: 10, w: 15, h: 10 });
  assert.equal(plain.plain, true);
  assert.deepEqual(plain.colour, [250, 250, 248]);
  assert.equal(D.plainAround(px, w, h, { x: 38, y: 10, w: 12, h: 10 }).plain, false);
});

test('D09 · pictures found in the PDF’s drawing, where they land on the page', () => {
  const OPS = { save: 10, restore: 11, transform: 12, paintImageXObject: 85, paintFormXObjectBegin: 74, paintFormXObjectEnd: 75 };
  // pdf.js's page transform for a 600 × 800 point page at 4/3: flip y, scale.
  const view = [4 / 3, 0, 0, -4 / 3, 0, 800 * 4 / 3];
  const fns = [10, 12, 85, 11, 10, 12, 85, 11, 74, 85, 75];
  const args = [[], [300, 0, 0, 150, 72, 500], [], [], [], [5, 0, 0, 5, 10, 10], [], [], [[1, 0, 0, 1, 0, 0], [0, 0, 1, 1]], [], []];
  const boxes = D.pictureBoxes(fns, args, OPS, view);
  assert.equal(boxes.length, 1, 'a tiny picture stays in the page');
  const b = boxes[0];
  assert.deepEqual([b.x, b.y, b.w, b.h].map(Math.round), [96, 200, 400, 200]);
  assert.equal(D.inside({ x: 100, y: 210, w: 50, h: 20 }, b), true);
  assert.equal(D.overlaps({ x: 0, y: 0, w: 50, h: 20 }, b), false);
});

test('D09 · page numbers typed into the page picker', () => {
  assert.deepEqual(D.pagesFromText('1, 3–4', 5), [1, 3, 4]);
  assert.deepEqual(D.pagesFromText('4-2; 9; x', 5), [2, 3, 4]);
  assert.deepEqual(D.pagesFromText('', 5), []);
});

// ------------------------------------------------------------------ D10 cutting out

// A portrait: a pale wall, a white shirt along the bottom, a face, and a pair of glasses with dark
// frames. There is a faint shadow line between the shirt and the wall, as in a photo.
function portrait(w = 120, h = 150) {
  const px = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, c) => px.set([...c, 255], (y * w + x) * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 7) - 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const shade = Math.round(y / 30);
    set(x, y, [236 - shade + noise(), 232 - shade + noise(), 225 - shade + noise()]);
  }
  const face = (x, y) => ((x - 60) / 24) ** 2 + ((y - 55) / 30) ** 2 <= 1;
  const shirt = (x, y) => y >= 100 && Math.abs(x - 60) <= 20 + (y - 100) * 0.9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (shirt(x, y)) set(x, y, shirt(x - 1, y) && shirt(x + 1, y) && shirt(x, y - 1) ? [250, 250, 249] : [205, 200, 192]);
    else if (face(x, y)) set(x, y, [222, 178, 146]);
  }
  for (const cx of [50, 70]) for (let y = 44; y <= 56; y++) for (let x = cx - 7; x <= cx + 7; x++) {
    const ring = Math.abs(Math.hypot(x - cx, y - 50) - 6) < 1;
    if (ring) set(x, y, [40, 36, 34]);
  }
  for (let x = 56; x <= 64; x++) set(x, 50, [40, 36, 34]);
  return { px, w, h, face, shirt };
}

test('D10 · the subject is found from the edges: the white shirt, the glasses and the face stay, the wall goes', () => {
  const { px, w, h, face, shirt } = portrait();
  const mask = D.cut.findSubject(px, w, h);
  const at = (x, y) => mask[y * w + x];
  assert.equal(at(3, 3), 0, 'the wall goes');
  assert.equal(at(w - 4, 40), 0);
  assert.equal(at(10, 120), 0, 'the wall beside the shirt goes');
  assert.equal(at(60, 140), 255, 'the white shirt stays');
  assert.equal(at(60, 104), 255);
  assert.equal(at(44, 50), 255, 'the frame of the glasses stays');
  assert.equal(at(50, 50), 255, 'and what is seen through them');
  assert.equal(at(60, 70), 255, 'the face stays');
  let lost = 0, total = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (face(x, y) || shirt(x, y)) (total++, mask[y * w + x] < 128 && lost++);
  assert.ok(lost / total < 0.01, `almost none of the subject is lost (${lost} of ${total})`);
  // The picture itself is never changed: the mask is applied to a copy.
  const before = px.slice();
  const out = D.cut.applyMask(px, mask);
  assert.deepEqual(px, before);
  assert.equal(out[(3 * w + 3) * 4 + 3], 0);
  assert.equal(out[(140 * w + 60) * 4 + 3], 255);
  assert.deepEqual([...out.slice((140 * w + 60) * 4, (140 * w + 60) * 4 + 3)], [250, 250, 249], 'kept colours are the picture’s own');
});

test('D10 · a box round the subject, the restore and take-away brushes, and softer edges', () => {
  const { px, w, h } = portrait();
  const boxed = D.cut.findSubject(px, w, h, { box: { x: 30, y: 20, w: 60, h: 70 } });
  assert.equal(boxed[140 * w + 60], 0, 'outside the box is background');
  assert.equal(boxed[55 * w + 60], 255);
  const mask = new Uint8Array(w * h);
  D.cut.brush(mask, w, h, 20, 20, 5, 255, 0);
  assert.equal(mask[20 * w + 20], 255, 'restore brings the picture back');
  assert.equal(mask[20 * w + 26], 0, 'only under the brush');
  D.cut.brushLine(mask, w, h, { x: 10, y: 60 }, { x: 100, y: 60 }, 3, 255, 0);
  for (let x = 12; x <= 98; x++) assert.equal(mask[60 * w + x], 255, 'a quick stroke leaves no gaps');
  D.cut.brush(mask, w, h, 20, 20, 2, 0, 0.5);
  assert.equal(mask[20 * w + 20], 0, 'a fine take-away brush');
  assert.equal(mask[20 * w + 24], 255, 'leaves the rest');
  const soft = D.cut.feather(mask, w, h, 2);
  assert.ok(soft[60 * w + 50] > 0 && soft[58 * w + 50] > 0 && soft[58 * w + 50] < 255, 'edges are softened');
  assert.equal(D.cut.kept(new Uint8Array([255, 0])), 0.5);
  const specks = new Uint8Array(100);
  specks[55] = 255;
  D.cut.dropSpecks(specks, 10, 10, 3);
  assert.equal(specks[55], 0, 'a speck goes with the background');
});
