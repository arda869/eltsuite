// How many times a page waits for the database one time after another before it shows its things, for the pages people open
// most. Far from the database that is what makes a page slow. The stand-in for Firestore takes LAG ms for every trip and
// says when each began (test/mock/firestore.ts). Firebase is simulated.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const port = process.env.OPENS_PORT || '5207', base = `http://localhost:${port}`, LAG = 4000;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort'], { stdio: 'ignore' });
let browser, p;
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined }); p = await browser.newPage(); p.setDefaultTimeout(90000);
  // The first visit after a change can load again half way through, and on a busy computer it is slow: it is asked for again.
    for (let n = 0; ; n++) try { await p.goto(base + '/?seed&colleagues', { timeout: 120000 }); await p.waitForFunction(() => window.__mockDone, null, { timeout: 120000 }); break; } catch (e) { if (n > 1) throw e; }
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo'))), C = `/class/${demo.classId}`;
  // `most`: trips one after another. The profile is one; what a page asks for as soon as it knows who somebody is goes beside it.
  const pages = [
    ['Home', '', '/', 'a[href*="/class/"]', 1],
    ['A class', '', C, 'a[href*="/lesson/"]', 1],
    ['A lesson', '', `${C}/lesson/${demo.itemId}`, 'main.task-frame .ProseMirror', 2],
    ['A learner’s lessons', 'learner', '/', 'a[href^="/learn/"]', 2],
    ['A learner’s lesson', 'learner', `/learn/${demo.itemId}`, 'main.task-frame .task-title', 3],
  ];
  const slow = [];
  for (const [name, as, url, shown, most] of pages) {
    const at = base + url;
    await p.evaluate(([as, classId]) => {
      const learner = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.classId === classId)[0].split('/')[1];
      sessionStorage.removeItem('mockfs-lag'); sessionStorage.setItem('mockuid', as ? learner : 'teacher1');
    }, [as, demo.classId]);
    // Once without the wait, so that its code is ready.
    await p.goto(at); await p.locator(shown).first().waitFor(); await p.waitForTimeout(1500);
    await p.evaluate((lag) => { sessionStorage.setItem('mockfs-lag', String(lag)); }, LAG);
    await p.goto(at); await p.locator(shown).first().waitFor();
    const { now, trips } = await p.evaluate(() => ({ now: performance.now(), trips: window.__trips ?? [] }));
    // A trip that begins after the first of a round has come back is in the next round.
    let rounds = 0, from = -Infinity; const said = [];
    for (const t of trips.filter((x) => x.at + LAG <= now + 50).sort((a, b) => a.at - b.at)) { if (t.at >= from + LAG - 20) { rounds++; from = t.at; said.push([]); } said.at(-1).push(t.path); }
    console.log(`${name}: ${rounds} one after another, shown after ${(now / LAG).toFixed(1)} trips’ time`);
    if (process.env.OPENS_SAY) said.forEach((r, i) => console.log(`  ${i + 1}: ${[...new Set(r)].join(', ').slice(0, 600)}`));
    if (rounds > most) slow.push(`${name}: ${rounds} trips one after another, at most ${most}\n${said.map((r, i) => `  ${i + 1}: ${[...new Set(r)].join(', ')}`).join('\n')}`);
  }
  assert.deepEqual(slow, []);
  console.log('PASS: the pages opened most ask for what they need together.');
} finally { await browser?.close(); server.kill(); }
