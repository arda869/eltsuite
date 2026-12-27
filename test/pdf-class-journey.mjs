// A PDF given to a class: the teacher gives it from Share, each learner writes and draws on a copy of their own and hands
// it in, and the teacher reads it, uses the red pen and gives it back. The answers never reach a learner. For test/smoke.mjs.
import assert from 'node:assert/strict';
import { known, openDoc, seedPdf, tool } from './pdf-edit-journey.mjs';
import { sheet, RIGHT } from './pdf-answers.mjs';

const shot = async (p, n) => { if (process.env.SHOT_DIR) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); } };
const until = async (what, say) => { for (let i = 0; i < 80; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(say); };
const db = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));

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
  const learner = async (name) => { const q = await ctx.newPage(); await q.setViewportSize({ width: 1180, height: 820 }); await q.goto(`${base}/dev.html?as=${name}`); await q.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); await q.goto(base + '/'); await q.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 15000 }).catch(() => {}); return q; };
  const seen = (q) => q.evaluate(() => document.body.innerText + [...document.querySelectorAll('input, textarea')].map((e) => e.value).join(' '));
  const mia = await learner('Mia'), card = mia.locator('.gv-from').getByRole('link', { name: /Things I have done/ });
  await card.waitFor({ timeout: 60000 }); assert.match(await card.innerText(), /Hand in by/); await card.scrollIntoViewIfNeeded(); await shot(mia, 'c2-home');
  if (axe) await axe(mia, 'Learner: Home with a PDF', found);
  await card.click(); const f = mia.locator('.pdf-ans-in'); await f.nth(6).waitFor({ timeout: 60000 });
  await mia.getByText('0 of 7 answered').waitFor();
  for (const [i, v] of ['have', 'ate', 'sushi', 'has been', 'have finished', 'have seen', 'I have been to Istanbul with my sister.'].entries()) await f.nth(i).fill(v);
  await mia.getByText('7 of 7 answered').waitFor();
  // Her pen and highlighter.
  const page = mia.locator('.pdf-pagewrap').first(), r = await page.boundingBox(), P = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  const line = async (q, pts) => { await q.mouse.move(...pts[0]); await q.mouse.down(); for (const a of pts.slice(1)) await q.mouse.move(...a, { steps: 6 }); await q.mouse.up(); };
  await mia.getByRole('button', { name: 'Highlight', exact: true }).click(); await line(mia, [P(.08, .151), P(.6, .151)]);
  await mia.getByRole('button', { name: 'Pen', exact: true }).click(); await line(mia, [P(.75, .19), P(.8, .23), P(.88, .18)]); await line(mia, [P(.6, .3), P(.7, .3)]);
  assert.equal(await mia.locator('.gv-ink path').count(), 3); await mia.getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await mia.locator('.gv-ink path').count(), 2);
  await shot(mia, 'c1-learner');
  if (axe) await axe(mia, 'Learner: a PDF from the teacher', found);
  await mia.waitForTimeout(2500); await mia.reload(); await f.nth(6).waitFor({ timeout: 60000 });
  await until(async () => await f.nth(6).inputValue() === 'I have been to Istanbul with my sister.' && await mia.locator('.gv-ink path').count() === 2, 'her words and lines are there again');
  await mia.setViewportSize({ width: 390, height: 800 }); await mia.waitForTimeout(700); await shot(mia, 'c1-phone');
  assert.ok(await mia.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('.gv-tools').getBoundingClientRect().right <= innerWidth - 8), 'nothing runs off a phone');
  if (axe) await axe(mia, 'Learner: a PDF on a phone', found);
  await mia.setViewportSize({ width: 1180, height: 820 });
  // Leo opens his and writes one answer.
  const leo = await learner('Leo'); await leo.locator('.gv-from a').first().click(); await leo.locator('.pdf-ans-in').first().waitFor({ timeout: 60000 }); assert.doesNotMatch(await seen(leo), /Istanbul/); await leo.locator('.pdf-ans-in').first().fill('has'); await leo.waitForTimeout(2500);
  await mia.bringToFront(); await mia.getByRole('button', { name: 'Hand in', exact: true }).click(); await mia.getByRole('dialog').getByRole('button', { name: 'Hand in' }).click();
  await mia.getByText('Handed in · 5 of 6 right').waitFor({ timeout: 30000 }); await mia.waitForTimeout(500); await shot(mia, 'c3-handed-in');
  assert.doesNotMatch(await seen(mia), /eaten|has gone|ZEBRA|GIRAFFE/, 'handed in, and still no right answers'); assert.equal(await mia.locator('.pdf-ans-said .ans.wrong').count(), 1);

  // The teacher: who has done it, Mia's copy, the red pen.
  await p.bringToFront(); await p.getByRole('tab', { name: 'Learners' }).click();
  await p.getByText(/^1 of \d+ handed in/).waitFor({ timeout: 30000 });
  const who = (n) => p.locator('.gv-list button', { hasText: n }); assert.match(await who('Mia').innerText(), /Handed in · 5 of 6 right/); assert.match(await who('Leo').innerText(), /Started · 1 of 7 answered/); assert.ok(await p.getByText('Not opened yet').count() > 0);
  await who('Mia').click(); const over = p.locator('.gv-over'); await over.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 }); await until(async () => (await over.locator('textarea').evaluateAll((l) => l.map((x) => x.value))).join().includes('Istanbul'), 'the teacher reads her sentence'); assert.equal(await over.locator('.gv-ink path').count(), 2); await shot(p, 'b3-learners');
  if (axe) await axe(p, 'PDF: a learner’s copy', found);
  await p.getByRole('button', { name: /Mark Mia/ }).click(); const box = await over.locator('.pdf-pagewrap').first().boundingBox(), Q = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  await p.getByText('Mia sees your marks when you give the copy back.').waitFor();
  await line(p, [Q(.3, .2), Q(.33, .215), Q(.37, .2)]); await p.getByRole('button', { name: 'Tick' }).click(); await p.mouse.click(...Q(.62, .23)); await p.getByRole('button', { name: 'Cross' }).click(); await p.mouse.click(...Q(.62, .19));
  await until(async () => await over.locator('.gv-ink path').count() === 5, 'three red marks'); await shot(p, 'b4-red-pen');
  if (axe) await axe(p, 'PDF: the red pen', found);
  await p.waitForTimeout(1500); assert.equal(await mia.locator('.gv-ink path').count(), 2, 'Mia doesn’t see them yet');
  await p.getByRole('button', { name: 'Give the copy back to Mia' }).click(); await p.getByRole('button', { name: 'Given back to Mia' }).waitFor();
  await until(async () => await mia.locator('.gv-ink path').count() === 5, 'now she does'); await mia.getByText(/given your PDF back/).waitFor(); await mia.bringToFront(); await shot(mia, 'c4-given-back');
  await p.bringToFront(); await p.getByRole('button', { name: 'My PDF' }).click(); await over.waitFor({ state: 'detached' }); assert.equal(await p.locator('.pdf-box').count(), 7, 'the teacher’s own PDF is as it was');
  return known(s);
}
