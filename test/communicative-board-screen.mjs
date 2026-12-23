// The board game on screen, in every shape and length, with 1, 2, 4 and 6 counters on one square: nothing a learner reads
// is cut or covered (words, numbers, drawings, snakes and ladders), words are 12 px or more, and the board fits its frame.
// `part` splits it: desk, narrow, phone (all by default). Uses the test server on port 5197 and starts it when needed.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197', part = process.argv[2] ?? 'all';
const up = () => fetch(BASE).then(r => r.ok, () => false);
let server;
if (!await up()) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port], { stdio: 'ignore' });
  for (let n = 0; n < 120 && !await up(); n++) await new Promise(r => setTimeout(r, 500));
}
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
let bad = 0, checks = 0;
try {
  for (const [name, width, frames, counts] of [
    ['desk', 1440, [[1360, 700], [1200, 560]], [8, 13, 16, 20, 24, 30, 40, 60, 100]],
    ['narrow', 1024, [[1000, 560], [790, 420]], [8, 13, 16, 20, 24, 30, 40, 60, 100]],
    ['phone', 390, [[390, 844]], [12, 20, 24, 40, 60]],
  ]) {
    if (part !== 'all' && part !== name) continue;
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width, height: 900 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/dev.html?seed&as=teacher');
    await page.waitForFunction(() => window.__mockDone, null, { timeout: 180000 });
    await page.waitForLoadState('networkidle');
    let words = 0, numbers = 0, opened = 0;
    const show = async test => {
      const r = await page.evaluate(async c => (await import('/test/communicative-board-harness.tsx')).show(c), test);
      checks++; if (r.words === 'full') words++; else { numbers++; if (r.open) opened++; }
      const wrong = [...r.out];
      if (r.words !== 'full' && !r.open && test.at > 0 && test.at < test.count - 1) wrong.push('the square whose turn it is did not open');
      if (r.piece < 20) wrong.push(`the counters are ${r.piece}px`);
      // The everyday game, 24 short squares, shows its words on every board on a computer.
      if (name === 'desk' && test.count <= 24 && !test.long && r.words !== 'full') wrong.push('the squares show no words');
      if (wrong.length) { bad++; console.log('FAIL', JSON.stringify(test), wrong.join('; ')); }
    };
    for (const style of ['snake', 'ring', 'ladders']) for (const [w, h] of frames) for (const [i, count] of counts.entries()) for (const long of [false, true])
      await show({ style, count, long, w, h, pieces: [1, 2, 4, 6][(i + Number(long)) % 4], at: [0, 6, 10, count - 1, 7, 3, 15, 11, 9][(i + w) % 9] % count, centre: style === 'ring' ? 'Have you ever …?' : undefined });
    // A game with every number of counters on the squares a snake or a ladder touches.
    if (name === 'desk') for (const pieces of [1, 2, 4, 6]) for (const at of [0, 4, 9, 12, 17, 20, 23]) await show({ style: 'ladders', count: 24, long: at % 2 === 0, w: 1200, h: 560, pieces, at });
    if (errors.length) { bad++; console.log('FAIL', errors.join('; ')); }
    console.log(`${name}: ${words} boards with their words, ${numbers} long boards with numbers (${opened} with a square open).`);
    await page.close();
  }
} finally { await browser.close(); server?.kill(); }
console.log(bad ? `${bad} of ${checks} boards are wrong.` : `PASS ${checks} boards: nothing is cut or covered, and every board fits its frame.`);
process.exit(bad ? 1 : 0);
