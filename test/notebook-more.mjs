// The class notebook: printing it, finding words, earlier versions and what goes on a page besides notes.
// In a real browser against stand-ins for Firebase. SMOKE_BASE_URL says where the app is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:5980';
const browser = await chromium.launch({ args: ['--process-per-site'] });
const errors = [];
async function open(context, path) {
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(String(e.stack || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|collab Error: PERMISSION_DENIED/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + path);
  await p.waitForFunction(() => window.__mockDone, null, { timeout: 60000 });
  return p;
}
const axeJs = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const axe = async (p, name) => {
  await p.addScriptTag({ content: axeJs });
  await p.waitForTimeout(400);
  const bad = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(', ')}`));
  assert.deepEqual(bad, [], name);
};
const shot = async (p, name) => { if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  context.setDefaultTimeout(30000);
  const t = await open(context, '/?seed');
  const { classId } = await t.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await t.goto(`${BASE}/class/${classId}?tab=notebook`);
  const sheet = t.locator('.cnb-sheet');
  await sheet.waitFor({ timeout: 60000 });
  const click = async (x, y) => { const b = await sheet.boundingBox(); await t.mouse.click(b.x + x, b.y + y); };
  const done = async () => { await t.keyboard.press('Escape'); await t.keyboard.press('Escape'); };
  await click(90, 170);
  for (let i = 1; i < 31; i++) { await t.keyboard.type(`Row ${i}: have you ever been to Rome? I have been there twice.`); await t.keyboard.press('Enter'); }
  await t.keyboard.type('the last row'); await done();
  await t.locator('.cnb-scroll').evaluate((e) => e.scrollTo(0, 0));
  await click(560, 170); await t.keyboard.type('a stopover'); await done();
  await t.getByRole('tab', { name: 'Draw' }).click();
  await t.getByRole('button', { name: 'Pen', exact: true }).click();
  { const b = await sheet.boundingBox(); await t.mouse.move(b.x + 560, b.y + 300); await t.mouse.down(); await t.mouse.move(b.x + 700, b.y + 340, { steps: 8 }); await t.mouse.up(); }
  await t.getByRole('tab', { name: 'Home' }).click();
  await t.locator('.cnb-add', { hasText: 'Add a page' }).click();
  await t.locator('.cnb-head textarea').fill('Travel words');
  await click(90, 170); await t.keyboard.type('jet lag'); await done();

  // ---- printing
  await t.locator('.cnb-page').first().click(); await t.locator('.cnb-note', { hasText: 'the last row' }).waitFor();
  await t.keyboard.press('Control+p');
  const win = t.getByRole('dialog');
  await win.getByText('Page 1 of 2').waitFor({ timeout: 60000 });
  await axe(t, 'The printing window');
  await shot(t, 'print');
  const print = async () => {
    const [w] = await Promise.all([context.waitForEvent('page'), win.getByRole('button', { name: 'Print', exact: true }).click()]);
    await w.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
    const out = await w.evaluate(() => [...document.querySelectorAll('.page')].map((p) => {
      const win = p.querySelector('.nbp-win').getBoundingClientRect(), rows = [];
      for (const el of p.querySelectorAll('.cnb-text p')) { if (getComputedStyle(el).visibility === 'hidden') continue; const r = document.createRange(); r.selectNodeContents(el); for (const b of r.getClientRects()) if (b.height && b.top < win.bottom && b.bottom > win.top) rows.push({ cut: b.top < win.top - 2 || b.bottom > win.bottom + 2 }); }
      return { title: p.querySelector('.band h1')?.textContent ?? '', words: [...p.querySelectorAll('.cnb-text p')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent).join('|'), drawn: p.querySelectorAll('.cnb-ink path').length, cut: rows.filter((r) => r.cut).length, foot: p.querySelector('.pn').textContent };
    }));
    await w.close();
    return out;
  };
  let pages = await print();
  assert.equal(pages.length, 2);
  assert.equal(pages[0].title, 'Class notes'); assert.equal(pages[1].title, '');
  assert.deepEqual(pages.map((p) => p.foot), ['1 / 2', '2 / 2']);
  assert.equal(pages[0].drawn, 1); assert.match(pages[0].words, /a stopover/); assert.match(pages[1].words, /the last row/);
  assert.deepEqual(pages.map((p) => p.cut), [0, 0], 'no row is cut between two sheets');
  await win.getByRole('radio', { name: 'This section' }).click();
  await win.getByText('Page 1 of 3').waitFor({ timeout: 60000 });
  pages = await print();
  assert.deepEqual(pages.map((p) => p.title), ['Class notes', '', 'Travel words']); assert.match(pages[2].words, /jet lag/);
  await t.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });

  assert.deepEqual(errors, []);
  console.log('Class notebook, printing and finding: passed');
} finally { await browser.close(); }
