// Designer 5.02 (D06–D10) in the mock app: styles and team templates, layers and pages, saved versions
// and comments, pages brought in from a PDF, and cutting out the subject of a picture.
// Run: node --test test/designer-reuse-tools.mjs. It starts the mock app on DESIGNER_REUSE_PORT (5311),
// or uses one already running there. DESIGNER_REUSE_SHOTS=<folder> also saves screenshots.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import test from 'node:test';
import { chromium } from 'playwright';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';

const port = Number(process.env.DESIGNER_REUSE_PORT || 5311);
const base = `http://127.0.0.1:${port}`;
const SHOTS = process.env.DESIGNER_REUSE_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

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

// Six A4 pages, each with a heading and body text in the design's styles and a locked logo. Page 1
// also has a market photo behind two text boxes and a hidden decorative band; page 2 a picture of a
// red ball on white, to cut out.
async function seed(page) {
  return page.evaluate(async () => {
    const { doc, setDoc, getDocs, collection, deleteDoc } = await import('/test/mock/firestore.ts');
    const id = location.pathname.split('/').at(-1);
    const root = 'sharedDocs/' + id;
    const pic = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'));
      return c.toDataURL('image/png');
    };
    for (const p of (await getDocs(collection({}, root + '/dpages'))).docs) await deleteDoc(doc({}, root + '/dpages/' + p.id));
    for (const e of (await getDocs(collection({}, root + '/dels'))).docs) await deleteDoc(doc({}, root + '/dels/' + e.id));
    const media = {
      logo: pic(120, 60, (g) => ((g.fillStyle = '#3667a6'), g.fillRect(0, 0, 120, 60))),
      photo: pic(600, 400, (g) => ((g.fillStyle = '#22aa44'), g.fillRect(0, 0, 600, 400))),
      ball: pic(300, 240, (g) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 300, 240);
        g.fillStyle = '#d92020';
        g.beginPath();
        g.arc(150, 120, 70, 0, Math.PI * 2);
        g.fill();
      }),
    };
    for (const [k, data] of Object.entries(media)) await setDoc(doc({}, root + '/media/' + k), { data, type: 'image/png', size: data.length });
    const topics = ['At the market', 'At the station', 'At the café', 'At the doctor’s', 'At the bank', 'At the library'];
    for (let i = 0; i < 6; i++) {
      const p = 'p' + (i + 1);
      await setDoc(doc({}, `${root}/dpages/${p}`), { order: i, w: 794, h: 1123, bg: '#ffffff', name: topics[i] });
      await setDoc(doc({}, `${root}/dels/${p}-head`), { page: p, t: 'text', z: 3, x: 80, y: 120, w: 560, h: 41, text: topics[i], style: 'heading', font: 'Karla', size: 34, bold: true, lh: 1.2, color: '#262420' });
      await setDoc(doc({}, `${root}/dels/${p}-body`), { page: p, t: 'text', z: 4, x: 80, y: 780, w: 600, h: 60, text: 'Read the words. Then talk to a partner.', style: 'body', font: 'Fraunces', size: 20, lh: 1.5, color: '#262420' });
      await setDoc(doc({}, `${root}/dels/${p}-logo`), { page: p, t: 'image', z: 5, x: 660, y: 40, w: 100, h: 50, img: 'logo', iw: 120, ih: 60, locked: true, name: 'School logo' });
    }
    await setDoc(doc({}, `${root}/dels/photo`), { page: 'p1', t: 'image', z: 1, x: 80, y: 220, w: 634, h: 420, img: 'photo', iw: 600, ih: 400, name: 'Market photo', alt: 'A market stall' });
    await setDoc(doc({}, `${root}/dels/over1`), { page: 'p1', t: 'text', z: 6, x: 120, y: 260, w: 300, h: 30, text: 'Apples', font: 'Karla', size: 24, color: '#ffffff' });
    await setDoc(doc({}, `${root}/dels/over2`), { page: 'p1', t: 'text', z: 7, x: 120, y: 560, w: 300, h: 30, text: 'Pears', font: 'Karla', size: 24, color: '#ffffff' });
    await setDoc(doc({}, `${root}/dels/deco`), { page: 'p1', t: 'shape', shape: 'rect', z: 8, x: 0, y: 1000, w: 794, h: 123, fill: '#ff00ff', hidden: true, name: 'Decoration band' });
    await setDoc(doc({}, `${root}/dels/ball`), { page: 'p2', t: 'image', z: 2, x: 200, y: 300, w: 300, h: 240, img: 'ball', iw: 300, ih: 240, name: 'Red ball' });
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
const write = (page, path, data) => page.evaluate(async ({ path, data }) => {
  const { doc, setDoc } = await import('/test/mock/firestore.ts');
  await setDoc(doc({}, path), data, { merge: true });
}, { path, data });
// Opens a drawer from the rail, leaving it open if it already is.
async function drawerOf(page, name) {
  const b = page.getByRole('button', { name, exact: true });
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  return page.locator('.dz-drawer');
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
async function download(page, click) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
}
// Whether a colour is anywhere in a picture, read in the browser.
const hasColour = (page, bytes, type, [r, g, b, tol = 30]) => page.evaluate(async ({ b64, type, r, g, b, tol }) => {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const bmp = await createImageBitmap(new Blob([u8], { type }));
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - r) < tol && Math.abs(d[i + 1] - g) < tol && Math.abs(d[i + 2] - b) < tol) return true;
  return false;
}, { b64: Buffer.from(bytes).toString('base64'), type, r, g, b, tol });
// The alpha of points in a picture kept in the design's media.
const alphaAt = (page, id, img, pts) => page.evaluate(async ({ id, img, pts }) => {
  const { getDoc, doc } = await import('/test/mock/firestore.ts');
  const data = (await getDoc(doc({}, `sharedDocs/${id}/media/${img}`))).data().data;
  const im = new Image();
  im.src = data;
  await im.decode();
  const c = document.createElement('canvas');
  c.width = im.naturalWidth;
  c.height = im.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  return pts.map(([fx, fy]) => g.getImageData(Math.floor(fx * (c.width - 1)), Math.floor(fy * (c.height - 1)), 1, 1).data[3]);
}, { id, img, pts });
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
// A window on the screen: no wider than it, nothing pushed off sideways, and its main button in view.
async function fitsScreen(dialog, what) {
  const r = await dialog.evaluate((d) => {
    const b = d.getBoundingClientRect();
    const go = d.querySelector('.dialog-actions .btn.primary')?.getBoundingClientRect() ?? b;
    return { left: b.left, right: b.right, sideways: d.scrollWidth - d.clientWidth, goTop: go.top, goBottom: go.bottom, vw: window.innerWidth, vh: window.innerHeight };
  });
  assert.ok(r.left >= -0.5 && r.right <= r.vw + 0.5, `${what}: the window fits across the screen`);
  assert.ok(r.sideways <= 1, `${what}: nothing is pushed off sideways`);
  assert.ok(r.goTop >= 0 && r.goBottom <= r.vh + 0.5, `${what}: the main button is in view`);
}

// A PNG of one colour, made in Node.
function solidPng(w, h, [r, g, b]) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// A PDF made for the test: a heading in a sans face, a paragraph in a serif face, a picture on a
// plain page, a table of ruled lines, a link, and a second page that is a scan (one big picture).
async function samplePdf() {
  const pdf = await PDFDocument.create();
  const sans = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const png = await pdf.embedPng(solidPng(16, 16, [54, 103, 166]));
  const scanPng = await pdf.embedPng(solidPng(60, 84, [236, 235, 231]));
  const p = pdf.addPage([595.28, 841.89]);
  p.drawText('Shopping list', { x: 56, y: 760, size: 26, font: sans, color: rgb(0.15, 0.14, 0.13) });
  p.drawText('Write the prices next to each thing.', { x: 56, y: 720, size: 12, font: serif });
  p.drawText('Then ask your partner what they paid.', { x: 56, y: 704, size: 12, font: serif });
  p.drawImage(png, { x: 360, y: 560, width: 160, height: 120 });
  for (let i = 0; i < 4; i++) p.drawLine({ start: { x: 56, y: 480 - i * 24 }, end: { x: 300, y: 480 - i * 24 }, thickness: 0.8 });
  p.drawText('Listen to the shop assistant', { x: 56, y: 300, size: 12, font: serif, color: rgb(0.2, 0.4, 0.65) });
  const link = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [56, 296, 230, 312], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/listen') } });
  p.node.set(PDFName.of('Annots'), pdf.context.obj([pdf.context.register(link)]));
  const scan = pdf.addPage([595.28, 841.89]);
  scan.drawImage(scanPng, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return Buffer.from(await pdf.save());
}

test('Designer reuse tools: styles and team templates, layers and pages, versions and comments, PDF pages and cut-outs', { timeout: 900000 }, async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
    const p = await ctx.newPage();
    const errors = [];
    await p.goto(`${base}/dev.html?seed&as=teacher`);
    await p.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
    await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
    // A colleague, Sam, who is a teacher too.
    await p.evaluate(async () => {
      const auth = JSON.parse(localStorage.getItem('mockauth') || '{}');
      auth.teacher2 = { uid: 'teacher2', email: 'sam@example.com', displayName: 'Sam' };
      localStorage.setItem('mockauth', JSON.stringify(auth));
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'users', 'teacher2'), { role: 'teacher', displayName: 'Sam', email: 'sam@example.com' });
    });
    await p.goto(base + '/design');
    await p.getByRole('button', { name: /New design/ }).click(); await p.waitForURL(/\/doc\//); // it opens in this tab; the test goes on in a tab of its own
    const [design] = await Promise.all([ctx.waitForEvent('page'), p.evaluate(() => void window.open(location.href, '_blank'))]); await p.goBack();
    design.on('pageerror', (e) => errors.push(e.message));
    await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
    const id = await seed(design);
    await design.reload();
    await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
    const root = `sharedDocs/${id}`;
    const step = (name, fn) => t.test(name, async () => {
      try {
        await fn();
      } catch (e) {
        if (SHOTS) await design.screenshot({ path: `${SHOTS}/failed-${name.slice(0, 3)}.png` }).catch(() => {});
        throw e;
      }
    });
    const els = async () => Object.fromEntries((await store(design, `${root}/dels`)).map((e) => [e.id, e]));
    const as = async (page, uid) => {
      await page.goto(`${base}/dev.html`);
      await page.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 60000 });
      await page.evaluate((uid) => sessionStorage.setItem('mockuid', uid), uid);
    };
    const share = (uid, role, name) => design.evaluate(({ id, uid, role, name }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const d = fs['sharedDocs/' + id];
      d.members = { ...(d.members || {}), [uid]: { role, name } };
      d.memberIds = [...new Set([...(d.memberIds || []), uid])];
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { id, uid, role, name });

    await step('D06 · the heading style changes on all six pages in one step; body and locked logos stay; one Undo puts every heading back', async () => {
      const before = await els();
      const drawer = await drawerOf(design, 'Styles');
      await drawer.getByRole('heading', { name: 'Styles', exact: true }).waitFor();
      await drawer.getByText('6 boxes, 6 pages').first().waitFor();
      await drawer.getByRole('button', { name: 'More for the style Heading' }).click();
      await design.getByRole('menuitem', { name: /Change the style/ }).click();
      const form = drawer.locator('.dz-st-form');
      await form.getByRole('button', { name: 'Font' }).click();
      await design.getByRole('option', { name: 'Lexend', exact: true }).click();
      await form.getByLabel('Size').fill('40');
      await shot(design, '5.02-D06-change-heading-style');
      await form.getByRole('button', { name: 'Save and change 6 boxes' }).click();
      await design.waitForFunction(async (root) => {
        const { getDocs, collection } = await import('/test/mock/firestore.ts');
        return (await getDocs(collection({}, root + '/dels'))).docs.filter((d) => d.data().style === 'heading' && d.data().font === 'Lexend' && d.data().size === 40).length === 6;
      }, root, { timeout: 30000 });
      const after = await els();
      for (let i = 1; i <= 6; i++) {
        assert.equal(after[`p${i}-head`].font, 'Lexend');
        assert.deepEqual(after[`p${i}-body`], before[`p${i}-body`], `the body on page ${i} is unchanged`);
        assert.deepEqual(after[`p${i}-logo`], before[`p${i}-logo`], `the locked logo on page ${i} is unchanged`);
      }
      assert.equal((await one(design, `${root}/dmeta/main`)).styles.heading.font, 'Lexend', 'the style is kept with the design');
      await shot(design, '5.02-D06-styles-drawer');
      await axeClean(design, '.dz-drawer', 'the Styles drawer');
      // One Undo puts all six back.
      await design.getByRole('button', { name: 'Undo', exact: true }).click();
      await design.waitForFunction(async (root) => {
        const { getDocs, collection } = await import('/test/mock/firestore.ts');
        return (await getDocs(collection({}, root + '/dels'))).docs.filter((d) => d.data().style === 'heading' && d.data().font === 'Karla' && d.data().size === 34).length === 6;
      }, root, { timeout: 30000 });
      const undone = await els();
      for (let i = 1; i <= 6; i++) assert.deepEqual(undone[`p${i}-head`], before[`p${i}-head`], `heading ${i} is back as it was`);
      // The style goes back with them, so the headings still match it and new headings look the same.
      await design.waitForFunction(async (root) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        return (await getDoc(doc({}, root + '/dmeta/main'))).data()?.styles?.heading?.font !== 'Lexend';
      }, root, { timeout: 30000 });
      const layersNow = await drawerOf(design, 'Layers');
      await layersNow.getByRole('button', { name: /^At the market/ }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Style' }).waitFor();
      assert.equal(await design.locator('.dz-props').getByText('Changed from Heading.').count(), 0, 'after Undo the heading matches its style again');
      // Redo changes the style and the headings again.
      await design.getByRole('button', { name: 'Redo', exact: true }).click();
      await design.waitForFunction(async (root) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        return (await getDoc(doc({}, root + '/dmeta/main'))).data()?.styles?.heading?.font === 'Lexend';
      }, root, { timeout: 30000 });
      await design.getByRole('button', { name: 'Undo', exact: true }).click();
      await design.waitForFunction(async (root) => {
        const { getDoc, doc } = await import('/test/mock/firestore.ts');
        return (await getDoc(doc({}, root + '/dmeta/main'))).data()?.styles?.heading?.font !== 'Lexend';
      }, root, { timeout: 30000 });
      await design.keyboard.press('Escape');
    });

    let copyId = '';
    await step('D06 · a team template: its owner fixes the logo; a colleague’s copy is private, keeps the logo locked, and isn’t changed by the template', async () => {
      // The owner fixes the logo on page 1 and shares the design as a team template.
      const layers = await drawerOf(design, 'Layers');
      await layers.getByRole('button', { name: /^School logo/ }).click();
      await design.getByRole('button', { name: 'Page 1, At the market' }).click();
      await design.keyboard.press('Escape');
      await design.locator('.dz-props').getByRole('button', { name: /Team template/ }).click();
      const tsec = design.locator('.dz-sec').filter({ hasText: 'Share this design with colleagues' });
      await tsec.getByLabel('Name').fill('At the market');
      await tsec.getByLabel('What it’s for').fill('A unit opener with our logo');
      await design.locator('.dz-props').getByRole('button', { name: 'Share as a team template' }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Stop sharing as a template' }).waitFor();
      assert.equal((await one(design, root)).teamTemplate, true);
      for (let i = 1; i <= 6; i++) await write(design, `${root}/dels/p${i}-logo`, { fixed: true });
      await layers.getByRole('button', { name: /^School logo/ }).click();
      await design.locator('.dz-props').getByRole('checkbox', { name: 'Fixed in copies' }).waitFor();
      assert.equal(await design.locator('.dz-props').getByRole('checkbox', { name: 'Fixed in copies' }).isChecked(), true);
      await shot(design, '5.02-D06-team-template-owner');
      await share('teacher2', 'view', 'Sam');

      // Sam makes a design of his own and adds the template’s pages to it.
      const sam = await ctx.newPage();
      sam.on('pageerror', (e) => errors.push(e.message));
      await as(sam, 'teacher2');
      await sam.goto(base + '/design');
      await sam.getByRole('button', { name: /New design/ }).click(); await sam.waitForURL(/\/doc\//); // it opens in this tab; the test goes on in a tab of its own
      const [mine] = await Promise.all([ctx.waitForEvent('page'), sam.evaluate(() => void window.open(location.href, '_blank'))]); await sam.goBack();
      mine.on('pageerror', (e) => errors.push(e.message));
      await mine.getByRole('button', { name: 'Templates', exact: true }).waitFor({ timeout: 60000 });
      copyId = mine.url().split('/').at(-1);
      await drawerOf(mine, 'Templates');
      const team = mine.locator('.dz-team li').filter({ hasText: 'At the market' });
      await team.waitFor({ timeout: 30000 });
      await team.getByText('6 things stay as the template has it').waitFor();
      await shot(mine, '5.02-D06-team-templates');
      await team.getByRole('button', { name: 'Add its pages here' }).click();
      await mine.getByText(/Pages here came from/).waitFor({ timeout: 30000 });
      const copied = await store(mine, `sharedDocs/${copyId}/dels`);
      const logos = copied.filter((e) => e.name === 'School logo');
      assert.equal(logos.length, 6, 'every page came with its logo');
      for (const l of logos) assert.deepEqual([l.fixed, l.locked], [true, true], 'the logo stays locked in the copy');
      assert.equal((await one(mine, `sharedDocs/${copyId}`)).owner, 'teacher2', 'the copy is Sam’s own');
      // In the copy, the logo can’t be unlocked.
      await drawerOf(mine, 'Layers');
      const pages = await store(mine, `sharedDocs/${copyId}/dpages`);
      const first = pages.sort((a, b) => a.order - b.order).find((x) => x.name === 'At the market');
      await mine.getByRole('button', { name: new RegExp(`^Page ${first.order + 1}, At the market`) }).click();
      const lock = mine.locator('.dz-drawer').getByRole('button', { name: 'School logo is fixed by the template' });
      await lock.waitFor();
      assert.equal(await lock.isDisabled(), true);
      await shot(mine, '5.02-D06-copy-logo-fixed');

      // The template changes: Sam’s copy stays as it is, and says the template has changed.
      const heading = copied.find((e) => e.text === 'At the market');
      await write(design, `${root}/dels/p1-head`, { text: 'At the big market' });
      await write(design, `${root}/dmeta/main`, { template: { name: 'At the market', at: Date.now() + 60000 } });
      await drawerOf(mine, 'Templates');
      await mine.getByText(/The template has changed since\. Your pages stay as they are/).waitFor({ timeout: 30000 });
      assert.equal((await one(mine, `sharedDocs/${copyId}/dels/${heading.id}`)).text, 'At the market', 'the copy is not changed by the template');
      // Make my own copy: a new file, for Sam only.
      await mine.locator('.dz-team li').filter({ hasText: 'At the market' }).getByRole('button', { name: 'Make my own copy' }).click();
      const link = mine.getByRole('link', { name: 'Open the copy' });
      await link.waitFor({ timeout: 30000 });
      const own = (await link.getAttribute('href')).split('/').at(-1);
      const made = await one(mine, 'sharedDocs/' + own);
      assert.deepEqual([made.owner, made.members, made.teamTemplate], ['teacher2', {}, undefined]);
      assert.equal((await one(mine, `sharedDocs/${own}/dmeta/main`)).template, undefined, 'a copy is not a template itself');
      await mine.close();
      await sam.close();
      await write(design, `${root}/dels/p1-head`, { text: 'At the market' });
    });

    await step('D07 · find the picture behind two text boxes, rename it and move it forward; copy a page and unlock its copy; a hidden layer is in no download', async () => {
      await design.getByRole('button', { name: 'Page 1, At the market' }).click();
      const drawer = await drawerOf(design, 'Layers');
      await drawer.getByRole('searchbox').fill('market photo');
      const row = drawer.getByRole('button', { name: /^Market photo/ });
      await row.waitFor();
      assert.equal(await drawer.locator('.dz-layers li').count(), 1, 'only the photo is found');
      await row.click();
      await design.locator('.dz-props-title').getByText('Market photo').waitFor();
      await row.focus();
      await design.keyboard.press('F2');
      const name = drawer.getByRole('textbox', { name: 'Name' });
      await name.fill('Harbour market photo');
      await name.press('Enter');
      await design.waitForFunction(async (root) => (await (await import('/test/mock/firestore.ts')).getDoc((await import('/test/mock/firestore.ts')).doc({}, root + '/dels/photo'))).data().name === 'Harbour market photo', root);
      await drawer.getByRole('searchbox').fill('');
      const z0 = (await els()).photo.z;
      await drawer.getByRole('button', { name: /^Harbour market photo/ }).focus();
      await design.keyboard.press('Alt+ArrowUp');
      await design.waitForFunction(async ({ root, z0 }) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDoc(m.doc({}, root + '/dels/photo'))).data().z > z0; }, { root, z0 });
      await design.getByText(/Harbour market photo moved to \d+ of \d+, counting from the front/).first().waitFor();
      await design.waitForFunction(() => /Harbour market photo/.test(document.activeElement?.textContent ?? ''), null, { timeout: 5000 });
      // And again: the keyboard is still on the photo, so it keeps moving.
      const z1 = (await els()).photo.z;
      await design.keyboard.press('Alt+ArrowUp');
      await design.waitForFunction(async ({ root, z1 }) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDoc(m.doc({}, root + '/dels/photo'))).data().z > z1; }, { root, z1 });
      await design.keyboard.press('Alt+ArrowDown');
      await design.waitForFunction(async ({ root, z1 }) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDoc(m.doc({}, root + '/dels/photo'))).data().z === z1; }, { root, z1 });
      await shot(design, '5.02-D07-layers-find-rename');
      await axeClean(design, '.dz-drawer', 'the Layers drawer');

      // All pages: choose page 1, copy it; the copy comes after it.
      await design.getByRole('button', { name: 'See all pages' }).click();
      const win = design.getByRole('dialog', { name: 'All pages' });
      await win.waitFor();
      await win.getByRole('checkbox', { name: /^Page 1/ }).check();
      await win.getByRole('button', { name: 'Copy', exact: true }).click();
      await win.getByText(/Copied 1 page/).waitFor({ timeout: 30000 });
      const pages = (await store(design, `${root}/dpages`)).sort((a, b) => a.order - b.order);
      assert.equal(pages.length, 7);
      assert.equal(pages[1].name, 'At the market', 'the copy comes straight after the page');
      assert.notEqual(pages[1].id, 'p1');
      await shot(design, '5.02-D07-all-pages');
      await axeClean(design, '.dz-win', 'the All pages window');
      // Move page 4 earlier, from the keyboard.
      // The copy is chosen now; choose page 4 instead.
      assert.equal(await win.getByRole('checkbox', { name: /^Page 2/ }).isChecked(), true, 'the copy is chosen after copying');
      await win.getByRole('checkbox', { name: /^Page 2/ }).uncheck();
      await win.getByRole('checkbox', { name: /^Page 4/ }).check();
      await win.getByRole('button', { name: 'Move earlier' }).click();
      await design.waitForFunction(async (root) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDocs(m.collection({}, root + '/dpages'))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.order - b.order)[2].name === 'At the café'; }, root, { timeout: 30000 });
      await design.keyboard.press('Escape');
      await win.waitFor({ state: 'detached' });

      // Unlock the copy's logo: the original stays locked.
      const copy = pages[1];
      await design.getByRole('button', { name: /^Page 2, At the market/ }).click();
      await design.locator('.dz-props-title').getByText('Page 2', { exact: true }).waitFor();
      await drawerOf(design, 'Layers');
      await drawer.getByRole('button', { name: 'Unlock School logo' }).click();
      await design.waitForFunction(async ({ root, page }) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDocs(m.collection({}, root + '/dels'))).docs.some((d) => d.data().page === page && d.data().name === 'School logo' && !d.data().locked); }, { root, page: copy.id });
      assert.equal((await els())['p1-logo'].locked, true, 'the original logo is still locked');

      // The hidden decorative band is in no download.
      await design.getByRole('button', { name: 'Page 1, At the market' }).click();
      const png = await download(design, async () => {
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menuitem', { name: /Picture \(PNG\)/ }).click();
      });
      assert.equal(await hasColour(design, png.bytes, 'image/png', [255, 0, 255]), false, 'the hidden band is not in the PNG');
      assert.equal(await hasColour(design, png.bytes, 'image/png', [0x22, 0xaa, 0x44]), true, 'the photo is');
      const pdf = await download(design, async () => {
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menuitem', { name: /^PDF/ }).click();
      });
      const doc = await PDFDocument.load(pdf.bytes);
      const jpegs = doc.context.enumerateIndirectObjects().map(([, o]) => o).filter((o) => o.dict?.get(PDFName.of('Subtype')) === PDFName.of('Image')).map((o) => o.contents);
      for (const j of jpegs) assert.equal(await hasColour(design, j, 'image/jpeg', [255, 0, 255, 40]), false, 'the hidden band is in no page of the PDF');
    });

    await step('D08 · a saved version opens as a copy; a comment follows its thing, keeps its page when the thing goes, and is never in a download', async () => {
      // Versions.
      await design.getByRole('button', { name: 'More', exact: true }).click(); await design.getByRole('menuitem', { name: /^Version history/ }).click();
      const drawer = design.locator('.dz-drawer');
      await drawer.getByLabel('Name of the version').fill('Before the trip');
      await drawer.getByRole('button', { name: 'Save a version' }).click();
      await drawer.getByText('Saved “Before the trip”.').waitFor({ timeout: 30000 });
      await write(design, `${root}/dels/p1-head`, { text: 'At the supermarket' });
      await drawer.getByRole('listitem').filter({ hasText: 'Before the trip' }).getByRole('button', { name: 'See it' }).click();
      const win = design.getByRole('dialog', { name: 'Before the trip' });
      await win.waitFor();
      await shot(design, '5.02-D08-version');
      await win.getByRole('button', { name: 'Make a copy of this version' }).click();
      const open = design.getByRole('link', { name: 'Open the copy' });
      await open.waitFor({ timeout: 30000 });
      const vid = (await open.getAttribute('href')).split('/').at(-1);
      const vels = await store(design, `sharedDocs/${vid}/dels`);
      assert.ok(vels.some((e) => e.text === 'At the market'), 'the copy has the page as it was');
      assert.equal((await one(design, `${root}/dels/p1-head`)).text, 'At the supermarket', 'the design itself is unchanged');
      await design.getByRole('button', { name: 'Close' }).last().click();

      // A comment on the photo.
      await design.locator('button.dz-topb[aria-label^="Comments"]').click();
      await drawer.getByRole('button', { name: 'Add a comment' }).click();
      const photo = (await els()).photo;
      const box = await design.locator('.dz-paper canvas').first().boundingBox();
      const zoom = box.width / 794;
      await design.mouse.click(box.x + (photo.x + 500) * zoom, box.y + (photo.y + 300) * zoom);
      await drawer.getByRole('textbox', { name: /Your comment/ }).fill('Could this photo be brighter?');
      await drawer.getByRole('button', { name: 'Comment', exact: true }).click();
      const pin = design.locator('button.dz-pin[data-pin]').first();
      await pin.waitFor({ timeout: 30000 });
      const at0 = await pin.boundingBox();
      // The photo moves: the pin goes with it.
      await write(design, `${root}/dels/photo`, { x: photo.x - 40, y: photo.y + 60 });
      await design.waitForFunction((y) => document.querySelector('button.dz-pin[data-pin]').getBoundingClientRect().top > y + 10, at0.y);
      await shot(design, '5.02-D08-comment-pin');
      await axeClean(design, '.dz-drawer', 'the Comments drawer');
      // Downloads never show comments.
      const png = await download(design, async () => {
        await design.getByRole('button', { name: 'Download', exact: true }).click();
        await design.getByRole('menuitem', { name: /Picture \(PNG\)/ }).click();
      });
      assert.equal(png.bytes.includes(Buffer.from('brighter')), false);
      const accent = await design.locator('button.dz-pin[data-pin]').first().evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.ok(accent, 'the pin has a colour of its own');
      // The photo is deleted: the comment stays, and says where it was.
      await design.evaluate(async (root) => { const m = await import('/test/mock/firestore.ts'); await m.deleteDoc(m.doc({}, root + '/dels/photo')); }, root);
      await drawer.getByText(/The thing it was on has been deleted\. The comment stays on page 1\./).waitFor({ timeout: 30000 });
      const cm = (await store(design, `${root}/comments`))[0];
      assert.equal(cm.anchor.page, 'p1');
      await shot(design, '5.02-D08-comment-deleted-thing');

      // A reviewer can comment but not change the page.
      await share('teacher2', 'comment', 'Sam');
      const rev = await ctx.newPage();
      rev.on('pageerror', (e) => errors.push(e.message));
      await as(rev, 'teacher2');
      await rev.goto(`${base}/doc/${id}`);
      await rev.getByText('You can look at this design, comment on it and download it').waitFor({ timeout: 60000 });
      assert.equal(await rev.getByRole('button', { name: 'Layers', exact: true }).count(), 0, 'no editing tools');
      const head = await one(rev, `${root}/dels/p1-head`);
      const rb = await rev.locator('.dz-paper canvas').first().boundingBox();
      const rz = rb.width / 794;
      await rev.mouse.move(rb.x + (head.x + 40) * rz, rb.y + (head.y + 20) * rz);
      await rev.mouse.down();
      await rev.mouse.move(rb.x + (head.x + 240) * rz, rb.y + (head.y + 220) * rz, { steps: 6 });
      await rev.mouse.up();
      const after = await one(rev, `${root}/dels/p1-head`);
      assert.deepEqual([after.x, after.y], [head.x, head.y], 'the reviewer can’t move things');
      await rev.locator('button.dz-topb[aria-label^="Comments"]').click();
      await rev.locator('.dz-drawer').getByRole('button', { name: 'Add a comment' }).click();
      // The drawer has opened beside the page, so the page is measured again.
      const rb2 = await rev.locator('.dz-paper canvas').first().boundingBox();
      await rev.mouse.click(rb2.x + 200 * rz, rb2.y + 900 * rz);
      await rev.locator('.dz-drawer').getByRole('textbox', { name: /Your comment/ }).fill('Nice page.');
      await rev.locator('.dz-drawer').getByRole('button', { name: 'Comment', exact: true }).click();
      await rev.locator('.dz-drawer').getByText('Nice page.').waitFor({ timeout: 30000 });
      await shot(rev, '5.02-D08-reviewer');
      await rev.close();
      await write(design, `${root}/dels/p1-head`, { text: 'At the market' });
      await design.locator('button.dz-topb[aria-label^="Comments"]').click();
    });

    await step('D09 · PDF pages: chosen, checked beside the original, fonts and links explained, the original kept', async () => {
      const bytes = await samplePdf();
      await drawerOf(design, 'Templates');
      await design.locator('.dz-drawer').getByRole('button', { name: 'Bring in pages from a PDF…' }).click();
      const win = design.getByRole('dialog', { name: 'Bring in pages from a PDF' });
      await win.waitFor();
      await shot(design, '5.02-D09-start');
      await win.locator('input[type=file]').setInputFiles({ name: 'Shopping list.pdf', mimeType: 'application/pdf', buffer: bytes });
      const choose = design.getByRole('dialog', { name: 'Choose the pages' });
      await choose.waitFor({ timeout: 30000 });
      await choose.getByLabel('Pages, like 1, 3–4').fill('1–2');
      assert.equal(await choose.getByRole('checkbox', { checked: true }).count(), 2);
      await shot(design, '5.02-D09-choose-pages');
      await choose.getByRole('button', { name: 'Look at the pages' }).click();
      const check = design.getByRole('dialog', { name: 'Check the pages before adding them' });
      await check.waitFor({ timeout: 60000 });
      await check.getByText(/Helvetica becomes/).waitFor();
      assert.match(await check.locator('.dz-pdf-fonts').textContent(), /Helvetica becomes Karla/);
      assert.match(await check.locator('.dz-pdf-fonts').textContent(), /Times becomes Fraunces/);
      await check.getByText(/Page 2 is a scan/).waitFor();
      const link = check.getByRole('checkbox', { name: /https:\/\/example\.org\/listen/ });
      assert.equal(await link.isChecked(), false, 'a link is never added without a tick');
      await check.getByRole('img', { name: /Page 1 of the PDF, as it is/ }).waitFor();
      await check.getByRole('img', { name: /Page 1 in your design/ }).waitFor();
      await shot(design, '5.02-D09-check');
      await axeClean(design, '.dz-win', 'the PDF check window');
      await link.check();
      const files = (await store(design, 'sharedDocs')).length;
      await check.getByRole('button', { name: 'Add 2 pages' }).click();
      await check.waitFor({ state: 'detached', timeout: 60000 });
      const all = await store(design, `${root}/dels`);
      const pdfPages = (await store(design, `${root}/dpages`)).filter((x) => /Shopping list, page/.test(x.name ?? ''));
      assert.equal(pdfPages.length, 2);
      const on1 = all.filter((e) => e.page === pdfPages.find((x) => x.name.endsWith('page 1')).id);
      assert.ok(on1.some((e) => e.t === 'text' && /Shopping list/.test(e.text) && e.font === 'Karla'), 'the heading is a text box to change');
      assert.ok(on1.some((e) => e.t === 'text' && /Write the prices/.test(e.text) && e.font === 'Fraunces'));
      assert.ok(on1.some((e) => e.t === 'qr' && e.url === 'https://example.org/listen'), 'the ticked link is a QR code');
      assert.ok(on1.some((e) => e.t === 'image' && e.hidden && e.locked && /original page/.test(e.name)), 'the original page is a hidden layer to compare');
      assert.ok(on1.some((e) => e.t === 'image' && e.locked && e.name === 'The rest of the PDF page'));
      const now = await store(design, 'sharedDocs');
      assert.equal(now.length, files + 1);
      const kept = now.find((d) => d.kind === 'pdf' && d.title === 'Shopping list');
      assert.ok(kept, 'the original PDF is kept in My Files');
      assert.ok((await one(design, `sharedDocs/${kept.id}/pdf/info`)).parts >= 1);
      const meta = await one(design, `${root}/dmeta/main`);
      assert.equal(meta.pdfSources.at(-1).file, kept.id);
      await shot(design, '5.02-D09-added');
    });

    await step('D10 · cut out the red ball: preview on light and dark, save, undo, open again and put the original back', async () => {
      await design.getByRole('button', { name: /^Page \d+, At the station/ }).click();
      await (await drawerOf(design, 'Layers')).getByRole('button', { name: /^Red ball/ }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Cut out the subject…' }).click();
      const win = design.getByRole('dialog', { name: 'Cut out the subject' });
      await win.waitFor();
      await win.getByText(/Nothing is sent anywhere and it’s free/).waitFor();
      await win.getByText(/Found the subject/).waitFor({ timeout: 30000 });
      await win.getByRole('radio', { name: 'See it on a dark page' }).click();
      await shot(design, '5.02-D10-cutout-dark');
      await win.getByRole('radio', { name: 'See it on a light page' }).click();
      await shot(design, '5.02-D10-cutout-light');
      await axeClean(design, '.dz-win', 'the cut-out window');
      // Restore everything, then find it again: nothing is lost on the way.
      await win.getByRole('button', { name: 'Restore everything' }).click();
      await win.getByText(/Everything is back/).waitFor();
      await win.getByRole('button', { name: 'Undo a step' }).click();
      await win.getByRole('button', { name: 'Use the cut-out' }).click();
      await win.waitFor({ state: 'detached', timeout: 30000 });
      const cut = await one(design, `${root}/dels/ball`);
      assert.equal(cut.cut.src, 'ball', 'the original is kept with the cut-out');
      assert.ok(cut.cut.mask, 'and so is the mask');
      assert.notEqual(cut.img, 'ball');
      const [corner, middle] = await alphaAt(design, id, cut.img, [[0.02, 0.02], [0.5, 0.5]]);
      assert.equal(corner, 0, 'the white background is taken away');
      assert.equal(middle, 255, 'the ball stays');
      // One Undo puts the picture back.
      await design.getByRole('button', { name: 'Undo', exact: true }).click();
      await design.waitForFunction(async (root) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDoc(m.doc({}, root + '/dels/ball'))).data().img === 'ball'; }, root);
      await design.getByRole('button', { name: 'Redo', exact: true }).click();
      await design.waitForFunction(async (root) => { const m = await import('/test/mock/firestore.ts'); return (await m.getDoc(m.doc({}, root + '/dels/ball'))).data().img !== 'ball'; }, root);
      // Opened again, the cut-out is as it was left; then the original goes back.
      await design.locator('.dz-props').getByRole('button', { name: 'Cut out the subject…' }).click();
      await win.getByText('Your cut-out, as you left it. Brush to change it, or restore everything.').waitFor({ timeout: 30000 });
      await win.getByRole('button', { name: 'Cancel' }).click();
      await design.locator('.dz-props').getByRole('button', { name: 'Put the original picture back' }).click();
      await design.waitForFunction(async (root) => { const m = await import('/test/mock/firestore.ts'); const d = (await m.getDoc(m.doc({}, root + '/dels/ball'))).data(); return d.img === 'ball' && !d.cut; }, root);
    });

    await t.test('On a phone and in dark mode: the drawers and windows fit', async () => {
      const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const m = await phone.newPage();
      m.on('pageerror', (e) => errors.push(e.message));
      await m.goto(`${base}/dev.html`);
      await m.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('mockuid', 'teacher1'); }, await design.evaluate(() => ({ mockfs: localStorage.getItem('mockfs'), mockauth: localStorage.getItem('mockauth') })));
      await m.goto(`${base}/doc/${id}`);
      await m.getByRole('button', { name: 'Styles', exact: true }).waitFor({ timeout: 60000 });
      await drawerOf(m, 'Styles');
      await m.locator('.dz-drawer').getByRole('heading', { name: 'Styles', exact: true }).waitFor();
      await shot(m, '5.02-D06-styles-phone');
      await m.locator('.dz-drawer').getByRole('button', { name: 'Close' }).first().click();
      await m.getByRole('button', { name: 'See all pages' }).click();
      const all = m.getByRole('dialog', { name: 'All pages' });
      await all.waitFor();
      await all.getByRole('checkbox', { name: /^Page 1/ }).check();
      await fitsScreen(all, 'All pages on a phone');
      await shot(m, '5.02-D07-all-pages-phone');
      await m.keyboard.press('Escape');
      await m.locator('button.dz-topb[aria-label^="Comments"]').click();
      await m.locator('.dz-drawer').getByRole('heading', { name: 'Comments', exact: true }).waitFor();
      await shot(m, '5.02-D08-comments-phone');
      await m.locator('.dz-drawer').getByRole('button', { name: 'Close' }).first().click();
      await m.getByRole('button', { name: /^Page \d+, At the station/ }).click();
      await m.evaluate(() => localStorage.setItem('ll.theme', 'dark'));
      await m.reload();
      await m.getByRole('button', { name: 'Styles', exact: true }).waitFor({ timeout: 60000 });
      await drawerOf(m, 'Templates');
      await m.locator('.dz-drawer').getByRole('button', { name: 'Bring in pages from a PDF…' }).click();
      const pdfWin = m.getByRole('dialog', { name: 'Bring in pages from a PDF' });
      await pdfWin.waitFor();
      await shot(m, '5.02-D09-start-phone-dark');
      await m.keyboard.press('Escape');
      await m.evaluate(() => localStorage.removeItem('ll.theme'));
      await phone.close();
    });

    assert.deepEqual(errors, [], 'no errors on the page');
  } finally {
    await browser.close();
    server?.kill();
  }
});
