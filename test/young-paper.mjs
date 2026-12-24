// How a young learners' lesson is laid out on paper, and that its layout stays out of the other styles.
// It starts its own server; STYLE_BASE uses one that is running.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const BASE = process.env.STYLE_BASE || 'http://127.0.0.1:5293';
const server = process.env.STYLE_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', '5293', '--strictPort', '--host', '127.0.0.1'], { stdio: 'inherit' });
for (let i = 0; server && i < 120 && !(await fetch(BASE).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const p = await b.newPage({ viewport: { width: 1000, height: 1300 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const ok = (name) => console.log('PASS', name);
try {
  await p.goto(`${BASE}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const sheets = await p.evaluate(async () => {
    const W = await import('/src/lib/worksheet.ts'), H = await import('/src/lib/worksheetHtml.ts');
    const t = (text) => ({ type: 'text', text }), para = (...c) => ({ type: 'paragraph', content: c });
    const pic = { type: 'picture', attrs: { src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#ddd"/></svg>'), alt: 'A cow', size: 's' } };
    const cell = (type, ...c) => ({ type, content: [para(...c)] });
    const tasks = [
      { id: 'a', title: 'Pictures', instructions: 'Look and write.', content: { type: 'doc', content: [{ type: 'picturePanels', attrs: { id: 'pp', look: 'panels', cols: 2 }, content: ['g1', 'g2'].map((id) => ({ type: 'picturePanel', attrs: { badge: '', bubble: '', reply: false }, content: [para(pic), para(t('a '), { type: 'gap', attrs: { id, answers: ['cow'] } })] })) }] } },
      { id: 'b', title: 'Table', instructions: 'Read.', content: { type: 'doc', content: [{ type: 'table', content: [{ type: 'tableRow', content: [cell('tableHeader', t('Animal')), cell('tableHeader', t('Legs'))] }, { type: 'tableRow', content: [cell('tableCell', t('a hen')), cell('tableCell', t('two'))] }] }] } },
      { id: 'c', title: 'Draw', instructions: 'Draw and write.', content: { type: 'doc', content: [{ type: 'drawBoard', attrs: { id: 'dr', prompt: 'Draw an animal.', scope: 'solo', display: 'expand' } }, para(t('This is my '), { type: 'gap', attrs: { id: 'g3', answers: ['dog'] } }), { type: 'writing', attrs: { id: 'w1', minWords: 5 } }] } },
      { id: 'd', title: 'Draw, then choose', instructions: 'Draw and choose.', content: { type: 'doc', content: [{ type: 'drawBoard', attrs: { id: 'dr2', prompt: 'Draw a farm.', scope: 'solo', display: 'expand' } }, { type: 'mcq', attrs: { id: 'q1', prompt: 'It is', options: ['big', 'small'], correct: [0] } }] } },
    ];
    const make = (lessonStyle, more = {}) => H.worksheetHtml('Farm', W.flattenWithSections(tasks, undefined, lessonStyle), { header: true, key: false, qr: false, paper: 'A4', columns: 1, accent: '#D98E63', lessonStyle, ...more });
    return { young: make('young'), dense: make('young', { density: 'dense' }), mono: make('young', { mono: true }), adult: make('adult'), exam: make('exam') };
  });
  const measure = async (html) => {
    // Its own page, as in the Print screen's frame: nothing of the app's styles in it.
    const q = await b.newPage({ viewport: { width: 1000, height: 1300 } }); q.on('pageerror', (e) => errors.push(e.message));
    await q.route('**/sheet.html', (r) => r.fulfill({ contentType: 'text/html', body: html })); await q.goto(`${BASE}/sheet.html`); await q.locator('.page .unit').first().waitFor(); await q.waitForTimeout(1500);
    return q.evaluate(() => {
      const r = (e) => e && (({ x, y, width, height, right, bottom }) => ({ x, y, width, height, right, bottom }))(e.getBoundingClientRect());
      const task = (n) => [...document.querySelectorAll('.unit.task')][n];
      return { pages: document.querySelectorAll('.page').length, sides: document.querySelectorAll('.ws-side').length, col: r(document.querySelector('.col')), draw: r(document.querySelector('.ws-side-draw')), write: r(document.querySelector('.ws-side-write')), body: r(task(1)), table: r(task(1)?.querySelector('table')), split: [...document.querySelectorAll('.unit .blank')].filter((g) => { const n = g.parentElement.matches('.q-gap') && g.previousElementSibling; return !n || Math.abs(n.getBoundingClientRect().bottom - g.getBoundingClientRect().bottom) > 14; }).length, frames: [...document.querySelectorAll('.ppw-body > p:has(> .ws-picture)')].map(r),
        cut: [...document.querySelectorAll('.unit.task')].filter((u) => u.getBoundingClientRect().bottom > u.closest('.page').getBoundingClientRect().bottom || u.scrollWidth > u.clientWidth + 1).length };
    }).finally(() => q.close());
  };
  const young = await measure(sheets.young);
  assert.equal(young.sides, 1, 'only a drawing followed by writing alone is set beside it');
  assert.ok(young.write.x >= young.draw.right - 1 && Math.abs(young.write.y - young.draw.y) < 60, 'the writing starts beside the drawing');
  ok('A drawing has its writing beside it; one with a question after it keeps the full width');
  assert.equal(young.frames.length, 2); assert.ok(young.frames.every((f) => f.width > 180 && f.height > 90) && Math.abs(young.frames[0].width - young.frames[1].width) < 1, 'pictures are framed and equal');
  ok('Pictures stand in equal frames');
  assert.ok(young.table.right > young.col.right - 8, 'a table reaches the right edge of the column');
  assert.equal(young.split, 0, 'a number is on the same line as its gap');
  assert.equal(young.cut, 0, 'nothing is cut off'); ok('A table is as wide as the page and nothing is cut off');
  const dense = await measure(sheets.dense);
  assert.equal(dense.sides, 0, 'two columns have no room for a drawing beside its writing'); assert.equal(dense.cut, 0); ok('Two columns keep the drawing above its writing');
  assert.equal((await measure(sheets.mono)).cut, 0); ok('Black and white fits the same way');
  for (const style of ['adult', 'exam']) { const m = await measure(sheets[style]); assert.equal(m.sides, 0, style); assert.ok(!/ws-side/.test(sheets[style].replace(/\/\*[\s\S]*?\*\//g, '')), `${style} has none of the young layout`); }
  ok('The ordinary style and Exam Prep have none of it');
  assert.deepEqual(errors, []); ok('No page errors');
} finally { await b.close(); server?.kill(); }
