// A PDF given to a class: the teacher gives it from Share, each learner writes and draws on a copy of their own and hands
// it in, and the teacher reads it, uses the red pen and gives it back. The answers never reach a learner. For test/smoke.mjs.
import assert from 'node:assert/strict';
import { known, openDoc, seedPdf, tool } from './pdf-edit-journey.mjs';
import { sheet, RIGHT } from './pdf-answers.mjs';

const shot = async (p, n) => { if (process.env.SHOT_DIR) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); } };
const until = async (what, say) => { for (let i = 0; i < 80; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(say); };
const db = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));

/** The learner's page on a phone, with fingers: the words of the page are as wide as the screen, a box is moved in on and out of again,
 *  two fingers and a double tap zoom, and nothing has to be pulled sideways to be read. */
async function onPhone(q, name, { writes = false } = {}) {
  await q.setViewportSize({ width: 390, height: 844 }); const cdp = await q.context().newCDPSession(q); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const touch = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) }), tap = async (x, y) => { await touch('touchStart', [x, y]); await touch('touchEnd'); };
  // Both taps are sent at once, as a finger does: it does not wait for a page that is busy drawing.
  const twice = (x, y) => Promise.all([touch('touchStart', [x, y]), touch('touchEnd'), touch('touchStart', [x, y]), touch('touchEnd')]);
  const look = () => q.evaluate(() => { const v = document.querySelector('.gv-page'), s0 = v.querySelector('.pdf-stack'), s = s0.getBoundingClientRect(), r = v.getBoundingClientRect(); return { wide: Math.round(s.width), left: Math.round(s.left), over: document.documentElement.scrollWidth - innerWidth, out: [...s0.querySelectorAll('.pdf-box, .textLayer span')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && (b.left < 0 || b.right > innerWidth); }).length, top: r.top, high: r.height }; });
  const wide = async (test, say) => { let w; for (let i = 0; i < 40; i++) { w = await look(); if (test(w)) { await q.waitForTimeout(350); return w; } await q.waitForTimeout(100); } assert.fail(`${say}: ${JSON.stringify(w)}, opened at ${open}`); };
  // At least as wide as the phone, with only empty paper past its sides: every word and every box is on the screen.
  let open = 0; const whole = (say) => wide((w) => w.wide >= 390 && w.wide < 580 && w.left <= 0 && w.over <= 1 && w.out === 0 && (!open || Math.abs(w.wide - open) <= 1), say);
  // Where its words are is known once a page is drawn.
  await q.waitForFunction(() => document.querySelector('.gv-page .pdf-page[data-drawn="1"]'), null, { timeout: 60000 }); await q.waitForTimeout(600);
  const first = await whole('the words are as wide as the phone'); open = first.wide; await shot(q, name);
  assert.ok(first.high > 844 * .66, `the page has two thirds of the screen: ${JSON.stringify(first)}`);
  assert.ok(await q.evaluate(() => document.querySelector('.gv-head').getBoundingClientRect().top - document.querySelector('.topbar').getBoundingClientRect().bottom) < 2, 'no empty strip under the bar');
  if (writes) assert.ok((await q.getByRole('button', { name: 'Hand in', exact: true }).boundingBox()).y > 700, 'Hand in is at the bottom');
  // How large its words are on the screen, and whether all of the box is in view.
  const at = (id) => q.locator(`.pdf-box[data-qid="${id}"]`), seen = (id) => at(id).evaluate((b) => { const f = b.querySelector('.pdf-ans-in, .pdf-ans-said'), r = b.getBoundingClientRect(), v = document.querySelector('.gv-page').getBoundingClientRect(); return { px: parseFloat(getComputedStyle(f).fontSize) * r.width / b.offsetWidth, inside: r.left >= v.left - 1 && r.right <= v.right + 1 && r.top >= v.top - 1 && r.bottom <= v.bottom + 1, r: [r.left, r.top, r.right, r.bottom], v: [v.left, v.top, v.right, v.bottom] }; });
  const tapBox = async (id) => { await at(id).scrollIntoViewIfNeeded(); const b = await at(id).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
  for (const id of ['pg1', 'pw']) {
    await tapBox(id); await wide((w) => w.wide > open + 1, `${id}: the page comes closer`); const s = await seen(id);
    if (id === 'pw' && await q.getByText(/given back your PDF/).count()) { assert.ok(s.inside && await at(id).getAttribute('data-grown') === null, 'the teacher’s marks stay on the writing'); assert.ok(await q.evaluate(() => { const b = document.querySelector('.pdf-box[data-qid="pw"]').getBoundingClientRect(); return [...document.querySelectorAll('.gv-ink path')].filter((x) => { const r = x.getBoundingClientRect(); return r.left >= b.left - 2 && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom; }).length >= 2; }), 'the tick and the line are inside the box'); }
    else assert.ok(s.px >= 15.9 && s.inside, `${name} ${id}: 16 px and in view: ${JSON.stringify(s)}`); await shot(q, `${name}-${id}`);
    if (writes) { await until(() => at(id).evaluate((b) => b.contains(document.activeElement)), `${id}: ready to write`); await q.evaluate(() => document.activeElement.blur()); }
    else { await q.waitForTimeout(600); /* the page does not go back in the half second after it moved in */ const v = await look(); await tap(195, v.top + v.high - 30); }
    await whole(`${id}: the page goes back`);
  }
  // Two fingers, then a double tap, above the title where no box is.
  const mid = (await look()).top + 30;
  await touch('touchStart', [150, mid], [240, mid]); for (let i = 1; i <= 6; i++) await touch('touchMove', [150 - i * 12, mid], [240 + i * 12, mid]); await touch('touchEnd');
  await wide((w) => w.wide > 600, 'two fingers make the page larger'); await twice(200, mid); await whole('a double tap shows the whole page');
  await twice(200, mid); await wide((w) => w.wide > 600, 'a double tap goes in'); await twice(200, mid); await whole('and out again');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach();
}

export async function givenToClass(s, base, axe, found) {
  const { p, ctx } = s, { bytes, spots } = await sheet();
  await p.setViewportSize({ width: 1366, height: 820 });
  const id = await seedPdf(p, bytes, 'Things I have done'); await openDoc(p, base, id);
  // Five gaps to write in, a place to write, and a note only teachers see.
  await p.evaluate(({ spots, RIGHT }) => {
    const ed = [...document.querySelectorAll('.ProseMirror')].find((x) => x.querySelector('.pdf-pagewrap')).editor, box = (attrs, ...content) => ({ type: 'pdfBox', attrs: { page: 0, ...attrs }, content });
    const list = [...RIGHT.map((answers, i) => box({ x: spots[i].x - spots[i].w / 2, y: spots[i].y - .016, w: spots[i].w, h: .027, fs: 13 }, { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'pg' + i, answers } }] })),
      box({ x: .08, y: .39, w: .84, h: .12, fs: 13 }, { type: 'writing', attrs: { id: 'pw', rich: false, model: 'ZEBRA model answer' } }), box({ x: .6, y: .03, w: .3, fs: 11, key: true }, { type: 'paragraph', content: [{ type: 'text', text: 'GIRAFFE only for teachers' }] })];
    ed.commands.insertContentAt(ed.state.doc.firstChild.nodeSize - 1, list);
  }, { spots, RIGHT });
  await until(async () => await p.locator('.pdf-box').count() === 7, 'the boxes are on the page');
  // And a word of the page itself taken out: it must leave the learners' file too.
  await tool(p, 'Make gaps').click(); await p.getByRole('button', { name: 'Make a gap: sushi', exact: true }).first().click({ timeout: 60000 }); await p.locator('.pds-key li').first().waitFor({ timeout: 30000 }); await p.keyboard.press('Escape');
  assert.equal(await p.getByRole('tab', { name: 'Learners' }).count(), 0, 'Learners is there once it is given to a class');

  // Share → the class → what to do and by when.
  await p.getByRole('button', { name: /^Share/ }).first().click();
  const search = p.getByRole('combobox').or(p.getByPlaceholder(/Add a class/)).first(); await search.click(); await shot(p, 'g1-share');
  await p.getByRole('option', { name: /each learner answers a copy/ }).first().click();
  const win = p.getByRole('dialog', { name: /^Give / }); await win.getByLabel('What to do').fill('Complete the sentences. Then write about one thing you have done.');
  const by = await p.evaluate(() => { const d = new Date(Date.now() + 3 * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
  await win.getByLabel('Hand in by').fill(by); await shot(p, 'g2-give');
  if (axe) await axe(p, 'PDF: give it to a class', found);
  await win.getByRole('button', { name: 'Give to the class' }).click();
  await p.getByText(/Each learner has a copy of their own/).waitFor({ timeout: 90000 }); await shot(p, 'g3-given');
  if (axe) await axe(p, 'PDF: shared with a class', found);
  await p.keyboard.press('Escape');
  const all = await db(p), [at, item] = Object.entries(all).find(([k, v]) => /^classes\/[^/]+\/items\/[^/]+$/.test(k) && v.givenPdf), task = `${at}/tasks/${item.givenPdf.task}`;
  assert.doesNotMatch(JSON.stringify([item, all[task]]), /eaten|has gone|sushi|ZEBRA|GIRAFFE/, 'no answers in what learners open');
  assert.match(JSON.stringify(all[`${task}/private/key`]), /eaten/); assert.ok(!Object.keys(all).some((k) => k.startsWith(`sharedDocs/${id}/private/give-`)), 'the waiting copy is gone');

  const words = await p.evaluate(async ({ at, copy }) => { const f = JSON.parse(localStorage.getItem('mockfs')), root = at.split('/items/')[0], m = f[`${root}/media/${copy}`], { fromBase64, openPdf } = await import('/src/pdf/pdfData.ts'); const parts = Array.from({ length: m.parts }, (_, k) => fromBase64(f[`${root}/media/${copy}_p${k}`].data)), b = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of parts) { b.set(x, i); i += x.length; } const pdf = await openPdf(b); return (await (await pdf.getPage(1)).getTextContent()).items.map((x) => x.str).join(' '); }, { at, copy: at.split('/').pop() });
  assert.match(words, /present perfect/); assert.doesNotMatch(words, /sushi|GIRAFFE/, 'nor in the file they open');
  const learner = async (name) => { const q = await ctx.newPage(); await q.setViewportSize({ width: 1180, height: 820 }); await q.goto(`${base}/dev.html?as=${name}`); await q.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); /* Choose a picture: put off whenever it opens, also late on a busy computer. */ const later = q.getByRole('button', { name: 'Later', exact: true }); await q.addLocatorHandler(later, (b) => b.click()); await q.goto(base + '/'); await later.click({ timeout: 15000 }).catch(() => {}); return q; };
  const seen = (q) => q.evaluate(() => document.body.innerText + [...document.querySelectorAll('input, textarea')].map((e) => e.value).join(' '));
  const mia = await learner('Mia'), card = mia.locator('.gv-from').getByRole('link', { name: /Things I have done/ });
  await card.waitFor({ timeout: 60000 }); assert.match(await card.innerText(), /Hand in by/); await card.scrollIntoViewIfNeeded(); await shot(mia, 'c2-home');
  if (axe) await axe(mia, 'Learner: Home with a PDF', found);
  await card.click(); const f = mia.locator('.pdf-ans-in'); await f.nth(6).waitFor({ timeout: 60000 });
  await mia.getByText('0 of 7 answered').waitFor();
  // On a computer the wheel and the keys move the page to its end, and Hand in stays in sight.
  const last = () => mia.evaluate(() => { const r = [...document.querySelectorAll('.gv-page .pdf-page')].at(-1).getBoundingClientRect(), b = [...document.querySelectorAll('.gv-in')].at(-1).getBoundingClientRect(); return { end: Math.round(r.bottom), high: innerHeight, send: b.top >= 0 && b.bottom <= innerHeight && document.elementFromPoint(b.x + 8, b.y + b.height / 2)?.closest('.gv-in') != null }; });
  const before = await last(); assert.ok(before.end > before.high, 'the PDF is longer than the window'); await mia.mouse.move(600, 600); await mia.mouse.wheel(0, 300); await until(async () => (await last()).end <= before.end - 200, 'the wheel moves the PDF');
  await mia.keyboard.press('End'); await until(async () => { const x = await last(); return x.end <= x.high; }, 'End shows the end of the PDF'); await shot(mia, 'F2-learner-computer-end'); assert.ok((await last()).send, 'Hand in is in sight at the end of the PDF'); await mia.keyboard.press('Home'); await mia.waitForTimeout(300);
  // The same on a small laptop, a large screen and a tablet on its side.
  for (const [width, height] of [[1366, 768], [1280, 720], [1920, 1080], [1024, 768]]) {
    await mia.setViewportSize({ width, height }); await mia.keyboard.press('Home'); await mia.waitForTimeout(500); const at = await last(), what = `${width}×${height}`; assert.ok(at.end > at.high, `${what}: longer than the window`);
    await mia.mouse.move(width / 2, height / 2); await mia.mouse.wheel(0, 150); await until(async () => (await last()).end < at.end - 50, `${what}: the wheel`); const two = await last();
    await mia.keyboard.press('PageDown'); await until(async () => (await last()).end < two.end - 50 || two.end <= two.high, `${what}: Page Down`); for (let was = NaN, now; (now = (await last()).end) !== was; was = now) await mia.waitForTimeout(250); /* still moving: a key pressed now may be lost */ await mia.keyboard.press('End'); await until(async () => { const x = await last(); return x.end <= x.high && x.send; }, `${what}: End, with Hand in in sight`);
  }
  await mia.setViewportSize({ width: 1180, height: 820 }); await mia.keyboard.press('Home'); await mia.waitForTimeout(300);
  // What a learner writes is never changed.
  await f.nth(6).click(); await mia.keyboard.type('Becuase teh recieve adn '); await mia.waitForTimeout(400); assert.equal(await f.nth(6).inputValue(), 'Becuase teh recieve adn '); assert.deepEqual(await f.nth(6).evaluate((e) => [e.spellcheck, e.getAttribute('autocorrect'), e.getAttribute('autocomplete')]), [false, 'off', 'off']);
  for (const [i, v] of ['have', 'ate', 'sushi', 'has been', 'have finished', 'have seen', 'I have been to Istanbul with my sister.'].entries()) await f.nth(i).fill(v);
  await mia.getByText('7 of 7 answered').waitFor();
  // Her pen and highlighter.
  const page = mia.locator('.pdf-pagewrap').first(), r = await page.boundingBox(), P = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  const line = async (q, pts) => { await q.mouse.move(...pts[0]); await q.mouse.down(); for (const a of pts.slice(1)) await q.mouse.move(...a, { steps: 6 }); await q.mouse.up(); };
  await mia.getByRole('button', { name: 'Highlight', exact: true }).click(); await line(mia, [P(.08, .151), P(.6, .151)]);
  await mia.getByRole('button', { name: 'Pen', exact: true }).click(); await line(mia, [P(.1, .379), P(.42, .379)]); await line(mia, [P(.6, .3), P(.7, .3)]);
  assert.equal(await mia.locator('.gv-ink path').count(), 3); await mia.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await mia.locator('.gv-ink path').count(), 2);
  await shot(mia, 'c1-learner');
  if (axe) await axe(mia, 'Learner: a PDF from the teacher', found);
  await mia.waitForTimeout(2500); await mia.reload(); await f.nth(6).waitFor({ timeout: 60000 });
  await until(async () => await f.nth(6).inputValue() === 'I have been to Istanbul with my sister.' && await mia.locator('.gv-ink path').count() === 2, 'her words and lines are there again');
  await onPhone(mia, 'c1-phone', { writes: true });
  if (axe) await axe(mia, 'Learner: a PDF on a phone', found);
  await mia.setViewportSize({ width: 1180, height: 820 });
  // Every box has an answer, but she has not handed the PDF in: Home says so, and so does the teacher's count.
  await mia.goto(`${base}/`); const waits = mia.locator('.gv-from').getByRole('link', { name: /Things I have done/ }); await waits.waitFor({ timeout: 60000 }); assert.doesNotMatch(await mia.locator('main').innerText(), /handed in(?! yet)/i, 'every box is filled in, but the PDF isn’t handed in'); await shot(mia, 'F3-home-not-handed-in'); await mia.goBack(); await f.nth(6).waitFor({ timeout: 60000 });
  // Leo opens his and writes one answer.
  const leo = await learner('Leo'); await leo.locator('.gv-from a').first().click(); await leo.locator('.pdf-ans-in').first().waitFor({ timeout: 60000 }); assert.doesNotMatch(await seen(leo), /Istanbul/); await leo.locator('.pdf-ans-in').first().fill('has'); await leo.waitForTimeout(2500);
  await mia.bringToFront(); await mia.getByRole('button', { name: 'Hand in', exact: true }).click(); await mia.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();
  await mia.getByText('Handed in · 5 of 6 right').waitFor({ timeout: 30000 }); await mia.waitForTimeout(500); await shot(mia, 'c3-handed-in'); await onPhone(mia, 'c3-phone'); await mia.setViewportSize({ width: 1180, height: 820 });
  assert.doesNotMatch(await seen(mia), /eaten|has gone|ZEBRA|GIRAFFE/, 'handed in, and still no right answers'); assert.equal(await mia.locator('.pdf-ans-said .ans.wrong').count(), 1);

  // The teacher: who has done it, Mia's copy, the red pen.
  await p.bringToFront(); await p.getByRole('tab', { name: 'Learners' }).click();
  await p.getByText(/^1 of \d+ handed in/).waitFor({ timeout: 30000 });
  const who = (n) => p.locator('.gv-list button', { hasText: n }); assert.match(await who('Mia').innerText(), /Handed in · 5 of 6 right/); assert.match(await who('Leo').innerText(), /Started · 1 of 7 answered/); assert.ok(await p.getByText('Not opened yet').count() > 0);
  await who('Mia').click(); const over = p.locator('.gv-over'); await over.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 }); await until(async () => (await over.locator('textarea').evaluateAll((l) => l.map((x) => x.value))).join().includes('Istanbul'), 'the teacher reads her sentence'); assert.equal(await over.locator('.gv-ink path').count(), 2); await shot(p, 'b3-learners');
  if (axe) await axe(p, 'PDF: a learner’s copy', found);
  // The same copy on a phone: as wide as the screen, and a finger moves the page until Mark is pressed.
  await p.setViewportSize({ width: 390, height: 844 }); const fits = () => over.locator('.pdf-stack').evaluate((x) => Math.round(x.getBoundingClientRect().width));
  await until(async () => await fits() >= 390 && await over.evaluate((v) => [...v.querySelectorAll('.pdf-box')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })), 'the copy is as wide as the phone, with every box on it'); assert.equal(await over.locator('.gv-pen.on').count(), 0); await shot(p, 'b3-phone');
  await over.getByRole('button', { name: 'Mark', exact: true }).click(); await p.getByRole('button', { name: 'Cross' }).waitFor(); await shot(p, 'b4-phone-pens');
  await p.locator('.pds-side.over').getByRole('button', { name: /^Close/ }).first().click(); await over.locator('.gv-pen.on').waitFor(); await shot(p, 'b4-phone'); await over.getByRole('button', { name: 'Done', exact: true }).click();
  assert.equal(await over.locator('.gv-pen.on').count(), 0); await p.setViewportSize({ width: 1366, height: 820 }); await p.getByRole('tab', { name: 'Learners' }).click();
  await p.getByRole('button', { name: /Mark Mia/ }).click(); const box = await over.locator('.pdf-pagewrap').first().boundingBox(), Q = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  await p.getByText('Mia sees your marks when you give the copy back.').waitFor();
  const on = async (id, x, y) => { const b = await over.locator(`.pdf-box[data-qid="${id}"]`).boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
  await line(p, [await on('pw', .02, .3), await on('pw', .2, .3)]); await p.getByRole('button', { name: 'Tick' }).click(); await p.mouse.click(...await on('pw', .55, .2)); await p.getByRole('button', { name: 'Cross' }).click(); await p.mouse.click(...await on('pg1', .85, .5));
  await until(async () => await over.locator('.gv-ink path').count() === 5, 'three red marks'); await shot(p, 'b4-red-pen');
  if (axe) await axe(p, 'PDF: the red pen', found);
  await p.waitForTimeout(1500); assert.equal(await mia.locator('.gv-ink path').count(), 2, 'Mia doesn’t see them yet');
  // The same copy from “Mark the answer” in the class: her lines and the teacher's, and the same pen.
  const t = await ctx.newPage(), root = at.split('/items/')[0], mark = t.getByText('Mark the answer', { exact: true }); await t.setViewportSize({ width: 1366, height: 820 }); await t.goto(`${base}/dev.html?as=teacher`); await t.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') === 'teacher1', null, { timeout: 60000 }); await t.goto(`${base}/${root.replace('classes/', 'class/')}`); await mark.waitFor({ timeout: 90000 }); await shot(t, 'i3-class'); await mark.click({ timeout: 60000 });
  const win2 = t.getByRole('dialog').filter({ hasText: 'Mia' }); await until(async () => await win2.locator('.gv-ink path').count() === 5, 'her lines and the red marks are in the marking window'); await win2.getByRole('button', { name: 'Red pen' }).click(); await shot(t, 'i3-mark-the-answer'); if (axe) await axe(t, 'Marking window: a PDF with the red pen', found);
  await win2.getByRole('button', { name: 'Tick' }).click(); await win2.locator('.pdf-box[data-qid="pg2"]').evaluate((e) => e.scrollIntoView({ block: 'center' })); await t.waitForTimeout(400); const wb = await win2.locator('.pdf-box[data-qid="pg2"]').boundingBox(); await t.mouse.click(wb.x + wb.width * .9, wb.y + wb.height / 2); await until(async () => await win2.locator('.gv-ink path').count() === 6, 'a tick from here'); await shot(t, 'i3-both-pens'); await t.waitForTimeout(1200); await win2.getByRole('button', { name: 'Undo', exact: true }).click(); await t.waitForTimeout(1200); await t.keyboard.press('Escape'); await t.waitForTimeout(500); await p.bringToFront();
  // The bar has the red pen, not the tools for the teacher's own page.
  assert.equal(await p.locator('.pds-quick').getByRole('radio', { name: 'Text box' }).count(), 0); await p.locator('.pds-quick').getByText('Mia’s copy').waitFor();
  await p.getByRole('button', { name: 'Give the copy back to Mia' }).click(); await p.getByRole('button', { name: 'Given back to Mia' }).waitFor();
  await until(async () => await mia.locator('.gv-ink path').count() === 5, 'now she does'); await mia.getByText(/given back your PDF/).waitFor(); await mia.bringToFront(); await shot(mia, 'c4-given-back'); await onPhone(mia, 'c4-phone'); if (axe) await axe(mia, 'Learner: a PDF given back, on a phone', found); await mia.setViewportSize({ width: 1180, height: 820 });
  // Nothing waits for the teacher any more, and her Home says the PDF came back.
  await t.bringToFront(); await t.reload(); await t.getByText('Things I have done').first().waitFor({ timeout: 60000 }); await t.waitForTimeout(1500); assert.equal(await mark.count(), 0, 'nothing to mark in the class'); await t.goto(base + '/'); await t.locator('main').waitFor(); await t.waitForTimeout(2500); assert.doesNotMatch(await t.locator('main').innerText(), /1 to mark/); await shot(t, 'i5-teacher-home'); await t.close();
  await mia.bringToFront(); await mia.goto(base + '/'); await mia.locator('.gv-from').getByText(/Given back · 5 of 6 right/).waitFor({ timeout: 30000 }); await shot(mia, 'i5-learner-home'); await mia.goBack();
  await p.bringToFront(); await p.getByRole('button', { name: 'My PDF' }).click(); await over.waitFor({ state: 'detached' }); assert.equal(await p.locator('.pdf-box').count(), 7, 'the teacher’s own PDF is as it was');
  // Checking, where the PDF is in the class: it says what learners see, and No checking is what it says.
  await p.goto(`${base}/${at.replace('classes/', 'class/').replace('/items/', '/lesson/')}`); const check = p.locator('[data-setting="check"]'); await check.getByText('When learners hand in, they see which of their answers are right. They don’t see the correct answers.').waitFor({ timeout: 60000 }); assert.equal(await check.getByText('Show the score').count(), 0); await shot(p, 'checking-told');
  await mia.bringToFront(); await mia.locator('.pdf-ans-said .ans.wrong').first().waitFor({ timeout: 60000 }); await p.bringToFront(); await check.getByRole('button').first().click(); await p.getByRole('option', { name: /^No checking/ }).click(); await check.getByText(/they don’t see which of their answers are right/).waitFor(); if (axe) await axe(p, 'A PDF in a class: Checking', found);
  await mia.bringToFront(); await until(async () => await mia.locator('.pdf-ans-said .ans.wrong').count() === 0 && (await mia.locator('.gv-score').innerText()) === 'Handed in', 'she isn’t told what is right'); await mia.reload(); await mia.locator('.gv-score').waitFor({ timeout: 60000 }); await mia.waitForTimeout(2500); assert.equal(await mia.locator('.pdf-ans-said .ans:is(.wrong, .right)').count(), 0); assert.equal(await mia.locator('.gv-ink path').count(), 5, 'the teacher’s pen stays'); await shot(mia, 'checking-quiet'); await mia.goto(base + '/'); await mia.locator('.gv-from').getByText('Given back', { exact: true }).waitFor({ timeout: 30000 });
  return known(s);
}
