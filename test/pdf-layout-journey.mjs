// The PDF screen: the pages at the left, the tools and settings at the right, and the teacher's signature and the date. For test/smoke.mjs.
import assert from 'node:assert/strict';
import { known, openDoc, seedPdf, shot, tool, toTools } from './pdf-edit-journey.mjs';

export async function layoutAndSignature(s, base, axe, found) {
  const { p } = s; await p.setViewportSize({ width: 1366, height: 768 });
  const id = await seedPdf(p, 'worksheet', 'Daily routines'); await openDoc(p, base, id);
  const quick = p.locator('.pds-quick'), pages = p.locator('.pds-pages'), side = p.locator('.pds-side'), bar = (n) => quick.getByRole('radio', { name: n, exact: true });
  await pages.locator('.pdff-th').first().waitFor(); await p.locator('.pds-tools').waitFor();
  // Every tool has its place, and the bar is one height.
  for (const n of ['Select', 'Highlight', 'Draw', 'Text box', 'Edit text', 'Comment on the page']) assert.ok(await bar(n).isVisible(), n);
  for (const n of ['Header and footer', 'Make gaps', 'Explain words', 'Make a lesson task', 'Show in class', 'Print or download', 'Copies for learners', 'Learner A and B']) assert.ok(await tool(p, n).isVisible(), n);
  assert.equal(await tool(p, 'Clean up a scan').count(), 0, 'a PDF with words has no scan to clean up');
  assert.ok(await pages.getByRole('button', { name: 'Arrange pages' }).isVisible());
  // What is in the hand has its settings at the right; closing it brings the tools back.
  for (const [n, head] of [['Draw', 'Draw'], ['Highlight', 'Highlight'], ['Text box', 'Text box'], ['Edit text', 'Edit text']]) { await bar(n).click(); await side.getByRole('tab', { name: head, exact: true }).waitFor(); if (axe) await axe(p, `PDF layout: ${n}`, found); }
  await toTools(p); await tool(p, 'Print or download').click(); for (const n of ['Print', 'Download PDF', 'Save paper and ink', 'Larger print', 'Smaller file']) assert.ok(await side.getByRole('button', { name: n, exact: true }).isVisible(), n);
  if (axe) await axe(p, 'PDF layout: Print or download', found); await toTools(p);
  // Both panes fold, and are as they were left after a reload.
  await p.getByRole('button', { name: 'Hide the pages' }).click(); await p.getByRole('button', { name: 'Hide the side panel' }).click(); await pages.waitFor({ state: 'hidden' }); await openDoc(p, base, id); assert.equal(await pages.isVisible(), false, 'folded is remembered');
  await p.getByRole('button', { name: 'Show the pages' }).click(); await p.getByRole('button', { name: 'Show the side panel' }).click(); await pages.waitFor();
  // Words chosen leave no mark at the edge of the page.
  await toTools(p); await bar('Select').click(); const pg = await p.locator('.pdf-pagewrap').first().boundingBox(), clip = { x: pg.x + 1, y: pg.y, width: 5, height: 160 }, clear = await p.screenshot({ clip });
  const spans = p.locator('.pdf-pagewrap .textLayer span[role=presentation]'), [c, d] = [await spans.nth(2).boundingBox(), await spans.nth(4).boundingBox()];
  await p.mouse.move(c.x + 20, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(d.x + 30, d.y + d.height / 2, { steps: 8 }); await p.mouse.up();
  assert.ok((await p.evaluate(() => getSelection().toString())).length > 10, 'words are chosen'); assert.ok(clear.equals(await p.screenshot({ clip })), 'no blue mark at the edge'); await p.keyboard.press('Escape');
  // Today's date, then the signature, by name first (the keyboard's way) and kept for next time.
  const add = async (n) => { await quick.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: n }).click(); };
  await add('Today’s date'); const today = await p.evaluate(() => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  const date = p.locator('.pdf-box', { hasText: today }); await date.waitFor(); assert.ok((await date.boundingBox()).height >= 14, 'the date is large enough to read');
  await add('Your signature'); const win = p.getByRole('dialog', { name: 'Your signature' }); await win.waitFor();
  const [a, b] = [await win.getByRole('button', { name: 'Cancel' }).boundingBox(), await win.getByRole('button', { name: 'Add the signature' }).boundingBox()]; assert.ok(Math.abs(a.y - b.y) < 2 && b.width < 260, 'the buttons stand side by side');
  assert.equal(await win.getByRole('button', { name: 'Add the signature' }).isDisabled(), true);
  if (axe) await axe(p, 'PDF: your signature', found);
  await win.getByRole('radio', { name: 'Type' }).click(); await win.locator('.sgn-type input').fill('Arda'); await win.getByRole('button', { name: 'Add the signature' }).click(); await win.waitFor({ state: 'detached' });
  const signed = p.locator('.pdf-box img'); await signed.first().waitFor(); assert.equal(await signed.count(), 1); await shot(p, 'pdf-signed');
  await add('Your signature'); await p.waitForFunction(() => document.querySelectorAll('.pdf-box img').length === 2); assert.equal(await win.count(), 0, 'kept: no window the second time');
  await p.waitForTimeout(1500); await openDoc(p, base, id); await p.waitForFunction(() => document.querySelectorAll('.pdf-box img').length === 2);
  return known(s);
}
