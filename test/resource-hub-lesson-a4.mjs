import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5198';
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
try {
  const context = await browser.newContext({ viewport: { width: 1536, height: 1024 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  await page.evaluate(() => {
    const accounts = JSON.parse(localStorage.getItem('mockauth'));
    accounts.teacher1.email = 'ardanurioglu@gmail.com';
    localStorage.setItem('mockauth', JSON.stringify(accounts));
  });
  await page.goto(`${base}/resource-hub/admin`);
  await page.getByRole('button', { name: '+ New lesson' }).click();
  await page.getByRole('radio', { name: 'Details' }).click();
  await page.getByLabel('Title', { exact: true }).fill('A4 preview test lesson');
  await page.getByLabel('Language focus').fill('past simple');
  await page.getByLabel('Short summary').fill('A complete lesson to check page breaks.');
  await page.getByRole('radio', { name: 'Paper' }).click();
  await page.locator('.task-pick').filter({ hasText: 'Learner task' }).first().click();
  const editTask = page.getByRole('button', { name: 'Edit task' });
  if (await editTask.isVisible()) await editTask.click();
  await page.locator('[aria-label="Learner task"]').fill(Array.from({ length: 80 }, (_, index) => `Question ${index + 1}: Write a detailed answer about the experience and explain why it matters.`).join('\n'));
  // The Hub's paper view is the same pane as Classes (1.18): the print engine's pages, not a PDF picture.
  const sheet = page.locator('.rhl-paper-page .sh-left');
  await page.waitForFunction(() => document.querySelectorAll('.rhl-paper-page .sh-left .sh-sheet').length >= 2, null, { timeout: 30000 });
  const pages = await sheet.locator('.sh-sheet').evaluateAll(items => items.map(item => ({ width: item.offsetWidth, height: item.offsetHeight })));
  assert.ok(pages.length >= 2, 'all A4 sheets should appear');
  assert.ok(pages.every(({ width, height }) => Math.abs(width / height - 210 / 297) < 0.02), 'each sheet should have A4 proportions');
  await page.waitForFunction(() => [...document.querySelectorAll('.rhl-paper-page .sh-hit > div')].some(el => el.shadowRoot?.textContent?.includes('Question 80')), null, { timeout: 10000 }); // the page shows the task as it prints
  const pdfPane = sheet.locator('.sh-desk');
  await pdfPane.hover();
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(350);
  const scrolled = await pdfPane.evaluate(node => node.scrollTop);
  assert.ok(scrolled > 0, `wheel scrolls the paper pane (${JSON.stringify(await pdfPane.evaluate(node => ({ height: node.clientHeight, content: node.scrollHeight })))})`);
  await page.getByRole('radio', { name: 'Whole page' }).click();
  await page.getByRole('radio', { name: 'Screen' }).click();
  await page.getByRole('radio', { name: 'Paper' }).click();
  assert.equal(await page.getByRole('radio', { name: 'Whole page' }).getAttribute('aria-checked'), 'true', 'page size survives the Screen/Paper switch');
  if (screenshots) await page.screenshot({ path: `${screenshots}/resource-hub-a4-editor.png` });
  await page.getByRole('radio', { name: 'As a learner' }).click();
  await page.locator('.rhe-preview-learner').filter({ hasText: 'Question 80' }).waitFor();
  await page.getByRole('radio', { name: 'Paper' }).click();

  // The draft saves by itself. A failed save says so, keeps the text and can be tried again.
  await page.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Save draft' }).count(), 0, 'no Save draft button: the draft saves by itself');
  await page.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'transaction', path: '', count: 1, code: 'unavailable' }])));
  await page.getByRole('radio', { name: 'Details' }).click();
  await page.getByLabel('Short summary').fill('A complete lesson to check page breaks, saved by itself.');
  await page.getByRole('button', { name: 'Not saved · Try again' }).click();
  await page.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
  assert.equal(await page.getByLabel('Short summary').inputValue(), 'A complete lesson to check page breaks, saved by itself.', 'failed save keeps the latest draft text');
  await page.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'transaction', path: '', count: 1, delay: 800 }])));
  await page.getByLabel('Short summary').fill('A complete lesson to check page breaks and late edits.');
  await page.waitForTimeout(1200);
  await page.getByLabel('Short summary').fill('A complete lesson to check page breaks and late edits kept during save.');
  await page.waitForFunction(() => document.querySelector('.rhl-saved')?.textContent === 'Saving…');
  await page.waitForFunction(() => document.querySelector('.rhl-saved')?.textContent === 'Saved', null, { timeout: 10000 });
  await page.reload();
  await page.getByRole('radio', { name: 'Details' }).click();
  assert.equal(await page.getByLabel('Short summary').inputValue(), 'A complete lesson to check page breaks and late edits kept during save.', 'reopened draft contains the latest edit');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('button', { name: 'Publish edition' }).click();
  const publishedLink = page.getByRole('link', { name: /Published \d/ });
  await publishedLink.waitFor();
  const [published] = await Promise.all([context.waitForEvent('page'), publishedLink.click()]);
  await published.waitForLoadState('networkidle');
  assert.match(published.url(), /\/resource-hub\?activity=lesson-/);
  // The local Firebase stand-in keeps its active user in sessionStorage; a new
  // noopener tab starts with no mock user. Real Firebase persists auth across tabs.
  await published.evaluate(() => sessionStorage.setItem('mockuid', 'teacher1'));
  await published.reload();
  await published.getByRole('heading', { name: 'A4 preview test lesson' }).first().waitFor();
  await published.getByRole('button', { name: /Print lesson pages/ }).waitFor();
  await published.getByRole('button', { name: /Copy tasks to a Class/ }).waitFor();
  await published.getByRole('button', { name: /Start live with learners/ }).waitFor();
  await published.getByRole('button', { name: 'Teaching history' }).waitFor();
  if (screenshots) await published.screenshot({ path: `${screenshots}/resource-hub-teacher-page.png` });
  await published.getByRole('button', { name: /Print lesson pages/ }).click();
  if (screenshots) await published.screenshot({ path: `${screenshots}/resource-hub-print-pack.png` });
  await published.getByLabel('Learner copies').fill('2');
  await published.getByRole('button', { name: 'Preview PDF' }).click();
  await published.locator('.pv[role="dialog"]').waitFor();
  await published.locator('.pv-pages[aria-label="6 pages"]').waitFor();
  await published.waitForFunction(() => document.querySelectorAll('.pv-page').length === 6);
  if (screenshots) await published.screenshot({ path: `${screenshots}/resource-hub-classes-pdf.png` });
  const [download] = await Promise.all([published.waitForEvent('download'), published.locator('.pv button[aria-label="Download"]').click()]);
  assert.match(download.suggestedFilename(), /A4 preview test lesson/i);
  await published.locator('.pv button[aria-label="Close"]').click();
  await published.getByRole('button', { name: 'Close without saving' }).click();
  await published.getByRole('button', { name: 'Cancel' }).click();
  await published.getByRole('button', { name: /Copy tasks to a Class/ }).click();
  await published.locator('.rh-class-card').first().click();
  await published.getByRole('button', { name: 'Copy 1 task' }).click();
  await published.getByRole('heading', { name: /Ready to edit in/ }).waitFor();
  await published.getByRole('link', { name: /Open editable lesson/ }).waitFor();
  console.log(`PASS Resource Hub Lesson creation, ${pages.length} A4 sheets in the shared paper pane, publication, PDF download, and Class copy.`);
} finally { await browser.close(); }
