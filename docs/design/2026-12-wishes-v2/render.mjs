// Renders every board and every [data-shot] frame to previews/. Run from the repository root:
//   node docs/design/2026-12-wishes-v2/render.mjs [board-name-filter]
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url)), only = process.argv[2];
const browser = await chromium.launch();
for (const f of readdirSync(path.join(dir, 'boards')).filter(f => f.endsWith('.html') && (!only || f.includes(only)))) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 2400 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + path.join(dir, 'boards', f));
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
  const name = f.replace('.html', '');
  await page.screenshot({ path: path.join(dir, 'previews', `board-${name}.jpg`), fullPage: true, type: 'jpeg', quality: 86 });
  for (const el of await page.locator('[data-shot]').all()) {
    const shot = await el.getAttribute('data-shot');
    const r = await el.evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height }; });
    await page.screenshot({ path: path.join(dir, 'previews', `${shot}.png`), fullPage: true, clip: r });
  }
  console.log('rendered', name);
  await page.close();
}
await browser.close();
