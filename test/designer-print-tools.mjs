// Designer 5.02 (D01–D05) in the mock app: a resized copy, margins and guides with a print PDF's
// bleed and crop marks, choosing pages and format, print and accessibility checks, and making in bulk.
// Run: node --test test/designer-print-tools.mjs. It starts the mock app on DESIGNER_PRINT_PORT (5311),
// or uses one already running there. DESIGNER_PRINT_SHOTS=<folder> also saves screenshots.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { chromium } from 'playwright';
import { unzipSync } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

const port = Number(process.env.DESIGNER_PRINT_PORT || 5311);
const base = `http://127.0.0.1:${port}`;
const SHOTS = process.env.DESIGNER_PRINT_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const MM = 72 / 25.4;

async function up() {
  return fetch(base + '/dev.html').then((r) => r.ok, () => false);
}
async function startServer() {
  if (await up()) return null;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    if (await up()) return server;
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill();
  throw Error('The mock app did not start');
}

// The design used throughout: three A4 pages (a cover with guides, an answer key, practice) and a
// word card to make cards from. Pictures are tiny solid colours, so they can be found in a download.
async function seed(page) {
  return page.evaluate(async () => {
    const { doc, setDoc, getDocs, collection, deleteDoc } = await import('/test/mock/firestore.ts');
    const id = location.pathname.split('/').at(-1);
    const root = 'sharedDocs/' + id;
    const solid = (colour, w = 300, h = 200) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = colour;
      g.fillRect(0, 0, w, h);
      return c.toDataURL('image/png');
    };
    for (const p of (await getDocs(collection({}, root + '/dpages'))).docs) await deleteDoc(doc({}, root + '/dpages/' + p.id));
    for (const e of (await getDocs(collection({}, root + '/dels'))).docs) await deleteDoc(doc({}, root + '/dels/' + e.id));
    const media = { red: solid('#ff0000'), green: solid('#22aa44', 600, 400) };
    for (const [k, data] of Object.entries(media)) await setDoc(doc({}, root + '/media/' + k), { data, type: 'image/png', size: data.length });
    const pages = {
      cover: { order: 0, w: 794, h: 1123, bg: '#f3e3b5', name: 'Cover', guides: { x: [397], y: [200] } },
      key: { order: 1, w: 794, h: 1123, bg: '#ffffff', name: 'Answer key' },
      practice: { order: 2, w: 794, h: 1123, bg: '#ffffff', name: 'Practice' },
      card: { order: 3, w: 559, h: 397, bg: '#ffffff', name: 'Word card' },
    };
    for (const [k, p] of Object.entries(pages)) await setDoc(doc({}, root + '/dpages/' + k), p);
    const els = {
      title: { page: 'cover', t: 'text', z: 1, x: 80, y: 120, w: 634, h: 80, text: 'At the market', size: 48, font: 'Fraunces', color: '#262420' },
      photo: { page: 'cover', t: 'image', z: 2, x: 80, y: 260, w: 634, h: 420, img: 'green', iw: 600, ih: 400, alt: 'A market stall' },
      bubble: { page: 'cover', t: 'shape', shape: 'speech', z: 3, x: 480, y: 700, w: 260, h: 150, fill: '#ffffff', sw: 2, stroke: '#262420', text: 'How much are the apples, please?', size: 22, valign: 'middle' },
      caption: { page: 'cover', t: 'text', z: 4, x: 6, y: 1080, w: 400, h: 32, text: 'Photo: the harbour', size: 14, color: '#a9a49d' },
      key1: { page: 'key', t: 'text', z: 1, x: 80, y: 120, w: 600, h: 60, text: 'KEY: b, c, a', size: 36, color: '#262420' },
      keypic: { page: 'key', t: 'image', z: 2, x: 80, y: 300, w: 600, h: 400, img: 'red', iw: 300, ih: 200, alt: 'Answers' },
      ex: { page: 'practice', t: 'text', z: 1, x: 80, y: 120, w: 600, h: 60, text: 'Practice: write the prices.', size: 30, color: '#262420' },
      white: { page: 'practice', t: 'shape', shape: 'rect', z: 2, x: 200, y: 400, w: 300, h: 200, fill: '#ffffff' },
      'f-pic': { page: 'card', t: 'image', z: 1, x: 24, y: 24, w: 200, h: 349, name: 'Word picture' },
      'f-word': { page: 'card', t: 'text', z: 2, x: 248, y: 70, w: 290, h: 60, text: 'umbrella', size: 44, field: 'word', color: '#262420' },
      'f-def': { page: 'card', t: 'text', z: 3, x: 264, y: 206, w: 255, h: 120, text: 'Take an umbrella.', size: 16, lh: 1.45, color: '#262420' },
    };
    for (const [k, e] of Object.entries(els)) await setDoc(doc({}, root + '/dels/' + k), e);
    return id;
  });
}

const store = (page, path) => page.evaluate(async (path) => {
  const { getDocs, collection } = await import('/test/mock/firestore.ts');
  return (await getDocs(collection({}, path))).docs.map((d) => ({ id: d.id, ...d.data() }));
}, path);
const one = (page, path) => page.evaluate(async (path) => {
  const { getDoc, doc } = await import('/test/mock/firestore.ts');
  const s = await getDoc(doc({}, path));
  return s.exists() ? s.data() : null;
}, path);
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
async function download(page, click) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
}
// What a downloaded picture holds, read in the browser: its size, whether each colour asked about is
// anywhere in it (`has`, [r, g, b, tolerance]) and the pixels asked for (`at`, [x, y]).
const inspect = (page, bytes, type, probes = {}) => page.evaluate(async ({ b64, type, has, at }) => {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const bmp = await createImageBitmap(new Blob([u8], { type }));
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const found = has.map(([r, gr, b, tol = 24]) => {
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - r) < tol && Math.abs(d[i + 1] - gr) < tol && Math.abs(d[i + 2] - b) < tol) return true;
    return false;
  });
  return { w: c.width, h: c.height, has: found, at: at.map(([x, y]) => [...d.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)]) };
}, { b64: Buffer.from(bytes).toString('base64'), type, has: probes.has ?? [], at: probes.at ?? [] });
// A small picture of one colour, made in the browser, for a file chooser.
const solidPng = async (page, name, rgb) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(await page.evaluate((rgb) => {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 60;
    const g = c.getContext('2d');
    g.fillStyle = `rgb(${rgb.join(',')})`;
    g.fillRect(0, 0, 40, 60);
    return c.toDataURL('image/png').split(',')[1];
  }, rgb), 'base64'),
});
// The pictures inside a PDF (each page is one JPEG).
const pdfPictures = (doc) => doc.context.enumerateIndirectObjects().map(([, o]) => o).filter((o) => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') && String(o.dict.get(PDFName.of('Filter'))).includes('DCTDecode')).map((o) => o.contents);
// Every document path in the mock store under a prefix.
const paths = (page, prefix) => page.evaluate((prefix) => Object.keys(JSON.parse(localStorage.getItem('mockfs') || '{}')).filter((k) => k.startsWith(prefix)).sort(), prefix);
const faults = (page, list) => page.evaluate((list) => sessionStorage.setItem('mockfs-faults', JSON.stringify(list)), list);
const faultsLeft = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('mockfs-faults') || '[]').reduce((n, f) => n + f.count, 0));
const RED = [255, 0, 0, 40];
const GREEN = [0x22, 0xaa, 0x44, 24];
const GUIDE = [0x2f, 0x7a, 0x9a, 12];
// One part of the screen against WCAG 2 A and AA (axe-core), once anything fading in has settled.
const require = createRequire(import.meta.url);
async function axeClean(page, selector, what) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await page.evaluate(async (selector) => {
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.allSettled(finite.map((a) => a.finished)), new Promise((r) => setTimeout(r, 2000))]);
    const part = document.querySelector(selector);
    if (!part) return [`${selector} is not on the screen`];
    const res = await window.axe.run(part, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] });
    return res.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join('; ')})`);
  }, selector);
  assert.deepEqual(found, [], what);
}
// Something is on the screen where it can be read: inside the window's edges and the screen's.
async function inView(locator, what) {
  const ok = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight + 0.5 && r.left >= 0 && r.right <= window.innerWidth + 0.5)) return false;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && (el.contains(top) || top.contains(el));
  });
  assert.equal(ok, true, what);
}
// A window on the screen: no wider than it, nothing pushed off sideways, and its main button in view.
async function fitsScreen(page, dialog, what) {
  const r = await dialog.evaluate((d) => {
    const b = d.getBoundingClientRect();
    const go = d.querySelector('.dialog-actions .btn.primary').getBoundingClientRect();
    return { left: b.left, right: b.right, sideways: d.scrollWidth - d.clientWidth, goTop: go.top, goBottom: go.bottom, goLeft: go.left, goRight: go.right, vw: window.innerWidth, vh: window.innerHeight };
  });
  assert.ok(r.left >= -0.5 && r.right <= r.vw + 0.5, `${what}: the window fits across the screen`);
  assert.ok(r.sideways <= 1, `${what}: nothing is pushed off sideways`);
  assert.ok(r.goTop >= 0 && r.goBottom <= r.vh + 0.5 && r.goLeft >= 0 && r.goRight <= r.vw + 0.5, `${what}: the main button is in view`);
}

test('Designer print tools: resized copy, guides and bleed, page choice, checks and making in bulk', { timeout: 600000 }, async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
    const p = await ctx.newPage();
    const errors = [];
    await p.goto(`${base}/dev.html?seed&as=teacher`);
    await p.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
    await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
    await p.goto(base + '/design');
    await p.getByRole('button', { name: /New design/ }).click(); await p.waitForURL(/\/doc\//); // it opens in this tab; the test goes on in a tab of its own
    const [design] = await Promise.all([ctx.waitForEvent('page'), p.evaluate(() => void window.open(location.href, '_blank'))]); await p.goBack();
    design.on('pageerror', (e) => errors.push(e.message));
    await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
    const id = await seed(design);
    await design.reload();
    await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
    await design.locator('.dz-props').getByText('Page 1', { exact: true }).waitFor();
    const files = async () => (await store(design, 'sharedDocs')).filter((d) => !d.deletedAt).length;
    const owner = (await one(design, 'sharedDocs/' + id)).owner;

    await t.test('D01 · a resized copy is a new file for its maker only; closing the preview makes nothing', async () => {
      const before = { files: await files(), els: await store(design, `sharedDocs/${id}/dels`), pages: await store(design, `sharedDocs/${id}/dpages`), paths: await paths(design, 'sharedDocs/') };
      const opener = design.locator('.dz-props').getByRole('button', { name: 'Make a resized copy…' });
      await opener.click();
      const dialog = design.getByRole('dialog', { name: 'Make a resized copy' });
      await dialog.waitFor();
      // The keyboard starts on the size chosen and stays in the window.
      await design.waitForFunction(() => document.activeElement?.matches('.dz-win input[type="radio"]:checked')); // the keyboard starts on the size chosen
      for (let i = 0; i < 24; i++) {
        await design.keyboard.press('Tab');
        assert.equal(await dialog.evaluate((d) => d.contains(document.activeElement)), true, 'Tab stays in the window');
      }
      // The page's own shortcuts are quiet behind it (T would add a text box).
      await dialog.getByRole('button', { name: 'Cancel' }).focus();
      await design.keyboard.press('t');
      await design.keyboard.press('Delete');
      assert.equal((await store(design, `sharedDocs/${id}/dels`)).length, before.els.length);
      await dialog.getByRole('radio', { name: /^Square/ }).check();
      await dialog.getByRole('img', { name: /The copy of page 1, Square/ }).waitFor();
      await dialog.getByText(/things? to check in the copy|Everything fits/).waitFor();
      await shot(design, '5.02-D01-resize-preview');
      // A size too small for the words: every line that would be cut off is listed before anything is made.
      await dialog.getByRole('radio', { name: /^Your own size/ }).check();
      await dialog.getByRole('spinbutton', { name: 'Width' }).fill('300');
      await dialog.getByRole('spinbutton', { name: 'Height' }).fill('300');
      await dialog.getByText('79.5 × 79.5 mm when printed').waitFor();
      const heading = await dialog.getByText(/^\d+ things to check in the copy$/).textContent();
      const listed = dialog.getByRole('list', { name: 'Things to check in the copy' }).getByRole('listitem');
      assert.equal(await listed.count(), Number(heading.split(' ')[0]), 'every warning is listed, not only the first few');
      await listed.filter({ hasText: '“How much are the apples, please?”, page 1: words would be cut off' }).getByText(/Cut off: .*“please\?”/).waitFor();
      await shot(design, '5.02-D01-resize-clipped-lines');
      await dialog.getByRole('spinbutton', { name: 'Width' }).fill('20');
      await dialog.getByText('Choose a size from 64 to 8192 pixels.').waitFor();
      assert.equal(await dialog.getByRole('button', { name: 'Make the copy' }).isDisabled(), true, 'a size that is too small can’t be made');
      // Escape closes it, nothing is made, and the keyboard goes back to the button that opened it.
      await design.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await files(), before.files, 'closing the preview makes no file');
      assert.deepEqual(await paths(design, 'sharedDocs/'), before.paths, 'and writes nothing at all');
      await design.waitForFunction(() => document.activeElement?.textContent === 'Make a resized copy…'); // the keyboard is back on the button
      // If saving fails part of the way, what was written is taken back: no half-made copy is left.
      await opener.click();
      await dialog.getByRole('radio', { name: /^A4 landscape/ }).check();
      await dialog.getByRole('img', { name: /The copy of page 1, A4 landscape/ }).waitFor();
      await faults(design, [{ op: 'batch', path: 'sharedDocs/', count: 1, delay: 1 }, { op: 'batch', path: 'sharedDocs/', count: 1, code: 'unavailable' }]);
      await dialog.getByRole('button', { name: 'Make the copy' }).click();
      const failed = dialog.getByRole('alert').getByText('We couldn’t make the copy just now. Check your connection and try again. Your design is unchanged.');
      await failed.waitFor({ timeout: 30000 });
      await inView(failed, 'what went wrong is in view, beside the buttons');
      assert.equal(await faultsLeft(design), 0, 'the failure came after the copy had started to save');
      await faults(design, []);
      assert.deepEqual(await paths(design, 'sharedDocs/'), before.paths, 'nothing of the failed copy is left');
      assert.equal(await files(), before.files);
      // Trying again makes the A4 landscape copy of every page.
      await dialog.getByRole('button', { name: 'Make the copy' }).click();
      await design.getByRole('dialog', { name: 'Your resized copy is ready' }).waitFor({ timeout: 30000 });
      await design.waitForFunction(() => document.activeElement?.textContent === 'Open the copy'); // the keyboard is on Open the copy
      await shot(design, '5.02-D01-resize-made');
      const href = await design.getByRole('link', { name: 'Open the copy' }).getAttribute('href');
      const copyId = href.split('/').at(-1);
      assert.notEqual(copyId, id);
      const made = await one(design, 'sharedDocs/' + copyId);
      assert.equal(made.owner, owner, 'the copy belongs to the teacher who made it');
      assert.deepEqual(made.members, {}, 'and is shared with no one');
      assert.match(made.title, /A4 landscape/);
      const cp = await store(design, `sharedDocs/${copyId}/dpages`);
      const ce = await store(design, `sharedDocs/${copyId}/dels`);
      assert.equal(cp.length, 4);
      for (const pg of cp) assert.deepEqual([pg.w, pg.h], [1123, 794]);
      assert.equal(ce.length, before.els.length);
      for (const e of ce) assert.ok(!before.els.some((s) => s.id === e.id), 'every thing in the copy has a new id');
      const photo = ce.find((e) => e.alt === 'A market stall');
      assert.ok(Math.abs(photo.w / photo.h - 634 / 420) < 0.01, 'the picture keeps its shape');
      const media = await store(design, `sharedDocs/${copyId}/media`);
      assert.deepEqual(media.map((m) => m.id).sort(), ['green', 'red'], 'the pictures travel with the copy');
      assert.deepEqual(await store(design, `sharedDocs/${id}/dels`), before.els, 'the design itself is untouched');
      assert.deepEqual(await store(design, `sharedDocs/${id}/dpages`), before.pages);
      assert.equal(await files(), before.files + 1, 'one new file, and only one');
      await design.getByRole('button', { name: 'Close', exact: true }).last().click();
      await design.getByRole('dialog', { name: 'Your resized copy is ready' }).waitFor({ state: 'detached' });
    });

    await t.test('D02 · guides and the safe area; an A4 print PDF trims at 210 × 297 mm with 3 mm bleed; the classroom PDF has no marks', async () => {
      const props = design.locator('.dz-props');
      await props.getByText('Show the safe area').click();
      await design.locator('.dz-safe').waitFor();
      await design.locator('.dz-pguide.v').first().waitFor();
      assert.equal(await design.locator('.dz-pguide').count(), 2, 'the cover keeps its two guides');
      await props.getByRole('button', { name: 'Add a guide across' }).click();
      await design.waitForFunction(() => document.querySelectorAll('.dz-pguide').length === 3);
      await props.getByRole('radio', { name: 'Millimetres' }).waitFor();
      assert.ok(await props.getByRole('textbox', { name: /Guide across the page, mm from the top/ }).first().isVisible());
      await shot(design, '5.02-D02-guides-safe-area');
      // Guides in millimetres or pixels.
      await props.getByRole('radio', { name: 'Pixels' }).click();
      assert.equal(await props.getByRole('textbox', { name: /Guide across the page, pixels from the top/ }).first().inputValue(), '200');
      await props.getByRole('radio', { name: 'Millimetres' }).click();
      assert.equal(await props.getByRole('textbox', { name: /Guide across the page, mm from the top/ }).first().inputValue(), '52.9');
      // A guide moves with the arrow keys, and stays with the page.
      const down = design.getByRole('separator', { name: /Guide down the page/ });
      await down.focus();
      await design.keyboard.press('ArrowRight');
      await design.waitForFunction(async (path) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        return (await getDoc(doc({}, path))).data()?.guides?.x?.[0] === 398;
      }, `sharedDocs/${id}/dpages/cover`);
      await design.keyboard.press('ArrowLeft');
      await design.waitForFunction(async (path) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        return (await getDoc(doc({}, path))).data()?.guides?.x?.[0] === 397;
      }, `sharedDocs/${id}/dpages/cover`);
      assert.deepEqual((await one(design, `sharedDocs/${id}/dpages/cover`)).guides, { x: [397], y: [200, 562] }, 'guides are kept with the page');
      // Locked guides can't be moved or removed; hidden ones don't show.
      await props.getByText('Lock guides').click();
      await design.waitForFunction(() => document.querySelectorAll('.dz-pguide.locked').length === 3);
      assert.equal(await props.getByRole('button', { name: 'Add a guide across' }).isDisabled(), true);
      assert.equal(await props.getByRole('button', { name: /Remove the guide down the page/ }).isDisabled(), true);
      assert.equal(await props.getByRole('textbox', { name: /Guide down the page/ }).isDisabled(), true, 'a locked guide can’t be moved from the settings either');
      assert.equal(await design.getByRole('separator', { name: /Guide down the page/ }).getAttribute('tabindex'), '-1', 'nor with the keyboard');
      await props.getByText('Lock guides').click();
      await props.getByText('Hide guides').click();
      await design.waitForFunction(() => document.querySelectorAll('.dz-pguide').length === 0);
      await props.getByText('Hide guides').click();
      await design.waitForFunction(() => document.querySelectorAll('.dz-pguide').length === 3);
      await design.waitForFunction(async (path) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        const pr = (await getDoc(doc({}, path))).data()?.print;
        return pr?.showSafe === true && !pr.guidesLocked && !pr.guidesHidden;
      }, `sharedDocs/${id}/dmeta/main`);
      // The background reaches the bleed: the corner of a print page with 3 mm bleed is the page colour.
      const corner = await design.evaluate(async () => {
        const r = await import('/src/design/render.ts');
        const x = await import('/src/design/exportPlan.ts');
        const page = { id: 'cover', order: 0, w: 794, h: 1123, bg: '#f3e3b5' };
        const b = x.bleedPx(page, 3);
        const c = r.pageCanvas(page, [], { imgs: new Map(), view: 'all', accent: '#c8764a', bleed: b }, 1);
        const d = c.getContext('2d').getImageData(0, 0, 1, 1).data;
        return { w: c.width, rgb: [...d.slice(0, 3)] };
      });
      assert.deepEqual(corner.rgb, [0xf3, 0xe3, 0xb5]);
      assert.equal(corner.w, Math.round(794 + 2 * 3 * 794 / 210));
      // Print PDF: trim, bleed and crop marks.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      const dialog = design.getByRole('dialog', { name: 'Choose pages and format' });
      await dialog.waitFor();
      await dialog.getByRole('radio', { name: /This page/ }).check();
      await dialog.getByText('A print shop').click();
      await dialog.getByText(/About .* (KB|MB)/).waitFor({ timeout: 30000 });
      await shot(design, '5.02-D02-print-pdf-options');
      const pdf = await download(design, () => dialog.getByRole('button', { name: 'Download the PDF' }).click());
      const doc = await PDFDocument.load(pdf.bytes);
      assert.equal(doc.getPageCount(), 1);
      const pg = doc.getPage(0);
      const box = (name) => pg.node.get(PDFName.of(name)).asArray().map((n) => n.asNumber());
      const trim = box('TrimBox');
      const bleed = box('BleedBox');
      const media = box('MediaBox');
      const close = (a, b) => assert.ok(Math.abs(a - b) < 0.05, `${a} ≈ ${b}`);
      close(trim[2] - trim[0], 210 * MM);
      close(trim[3] - trim[1], 297 * MM);
      close(bleed[2] - bleed[0], 216 * MM);
      close(bleed[3] - bleed[1], 303 * MM);
      close(trim[0] - bleed[0], 3 * MM);
      assert.ok(media[2] - media[0] > bleed[2] - bleed[0] + 10 * MM, 'room for crop marks outside the bleed');
      // Guides and the safe area are for the screen only: the print page has none of their colour.
      const [printed] = pdfPictures(doc);
      assert.deepEqual((await inspect(design, printed, 'image/jpeg', { has: [GUIDE, GREEN] })).has, [false, true], 'no guide in the print PDF');
      // The classroom PDF: just the page, no trim box, no bleed, no marks.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('radio', { name: /This page/ }).check();
      const plain = await download(design, () => dialog.getByRole('button', { name: 'Download the PDF' }).click());
      const pd = await PDFDocument.load(plain.bytes);
      const pm = pd.getPage(0).node.get(PDFName.of('MediaBox')).asArray().map((n) => n.asNumber());
      close(pm[2], 210 * MM);
      close(pm[3], 297 * MM);
      assert.equal(pd.getPage(0).node.get(PDFName.of('TrimBox')), undefined);
      assert.equal(pd.getPage(0).node.get(PDFName.of('BleedBox')), undefined);
      // The quick PDF in the menu is unchanged: every page, page-sized.
      const quick = await download(design, async () => {
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menuitem', { name: /^PDF/ }).click();
      });
      assert.equal((await PDFDocument.load(quick.bytes)).getPageCount(), 4);
    });

    await t.test('D03 · pages 1 and 3 of three: nothing of page 2 in the ZIP; a see-through PNG; missing pictures and fonts say so', async () => {
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      const dialog = design.getByRole('dialog', { name: 'Choose pages and format' });
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('1, 3');
      await dialog.getByRole('radio', { name: 'PNG' }).check();
      await dialog.getByText(/ZIP of 2 pictures/).waitFor();
      assert.equal(await dialog.locator('.dz-thumbs li.on').count(), 2);
      assert.equal(await dialog.locator('.dz-thumbs li.off canvas').count(), 0, 'pages left out are not drawn, even as thumbnails');
      await dialog.getByText(/About .* (KB|MB)/).waitFor({ timeout: 30000 });
      await shot(design, '5.02-D03-export-pages-1-3');
      const zip = await download(design, () => dialog.getByRole('button', { name: 'Download the ZIP' }).click());
      assert.match(zip.name, /\.zip$/);
      const entries = unzipSync(new Uint8Array(zip.bytes));
      assert.deepEqual(Object.keys(entries).sort(), ['01 Cover.png', '03 Practice.png']);
      for (const [name, bytes] of Object.entries(entries)) {
        const found = (await inspect(design, bytes, 'image/png', { has: [RED, GUIDE] })).has;
        assert.equal(found[0], false, `${name} has nothing from the answer key`);
        assert.equal(found[1], false, `${name} has no guides`);
      }
      assert.deepEqual((await inspect(design, entries['01 Cover.png'], 'image/png', { has: [GREEN] })).has, [true], 'the cover’s own picture is there');
      // The same two pages as a PDF: two pages, and nothing of the answer key in either.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('checkbox', { name: 'Page 2, Answer key' }).uncheck();
      await dialog.getByRole('checkbox', { name: 'Page 4, Word card' }).uncheck();
      assert.equal(await dialog.getByRole('textbox', { name: 'Pages to download' }).inputValue(), '1, 3', 'ticking pages writes the range');
      await dialog.getByText('2 of 4 pages').waitFor();
      const two = await download(design, () => dialog.getByRole('button', { name: 'Download the PDF' }).click());
      const twoDoc = await PDFDocument.load(two.bytes);
      assert.equal(twoDoc.getPageCount(), 2);
      const inside = pdfPictures(twoDoc);
      assert.equal(inside.length, 2, 'one picture for each page chosen');
      for (const jpg of inside) assert.deepEqual((await inspect(design, jpg, 'image/jpeg', { has: [RED] })).has, [false], 'nothing of the answer key in the PDF');
      // A page that isn't there, or a range that makes no sense, is said plainly and can't be downloaded.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('2-9');
      await dialog.getByRole('alert').getByText('Choose pages from 1 to 4.').waitFor();
      assert.equal(await dialog.getByRole('button', { name: /^Download/ }).isDisabled(), true);
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('one');
      await dialog.getByRole('alert').getByText('Write page numbers like 1, 3 or 2–4.').waitFor();
      // JPG: the quality chosen changes the file, and the size chosen its pixels.
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('1');
      await dialog.getByRole('radio', { name: 'JPG' }).check();
      await dialog.getByRole('combobox', { name: 'Size' }).selectOption('1');
      const quality = dialog.getByRole('slider', { name: 'Quality' });
      await quality.focus();
      await design.keyboard.press('End');
      await dialog.getByText('100%').waitFor();
      await dialog.getByText(/JPG · 794 × 1123 px/).waitFor();
      await dialog.getByText(/About .* (KB|MB)/).waitFor({ timeout: 30000 });
      const best = await download(design, () => dialog.getByRole('button', { name: 'Download the picture' }).click());
      assert.match(best.name, /\.jpg$/);
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('radio', { name: /This page/ }).check();
      await dialog.getByRole('radio', { name: 'JPG' }).check();
      await dialog.getByRole('combobox', { name: 'Size' }).selectOption('1');
      await dialog.getByRole('slider', { name: 'Quality' }).focus();
      await design.keyboard.press('Home');
      await dialog.getByText('50%').waitFor();
      const small = await download(design, () => dialog.getByRole('button', { name: 'Download the picture' }).click());
      assert.ok(small.bytes.length < best.bytes.length * 0.8, `quality 50 (${small.bytes.length}) is a smaller file than quality 100 (${best.bytes.length})`);
      const jpg = await inspect(design, best.bytes, 'image/jpeg', { has: [GREEN, RED] });
      assert.deepEqual([jpg.w, jpg.h, ...jpg.has], [794, 1123, true, false]);
      // A see-through PNG of page 3: the corner is clear, the white shape stays white.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('3');
      await dialog.getByRole('radio', { name: 'PNG' }).check();
      await dialog.getByText('See-through background').click();
      await dialog.getByRole('combobox', { name: 'Size' }).selectOption('1');
      const single = await download(design, () => dialog.getByRole('button', { name: 'Download the picture' }).click());
      const png = await inspect(design, single.bytes, 'image/png', { at: [[0, 0], [350, 500]] });
      assert.equal([png.w, png.h].join('×'), '794×1123');
      assert.equal(png.at[0][3], 0, 'the corner is see-through');
      assert.deepEqual(png.at[1], [255, 255, 255, 255], 'the white shape stays white');
      // A picture that can't load, and a font that can't: the teacher is told and can go on.
      await design.evaluate(async (id) => {
        const { doc, setDoc } = await import('/test/mock/firestore.ts');
        await setDoc(doc({}, `sharedDocs/${id}/dels/lost`), { page: 'practice', t: 'image', z: 5, x: 80, y: 700, w: 200, h: 150, img: 'not-there', iw: 300, ih: 200, name: 'the shop sign', alt: 'A shop sign' });
        await setDoc(doc({}, `sharedDocs/${id}/dels/odd`), { page: 'practice', t: 'text', z: 6, x: 80, y: 900, w: 400, h: 40, text: 'A note', size: 20, font: 'Classroom Missing Font' });
      }, id);
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await dialog.getByRole('textbox', { name: 'Pages to download' }).fill('3');
      const alert = dialog.locator('.dz-problem');
      await alert.getByText(/A picture hasn’t loaded \(the shop sign\)/).waitFor({ timeout: 30000 });
      await alert.getByText(/The font “Classroom Missing Font” couldn’t load/).waitFor({ timeout: 30000 });
      assert.equal(await dialog.getByRole('button', { name: 'Download the PDF' }).isDisabled(), true);
      await shot(design, '5.02-D03-missing-picture');
      await alert.getByRole('button', { name: 'Try again' }).click();
      await alert.getByRole('button', { name: 'Download anyway' }).click();
      const anyway = await download(design, () => dialog.getByRole('button', { name: 'Download the PDF' }).click());
      assert.equal((await PDFDocument.load(anyway.bytes)).getPageCount(), 1);
      await design.evaluate(async (id) => {
        const { doc, deleteDoc } = await import('/test/mock/firestore.ts');
        await deleteDoc(doc({}, `sharedDocs/${id}/dels/lost`));
        await deleteDoc(doc({}, `sharedDocs/${id}/dels/odd`));
      }, id);
    });

    await t.test('D04 · the grey caption near the edge is flagged, the warning takes you to it, and goes once it is put right', async () => {
      await design.getByRole('button', { name: 'Page 2, Answer key' }).click();
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      const drawer = design.locator('.dz-check-dr');
      const hardName = { name: /Hard to read: “Photo: the harbour”/ };
      const edgeName = { name: /Too near the edge: “Photo: the harbour”/ };
      const hard = drawer.getByRole('button', hardName);
      const edge = drawer.getByRole('button', edgeName);
      await hard.waitFor({ timeout: 30000 });
      await edge.waitFor();
      assert.equal(await drawer.getByRole('button', { name: /Cut off|Words are cut off/ }).count(), 0, 'the bubble’s words fit');
      // Choosing a warning selects its thing on its page.
      await hard.click();
      await design.locator('.dz-sel.one').waitFor();
      assert.equal(await design.getByRole('button', { name: 'Page 1, Cover' }).getAttribute('aria-current'), 'true', 'the warning took us to its page');
      assert.equal(await design.locator('.dz-props').getByText('Text', { exact: true }).count() > 0, true);
      await shot(design, '5.02-D04-check-drawer');
      await drawer.locator('li', { has: design.getByRole('button', edgeName) }).getByRole('button', { name: 'Move it inside' }).click();
      await drawer.locator('li', { has: design.getByRole('button', hardName) }).getByRole('button', { name: 'Make the words dark' }).click();
      await hard.waitFor({ state: 'detached', timeout: 15000 });
      await edge.waitFor({ state: 'detached', timeout: 15000 });
      const cap = await one(design, `sharedDocs/${id}/dels/caption`);
      assert.equal(cap.color, '#262420');
      assert.ok(cap.x >= 5 * 96 / 25.4 - 0.01 && cap.y + 32 <= 1123 - 5 * 96 / 25.4 + 0.01);
      // Greyscale, as on a black and white printer.
      await drawer.getByText('See it in greyscale').click();
      await design.locator('.dz-stage.grey').waitFor();
      await shot(design, '5.02-D04-check-fixed-greyscale');
      await drawer.getByText('See it in greyscale').click();
      // The other checks, each with a thing made to fail it: words cut off, a missing picture, a
      // blurry one, a label pointing off the page, a picture with no description, words out of order.
      await design.evaluate(async (id) => {
        const { doc, setDoc } = await import('/test/mock/firestore.ts');
        const add = (k, e) => setDoc(doc({}, `sharedDocs/${id}/dels/${k}`), { page: 'practice', ...e });
        await add('t-tight', { t: 'shape', shape: 'rect', z: 10, x: 80, y: 220, w: 120, h: 40, fill: '#ffffff', stroke: '#262420', sw: 2, text: 'A sentence that is far too long for its box', size: 24, color: '#262420' });
        await add('t-lost', { t: 'image', z: 11, x: 80, y: 700, w: 200, h: 150, img: 'not-there', iw: 300, ih: 200, name: 'the shop sign', alt: 'A shop sign' });
        await add('t-label', { t: 'label', z: 12, x: 560, y: 640, w: 160, h: 40, text: 'door', ax: 900, ay: 660, font: 'Fraunces', size: 18 });
        await add('t-noalt', { t: 'image', z: 13, x: 520, y: 760, w: 90, h: 60, img: 'green', iw: 600, ih: 400, name: 'the fruit stall' });
        await add('t-late', { t: 'text', z: 14, x: 80, y: 60, w: 400, h: 40, text: 'Read me first', size: 24, color: '#262420' });
      }, id);
      const warn = (name) => drawer.getByRole('button', { name });
      await warn(/Words are cut off: “A sentence that is far too long/).waitFor({ timeout: 30000 });
      await warn(/A picture is missing: the shop sign/).waitFor({ timeout: 30000 });
      await warn(/Off the page: “door”/).waitFor();
      await warn(/No description: the fruit stall/).waitFor();
      await warn(/Read in a different order: “Read me first”/).waitFor();
      await warn(/Blurry when printed: A picture/).first().waitFor();
      await drawer.getByText(/91 dots per inch at this size/).waitFor();
      // A warning is a button: Enter on it takes the keyboard user to the thing, on its page.
      await warn(/Off the page: “door”/).focus();
      await design.keyboard.press('Enter');
      await design.locator('button[aria-current="true"]').filter({ hasText: 'Practice' }).waitFor();
      await design.getByRole('status').filter({ hasText: 'Selected “door”, on page 3.' }).waitFor();
      await shot(design, '5.02-D04-check-every-rule');
      // Words put back in reading order; a picture marked as decoration is listed apart and no longer warned about.
      const row = (name) => drawer.locator('li', { has: design.getByRole('button', { name }) });
      await row(/Read in a different order/).getByRole('button', { name: 'Put them in reading order' }).click();
      await warn(/Read in a different order/).waitFor({ state: 'detached', timeout: 15000 });
      const z = async (k) => (await one(design, `sharedDocs/${id}/dels/${k}`)).z;
      assert.ok(await z('t-late') < await z('ex'), 'the words at the top are read first');
      await row(/No description: the fruit stall/).getByRole('button', { name: 'Mark as decoration' }).click();
      await warn(/No description: the fruit stall/).waitFor({ state: 'detached', timeout: 15000 });
      await drawer.getByRole('region', { name: 'Decoration' }).getByRole('button', { name: /the fruit stall/ }).waitFor();
      assert.equal((await one(design, `sharedDocs/${id}/dels/t-noalt`)).decorative, true);
      await design.evaluate(async (id) => {
        const { doc, deleteDoc } = await import('/test/mock/firestore.ts');
        for (const k of ['t-tight', 't-lost', 't-label', 't-noalt', 't-late']) await deleteDoc(doc({}, `sharedDocs/${id}/dels/${k}`));
      }, id);
      await warn(/Words are cut off/).waitFor({ state: 'detached', timeout: 15000 });
      await design.getByRole('button', { name: 'Page 1, Cover' }).click();
    });

    await t.test('D05 · twelve rows with café, a missing picture, a duplicate and a long definition: ten cards, then the two repaired', async () => {
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      // Go to the word card and open Make in bulk.
      await design.getByRole('button', { name: 'Page 4, Word card' }).click();
      await design.locator('.dz-props').getByText('Page 4', { exact: true }).waitFor();
      await design.locator('.dz-props').getByRole('button', { name: 'Make in bulk…' }).click();
      const dialog = design.getByRole('dialog', { name: 'Make in bulk' });
      await dialog.waitFor();
      const CSV = [
        'word,definition,picture',
        'apple,A round fruit with red or green skin.,apple.png',
        'café,A small place where you can buy drinks and simple meals.,cafe.png',
        'bicycle,A vehicle with two wheels that you ride by pushing pedals.,bicycle.png',
        '"kettle","An electric pot for boiling water, to make tea or coffee.",kettle.png',
        'umbrella,You hold it over your head when it rains.,umbrella.png',
        'owl,A bird that hunts at night.,owl.png',
        'library,"A building where you can read and borrow books, use the computers, study quietly and find newspapers.",library.png',
        'Apple,=HYPERLINK("http://example.com"),apple2.png',
        'scarf,You wear it round your neck when it is cold.,scarf.png',
        'tent,A shelter made of cloth that you sleep in when you go camping.,tent.png',
        'ladder,You climb it to reach high places.,ladder.png',
        'lemon,A sour yellow fruit.,lemon.png',
      ].join('\n');
      // A table pasted from a spreadsheet arrives with tabs between its cells.
      const sum = dialog.locator('.dz-bulk-sum');
      await dialog.getByRole('textbox', { name: /Paste from a spreadsheet/ }).fill('word\tdefinition\npear\tA sweet fruit, green or yellow.');
      await sum.getByText('1 ready · 0 need attention · 0 made').waitFor({ timeout: 30000 });
      assert.equal(await dialog.getByRole('textbox', { name: 'Row 1, definition' }).inputValue(), 'A sweet fruit, green or yellow.');
      // The same from a CSV file.
      await dialog.locator('input[type="file"][aria-label="A CSV file"]').setInputFiles({ name: 'words.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
      await dialog.getByRole('textbox', { name: 'Row 12, word' }).waitFor();
      assert.equal(await dialog.getByRole('textbox', { name: 'Row 2, word' }).inputValue(), 'café', 'accents arrive whole');
      const words = ['apple', 'cafe', 'bicycle', 'kettle', 'umbrella', 'library', 'apple2', 'scarf', 'tent', 'ladder', 'lemon'];
      const picture = (name, i) => solidPng(design, name + '.png', [20 + i * 18, 120, 200 - i * 12]);
      await dialog.locator('input[type="file"][accept="image/*"]').setInputFiles(await Promise.all(words.map(picture)));
      await dialog.getByText(/11 pictures added/).waitFor();
      await dialog.getByRole('combobox', { name: /Text: Take an umbrella\./ }).selectOption('definition');
      await sum.getByText('10 ready · 2 need attention · 0 made').waitFor({ timeout: 30000 });
      await dialog.getByText(/We can’t find the picture “owl.png”/).first().waitFor();
      await dialog.getByText(/Same “word” as row 1/).first().waitFor();
      assert.equal(await dialog.getByRole('textbox', { name: 'Row 8, definition' }).inputValue(), '=HYPERLINK("http://example.com")', 'a cell starting with = stays as it was typed');
      await dialog.getByText(/The longest row: row 7, “library”/).waitFor();
      await shot(design, '5.02-D05-bulk-review');
      // If saving the cards fails, none of them is added; trying again makes all ten.
      const pagesBefore = (await store(design, `sharedDocs/${id}/dpages`)).length;
      await faults(design, [{ op: 'batch', path: `sharedDocs/${id}/dpages`, count: 1, code: 'unavailable' }]);
      await dialog.getByRole('button', { name: 'Make 10 cards' }).click();
      const failed = dialog.getByRole('alert').getByText('We couldn’t make the cards just now. Check your connection and try again. Nothing was added.');
      await failed.waitFor({ timeout: 60000 });
      await inView(failed, 'what went wrong is in view, beside the buttons');
      assert.equal(await faultsLeft(design), 0);
      await faults(design, []);
      assert.equal((await store(design, `sharedDocs/${id}/dpages`)).length, pagesBefore, 'no card was added');
      await sum.getByText('10 ready · 2 need attention · 0 made').waitFor();
      const picturesKept = (await store(design, `sharedDocs/${id}/media`)).length;
      await dialog.getByRole('button', { name: 'Make 10 cards' }).click();
      await sum.getByText('0 ready · 2 need attention · 10 made').waitFor({ timeout: 60000 });
      // What was made is said beside the buttons, in view however long the table is.
      const made = dialog.getByRole('status').filter({ hasText: '10 cards made, after page 4. Put the other rows right, then make them too.' });
      await made.waitFor();
      await inView(made, 'what was made is in view, beside the buttons');
      assert.equal(await dialog.getByRole('alert').count(), 0, 'the earlier error has gone');
      assert.equal((await store(design, `sharedDocs/${id}/media`)).length, picturesKept, 'the pictures are not stored a second time');
      const first = (await store(design, `sharedDocs/${id}/dpages`)).filter((pg) => pg.bulk?.from === 'card');
      assert.equal(first.length, 10);
      const elsAfterFirst = (await store(design, `sharedDocs/${id}/dels`)).filter((e) => first.some((pg) => pg.id === e.page));
      // Each card holds its own row's word and nothing from another row.
      const wordOn = (els, pid) => els.find((e) => e.page === pid && e.t === 'text' && e.size === 44)?.text;
      const rows = CSV.split('\n').slice(1).map((l) => l.split(',')[0].replace(/"/g, ''));
      for (const pg of first) assert.equal(wordOn(elsAfterFirst, pg.id), rows[pg.bulk.row], `card for row ${pg.bulk.row + 1}`);
      await dialog.getByRole('textbox', { name: 'Row 4, word' }).scrollIntoViewIfNeeded();
      await design.mouse.move(8, 8);
      await shot(design, '5.02-D05-bulk-made');
      // Repair the two rows: a new word for the duplicate, and the owl's picture.
      await dialog.getByRole('textbox', { name: 'Row 8, word' }).fill('pear');
      await dialog.locator('input[type="file"][accept="image/*"]').setInputFiles([await picture('owl', 12)]);
      await sum.getByText('2 ready · 0 need attention · 10 made').waitFor({ timeout: 30000 });
      assert.equal(await dialog.getByRole('textbox', { name: 'Row 1, word' }).isDisabled(), true, 'rows already made can’t be changed');
      await dialog.getByRole('button', { name: 'Make 2 cards' }).click();
      await sum.getByText('0 ready · 0 need attention · 12 made').waitFor({ timeout: 60000 });
      const all = (await store(design, `sharedDocs/${id}/dpages`)).filter((pg) => pg.bulk?.from === 'card');
      assert.equal(all.length, 12);
      const elsNow = await store(design, `sharedDocs/${id}/dels`);
      assert.deepEqual(elsNow.filter((e) => first.some((pg) => pg.id === e.page)), elsAfterFirst, 'the ten cards already made are untouched');
      const repaired = all.filter((pg) => !first.some((f) => f.id === pg.id));
      assert.deepEqual(repaired.map((pg) => wordOn(elsNow, pg.id)).sort(), ['owl', 'pear']);
      // A cell that starts with = is words on the card, exactly as typed, never worked out.
      const pear = all.find((pg) => wordOn(elsNow, pg.id) === 'pear');
      assert.equal(elsNow.find((e) => e.page === pear.id && e.t === 'text' && e.size !== 44).text, '=HYPERLINK("http://example.com")');
      const cafe = all.find((pg) => wordOn(elsNow, pg.id) === 'café');
      assert.ok(cafe && elsNow.some((e) => e.page === cafe.id && e.t === 'image' && e.img), 'café keeps its accent and its picture');
      // The cards follow the word card in their rows' order.
      const order = (await store(design, `sharedDocs/${id}/dpages`)).sort((a, b) => a.order - b.order);
      assert.deepEqual(order.slice(0, 4).map((pg) => pg.id), ['cover', 'key', 'practice', 'card']);
      assert.deepEqual(order.slice(4).map((pg) => pg.bulk.row), [...Array(12).keys()]);
      await inView(dialog.getByRole('status').filter({ hasText: '2 cards made, after page 4.' }), 'the second making is reported too');
      await design.mouse.move(8, 8);
      await shot(design, '5.02-D05-bulk-done');
      await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
    });

    await t.test('Phone and 200% zoom: every window is a sheet that fits, with its main button in reach', async () => {
      await design.setViewportSize({ width: 390, height: 844 });
      await design.getByRole('button', { name: 'Page 1, Cover' }).waitFor();
      await design.waitForTimeout(500);
      // Choose pages and format.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      const exportWin = design.getByRole('dialog', { name: 'Choose pages and format' });
      await exportWin.waitFor();
      await exportWin.getByText(/About .* (KB|MB)/).waitFor({ timeout: 30000 });
      await design.waitForTimeout(400);
      await fitsScreen(design, exportWin, 'Choose pages and format');
      await shot(design, '5.02-D03-export-phone');
      await design.keyboard.press('Escape');
      await exportWin.waitFor({ state: 'detached' });
      // Page settings, with margins and guides, from the page's menu.
      await design.getByRole('button', { name: 'Page 1, Cover' }).click({ button: 'right' });
      await design.getByRole('menuitem', { name: /Page settings/ }).click();
      const sheet = design.locator('.dz-props.sheet');
      await sheet.getByText('Margins and guides').waitFor();
      await sheet.getByText('Show the safe area').scrollIntoViewIfNeeded();
      assert.equal(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth <= 1), true, 'the settings fit across the phone');
      await design.waitForTimeout(300);
      await shot(design, '5.02-D02-guides-phone');
      await sheet.getByRole('button', { name: 'Close' }).click();
      // Make a resized copy.
      await design.getByRole('button', { name: 'Page 1, Cover' }).click({ button: 'right' });
      await design.getByRole('menuitem', { name: /Make a resized copy/ }).click();
      const resizeWin = design.getByRole('dialog', { name: 'Make a resized copy' });
      await resizeWin.waitFor();
      await design.waitForTimeout(400);
      await fitsScreen(design, resizeWin, 'Make a resized copy');
      await shot(design, '5.02-D01-resize-phone');
      await design.keyboard.press('Escape');
      await resizeWin.waitFor({ state: 'detached' });
      // Make in bulk: each row of the table is a card of its own on a phone.
      await design.getByRole('button', { name: 'Page 4, Word card' }).click({ button: 'right' });
      await design.getByRole('menuitem', { name: /Make in bulk/ }).click();
      const bulkWin = design.getByRole('dialog', { name: 'Make in bulk' });
      await bulkWin.waitFor();
      await bulkWin.getByRole('textbox', { name: /Paste from a spreadsheet/ }).fill('word,definition\nplum,A small purple fruit.\napple,A round fruit.');
      await bulkWin.locator('.dz-bulk-sum').getByText('1 ready · 0 need attention · 1 made').waitFor({ timeout: 30000 });
      await design.waitForTimeout(400);
      await fitsScreen(design, bulkWin, 'Make in bulk');
      // Making the card: what was made is said above the two buttons, which stay side by side in reach.
      await bulkWin.getByRole('button', { name: 'Make 1 card' }).click();
      const madeNote = bulkWin.getByRole('status').filter({ hasText: '1 card made, after page 4.' });
      await madeNote.waitFor({ timeout: 60000 });
      await bulkWin.locator('.dz-bulk-sum').getByText('0 ready · 0 need attention · 2 made').waitFor();
      await inView(madeNote, 'on a phone, what was made is in view above the buttons');
      await fitsScreen(design, bulkWin, 'Make in bulk, after making');
      await bulkWin.getByRole('textbox', { name: 'Row 1, word' }).scrollIntoViewIfNeeded();
      await shot(design, '5.02-D05-bulk-phone');
      await design.keyboard.press('Escape');
      await bulkWin.waitFor({ state: 'detached' });
      // Check: choosing a warning closes the sheet so the thing can be seen.
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      const drawer = design.locator('.dz-check-dr');
      await drawer.getByRole('button', { name: /Blurry when printed/ }).first().waitFor({ timeout: 30000 });
      await design.waitForTimeout(300);
      await shot(design, '5.02-D04-check-phone');
      await drawer.getByRole('button', { name: /Blurry when printed/ }).first().click();
      await drawer.waitFor({ state: 'hidden' });
      await design.locator('.dz-sel.one').waitFor();
      // A small window, as at 200% zoom on a laptop: the windows scroll and keep their buttons in view.
      await design.setViewportSize({ width: 720, height: 450 });
      await design.waitForTimeout(400);
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      await exportWin.waitFor();
      await design.waitForTimeout(400);
      await fitsScreen(design, exportWin, 'Choose pages and format at 200%');
      await exportWin.getByText('A print shop').click();
      await exportWin.getByRole('checkbox', { name: /Crop marks/ }).scrollIntoViewIfNeeded();
      await fitsScreen(design, exportWin, 'The print options at 200%');
      await design.keyboard.press('Escape');
      await exportWin.waitFor({ state: 'detached' });
      await design.setViewportSize({ width: 1440, height: 900 });
    });

    // Every new part of the screen, as a teacher meets it, against WCAG 2 A and AA.
    const everyPart = async (theme) => {
      await design.waitForTimeout(400);
      // Margins and guides, in the page's settings.
      await design.getByRole('button', { name: 'Page 1, Cover' }).click();
      const props = design.locator('.dz-props');
      await props.getByText('Margins and guides').waitFor();
      await axeClean(design, '.dz-props', `the page settings (${theme})`);
      // Make a resized copy, with things to check listed.
      await props.getByRole('button', { name: 'Make a resized copy…' }).click();
      const resizeWin = design.getByRole('dialog', { name: 'Make a resized copy' });
      await resizeWin.getByRole('radio', { name: /Square/ }).check();
      await resizeWin.locator('.dz-warn-list, .dz-ok').first().waitFor({ timeout: 30000 });
      await axeClean(design, '.dz-win', `Make a resized copy (${theme})`);
      if (theme === 'dark') await shot(design, '5.02-D01-resize-dark');
      await design.keyboard.press('Escape');
      await resizeWin.waitFor({ state: 'detached' });
      // Choose pages and format, with a print shop's options showing.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      const exportWin = design.getByRole('dialog', { name: 'Choose pages and format' });
      await exportWin.getByText(/About .* (KB|MB)/).waitFor({ timeout: 30000 });
      await exportWin.getByText('A print shop').click();
      await exportWin.getByRole('checkbox', { name: /Crop marks/ }).waitFor();
      await exportWin.getByRole('textbox', { name: 'Pages to download' }).fill('1, 3');
      await exportWin.getByText('2 of ', { exact: false }).first().waitFor();
      await axeClean(design, '.dz-win', `Choose pages and format (${theme})`);
      if (theme === 'dark') await shot(design, '5.02-D03-export-dark');
      // A range that can't be: the reason is read out and passes too.
      await exportWin.getByRole('textbox', { name: 'Pages to download' }).fill('99');
      await exportWin.getByRole('alert').getByText(/Choose pages from 1 to/).waitFor();
      await axeClean(design, '.dz-win', `Choose pages and format, with a range that can’t be (${theme})`);
      await design.keyboard.press('Escape');
      await exportWin.waitFor({ state: 'detached' });
      // Make in bulk, with rows ready, made and needing attention.
      await design.getByRole('button', { name: 'Page 4, Word card' }).click();
      await props.getByRole('button', { name: 'Make in bulk…' }).click();
      const bulkWin = design.getByRole('dialog', { name: 'Make in bulk' });
      await bulkWin.getByRole('textbox', { name: /Paste from a spreadsheet/ }).fill('word,definition,picture\nplum,A small purple fruit.,\napple,A round fruit.,\nfig,,fig.png\nkiwi,A small green fruit.,https://pictures.example/kiwi.png');
      await bulkWin.locator('.dz-bulk-sum').getByText('1 ready · 1 needs attention · 2 made').waitFor({ timeout: 30000 });
      await axeClean(design, '.dz-win', `Make in bulk (${theme})`);
      if (theme === 'dark') {
        await bulkWin.getByRole('textbox', { name: 'Row 1, word' }).scrollIntoViewIfNeeded();
        await design.mouse.move(8, 8);
        await shot(design, '5.02-D05-bulk-dark');
      }
      await design.keyboard.press('Escape');
      await bulkWin.waitFor({ state: 'detached' });
      // Check before printing, with warnings listed.
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      await design.locator('.dz-check-dr').getByRole('button', { name: /Blurry when printed/ }).first().waitFor({ timeout: 30000 });
      await axeClean(design, '.dz-drawer', `Check before printing (${theme})`);
      if (theme === 'dark') await shot(design, '5.02-D04-check-dark');
      await design.getByRole('button', { name: 'Check', exact: true }).click();
    };
    await t.test('Accessibility: the page settings, each window and the Check drawer pass WCAG 2 A and AA', () => everyPart('light'));

    await t.test('Dark theme: the same parts are as readable, and pass WCAG 2 A and AA', async () => {
      await design.evaluate(() => localStorage.setItem('ll.theme', 'dark'));
      await design.reload();
      await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
      assert.equal(await design.evaluate(() => document.documentElement.dataset.theme), 'dark');
      try {
        await everyPart('dark');
        // The words in a window are light on its dark panel, not the light theme's ink.
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
        const exportWin = design.getByRole('dialog', { name: 'Choose pages and format' });
        const lum = (rgb) => { const [r, g, b] = rgb.match(/[\d.]+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
        const colours = await exportWin.evaluate((d) => ({ words: getComputedStyle(d.querySelector('.dz-radios > label')).color, panel: getComputedStyle(d).backgroundColor, well: getComputedStyle(d.querySelector('.dz-thumbs')).backgroundColor, field: getComputedStyle(d.querySelector('.dz-pick-range input[type="text"]')).backgroundColor }));
        assert.ok(lum(colours.words) > 0.7, `the words are light (${colours.words})`);
        for (const k of ['panel', 'well', 'field']) assert.ok(lum(colours[k]) < 0.25, `the ${k} is dark (${colours[k]})`);
        await design.keyboard.press('Escape');
        await exportWin.waitFor({ state: 'detached' });
      } finally {
        await design.evaluate(() => localStorage.removeItem('ll.theme'));
        await design.reload();
        await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
      }
    });

    await t.test('A learner who can edit the design can make in bulk, and is not offered a resized copy (a new file)', async () => {
      // The teacher shares the design with a learner, to edit.
      await design.goto(`${base}/dev.html?as=Mia`);
      await design.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return sessionStorage.getItem('mockuid') !== 'teacher1'; }, null, { timeout: 60000 });
      await design.evaluate((id) => {
        const fs = JSON.parse(localStorage.getItem('mockfs'));
        const uid = sessionStorage.getItem('mockuid');
        const d = fs['sharedDocs/' + id];
        d.members = { ...(d.members || {}), [uid]: { role: 'edit', name: 'Mia' } };
        d.memberIds = [...new Set([...(d.memberIds || []), uid])];
        localStorage.setItem('mockfs', JSON.stringify(fs));
      }, id);
      try {
        await design.goto(`${base}/doc/${id}`);
        await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
        await design.getByRole('button', { name: 'Page 1, Cover' }).click();
        const props = design.locator('.dz-props');
        await props.getByRole('button', { name: 'Make in bulk…' }).waitFor();
        assert.equal(await props.getByRole('button', { name: 'Make a resized copy…' }).count(), 0, 'no resized copy in the page settings');
        await design.getByRole('button', { name: 'Page 1, Cover' }).click({ button: 'right' });
        await design.getByRole('menuitem', { name: /Make in bulk/ }).waitFor();
        assert.equal(await design.getByRole('menuitem', { name: /Make a resized copy/ }).count(), 0, 'no resized copy in the page’s menu');
        await design.keyboard.press('Escape');
        // Download has no page and format window for a learner either: the plain downloads stay.
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menu').waitFor();
        assert.equal(await design.getByRole('menuitem', { name: /Choose pages and format/ }).count(), 0);
        await design.keyboard.press('Escape');
      } finally {
        await design.goto(`${base}/dev.html?as=teacher`);
        await design.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return sessionStorage.getItem('mockuid') === 'teacher1'; }, null, { timeout: 60000 });
      }
    });
    await t.test('Editing together: a colleague’s change shows in the open windows, and a card they have just made is not made twice', async () => {
      await design.goto(`${base}/doc/${id}`);
      await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
      // The first window stands in for a colleague with the same design open: what it writes reaches this one as it would from their computer.
      const theirs = (path, data) => p.evaluate(async ({ path, data }) => {
        const { doc, setDoc } = await import('/test/mock/firestore.ts');
        await setDoc(doc({}, path), data, { merge: true });
      }, { path, data });
      const root = `sharedDocs/${id}`;
      // Check before printing: they drag the caption to the edge, and the warning appears here; they put it back, and it goes.
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      const drawer = design.locator('.dz-check-dr');
      await drawer.getByRole('button', { name: /Blurry when printed/ }).first().waitFor({ timeout: 30000 });
      const edge = drawer.getByRole('button', { name: /Too near the edge: “Photo: the harbour”/ });
      assert.equal(await edge.count(), 0);
      const cap = await one(design, `${root}/dels/caption`);
      await theirs(`${root}/dels/caption`, { x: 2, y: 1088 });
      await edge.waitFor({ timeout: 30000 });
      await theirs(`${root}/dels/caption`, { x: cap.x, y: cap.y });
      await edge.waitFor({ state: 'detached', timeout: 30000 });
      await design.getByRole('button', { name: 'Check', exact: true }).click();
      // Choose pages and format: they rename page 3, and the page chosen here keeps its place under its new name.
      await design.getByRole('button', { name: 'Download', exact: true }).click();
      await design.getByRole('menuitem', { name: /Choose pages and format/ }).click();
      const exportWin = design.getByRole('dialog', { name: 'Choose pages and format' });
      await exportWin.getByRole('textbox', { name: 'Pages to download' }).fill('1, 3');
      await exportWin.getByRole('checkbox', { name: 'Page 3, Practice' }).waitFor();
      await theirs(`${root}/dpages/practice`, { name: 'Prices' });
      const renamed = exportWin.getByRole('checkbox', { name: 'Page 3, Prices' });
      await renamed.waitFor({ timeout: 30000 });
      assert.equal(await renamed.isChecked(), true);
      assert.equal(await exportWin.getByRole('textbox', { name: 'Pages to download' }).inputValue(), '1, 3');
      await theirs(`${root}/dpages/practice`, { name: 'Practice' });
      await design.keyboard.press('Escape');
      await exportWin.waitFor({ state: 'detached' });
      // Make in bulk: while the table is open here, they make the card for “grape”. Its row is made, and can’t be made again.
      await design.getByRole('button', { name: 'Page 4, Word card' }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Make in bulk…' }).click();
      const bulkWin = design.getByRole('dialog', { name: 'Make in bulk' });
      await bulkWin.getByRole('textbox', { name: /Paste from a spreadsheet/ }).fill('word,definition,picture\ngrape,A small round fruit that grows in bunches.,https://pictures.example/grape.png');
      const sum = bulkWin.locator('.dz-bulk-sum');
      await sum.getByText('1 ready · 0 need attention · 0 made').waitFor({ timeout: 30000 });
      const cards = async () => (await store(design, `${root}/dpages`)).filter((pg) => pg.bulk?.from === 'card');
      const before = (await cards()).length;
      await theirs(`${root}/dpages/theirgrape`, { order: 99, w: 559, h: 397, bg: '#ffffff', name: 'grape', bulk: { from: 'card', key: 'grape', row: 0 } });
      await sum.getByText('0 ready · 0 need attention · 1 made').waitFor({ timeout: 30000 });
      assert.equal(await bulkWin.getByRole('button', { name: 'Make the cards' }).isDisabled(), true, 'nothing is left to make');
      assert.equal(await bulkWin.getByRole('textbox', { name: 'Row 1, word' }).isDisabled(), true, 'their card’s row can’t be changed here');
      assert.equal((await cards()).length, before + 1, 'one card for grape, theirs');
      await design.keyboard.press('Escape');
      await bulkWin.waitFor({ state: 'detached' });
      // A resized copy takes the design as it is now, with their change in it, and leaves their page alone.
      await theirs(`${root}/dels/title`, { text: 'At the Saturday market' });
      await design.getByRole('button', { name: 'Page 1, Cover' }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Make a resized copy…' }).click();
      const resizeWin = design.getByRole('dialog', { name: 'Make a resized copy' });
      await resizeWin.getByRole('radio', { name: /^A3/ }).check();
      await resizeWin.getByRole('radio', { name: /^Only page 1/ }).check();
      const filesBefore = await files();
      await resizeWin.getByRole('button', { name: 'Make the copy' }).click();
      await design.getByRole('dialog', { name: 'Your resized copy is ready' }).waitFor({ timeout: 60000 });
      assert.equal(await files(), filesBefore + 1);
      const copies = (await store(design, 'sharedDocs')).filter((d) => !d.deletedAt && d.id !== id && /A3/.test(d.title || ''));
      const copy = copies.at(-1);
      const copied = await store(design, `sharedDocs/${copy.id}/dels`);
      assert.ok(copied.some((e) => e.text === 'At the Saturday market'), 'the copy has their change');
      assert.equal((await one(design, `${root}/dels/title`)).text, 'At the Saturday market', 'and the design keeps it');
      assert.deepEqual(Object.keys(copy.members || {}), [], 'the copy is only its maker’s');
      await design.getByRole('dialog', { name: 'Your resized copy is ready' }).getByRole('button', { name: 'Close', exact: true }).last().click();
    });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server?.kill();
  }
});
