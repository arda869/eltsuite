// Files on a phone: a document opens to be read, and Edit brings the writing bar. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';

export const until = async (p, what, f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await f().catch(() => false)) return; assert.fail(what); };
export const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
/** The same teacher on a phone, with a copy of what the first one has. */
export async function phone(s, width, height, scheme = 'light') {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', colorScheme: scheme });
  await ctx.addInitScript(([l, x]) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); }, kept);
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push(`Crash at ${width}: ${e.message}`)); p.setDefaultTimeout(20000);
  return p;
}
// The keyboard, as lib/viewport.ts reports it.
export const keyboard = (p, px) => p.evaluate((px) => { const h = document.documentElement; h.style.setProperty('--kb', `${px}px`); h.style.setProperty('--vv-h', `${innerHeight - px}px`); h.toggleAttribute('data-keyboard', px > 0); }, px);
/** Every button in `box`: room for a finger, in sight, and nothing over it. */
export async function fingers(p, box, what, self) {
  const bad = await p.locator(box).first().evaluate((el, self) => (self ? [el] : [...el.querySelectorAll('button, a')]).filter((b) => b.offsetWidth && !b.disabled).flatMap((b) => {
    const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.width < 44 || Math.max(r.height, parseFloat(getComputedStyle(b, '::before').height) || 0) < 43.5 || r.left < 0 || r.right > innerWidth || !b.contains(top) ? [`${b.getAttribute('aria-label') || b.textContent} ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}`] : [];
  }), !!self);
  assert.deepEqual(bad, [], what);
}
/** One finger, up or down the page, or along it (`x` as [from, to]). */
/** rest: the finger stops before it lifts. Chrome keeps the first tap after a flick for itself. */
export async function drag(p, x, from, to, rest = 0) {
  const cdp = await p.context().newCDPSession(p), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const [a, b] = Array.isArray(x) ? x : [x, x], at = (i) => [{ x: a + ((b - a) * i) / 12, y: from + ((to - from) * i) / 12 }];
  await send('touchStart', at(0)); for (let i = 1; i <= 12; i++) { await send('touchMove', at(i)); await p.waitForTimeout(16); } if (rest) await p.waitForTimeout(rest); await send('touchEnd', []);
}
export const wide = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: the page moves sideways`);

/** The menus’ button stands clear of the name. */
const apart = async (p, at) => assert.ok(await p.evaluate(() => document.querySelector('.dp-bar .suite-names').getBoundingClientRect().right <= document.querySelector('.document-menu-one').getBoundingClientRect().left), `the menus’ button is over the name ${at}`);

async function reading(s, BASE, axe) {
  const id = await s.p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); return m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Speaking club plan'); });
  await s.p.goto(`${BASE}/doc/${id}`); const text = s.p.locator('.cd-host .ProseMirror'); await text.waitFor({ timeout: 90000 }); await text.click();
  for (let i = 1; i <= 30; i++) { await s.p.keyboard.type(`Paragraph ${i} of the plan.`); await s.p.keyboard.press('Enter'); }
  await s.p.waitForTimeout(1500);
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), page = d.locator('.cd-host .ProseMirror'), bar = d.locator('.wbar'), edit = d.getByRole('button', { name: 'Edit', exact: true }), more = d.getByRole('button', { name: 'Menu', exact: true });
    await d.goto(`${BASE}/collab`); await d.locator('.af-row').first().waitFor({ timeout: 60000 }); await d.goto(`${BASE}/doc/${id}`); await page.waitFor(); await edit.waitFor(); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });
    // To be read: nothing to write with, no keyboard, and the top line in reach.
    assert.equal(await page.getAttribute('contenteditable'), 'false', `it opens to be written in ${at}`); assert.equal(await bar.count(), 0);
    await fingers(d, '.dp-bar', `the top line ${at}`); await apart(d, at); await wide(d, at); await axe(d, `A document to read ${at}`); await pic(d, `read-${w}`);
    // Edit starts where they were reading, not at the top.
    await drag(d, w / 2, h * .7, h * .2); await until(d, `the page doesn’t move under a finger ${at}`, async () => (await page.locator('p').first().boundingBox()).y < 40);
    await d.waitForTimeout(400); await edit.tap(); await bar.waitFor(); assert.equal(await page.getAttribute('contenteditable'), 'true');
    assert.ok(await d.evaluate(() => document.activeElement?.closest('.ProseMirror')), `the writing has no cursor ${at}`);
    await keyboard(d, h > 500 ? 300 : 160); await d.keyboard.type(` Written ${w}.`); await d.waitForTimeout(300);
    const said = await page.locator('p', { hasText: `Written ${w}.` }).first(), box = await said.boundingBox(), foot = await bar.boundingBox();
    assert.ok(!/^Paragraph 1 /.test(await said.innerText()), `the cursor went to the top ${at}`);
    assert.ok(box.y + box.height <= foot.y + 1 && box.y >= 0, `what is written is out of sight ${at}: ${JSON.stringify([box, foot])}`);
    assert.ok(Math.abs(foot.y + foot.height - (h - (h > 500 ? 300 : 160))) <= 1, `the bar isn’t on the keyboard ${at}`);
    await fingers(d, '.wbar', `the writing bar ${at}`); assert.equal(await d.getByText(/^(Saving…|Saved)$/).filter({ visible: true }).count(), 0, 'it says Saved'); await pic(d, `write-${w}`);
    // Aa: the look of the words. Back closes it, and the writing goes on.
    await d.getByRole('button', { name: 'Text', exact: true }).tap(); const sheet = d.getByRole('dialog', { name: 'Text' }); await sheet.waitFor(); await keyboard(d, 0);
    await sheet.getByRole('radio', { name: 'Heading', exact: true }).tap(); await until(d, `no heading ${at}`, () => page.locator('h1', { hasText: `Written ${w}.` }).count());
    await sheet.getByRole('radio', { name: 'Text', exact: true }).tap(); await until(d, `still a heading ${at}`, async () => !(await page.locator('h1', { hasText: `Written ${w}.` }).count()));
    await axe(d, `The Text sheet ${at}`); await pic(d, `text-${w}`); await d.goBack(); await sheet.waitFor({ state: 'detached' }); await bar.waitFor();
    // Add: Back closes the window, not the writing.
    await bar.getByRole('button', { name: /^Add/ }).tap(); await d.locator('.wn').first().waitFor(); await d.goBack(); await d.locator('.wn').first().waitFor({ state: 'detached' }); await bar.waitFor();
    // Back puts the pen down, and the words are kept.
    await d.goBack(); await bar.waitFor({ state: 'detached' }); await edit.waitFor(); assert.equal(await page.getAttribute('contenteditable'), 'false'); await d.getByText(`Written ${w}.`).first().waitFor();
    // ••• has what the line has no room for.
    await more.tap(); await d.getByRole('menuitem', { name: /^Comments and suggestions/ }).tap(); const notes = d.getByRole('dialog', { name: 'Comments and suggestions' }); await notes.waitFor(); await notes.getByRole('button', { name: 'Close' }).tap(); await notes.waitFor({ state: 'detached' });
    await more.tap(); await d.getByRole('menuitem', { name: 'Document mode' }).tap(); await d.getByRole('menuitemradio', { name: /^Suggesting/ }).or(d.getByRole('menuitem', { name: /^Suggesting/ })).first().tap(); await d.getByRole('button', { name: 'Suggest', exact: true }).waitFor();
    // Share, and Back.
    await d.getByRole('button', { name: 'Share', exact: true }).tap(); await d.locator('.wn').first().waitFor(); await d.goBack(); await d.locator('.wn').first().waitFor({ state: 'detached' }); assert.match(d.url(), new RegExp(id));
    // The arrow goes up one step.
    await d.getByRole('link', { name: 'Back to Collab' }).tap(); await d.waitForURL('**/collab'); await d.context().close();
  }
  // On a computer it opens to be written in, as before.
  await s.p.reload(); await text.waitFor(); await until(s.p, 'a computer opens it to be read', async () => (await text.getAttribute('contenteditable')) === 'true'); assert.equal(await s.p.locator('.wbar, .pho-main, .pho-back').count(), 0);
}

/** Two fingers, `from` px apart, then `to`. */
export async function pinch(p, x, y, from, to) {
  const cdp = await p.context().newCDPSession(p), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }), two = (far) => [{ x: x - far / 2, y, id: 0 }, { x: x + far / 2, y, id: 1 }];
  // As on a phone, one finger lands a moment before the other.
  await send('touchStart', two(from).slice(0, 1)); await send('touchStart', two(from)); for (let i = 1; i <= 12; i++) { await send('touchMove', two(from + ((to - from) * i) / 12)); await p.waitForTimeout(16); } await send('touchEnd', []);
}
// Two taps, close together however busy the computer is.
export const twoTaps = (p, x, y) => p.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  for (let i = 0; i < 2; i++) for (const k of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(k, { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 40 + i, clientX: x, clientY: y }));
}, [x, y]);

async function pdf(s, BASE, axe) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const n of [1, 2, 3]) doc.addPage([595, 842]).drawText(`Page number ${n}: at the market`, { x: 60, y: 700, size: 22, font });
  const id = await s.p.evaluate(async (bytes) => (await import('/src/pdf/pageTools.ts')).newPdf({ uid: 'teacher1', name: 'Arda' }, 'At the market', new Uint8Array(bytes)), [...(await doc.save())]);
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark']]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), edit = d.getByRole('button', { name: 'Edit', exact: true }), chip = d.locator('.ppdf-chip'), tools = d.locator('.pds-quick');
    const across = () => d.evaluate(() => document.querySelector('.pdf-block').offsetWidth), ink = () => d.locator('svg.pdf-ink').count();
    const drawn = () => d.waitForFunction(() => { const c = document.querySelector('.pdf-page'); return c?.dataset.drawn === '1' && Math.abs(c.width - c.offsetWidth * Math.min(2, devicePixelRatio)) <= 2; }, null, { timeout: 60000 });
    await d.goto(`${BASE}/doc/${id}`); await drawn(); await edit.waitFor(); const fit = await across();
    // To be read: the pages, where you are, and three things to do.
    // The words are as wide as the screen, and all of them are on it.
    const words = await d.locator('.pdf-pagewrap').first().locator('.textLayer span').evaluateAll((l) => { const r = l.filter((x) => x.textContent.trim()).map((x) => x.getBoundingClientRect()); return [Math.min(...r.map((x) => x.left)), Math.max(...r.map((x) => x.right))]; });
    assert.ok(fit >= w && fit < w * 1.8 && words[0] >= 0 && words[1] <= w, `the page is ${fit} px wide ${at}, its words from ${words}`); assert.equal(await tools.isVisible(), false); await fingers(d, '.dp-bar', `the top line ${at}`); await apart(d, at); await fingers(d, '.pds-rail', `the bar at the foot ${at}`); await wide(d, at); await axe(d, `A PDF to read ${at}`); await pic(d, `pdf-${w}`);
    // Two fingers make the pages larger, not the screen, and they are drawn again, sharp. Two taps bring them back, and close again.
    await pinch(d, w / 2, 400, 90, 220); await until(d, `the pages don’t get larger ${at}`, async () => (await across()) > fit * 1.6); await drawn();
    assert.equal(await d.evaluate(() => visualViewport.scale), 1, `the whole screen got larger ${at}`); await wide(d, `${at}, larger`);
    await twoTaps(d, w / 2, 400); await until(d, `two taps don’t bring it back ${at}`, async () => (await across()) === fit);
    await twoTaps(d, 100, 160); await until(d, `two taps don’t go close ${at}`, async () => (await across()) > fit * 1.6); await twoTaps(d, 100, 300); await until(d, `it stays large ${at}`, async () => (await across()) === fit);
    // The next page, and the search.
    await chip.tap(); await d.getByRole('dialog', { name: 'Pages' }).getByRole('button', { name: 'Page 2', exact: true }).tap(); await until(d, `not on the next page ${at}`, async () => /^2 of 3$/.test(await chip.innerText()));
    await chip.tap(); await d.getByRole('dialog', { name: 'Pages' }).getByRole('button', { name: 'Search the PDF' }).tap(); const find = d.getByRole('searchbox', { name: 'Search the PDF' }); await find.fill('number 3'); await until(d, `nothing found ${at}`, () => d.getByText('1 of 1', { exact: true }).count()); await d.goBack(); await find.waitFor({ state: 'detached' });
    // Edit: the tools take the place of the bar. One finger draws, two only move, and nothing is left of the first one.
    await edit.tap(); await tools.waitFor(); await d.waitForTimeout(400); await fingers(d, '.pds-quick', `the tools ${at}`);
    await tools.getByRole('radio', { name: /^Draw/ }).tap(); await d.waitForTimeout(300); const had = await ink();
    await drag(d, w / 2, 300, 420); await until(d, `one finger doesn’t draw ${at}`, async () => (await ink()) === had + 1); await pic(d, `pdf-draw-${w}`);
    await pinch(d, w / 2, 400, 100, 200); await until(d, `two fingers don’t size the page while drawing ${at}`, async () => (await across()) > fit * 1.4); await d.waitForTimeout(400); assert.equal(await ink(), had + 1, `two fingers left a line ${at}`);
    // Back puts the pen down: a finger moves the page again, and the drawing is kept.
    await d.goBack(); await tools.waitFor({ state: 'hidden' }); await edit.waitFor(); await drag(d, w / 2, 500, 300); await d.waitForTimeout(400); assert.equal(await ink(), had + 1, `it draws while reading ${at}`);
    await d.getByRole('button', { name: 'Print', exact: true }).tap(); await d.getByRole('menuitem', { name: 'Download PDF' }).waitFor(); await d.context().close();
  }
  // On its side: the buttons are at the left, clear of a long name, and the tools stand together at the foot.
  await s.p.evaluate(async (id) => (await import('/src/lib/sharedDocs.ts')).renameDoc(id, 'At the market: buying fruit, vegetables and bread, with a role play about prices for two'), id);
  const d = await phone(s, 740, 360), edit = d.getByRole('button', { name: 'Edit', exact: true }), at = 'on its side';
  await d.goto(`${BASE}/doc/${id}`); await edit.waitFor(); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });
  await fingers(d, '.dp-bar', `the top line ${at}`); await apart(d, at); await fingers(d, '.pds-rail', `the buttons ${at}`); await wide(d, at);
  const signs = await d.locator('.pds-rail button svg').evaluateAll((all) => all.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().left + x.getBoundingClientRect().width / 2))); assert.ok(signs.length === 4 && Math.max(...signs) - Math.min(...signs) <= 1, `the signs aren’t under one another: ${signs}`);
  await pic(d, 'pdf-side'); await edit.tap(); await d.locator('.pds-quick').waitFor(); await d.waitForTimeout(400); await fingers(d, '.pds-quick', `the tools ${at}`);
  const [undo, redo] = await Promise.all(['Undo', 'Redo'].map((n) => d.locator('.pds-quick').getByRole('button', { name: new RegExp(`^${n}`) }).boundingBox())); assert.ok(redo.x - undo.x < 60, `Redo is far from Undo: ${redo.x - undo.x} px`);
  await pic(d, 'pdf-side-tools'); await d.context().close();
}

export const phoneFilesJourneys = (axe) => ({
  'Files on a phone: a document opens to be read, Edit brings the writing bar, and Back undoes one thing at a time': (s, BASE) => reading(s, BASE, axe),
  'Files on a phone: a PDF opens to be read, two fingers size only the pages, and one finger draws after Edit': (s, BASE) => pdf(s, BASE, axe),
});
