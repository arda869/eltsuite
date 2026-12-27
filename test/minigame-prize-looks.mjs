// Top prize and Double or nothing: what has to be true of how they are drawn. One name, one thing that once went wrong.
//   BASE_URL=http://localhost:5197 node test/minigame-prize-looks.mjs [part of a name…]      SHOTS=<folder> keeps a picture of each.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197', SHOTS = process.env.SHOTS, LOOKS = ['young', 'adult', 'simple'], GAMES = ['ladder', 'double'];
const SIZES = { laptop: { width: 1060, height: 620 }, phone: { width: 390, height: 844 }, side: { width: 844, height: 390 } };
const LONG = ['had already left the platform without any of us | has already left the platform without any of us | was already leaving the platform | already leaves the platform', 'By the time we finally arrived at the busy railway station in the rain, the last train to Edinburgh ___.'];
const SHORT = [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.'], ['at | in | on | to', 'The film starts ___ eight.']];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** The game on a page of its own, with this much right already. marks: what is saved for each question. */
async function open({ game, look, size = 'laptop', start = true, items = SHORT, marks }, does) {
  const p = await browser.newPage({ viewport: SIZES[size] }); p.setDefaultTimeout(60000);
  await p.addInitScript((marks) => { window.__miniQuality = 1; window.miniClock = 1.7e12 + 60000; if (marks && !localStorage['mini:looks']) localStorage['mini:looks'] = JSON.stringify({ k: 'mini', go: 1, a: marks, s: 1.7e12, e: 12 }); }, marks ?? null);
  await p.goto(`${BASE}/test/minigames.html?fill=1${start ? '&start=1' : ''}&share=looks&me=me&people=me&seed=mini&sound=0&game=${game}&look=${look}&keep=${encodeURIComponent(JSON.stringify({ time: 600, lives: 3, shuffle: false, rush: false }))}&items=${encodeURIComponent(JSON.stringify(items.map(([w, c]) => ({ w, c }))))}`);
  await p.waitForSelector(start ? '.mini.is-on' : '.mini-go'); await p.waitForTimeout(600);
  try { await does(p); } finally { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${game}-${look}-${size}-${start ? (marks ? 'later' : 'play') : 'before'}.png` }); await p.close(); }
}
const go = (p, s) => p.evaluate((s) => { window.miniClock += s * 1000; }, s), box = (p, s) => p.locator(s).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
/** How clearly one colour stands on the other, 1 to 21. A see-through one is laid on black or white, whichever is worse. */
const apart = (p, one, two) => p.evaluate(([one, two]) => {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
  const light = (v, on) => { g.fillStyle = on; g.fillRect(0, 0, 1, 1); g.fillStyle = v; g.fillRect(0, 0, 1, 1); const [r, G, b] = [...g.getImageData(0, 0, 1, 1).data].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * G + 0.0722 * b; };
  return Math.min(...['#000', '#fff'].map((on) => { const a = light(one, on), b = light(two, on); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }));
}, [one, two]);
const style = (p, s, k) => p.locator(s).first().evaluate((e, k) => getComputedStyle(e)[k], k);
const checks = {};
checks['the time bar is as wide as the card and starts where the card starts'] = async () => {
  for (const game of GAMES) for (const look of LOOKS) await open({ game, look }, async (p) => { const t = await box(p, '.mini-time'), c = await box(p, '.mini-quiz-card'); assert.ok(Math.abs(t.x - c.x) < 2 && Math.abs(t.w - c.w) < 2, `${game}, ${look}: the bar is ${Math.round(t.x)} to ${Math.round(t.r)}, the card ${Math.round(c.x)} to ${Math.round(c.r)}`); });
};
checks['the words under Play can be read'] = async () => {
  for (const look of LOOKS) await open({ game: 'double', look, start: false }, async (p) => { const n = await apart(p, await style(p, '.mini-how', 'color'), await style(p, '.mini-tells', 'backgroundColor')); assert.ok(n >= 4.5, `${look}: ${n.toFixed(1)} to 1`); });
};
/** One wrong answer to the only question left ends Top prize with nothing. */
const lose = async (p) => { await p.waitForSelector('.mini-quiz-answers button:not([aria-disabled])'); await go(p, 1); await p.evaluate((right) => [...document.querySelectorAll('.mini-quiz-answers button')].find((b) => b.querySelector('.mini-quiz-word').textContent !== right).click(), LONG[0].split(' | ')[0]); for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 2); await p.waitForTimeout(300); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700); };
checks['a long question to look at again stays on the end card'] = async () => {
  for (const size of Object.keys(SIZES)) for (const look of LOOKS) await open({ game: 'ladder', look, size, items: [LONG, ...SHORT] }, async (p) => {
    await lose(p); assert.match(await p.locator('.is-end h3').innerText(), /No coins this time/); const c = await box(p, '.is-end'), all = await p.locator('.is-end .mini-again li *').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
    assert.ok(all.every(([l, r]) => l >= c.x && r <= c.r), `${look}, ${size}: the card ends at ${Math.round(c.r)}, the words at ${Math.round(Math.max(...all.map(([, r]) => r)))}`);
  });
};
checks['the end card keeps its buttons whole, with room under them'] = async () => {
  // Out of time with nothing answered: as much to look at again as the card ever has. Then the same with a long question.
  for (const size of Object.keys(SIZES)) for (const look of LOOKS) for (const items of [SHORT, [LONG, ...SHORT]]) await open({ game: 'double', look, size, items }, async (p) => {
    for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 610); await p.waitForTimeout(300); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700);
    const c = await box(p, '.is-end'), m = await box(p, '.mini'), b = await box(p, '.is-end .mini-go'), h = await box(p, '.is-end h3'); assert.ok(b.b <= c.b - 10 && c.b <= m.b && c.y >= m.y && h.y >= c.y, `${look}, ${size}, ${items.length} questions: Play again ends at ${Math.round(b.b)}, the card at ${Math.round(c.b)}, the game at ${Math.round(m.b)}`);
  });
};
checks['Keep looks like a button on the card it stands on'] = async () => {
  const marks = { 0: { r: 1, t: 6, u: 'me', z: [1, 200, 200, 0] }, 1: { r: 1, t: 12, u: 'me', z: [2, 400, 400, 0] } };
  for (const size of ['phone', 'laptop']) for (const look of LOOKS) await open({ game: 'double', look, size, marks }, async (p) => { await p.waitForSelector('[data-help=keep]'); const back = await style(p, '[data-help=keep]', 'backgroundColor'), on = await apart(p, back, await style(p, '.mini-quiz-card', 'backgroundColor')), ink = await apart(p, await style(p, '[data-help=keep]', 'color'), back), line = look === 'adult'; assert.ok(ink >= 4.5 && (line || on >= 3), `${look}, ${size}: the button is ${on.toFixed(1)} to 1 on the card, its words ${ink.toFixed(1)} to 1`); });
};

for (const [name, run] of Object.entries(checks).filter(([n]) => process.argv.slice(2).every((w) => n.toLowerCase().includes(w.toLowerCase())))) {
  try { await run(); console.log(`ok   ${name}`); } catch (e) { process.exitCode = 1; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`); }
}
await browser.close();
