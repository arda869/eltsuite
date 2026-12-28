// The minigames, most of all Top prize and Double or nothing: what has to be true of how they are drawn. One name, one thing that once went wrong.
//   BASE_URL=http://localhost:5197 node test/minigame-prize-looks.mjs [part of a name…]      SHOTS=<folder> keeps a picture of each.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197', SHOTS = process.env.SHOTS, LOOKS = ['young', 'adult', 'simple'], GAMES = ['ladder', 'double'];
const SIZES = { laptop: { width: 1060, height: 620 }, phone: { width: 390, height: 844 }, side: { width: 844, height: 390 } };
const LONG = ['had already left the platform without any of us | has already left the platform without any of us | was already leaving the platform | already leaves the platform', 'By the time we finally arrived at the busy railway station in the rain, the last train to Edinburgh ___.'];
const SHORT = [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.'], ['at | in | on | to', 'The film starts ___ eight.']];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** The game on a page of its own, with this much right already. marks: what is saved for each question. */
async function open({ game, look, size = 'laptop', start = true, items = SHORT, marks, saved, fill = true }, does) {
  const p = await browser.newPage({ viewport: SIZES[size] }); p.setDefaultTimeout(60000);
  await p.addInitScript(([marks, saved]) => { window.__miniQuality = 1; window.miniClock = 1.7e12 + 60000; if (marks && !localStorage['mini:looks']) localStorage['mini:looks'] = JSON.stringify({ k: 'mini', go: 1, a: marks, s: 1.7e12, e: 12 }); if (saved && !localStorage['mini:looks']) { localStorage['mini:looks'] = saved.play; window.miniClock = saved.clock; } }, [marks ?? null, saved ?? null]);
  await p.goto(`${BASE}/test/minigames.html?${fill ? 'fill=1' : ''}${start ? '&start=1' : ''}&share=looks&me=me&people=me&seed=mini&sound=0&game=${game}&look=${look}&keep=${encodeURIComponent(JSON.stringify({ time: 600, lives: 3, shuffle: false, rush: false }))}&items=${encodeURIComponent(JSON.stringify(items.map(([w, c]) => ({ w, c }))))}`);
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
    if (game === 'noughts') saved = (await playNoughts(p, false)) ?? saved; else for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 610); await p.waitForTimeout(300); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700);
    const c = await box(p, '.is-end'), m = await box(p, '.mini'), b = await box(p, '.is-end .mini-go'), h = await box(p, '.is-end h3'); assert.ok(b.b <= c.b - 6 && c.b <= m.b && c.y >= m.y && h.y >= c.y, `${look}, ${size}, ${items.length} questions: Play again ends at ${Math.round(b.b)}, the card at ${Math.round(c.b)}, the game at ${Math.round(m.b)}`);
  });
};
checks['Keep looks like a button on the card it stands on'] = async () => {
  const marks = { 0: { r: 1, t: 6, u: 'me', z: [1, 200, 200, 0] }, 1: { r: 1, t: 12, u: 'me', z: [2, 400, 400, 0] } };
  for (const size of ['phone', 'laptop']) for (const look of LOOKS) await open({ game: 'double', look, size, marks }, async (p) => { await p.waitForSelector('[data-help=keep]'); const back = await style(p, '[data-help=keep]', 'backgroundColor'), on = await apart(p, back, await style(p, '.mini-quiz-card', 'backgroundColor')), ink = await apart(p, await style(p, '[data-help=keep]', 'color'), back), line = look === 'adult'; assert.ok(ink >= 4.5 && (line || on >= 3), `${look}, ${size}: the button is ${on.toFixed(1)} to 1 on the card, its words ${ink.toFixed(1)} to 1`); });
};
const ROOMS = [['kitchen', 'You cook there.'], ['garden', 'Flowers grow there.'], ['bathroom', 'You wash there.'], ['window', 'You look out of it.'], ['ceiling', 'It is over your head.'], ['cupboard', 'Plates are kept in it.']];
const VERBS = [['make', 'made | maked | maden'], ['go', 'went | goed | gone'], ['eat', 'ate | eated | eaten'], ['buy', 'bought | buyed | boughted'], ['write', 'wrote | writed | written'], ['teach', 'taught | teached | taughted'], ['see', 'saw | seed | seen'], ['take', 'took | taked | taken'], ['find', 'found | finded | founded']];
/** Noughts and crosses to its end: the learner always answers right, or always wrong, and the computer plays too. Returns the game as it was before the last answer, for the looks that are slow to draw here. */
const playNoughts = async (p, well = true) => {
  const right = new Set(VERBS.map((v) => v[1].split(' | ')[0])); let before = null;
  for (let i = 0; i < 140 && !(await p.locator('.is-end').count()); i++) {
    const a = p.locator('.mini-over button'), h = p.locator('.mini-hit');
    if (await a.count()) { before = await p.evaluate(() => ({ play: localStorage['mini:looks'], clock: window.miniClock })); const said = await a.allInnerTexts(); await a.nth(Math.max(0, said.findIndex((t) => right.has(t.trim()) === well))).click({ timeout: 5000 }).catch(() => {}); } else if (await h.count()) await h.first().click({ timeout: 5000 }).catch(() => {});
    await go(p, 1.7); await p.waitForTimeout(250);
  }
  await p.waitForSelector('.is-end'); await p.waitForTimeout(900); return before;
};
/** How much of this part of the screen is as `like` says: red, green, blue. */
const share = async (p, clip, like) => { const png = await p.screenshot({ clip }); return p.evaluate(async ([src, how]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height).data, is = new Function('r', 'g', 'b', 'return ' + how); let n = 0; for (let k = 0; k < d.length; k += 4) if (is(d[k], d[k + 1], d[k + 2])) n++; return n / (d.length / 4); }, ['data:image/png;base64,' + png.toString('base64'), like]); };

/** Go fish, Battleships and Secret picture have pages of their own, and the minigames' style files too. Which file comes last is not always the same, so both ways have to be right. */
checks['the line at the top is in the middle of its place, whichever style file comes last'] = async () => {
  for (const [name, path, top] of [['Battleships', 'grid.html?kind=ships', '.gg-plate'], ['Secret picture', 'grid.html?kind=secretPicture', '.gg-plate'], ['Go fish', 'fish.html?', '.gft-top']]) for (const size of Object.keys(SIZES)) {
    const p = await browser.newPage({ viewport: SIZES[size] }); await p.goto(`${BASE}/test/${path}&look=simple&motion=0`); await p.waitForSelector(`${top} .mini-plate`, { timeout: 60000 }); await p.waitForTimeout(1200);
    for (const last of ['simple.css', name === 'Go fish' ? 'fishTable.css' : 'grid.css']) {
      const moved = await p.evaluate((last) => { const e = [...document.querySelectorAll('style')].find((x) => (x.dataset.viteDevId ?? '').endsWith('/' + last)); if (e) document.head.append(e); return !!e; }, last); assert.ok(moved, `${last} is not there`);
      const t = await box(p, `${top} .mini-plate`), at = await p.locator(`${top} .mini-plate`).first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41); if (SHOTS) await p.screenshot({ path: `${SHOTS}/line-${name}-${size}-${last}.png` });
      assert.ok(Math.abs(at) < 1 && t.x >= 0 && t.r <= SIZES[size].width, `${name}, ${size}, with ${last} last: moved by ${Math.round(at)}, from ${Math.round(t.x)} to ${Math.round(t.r)}`);
    }
    await p.close();
  }
};
checks['the end of any game keeps Play again and Close whole on a phone held sideways'] = async () => {
  const cards = { track: SHORT, noughts: VERBS };
  let saved = null; for (const game of ['bridge', 'popup', 'track', 'noughts', 'balloon']) for (const look of ['simple', 'young', 'adult']) await open({ game, look, size: 'side', fill: false, items: cards[game] ?? ROOMS, saved: game === 'noughts' ? saved : null }, async (p) => {
    if (!(await p.locator('.mini.is-full').count())) await p.locator('.mini-tools button[aria-label*="screen" i]').first().click(); await p.waitForSelector('.mini.is-full');
    if (game === 'noughts') saved = (await playNoughts(p, false)) ?? saved; else for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 610); await p.waitForTimeout(300); } await p.waitForSelector('.is-end .mini-again'); await p.waitForTimeout(700);
    const c = await box(p, '.is-end'), m = await box(p, '.mini'); for (const [what, s] of [['Play again', '.is-end .mini-go'], ['Close', '.is-end .mini-other']]) { const b = await box(p, s); assert.ok(b.b <= c.b - 6 && b.x >= c.x && b.r <= c.r && c.b <= m.b && c.y >= m.y, `${game}, ${look}: ${what} ends at ${Math.round(b.b)}, the card at ${Math.round(c.b)}, the game at ${Math.round(m.b)}`); }
  });
};
checks['a long question leaves the score, the tries and how many in a row uncovered'] = async () => {
  const marks = { 0: { r: 1, t: 6, u: 'me' }, 1: { r: 1, t: 12, u: 'me' } }, long = ['to going out more often | going out more often | to go out more often', 'I am really looking forward ___ when the weather gets warmer.'];
  for (const size of Object.keys(SIZES)) await open({ game: 'track', look: 'simple', size, marks, items: [...SHORT.slice(0, 2), long, SHORT[2]] }, async (p) => {
    await p.waitForSelector('.mini-plate'); for (let i = 0; i < 40 && !/looking forward/.test(await p.locator('.mini-plate').innerText()); i++) { await go(p, 0.5); await p.waitForTimeout(150); } await p.waitForTimeout(500);
    assert.match(await p.locator('.mini-facts').innerText(), /2 in a row/); assert.match(await p.locator('.mini-plate').innerText(), /looking forward/); const q = await box(p, '.mini-plate');
    for (const b of await p.locator('.mini-facts .mini-pill').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { say: e.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width }; }))) assert.ok(!b.w || b.x >= q.r || b.r <= q.x || b.y >= q.b || b.b <= q.y, `${size}: the question ends at ${Math.round(q.r)}, “${b.say}” starts at ${Math.round(b.x)}`);
  });
};

checks['Word bridge: the lowest letters are whole on a laptop'] = async () => {
  for (const look of ['young']) await open({ game: 'bridge', look, fill: false, items: [['unfortunately', 'A word for bad news.'], ...ROOMS] }, async (p) => {
    await go(p, 1); await p.waitForTimeout(500); const m = await box(p, '.mini'), last = await p.locator('.mini-hit').evaluateAll((l) => { const all = l.map((e) => e.getBoundingClientRect()), low = Math.max(...all.map((r) => r.top)); return all.filter((r) => r.top > low - 9).map((r) => [r.left, r.width]); });
    // Where a letter ends, its colour ends too: under it is cloud, sky, stone or water, never the letter's own side.
    for (const [x, w] of last) { const at = { x: x + w * 0.3, width: w * 0.4, height: 3 }, side = await share(p, { ...at, y: m.b - 9 }, 'Math.max(r,g,b)-Math.min(r,g,b)>120'); assert.ok(side < 0.3, `${look}: a letter at ${Math.round(x)} goes on past the edge (${side.toFixed(2)})`); }
  });
};
checks['Pop-ups, Noughts and crosses: the number to press is on every word from the start'] = async () => {
  for (const [game, least, items] of [['popup', 2, ROOMS], ['noughts', 9, VERBS]]) for (const look of LOOKS) await open({ game, look, fill: false, items }, async (p) => {
    for (let i = 0; i < 9; i++) { await go(p, 0.3); await p.waitForTimeout(120); } const all = await p.locator('.mini-hit').evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e, '::before'); return { say: e.getAttribute('aria-label'), key: e.dataset.key, shows: c.content, wide: parseFloat(c.width) }; })); assert.ok(all.length >= least, `${game}, ${look}: ${all.length} words`);
    for (const h of all) assert.ok(h.shows.startsWith(`"${h.key}"`) && h.wide >= 18, `${game}, ${look}: “${h.say}” doesn’t show its number (${h.shows})`);
  });
};
checks['Noughts and crosses: the result stands beside the board'] = async () => {
  let saved = null; for (const [size, look] of [['laptop', 'simple'], ['side', 'simple'], ['phone', 'simple'], ['laptop', 'young'], ['phone', 'adult'], ['side', 'adult']]) await open({ game: 'noughts', look, size, items: VERBS, saved }, async (p) => {
    saved = (await playNoughts(p)) ?? saved; const c = await box(p, '.is-end'), S = SIZES[size]; assert.ok((size === 'phone' ? c.y >= S.height * 0.42 : c.x >= S.width * 0.36) && c.b <= S.height && c.r <= S.width, `${look}, ${size}: the result lies on the board, from ${Math.round(c.x)}, ${Math.round(c.y)}`);
  });
};
checks['Track dash, Adult: no lamp passes in front of an answer'] = async () => {
  await open({ game: 'track', look: 'adult', size: 'phone', items: [['at | on | in', 'The film starts ___ eight.'], ['is | am | be', 'She ___ late.']] }, async (p) => {
    // Between a sign's edge and its short word there is nothing dark, unless something is in front of it.
    await p.locator('.mini').press('ArrowLeft'); for (let i = 0; i < 60 && !(await p.locator('.mini-hit').count()); i++) { await go(p, 0.4); await p.waitForTimeout(120); if (i < 3) await p.locator('.mini').press('ArrowLeft'); }
    await go(p, 0.6); await p.waitForTimeout(400); const dark = [];
    for (let i = 0; i < 34; i++) { const b = await box(p, '.mini-hit'); dark.push(await share(p, { x: Math.max(0, b.x + b.w * 0.09), y: b.y + b.h * 0.55, width: b.w * 0.17, height: b.h * 0.32 }, 'r+g+b<430')); await go(p, 0.1); await p.waitForTimeout(100); if (!(await p.locator('.mini-hit').count())) break; }
    assert.ok(dark.length > 6 && Math.max(...dark) < 0.04, `something dark crosses the answer: ${dark.map((d) => d.toFixed(2)).join(' ')}`);
  });
};

for (const [name, run] of Object.entries(checks).filter(([n]) => process.argv.slice(2).every((w) => n.toLowerCase().includes(w.toLowerCase())))) {
  try { await run(); console.log(`ok   ${name}`); } catch (e) { process.exitCode = 1; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`); }
}
await browser.close();
