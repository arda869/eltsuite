// PDFs on a phone: the words as wide as the screen, answer boxes in a lesson that a finger can use, and all the pages
// behind the page number. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { drag, fingers, keyboard, phone, pic, pinch, twoTaps, until, wide } from './phone-files.mjs';
import { seedSheet } from './pdf-answers.mjs';

const LINE = 'Every Sunday the square behind the station fills with stalls and people who know one another';
/** Four pages with white at both sides. On the third a small number stands much nearer the edge. */
async function book() {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const n of [1, 2, 3, 4]) {
    const page = doc.addPage([595, 842]); page.drawText(`Page number ${n}: at the market`, { x: 80, y: 740, size: 20, font });
    for (let i = 0; i < 24; i++) page.drawText(LINE, { x: 80, y: 700 - i * 24, size: 10, font });
    page.drawLine({ start: { x: 80, y: 90 }, end: { x: 515, y: 90 }, thickness: 1, color: rgb(.4, .4, .4) });
    if (n === 3) page.drawText('3', { x: 575, y: 400, size: 9, font });
  }
  return doc.save();
}
const inBook = async (s) => s.p.evaluate(async (bytes) => (await import('/src/pdf/pageTools.ts')).newPdf({ uid: 'teacher1', name: 'Arda' }, 'At the market', new Uint8Array(bytes)), [...(await book())]);
const drawn = async (p, when = '') => { await p.waitForFunction(() => { const c = document.querySelector('.pdf-page'); return [...document.querySelectorAll('.pdf-page')].some((c) => c.dataset.drawn === '1') && c && !document.querySelector('.wait-cover:not([data-leaving])'); }, null, { timeout: 60000 }).catch(async () => { await pic(p, 'pdf-not-drawn'); throw Error(`no page is drawn ${when}: ${await p.evaluate(() => `${location.pathname} ${document.body.innerText.slice(0, 300)}`)}`); }); };
/** The pages: how wide, and where on them the middle of the screen is. */
const place = (p) => p.evaluate(() => { const v = document.querySelector('.pdff-page').getBoundingClientRect(), s = document.querySelector('.pdf-stack').getBoundingClientRect(); return { wide: s.width, y: (v.top + v.height / 2 - s.top) / s.height, x: (v.left + v.width / 2 - s.left) / s.width }; });
/** Everything written on page `n` is between the two sides of the screen. */
const across = (p, n) => p.evaluate((n) => { const words = [...document.querySelectorAll('.pdf-pagewrap')[n].querySelectorAll('.textLayer span')].filter((x) => x.textContent.trim()).map((x) => x.getBoundingClientRect()); return words.length ? { left: Math.min(...words.map((r) => r.left)), right: Math.max(...words.map((r) => r.right)) } : null; }, n);

async function opens(s, BASE, axe) {
  const id = await inBook(s);
  for (const [w, h, scheme] of [[390, 844], [360, 640, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), larger = d.getByRole('button', { name: 'Make the page larger' }), smaller = d.getByRole('button', { name: 'Make the page smaller' });
    await d.goto(`${BASE}/doc/${id}`); await drawn(d); await until(d, `the white at the sides is still there ${at}`, async () => { const a = await across(d, 0), room = await d.evaluate(() => document.querySelector('.pdff-page').clientWidth); return a.right - a.left > room * .85; });
    // The words that can be chosen are laid out again after the page is, some seconds later on a slow phone.
    const said = async (n) => { let got; await until(d, 'words', async () => { const a = await across(d, n), v = await d.evaluate(() => { const r = document.querySelector('.pdff-page').getBoundingClientRect(); return [r.left, r.right]; }); got = [a, v]; return a && a.left >= v[0] + 4 && a.right <= v[1] - 4; }).catch(() => assert.fail(`words of page ${n + 1} are past the edge ${at}: ${JSON.stringify(got)}`)); };
    await said(0); await wide(d, at); await fingers(d, '.ppdf-top', `the buttons over the page ${at}`); await axe(d, `A PDF as it opens ${at}`); await pic(d, `pdf-open-${w}`);
    // A finger that slips sideways doesn’t move the words off the screen.
    const x = (await place(d)).x; await drag(d, [w * .7, w * .4], h * .7, h * .6); await d.waitForTimeout(300); assert.ok(Math.abs((await place(d)).x - x) < .005, `the page went sideways ${at}`);
    // On the way down nothing is over the words; on the way up, and with a tap, the buttons are back.
    const seen = () => d.locator('.ppdf-top').evaluate((e) => getComputedStyle(e).opacity); assert.equal(await seen(), '1');
    await drag(d, [w * .5, w * .5], h * .8, h * .35); await until(d, `the buttons stay over the words ${at}`, async () => (await seen()) === '0'); await pic(d, `pdf-down-${w}`);
    await drag(d, [w * .5, w * .5], h * .5, h * .6); await until(d, `the buttons don’t come back on the way up ${at}`, async () => (await seen()) === '1');
    await drag(d, [w * .5, w * .5], h * .8, h * .5); await until(d, `the buttons stay ${at}`, async () => (await seen()) === '0'); await d.touchscreen.tap(w / 2, h * .6); await until(d, `the buttons don’t come back with a tap ${at}`, async () => (await seen()) === '1');
    // A tap that stops pages still gliding from a quick flick brings them back too: the browser sends no click for it.
    const cdp = await d.context().newCDPSession(d), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: w / 2, y }] : [] });
    for (let n = 0; n < 10; n++) {
      await d.evaluate(() => { document.querySelector('.pdff-page').scrollTop = 0; }); await until(d, `not at the top ${at}`, async () => (await seen()) === '1'); await d.waitForTimeout(150);
      await touch('touchStart', h * .8); for (let i = 1; i <= 12; i++) { await touch('touchMove', h * (.8 - .025 * i)); await d.waitForTimeout(4); } await touch('touchEnd');
      if (n % 2) await d.waitForTimeout(80); await d.touchscreen.tap(w / 2, h * .6); await until(d, `a tap on gliding pages is lost ${at}, flick ${n + 1}`, async () => (await seen()) === '1', 4000); await d.waitForTimeout(250); assert.equal(await seen(), '1', `the buttons went again after the tap ${at}`);
    }
    await cdp.detach(); await d.evaluate(() => { document.querySelector('.pdff-page').scrollTop = 0; }); await d.waitForTimeout(500);
    // The button does what two taps do: closer, and back to how it was.
    const open = await place(d); await larger.tap(); await smaller.waitFor(); assert.ok((await place(d)).wide > open.wide * 2, `the button doesn’t go close ${at}`); await smaller.tap(); await larger.waitFor(); await until(d, `the button doesn’t go back ${at}`, async () => Math.abs((await place(d)).wide - open.wide) < 3); await said(0);
    const y = h > 500 ? 400 : 250; await twoTaps(d, w / 2, y); await smaller.waitFor(); await twoTaps(d, w / 2, y); await larger.waitFor(); await said(0);
    // A number close to the edge of the third page: from there on that much more of the pages is shown.
    await d.evaluate(() => { const v = document.querySelector('.pdff-page'); v.scrollTop += document.querySelectorAll('.pdf-pagewrap')[2].getBoundingClientRect().top - v.getBoundingClientRect().top - 40; });
    await until(d, `the third page isn’t drawn ${at}`, () => across(d, 2)); await until(d, `the number at the edge is out of sight ${at}`, async () => { const a = await across(d, 2); return a.right <= w && a.left >= 0; });
    await d.context().close();
  }
  // Turned on its side and back, larger or not: the same place, the same size.
  const d = await phone(s, 390, 844); await d.goto(`${BASE}/doc/${id}`); await drawn(d); await d.waitForTimeout(500);
  const go = (to) => d.evaluate((to) => { const v = document.querySelector('.pdff-page'), s = document.querySelector('.pdf-stack'); v.scrollTop = s.offsetHeight * to; }, to);
  for (const close of [false, true]) {
    // The third page has a number at its edge: measured once that page is there, and all of it is on the screen.
    await go(.6); await until(d, 'the third page isn’t there', async () => { const a = await across(d, 2); return a && a.right <= 390; }); await d.waitForTimeout(500); if (close) { await pinch(d, 195, 400, 90, 180); await d.getByRole('button', { name: 'Make the page smaller' }).waitFor(); await d.waitForTimeout(600); }
    const was = await place(d); await d.setViewportSize({ width: 844, height: 390 }); await until(d, `turned, the place is lost (${close})`, async () => Math.abs((await place(d)).y - was.y) < .02); await d.waitForTimeout(600); await pic(d, `pdf-turned-${close}`);
    await d.setViewportSize({ width: 390, height: 844 }); let is; await until(d, `turned back, it is not as it was (${close})`, async () => { is = await place(d); return Math.abs(is.y - was.y) < .02 && Math.abs(is.wide - was.wide) < 4 && Math.abs(is.x - was.x) < .02; }).catch((e) => { throw Error(`${e.message}: ${JSON.stringify([was, is])}`); });
    // Away and back again.
    await d.waitForTimeout(500); await d.goto(`${BASE}/pdf`); await d.locator('.af-row, .af-card').first().waitFor({ timeout: 60000 }); await d.goto(`${BASE}/doc/${id}`); await drawn(d, `when opened again (${close})`);
    await until(d, `opened again, it is somewhere else (${close}): ${JSON.stringify(was)}`, async () => { const is = await place(d); return Math.abs(is.y - was.y) < .02 && Math.abs(is.wide - was.wide) < 12; });
  }
  await d.context().close();
}

async function lesson(s, BASE, axe) {
  const { demo } = s, task = await seedSheet(s.p, demo); await s.p.waitForTimeout(1000);
  for (const [who, w, h, scheme] of [['Mia', 390, 844], ['Mia', 360, 640, 'dark'], ['Leo', 844, 390], ['', 390, 844]]) {
    const at = `for ${who || 'the teacher'} at ${w} px`, d = await phone(s, w, h, scheme), box = (id) => d.locator(`.pdf-box[data-qid="${id}"]`), stack = d.locator('.pdf-stack');
    if (who) { await d.goto(`${BASE}/dev.html?as=${who}`); await d.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); }
    await d.goto(who ? `${BASE}/learn/${demo.itemId}?task=${task}` : `${BASE}/class/${demo.classId}/lesson/${demo.itemId}?task=${task}`); await drawn(d); await d.waitForTimeout(500);
    // As wide as the task: every box is on the screen, and nothing has to be pulled sideways.
    const boxes = () => d.evaluate(() => [...document.querySelectorAll('.pdf-box.is-answer')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })), off = async () => { const l = await boxes(); assert.equal(l.length, 6, `boxes on the page ${at}: ${JSON.stringify(l)}`); return l.filter(([left, right]) => left < 0 || right > w).length; };
    await until(d, `the boxes aren’t there ${at}`, async () => (await boxes()).length === 6);
    assert.equal(await off(), 0, `boxes are past the edge ${at}: ${JSON.stringify(await boxes())}`); await wide(d, at); assert.ok(await stack.evaluate((e) => { const v = e.closest('.gv-inline'), r = v.getBoundingClientRect(); return e.getBoundingClientRect().width >= r.width - 1 && getComputedStyle(v).overflowX === 'hidden'; }), `the page can be pulled sideways ${at}`);
    // The white round the words is left out: what is on the page goes from side to side of the card, near its top, and the button is above the page.
    const lay = await d.evaluate(() => { const v = document.querySelector('.gv-inline'), r = v.getBoundingClientRect(), c = v.closest('.frame-body').getBoundingClientRect(), put = [...v.querySelectorAll('.pdf-box, .textLayer span')].filter((x) => x.matches('.pdf-box') || x.textContent.trim()).map((x) => x.getBoundingClientRect()), b = document.querySelector('.in-lesson .pdf-size-b').getBoundingClientRect(); return { card: c.width, view: r.width, words: Math.max(...put.map((x) => x.right)) - Math.min(...put.map((x) => x.left)), top: Math.min(...put.map((x) => x.top)) - r.top, over: b.bottom - r.top }; });
    assert.ok(lay.view > lay.card - 3 && lay.words > lay.view - 32 && lay.top >= 0 && lay.top < 28 && lay.over <= 1, `white is left round the words, or the button is over them ${at}: ${JSON.stringify(lay)}`);
    await box('pg0').evaluate((e) => e.scrollIntoView({ block: 'center' })); await d.waitForTimeout(300); await axe(d, `A PDF in a lesson ${at}`); await pic(d, `lesson-pdf-${who}-${w}`);
    const open = (await stack.boundingBox()).width, kb = h > 500 ? 300 : 170;
    // In sight: on the screen, above the keyboard, its words 16 px or more, and nothing over it.
    const ready = (id) => box(id).evaluate((b, [kb, w, h]) => { const f = b.querySelector('.pdf-ans-in'), r = b.getBoundingClientRect(), top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return { on: b.contains(document.activeElement), px: parseFloat(getComputedStyle(f).fontSize) * r.width / b.offsetWidth, r: [r.left, r.top, r.right, r.bottom].map(Math.round), seen: r.left >= 0 && r.right <= w && r.top >= 0 && r.bottom <= h - kb && b.contains(top) }; }, [kb, w, h]);
    for (const [id, words] of [['pg1', 'eaten'], ['pg4', 'have seen'], ['pw', 'I have been to Istanbul.']]) {
      await box(id).evaluate((e) => e.scrollIntoView({ block: 'center' })); await d.waitForTimeout(200);
      // A finger a little above the box still means the box; the others are pressed themselves.
      const b = await box(id).boundingBox(); await d.touchscreen.tap(b.x + b.width / 2, id === 'pg1' ? b.y - 5 : b.y + b.height / 2);
      await until(d, `${id} isn’t ready to write in ${at}`, async () => (await ready(id)).on); await keyboard(d, kb);
      let r; await until(d, `${id}: too small, or under the keyboard ${at}`, async () => { r = await ready(id); return r.on && r.seen && r.px >= 15.9; }).catch(async (e) => { await pic(d, `lesson-bad-${id}-${w}`); throw Error(`${e.message}: ${JSON.stringify(r)}`); });
      await d.keyboard.type(words); await pic(d, `lesson-pdf-${who}-${w}-${id}`); assert.equal(await box(id).locator('.pdf-ans-in').inputValue(), words);
      await d.evaluate(() => document.activeElement.blur()); await keyboard(d, 0); await until(d, `${id}: the page doesn’t go back ${at}`, async () => Math.abs((await stack.boundingBox()).width - open) < 2 && !(await off()));
    }
    // Closer and back with the button, and with two taps.
    await stack.evaluate((e) => e.scrollIntoView()); await d.waitForTimeout(300);
    await d.getByRole('button', { name: 'Make the page larger' }).tap(); await until(d, `the button doesn’t go close ${at}`, async () => (await stack.boundingBox()).width > open * 1.8); await wide(d, `${at}, larger`); await d.getByRole('button', { name: 'Make the page smaller' }).tap(); await until(d, `the button doesn’t go back ${at}`, async () => Math.abs((await stack.boundingBox()).width - open) < 2);
    await d.context().close();
  }
  // On a computer the page is in the task as it always was.
  const mia = s.p; await mia.setViewportSize({ width: 1300, height: 900 }); await mia.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?task=${task}`); await drawn(mia); assert.equal(await mia.locator('.gv-inline, .pdf-size-b').count(), 0);
  // An exam: two taps and two fingers do nothing. The button and the boxes work.
  await mia.evaluate(({ demo, task }) => { const f = JSON.parse(localStorage.getItem('mockfs')), at = `classes/${demo.classId}/items/${demo.itemId}/tasks/${task}`; f[at].exam = { minutes: 20 }; localStorage.setItem('mockfs', JSON.stringify(f)); }, { demo, task });
  const e = await phone(s, 390, 844); await e.goto(`${BASE}/dev.html?as=Mia`); await e.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 });
  await e.goto(`${BASE}/learn/${demo.itemId}?task=${task}`); await e.getByRole('button', { name: /^Start/ }).first().tap(); const sure = e.locator('.wn').getByRole('button', { name: /^Start/ }); await e.waitForTimeout(500); if (await sure.count()) await sure.tap(); await drawn(e);
  const page = e.locator('.pdf-stack'); await page.evaluate((x) => x.scrollIntoView()); await e.waitForTimeout(400); const was = (await page.boundingBox()).width;
  await twoTaps(e, 200, 330); await pinch(e, 195, 400, 90, 200); await e.waitForTimeout(500); assert.ok(Math.abs((await page.boundingBox()).width - was) < 2, 'an exam has gestures');
  await e.getByRole('button', { name: 'Make the page larger' }).tap(); await until(e, 'an exam has no way to a larger page', async () => (await page.boundingBox()).width > was * 1.8);
}

async function sheet(s, BASE, axe) {
  const id = await inBook(s);
  for (const [w, h, scheme] of [[390, 844], [360, 640, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), chip = d.getByRole('button', { name: /^Page \d of 4/ }), pages = d.getByRole('dialog', { name: 'Pages' });
    await d.goto(`${BASE}/doc/${id}`); await drawn(d); assert.equal(await chip.locator('svg').count(), 1, 'the page number has no picture of pages');
    await chip.tap(); await pages.waitFor(); await pages.locator('canvas').nth(1).waitFor(); await d.waitForTimeout(600);
    // The open page is marked, the columns are even, and nothing is over a small page.
    assert.deepEqual(await pages.locator('[aria-current="page"]').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['Page 1']);
    assert.ok(await pages.locator('.ppdf-more').evaluateAll((l) => l.every((b) => { const y = [...b.querySelectorAll('circle')].map((c) => c.getAttribute('cy')); return y.length === 3 && new Set(y).size === 1; })), 'the dots of a page aren’t •••');
    const over = await pages.locator('.ppdf-go').evaluateAll((l) => l.filter((b) => { const r = b.getBoundingClientRect(); return [[.9, .1], [.5, .5], [.1, .9]].some(([x, y]) => { const px = r.left + r.width * x, py = r.top + r.height * y; return py < innerHeight - 2 && py > 0 && !b.contains(document.elementFromPoint(px, py)) && !document.elementFromPoint(px, py)?.closest('header'); }); }).length); assert.equal(over, 0, `something is over a page ${at}`);
    const lefts = await pages.locator('.ppdf-page').evaluateAll((l) => { const x = l.map((e) => e.getBoundingClientRect()).filter((r, i, all) => Math.abs(r.top - all[0].top) < 2); return x.slice(1).map((r, i) => Math.round(r.left - x[i].right)); }); assert.ok(new Set(lefts).size <= 1 && lefts[0] <= 24, `the columns aren’t even ${at}: ${lefts}`);
    await axe(d, `All the pages ${at}`); await pic(d, `pdf-pages-${w}`);
    await pages.getByRole('button', { name: 'Page 3', exact: true }).tap(); await pages.waitFor({ state: 'detached' }); await until(d, `not on page 3 ${at}`, async () => /^3 of 4$/.test((await chip.innerText()).trim()));
    await chip.tap(); await pages.waitFor(); assert.equal(await pages.locator('[aria-current="page"]').getAttribute('aria-label'), 'Page 3');
    // What can be done with a page is under it; Back closes the sheet, not the PDF.
    await pages.getByRole('button', { name: 'Page 3: more' }).tap(); await d.getByRole('menuitem', { name: 'Turn right' }).waitFor(); await d.goBack(); await d.getByRole('menuitem', { name: 'Turn right' }).waitFor({ state: 'detached' });
    await d.goBack(); await pages.waitFor({ state: 'detached' }); assert.match(d.url(), new RegExp(id));
    // The search is there too.
    await chip.tap(); await pages.getByRole('button', { name: 'Search the PDF' }).tap(); await pages.waitFor({ state: 'detached' }); await d.getByRole('searchbox', { name: 'Search the PDF' }).waitFor(); await d.context().close();
  }
}

/** A teacher writes a box on their own PDF: its words are 16 px while they write, above the keyboard, and then the page has its size back. */
async function writes(s, BASE) {
  const id = await inBook(s);
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const at = `at ${w} px`, d = await phone(s, w, h), wideNow = () => d.locator('.pdf-stack').evaluate((e) => e.getBoundingClientRect().width), kb = 280;
    await d.goto(`${BASE}/doc/${id}`); await drawn(d);
    // One size for the whole PDF: a page further down with wider words makes it smaller when it is drawn, so every page is drawn first.
    const pages = d.locator('.pdf-pagewrap');
    for (let n = 0, all = await pages.count(); n < all; n++) { await pages.nth(n).evaluate((e) => e.scrollIntoView()); await until(d, `page ${n + 1} isn’t drawn ${at}`, async () => pages.nth(n).evaluate((e) => e.querySelector('canvas.pdf-page')?.dataset.drawn === '1')); }
    await pages.first().evaluate((e) => e.scrollIntoView()); await d.waitForTimeout(700); const open = await wideNow();
    await d.getByRole('button', { name: 'Edit', exact: true }).tap(); await d.locator('.pds-quick').waitFor(); await d.waitForTimeout(400);
    await d.locator('.pds-quick').getByRole('radio', { name: /^Text/ }).tap(); await d.waitForTimeout(300); await d.touchscreen.tap(w * .3, h * .45);
    const box = d.locator('.pdf-box'); await box.first().waitFor(); await keyboard(d, kb); await d.keyboard.type('Bring two euros');
    let r; await until(d, `the box is small, or under the keyboard ${at}`, async () => { r = await box.first().evaluate((b, [kb, w, h]) => { const x = b.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(b).fontSize) * x.width / b.offsetWidth, r: [x.left, x.top, x.right, x.bottom].map(Math.round), seen: x.left >= 0 && x.right <= w && x.top >= 0 && x.bottom <= h - kb }; }, [kb, w, h]); return r.seen && r.px >= 15.4; }).catch((e) => { throw Error(`${e.message}: ${JSON.stringify(r)}`); });
    await pic(d, `pdf-writes-${w}`); assert.match(await box.first().innerText(), /Bring two euros/);
    await d.evaluate(() => document.activeElement.blur()); await keyboard(d, 0); await until(d, `the page doesn’t go back ${at}`, async () => Math.abs((await wideNow()) - open) < 2).catch(async (e) => { await pic(d, `pdf-stays-large-${w}`); throw Error(`${e.message}: ${JSON.stringify(await d.evaluate((open) => ({ open, now: document.querySelector('.pdf-stack').getBoundingClientRect().width, view: document.querySelector('.pdf-stack').parentElement.clientWidth, writing: !!document.querySelector('[data-writing]'), on: document.activeElement?.className ?? '', kb: document.documentElement.style.getPropertyValue('--kb') }), open))}`); }); await d.context().close();
  }
}

export const phonePdfJourneys = (axe) => ({
  'PDFs on a phone: a PDF opens with its words as wide as the screen, and keeps the place and the size when it is turned or opened again': (s, BASE) => opens(s, BASE, axe),
  'PDFs on a phone: a PDF with answer boxes fits the lesson, and a box being written in is large and above the keyboard': (s, BASE) => lesson(s, BASE, axe),
  'PDFs on a phone: words a teacher writes on a page are large and above the keyboard, and then the page has its size back': writes,
  'PDFs on a phone: the page number opens all the pages, with the open one marked': (s, BASE) => sheet(s, BASE, axe),
});
