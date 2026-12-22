// The PDF app's teacher tools made in the second round, in a real browser: Learner A and B copies, print
// savers, pictures and QR codes, larger print, a smaller file, and words explained. Used by test/smoke.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixture } from './pdf-edit-lib.mjs';
import { known, onlyWords, openDoc, seedPdf, shot, textOf, tool } from './pdf-edit-journey.mjs';

const size = async (p, w = 1440, h = 900) => p.setViewportSize({ width: w, height: h });
// Where some words are on a page of a test PDF: shares of the page.
export async function spot(name, words, n = 1) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'), pdf = await pdfjs.getDocument({ data: await fixture(name), verbosity: 0 }).promise, pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1 });
  const all = (await pg.getTextContent()).items, whole = all.find((i) => i.str.includes(words)) ?? all.find((i) => words.startsWith(i.str.trim()) && i.str.trim());
  const [x, y] = vp.convertToViewportPoint(whole.transform[4], whole.transform[5]);
  return { x: x / vp.width, y: (y - whole.height) / vp.height, w: whole.width / vp.width, h: (whole.height * 1.3) / vp.height };
}
async function drag(p, s, n = 0) {
  const r = await p.locator('.pdf-page').nth(n).boundingBox(), at = (x, y) => [r.x + x * r.width, r.y + y * r.height];
  await p.mouse.move(...at(s.x - 0.01, s.y - 0.003)); await p.mouse.down(); await p.mouse.move(...at(s.x + s.w / 2, s.y + s.h / 2)); await p.mouse.move(...at(s.x + s.w + 0.02, s.y + s.h + 0.003)); await p.mouse.up();
}
const download = async (p, menu, item) => { await tool(p, menu).last().click({ timeout: 60000 }); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name: item }).click()]); return new Uint8Array(await readFile(await f.path())); };

export async function abCopies(s, base, axe, found) {
  const { p } = s;
  await size(p);
  const id = await seedPdf(p, 'worksheet', 'Daily routines');
  await openDoc(p, base, id);
  const place = () => p.locator('.pdf-page').first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }), at = await place();
  await tool(p, 'Learner A and B').click();
  assert.equal(await tool(p, 'See both copies').isDisabled(), true, 'nothing marked yet');
  const one = await spot('worksheet', 'What time does Maria'), two = await spot('worksheet', 'Who does she have');
  await p.locator('.rtt-catch').waitFor();
  await drag(p, one); await p.locator('.ab-mark.ab-a').waitFor();
  await p.getByRole('radiogroup', { name: 'The next part is for' }).getByRole('radio', { name: 'Learner B' }).click();
  await drag(p, two); await p.locator('.ab-mark.ab-b').waitFor();
  assert.equal(await place(), at, 'the page doesn’t move');
  if (axe) await axe(p, 'PDF: Learner A and B', found);
  await shot(p, 'ab');
  await tool(p, 'See both copies').click();
  await p.locator('.cps-b canvas[data-drawn]').first().waitFor({ timeout: 90000 });
  if (axe) await axe(p, 'PDF: Learner A and B, both copies', found);
  // The other's part is blank on the page…
  const ink = (who, r) => p.locator(`.cps-${who} canvas`).first().evaluate((c, r) => { const d = c.getContext('2d').getImageData(Math.round(r.x * c.width), Math.round(r.y * c.height), Math.round(r.w * c.width), Math.round(r.h * c.height)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200) n++; return n; }, r);
  assert.equal(await ink('a', two), 0, 'Learner A’s page is blank where B’s part was'); assert.ok((await ink('a', one)) > 5); assert.equal(await ink('b', one), 0); assert.ok((await ink('b', two)) > 5);
  // …and nowhere in the file.
  const a = await download(p, 'Download', /Learner A/), b = await download(p, 'Download', /Learner B/), ta = await textOf(a), tb = await textOf(b);
  assert.match(ta, /What time does Maria/); assert.doesNotMatch(ta, /Who does she have/); assert.match(ta, /Learner A/); assert.match(ta, /quick breakfast/, 'the rest can still be searched');
  assert.match(tb, /Who does she have/); assert.doesNotMatch(tb, /What time does Maria/); assert.match(tb, /Learner B/);
  await onlyWords(a, /Who does she|have breakfast with/); await onlyWords(b, /What time does/);
  await tool(p, 'Back to marking').click();
  // A whole page, undone in the usual place; and it is all still there after a reload.
  await p.getByRole('radiogroup', { name: 'All of page 1' }).getByRole('radio', { name: 'Learner A' }).click(); await p.locator('.ab-mark.whole').waitFor();
  await p.locator('.qb-i[aria-label^="Undo"]').click(); await p.locator('.ab-mark.whole').waitFor({ state: 'detached' });
  await p.getByText('Saved', { exact: true }).first().waitFor();
  await openDoc(p, base, id); await tool(p, 'Learner A and B').click(); await p.locator('.ab-list li').nth(1).waitFor();
  return known(s);
}
