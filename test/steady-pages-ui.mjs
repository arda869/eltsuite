// Pages come once and stay still. The “Opening…” cover never comes over a lesson or a document that is on the screen already;
// Classes keeps the room of what comes late, so nothing drops; and coming back shows the page as it was, in the first frame.
// Every frame is looked at, on a phone and on a computer. Firebase is simulated, with a slow line to it.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const port = process.env.STEADY_PORT || '5208', base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort'], { stdio: 'ignore' });
let browser; const wrong = [];
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  for (const [size, how] of [['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['computer', { viewport: { width: 1300, height: 900 } }]]) {
    const p = await (await browser.newContext(how)).newPage(); p.setDefaultTimeout(90000);
    // The first visit after a change can load again half way through, and on a busy computer it is slow: it is asked for again.
    for (let n = 0; ; n++) try { await p.goto(base + '/?seed&colleagues', { timeout: 120000 }); await p.waitForFunction(() => window.__mockDone, null, { timeout: 120000 }); break; } catch (e) { if (n > 1) throw e; }
    const { classId, itemId, docId } = await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); return { ...JSON.parse(localStorage.getItem('mockdemo')), docId: Object.entries(fs).find(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.kind === 'doc' && v.owner === 'teacher1')?.[0].split('/')[1] }; });
    const lag = (ms) => p.evaluate((ms) => sessionStorage.setItem('mockfs-lag', String(ms)), ms);
    // Goes to an address inside the app, and says what each frame had, until `ms` after what it is for has come.
    const film = (to, look, ms = 1500) => p.evaluate(([to, look, ms]) => new Promise((done) => {
      const seen = [], see = new Function('return (' + look + ')')(), most = performance.now() + 20000; let end = Infinity;
      const tick = () => { const now = see(), s = JSON.stringify(now); if ((now.drawn || now.y != null || !now.waits) && end === Infinity) end = performance.now() + ms; if (seen.at(-1) !== s) seen.push(s); if (performance.now() < Math.min(end, most)) requestAnimationFrame(tick); else done(seen.map((x) => JSON.parse(x))); };
      history.pushState({ idx: (history.state?.idx ?? 0) + 1, key: String(Math.random()) }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); requestAnimationFrame(tick);
    }), [to, String(look), ms]);
    const cover = `() => { const shown = [...document.querySelectorAll('main.task-frame .task-title, main.task-frame .task-editor, .dp-main .ProseMirror')].some((e) => e.getClientRects().length && (e.value || e.innerText || '').trim().length > 3); return { drawn: shown, cover: !!document.querySelector('.wait-cover:not([data-leaving])'), waits: location.pathname !== '/classes' }; }`;
    // Something to read in the document, written as on a computer.
    if (docId) {
      const { width, height } = p.viewportSize(); await p.setViewportSize({ width: 1300, height: 900 }); await p.goto(`${base}/doc/${docId}`);
      const page = p.locator('.dp-main .ProseMirror').first(); await page.click(); await p.keyboard.type('Words to read'); await page.getByText('Words to read').waitFor(); await p.waitForTimeout(2500);
      await p.setViewportSize({ width, height });
    }
    // Its code once first, so what is filmed is the page itself.
    for (const [name, at] of [['a lesson', `/class/${classId}/lesson/${itemId}`], ...(docId ? [['a document', `/doc/${docId}`]] : [])]) {
      await p.goto(base + at); await p.locator('main.task-frame .task-title, .dp-main .ProseMirror').first().waitFor(); await p.waitForTimeout(1500);
      await p.goto(base + '/classes'); await p.locator('.ch-card a').first().waitFor();
      for (const ms of [0, 60, 110, 250]) {
        await lag(ms); const seen = await film(at, cover);
        if (!seen.some((s) => s.drawn)) wrong.push(`${size}: ${name} never came (${ms} ms)`);
        if (seen.some((s) => s.drawn && s.cover)) wrong.push(`${size}: “Opening…” covered ${name} that was on the screen (${ms} ms a trip): ${JSON.stringify(seen)}`);
        await film('/classes', cover, 1200);
      }
    }
    // Where the first class is, in every frame: `y` once it is there, and what stands for something still to come.
    const place = `() => { const c = document.querySelector('.ch-grid .ch-card:not(.is-coming)'); return { y: c ? Math.round(c.getBoundingClientRect().top + scrollY) : null, wait: !!document.querySelector('.ch-card.is-coming, .loader:not([data-leaving])'), waits: location.pathname === '/classes' }; }`;
    await lag(0); await p.goto(base + '/people'); await p.waitForTimeout(2500); await lag(300);
    const first = await film('/classes', place, 2500), at = first.filter((s) => s.y !== null).map((s) => s.y);
    if (!at.length || Math.max(...at) - Math.min(...at) > 32) wrong.push(`${size}: the classes moved after they came: ${at}`);
    await film('/people', place, 1200);
    const again = (await film('/classes', place)).slice(1), moved = new Set(again.map((s) => s.y));
    if (again.some((s) => s.y === null || s.wait) && !(again[0].y === null && again.slice(1).every((s) => s.y !== null && !s.wait))) wrong.push(`${size}: Classes went blank when it was opened again: ${JSON.stringify(again)}`);
    else if ([...moved].filter((y) => y !== null).length > 1) wrong.push(`${size}: Classes moved when it was opened again: ${[...moved]}`);
    // Paper whose picture is still coming has its lines.
    await lag(300); await p.goto(base + '/');
    const paper = await p.locator('.hm-pages > span').first().evaluate((e) => e.querySelector('img') ? 'drawn' : getComputedStyle(e).backgroundImage);
    if (paper === 'none') wrong.push(`${size}: Home's pages are blank while they are drawn`);
    await p.context().close();
  }
  assert.deepEqual(wrong, []);
  console.log('PASS: no cover over what is on the screen; Classes keeps its room and comes back as it was; paper has its lines while it is drawn.');
} finally { await browser?.close(); server.kill(); }
