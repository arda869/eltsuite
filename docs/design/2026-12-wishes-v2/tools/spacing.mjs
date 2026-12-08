// Checks every board against the ELT Suite spacing scale (src/visual-system.css): 0, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64.
// Control side padding may also be 10 or 14 (src/controls.css, styles.css). Printed sheets are measured in mm and are skipped,
// and so are the before captures (pictures). Also checks that controls in one bar row share one height.
//   node docs/design/2026-12-wishes-v2/tools/spacing.mjs [board-filter] [--all]
import { chromium } from '../../../../node_modules/playwright/index.mjs';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2).find(a => !a.startsWith('--')), all = process.argv.includes('--all');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
let total = 0;
for (const f of readdirSync(path.join(dir, 'boards')).filter(f => f.endsWith('.html') && (!only || f.includes(only)))) {
  await page.goto('file://' + path.join(dir, 'boards', f));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const SCALE = new Set([0, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64]);
    const SIDE = new Set([10, 14]);
    const skip = el => el.closest('.sheet, .a4, .page, .mini-page, .pg, [data-mm], svg, .ed, .ss-win, .ssw, .before, figure');
    const name = el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    const bad = new Map();
    const add = (k, el) => { const n = name(el); const key = k + ' · ' + n; bad.set(key, (bad.get(key) || 0) + 1); };
    for (const el of document.querySelectorAll('body *')) {
      if (skip(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') continue;
      const isControl = /(^|\s)(b|c|btn|lbtn|hb|seg|chip|chipd|search|mi|sel2|ai|url|in|nm|pt|livebar|lv|ans|kbd)(\s|$)/.test(el.className || '');
      for (const p of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'rowGap', 'columnGap']) {
        const v = cs[p]; if (!v || v === 'normal' || v === 'auto') continue;
        const n = Math.abs(Math.round(parseFloat(v) * 100) / 100);
        if (/margin/.test(p) && (cs.marginLeft === cs.marginRight && /Left|Right/.test(p) && n > 64)) continue; // centring
        if (SCALE.has(n)) continue;
        if (n > 64) continue; // offsets that place things, not spacing
        if (el.matches('.x, [style*="margin-left:auto"], [style*="margin-left: auto"]') && /marginLeft/.test(p)) continue;
        if (n !== Math.round(n)) continue; // mm and pt on printed sheets turn into fractions of a px
        if (isControl && /padding(Left|Right)/.test(p) && SIDE.has(n)) continue;
        if (/gap/i.test(p) && !/flex|grid/.test(cs.display)) continue;
        add(`${p} ${n}`, el);
      }
    }
    // One height per bar row
    const rows = [];
    for (const bar of document.querySelectorAll('.tb2, .ca2 .hd, .ca2 .run, .oa .row, .ca2 .ft')) {
      const hs = [...bar.querySelectorAll(':scope > .c, :scope > .b, :scope > .seg, :scope > .search, :scope > .av, :scope > .chipd')].map(e => Math.round(e.getBoundingClientRect().height));
      if (new Set(hs).size > 1) rows.push(`${bar.className}: ${[...new Set(hs)].join('/')}`);
    }
    return { bad: [...bad.entries()].sort((a, b) => b[1] - a[1]), rows };
  });
  const n = r.bad.reduce((s, [, c]) => s + c, 0); total += n;
  console.log(`\n${f}: ${n} off-scale values${r.rows.length ? `, ${r.rows.length} bar rows with mixed heights` : ''}`);
  for (const [k, c] of r.bad.slice(0, all ? 999 : 25)) console.log(`  ${c}× ${k}`);
  for (const x of r.rows) console.log('  mixed heights:', x);
}
console.log(`\nTotal off-scale values: ${total}`);
await browser.close();
