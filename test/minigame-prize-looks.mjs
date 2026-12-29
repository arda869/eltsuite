// The minigames, most of all Top prize and Double or nothing: what has to be true of how they are drawn. One name, one thing that once went wrong.
//   BASE_URL=http://localhost:5197 node test/minigame-prize-looks.mjs [part of a name…]      SHOTS=<folder> keeps a picture of each.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197', SHOTS = process.env.SHOTS, LOOKS = ['young', 'adult', 'simple'], GAMES = ['ladder', 'double'];
const SIZES = { laptop: { width: 1060, height: 620 }, phone: { width: 390, height: 844 }, side: { width: 844, height: 390 }, board: { width: 1920, height: 1080 }, small: { width: 360, height: 640 }, wide: { width: 1400, height: 620 } }, USUAL = ['laptop', 'phone', 'side'];
const LONG = ['had already left the platform without any of us | has already left the platform without any of us | was already leaving the platform | already leaves the platform', 'By the time we finally arrived at the busy railway station in the rain, the last train to Edinburgh ___.'];
const SHORT = [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.'], ['at | in | on | to', 'The film starts ___ eight.']];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** The game on a page of its own, with this much right already. marks: what is saved for each question. */
async function open({ game, look, size = 'laptop', start = true, items = SHORT, marks, saved, fill = true }, does) {
  const p = await browser.newPage({ viewport: SIZES[size] }); p.setDefaultTimeout(60000);
  await p.addInitScript(([marks, saved]) => { window.__miniQuality = 1; window.miniClock = 1.7e12 + 60000; if (marks && !localStorage['mini:looks']) localStorage['mini:looks'] = JSON.stringify({ k: 'mini', go: 1, a: marks, s: 1.7e12, e: 12 }); if (saved && !localStorage['mini:looks']) { localStorage['mini:looks'] = saved.play; window.miniClock = saved.clock; } }, [marks ?? null, saved ?? null]);
  await p.goto(`${BASE}/test/minigames.html?${fill ? 'fill=1' : ''}${start ? '&start=1' : ''}&share=looks&me=me&people=me&seed=mini&sound=0&game=${game}&look=${look}&keep=${encodeURIComponent(JSON.stringify({ time: 600, lives: 3, shuffle: false, rush: false }))}&items=${encodeURIComponent(JSON.stringify(items.map(([w, c, cp]) => ({ w, c, ...(cp ? { cp } : {}) }))))}`);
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
/** What is wrong with where things stand: one over another, outside the game, wider than its place, or smaller than 14 px. */
export const wrongPlaces = (p) => p.evaluate(() => {
  const root = document.querySelector('.mini'), R = root.getBoundingClientRect(), out = new Set(), over = root.querySelector('.mini-cover');
  const seen = (e) => { for (let x = e; x && x !== root.parentElement; x = x.parentElement) { const s = getComputedStyle(x); if (+s.opacity < 0.05 || s.visibility === 'hidden' || s.display === 'none' || s.clipPath === 'inset(50%)') return false; } return e.getBoundingClientRect().width > 3; };
  const all = [...root.querySelectorAll('.mini-tools button, .mini-pill, .mini-quiz-answers button, .mini-quiz-ask > div, .mini-quiz-note span, .mini-quiz-helps button, .tp-keep, .tp-first span, .tp-pips, .tp-told span, .mini-plate, .mini-hit, .mini-choices button, .pp-go, .pp-wait, .is-end, .is-end button')].filter((e) => !e.closest('.mini-said') && seen(e)).map((e) => ({ e, r: e.getBoundingClientRect(), say: `${e.className} “${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 24)}”` }));
  for (const { e, r, say } of all) { if (r.left < R.left - 1.5 || r.top < R.top - 1.5 || r.right > R.right + 1.5 || r.bottom > R.bottom + 1.5) out.add(`outside: ${say}`); if (!e.matches('.mini-hit') && e.scrollWidth > e.clientWidth + 2) out.add(`wider than its place: ${say}`); }
  if (!over) all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (a.e.contains(b.e) || b.e.contains(a.e)) return; if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) out.add(`${a.say} over ${b.say}`); }));
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n; (n = walk.nextNode());) { const e = n.parentElement, s = parseFloat(getComputedStyle(e).fontSize); if (n.textContent.trim() && !e.closest('.mini-said, [aria-hidden=true]') && seen(e) && s < 14) out.add(`${s} px: “${n.textContent.trim().slice(0, 24)}”`); }
  return [...out];
});
/** Short words, long ones and pictures, at every size. */
const placed = (games, counts = () => true) => async () => {
  const wrong = [], PIC = ['1f431'].map((x) => `media:pic-${x}`);
  for (const game of games) for (const look of LOOKS) for (const size of Object.keys(SIZES)) for (const [kind, items] of Object.entries(WORDS[game] ?? WORDS.words)) await open({ game, look, size, items: kind === 'pictures' ? items.map((x, i) => (i ? x : [...x, PIC])) : items }, async (p) => {
    await go(p, 4); for (let i = 0; i < 12; i++) { await go(p, 0.2); await p.waitForTimeout(60); } await p.waitForTimeout(700);
    const see = async (when = '') => wrong.push(...(await wrongPlaces(p)).filter(counts).map((x) => `${game}, ${look}, ${size}, ${kind}${when}: ${x}`)); await see();
    // Noughts and crosses has its question once a square is chosen.
    if (game === 'noughts' && (await p.locator('.mini-hit').count())) { await p.locator('.mini-hit').first().evaluate((e) => e.click()); for (let i = 0; i < 10; i++) { await go(p, 0.2); await p.waitForTimeout(60); } await p.waitForTimeout(500); await see(', the question'); }
  });
  assert.deepEqual(wrong, []);
};
const LONGWORDS = [['extraordinarily', 'Something that is much more than usual, in a way that surprises everybody who sees it.'], ['turn down an invitation', 'To say no when a friend asks you to come to a party.'], ['responsibilities', 'The things that you have to do because of your job.'], ['straightforwardness', 'Being easy.']];
const WORDS = { words: { short: [['go', 'Move.'], ['ox', 'An animal.'], ['up', 'Not down.'], ['kitchen', 'You cook there.']], long: LONGWORDS, pictures: [['cat', 'It drinks milk.'], ['kitchen', 'You cook there.'], ['garden', 'Flowers grow there.']] } };
WORDS.ladder = WORDS.double = { short: SHORT, long: [LONG, ...SHORT], pictures: [['cat | dog | cow | hen', 'What is this?'], ...SHORT] };
checks['Top prize and Double or nothing: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['ladder', 'double']);
checks['Word bridge and Pop-ups: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['bridge', 'popup']);
WORDS.track = WORDS.ladder;
checks['Track dash and Noughts and crosses: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['track', 'noughts']);
// Their words go by: a word can still be pressed while its edge passes behind the clue or the foot, and minigames-more.test.mjs checks the rest.
checks['Balloon pop and Fruit catch: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['balloon', 'fruit'], (x) => !/^(outside: mini-hit|mini-plate.* over mini-hit)/.test(x));
const line = (...x) => x.map((w) => (Array.isArray(w) ? w : [w, ''])), LONGLINES = ['She has been learning to play the piano since she was seven.', 'If the weather is good tomorrow, we will walk to the lake.', 'My older brother usually takes the early train to work.'];
WORDS.odd = { short: line(['*carrot, apple, banana, pear', 'It’s a vegetable.'], ['*sofa, plate, cup, bowl', 'It’s furniture.'], ['*blue, cat, dog, cow', 'It’s a colour.']), long: line(['*a pair of reading glasses | a loaf of brown bread | a bar of dark chocolate | a bottle of olive oil', 'You can’t eat or drink it.'], ['*fall asleep on the sofa | go for a long run | swim in the sea | climb up a hill', 'It isn’t exercise.']) };
WORDS.missing = { short: line('a cup', 'a plate', 'an egg', 'a knife', 'some milk', 'a spoon', 'a fork', 'some bread'), long: line('a pair of reading glasses', 'a bottle of olive oil', 'a loaf of brown bread', 'an old alarm clock', 'a box of coloured pencils', 'a packet of green tea', 'a set of front door keys', 'a bar of dark chocolate') };
WORDS.train = WORDS.echo = { short: line('I like tea.', 'She works here.', 'We are late.'), long: line(...LONGLINES) };
WORDS.bugs = { short: line(['She goes to school.', 'She go to school.'], ['I am tired.', 'I is tired.']), long: line(['My sister has lived in a small village near the sea since 2015.', 'My sister lives in a small village near the sea for 2015.'], ['We were late.', 'We was late.']) };
WORDS.safari = { short: line(['ship', 'sheep'], ['cup', 'cap'], ['pen', 'pan']), long: line(['The ship is near the harbour.', 'The sheep is near the harbour.'], ['Can you see the cup on the table?', 'Can you see the cap on the table?']) };
WORDS.drums = { short: line(['banana', 'ba-NA-na'], ['table', 'TA-ble'], ['hotel', 'ho-TEL']), long: line(['responsibility', 're-spon-si-BI-li-ty'], ['international', 'in-ter-NA-tion-al']) };
WORDS.potato = { short: line('Name a fruit.', 'Name a drink.', 'Name a job.'), long: line(['Say something you would do if you had a whole week with no school, no work and no phone.', 'I would'], 'Name a job.') };
checks['Odd one out, What’s missing, Sentence train and Bug hunt: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['odd', 'missing', 'train', 'bugs']);
// The animals walk through: a sign can be pressed while its edge is still past the side.
checks['Sound safari, Echo cave, Stress drums, Maze run and Hot potato: nothing overlaps, nothing is outside, no words under 14 px'] = placed(['safari', 'echo', 'drums', 'maze', 'potato'], (x) => !/^outside: mini-hit “(ship|sheep|cup|cap|pen|pan|The |Can )/.test(x));
checks['the words under Play can be read'] = async () => {
  for (const look of LOOKS) await open({ game: 'double', look, start: false }, async (p) => { const n = await apart(p, await style(p, '.mini-how', 'color'), await style(p, '.mini-tells', 'backgroundColor')); assert.ok(n >= 4.5, `${look}: ${n.toFixed(1)} to 1`); });
};
/** One wrong answer to the only question left ends Top prize with nothing. */
const lose = async (p) => { await p.waitForSelector('.mini-quiz-answers button:not([aria-disabled])'); await go(p, 1); await p.evaluate((right) => [...document.querySelectorAll('.mini-quiz-answers button')].find((b) => b.querySelector('.mini-quiz-word').textContent !== right).click(), LONG[0].split(' | ')[0]); for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 2); await p.waitForTimeout(300); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700); };
checks['a long question to look at again stays on the end card'] = async () => {
  for (const size of USUAL) for (const look of LOOKS) await open({ game: 'ladder', look, size, items: [LONG, ...SHORT] }, async (p) => {
    await lose(p); assert.match(await p.locator('.is-end h3').innerText(), /No coins this time/); const c = await box(p, '.is-end'), all = await p.locator('.is-end .mini-again li *').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
    assert.ok(all.every(([l, r]) => l >= c.x && r <= c.r), `${look}, ${size}: the card ends at ${Math.round(c.r)}, the words at ${Math.round(Math.max(...all.map(([, r]) => r)))}`);
  });
};
checks['the end card keeps its buttons whole, with room under them'] = async () => {
  // Out of time with nothing answered: as much to look at again as the card ever has. Then the same with a long question.
  for (const size of USUAL) for (const look of LOOKS) for (const items of [SHORT, [LONG, ...SHORT]]) await open({ game: 'double', look, size, items }, async (p) => {
    for (let i = 0; i < 12 && !(await p.locator('.is-end').count()); i++) { await go(p, 610); await p.waitForTimeout(300); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700);
    const c = await box(p, '.is-end'), m = await box(p, '.mini'), b = await box(p, '.is-end .mini-go'), h = await box(p, '.is-end h3'); assert.ok(b.b <= c.b - 10 && c.b <= m.b && c.y >= m.y && h.y >= c.y, `${look}, ${size}, ${items.length} questions: Play again ends at ${Math.round(b.b)}, the card at ${Math.round(c.b)}, the game at ${Math.round(m.b)}`);
  });
};
checks['the button that keeps the coins names them, and can be read'] = async () => {
  const marks = { 0: { r: 1, t: 6, u: 'me', z: [1, 200, 200, 0] }, 1: { r: 1, t: 12, u: 'me', z: [2, 400, 400, 0] } };
  for (const size of ['phone', 'laptop']) for (const look of LOOKS) await open({ game: 'double', look, size, marks }, async (p) => {
    await p.waitForSelector('.tp-keep'); for (let i = 0; i < 40 && !/400/.test(await p.locator('.tp-keep').innerText()); i++) { await go(p, 0.2); await p.waitForTimeout(80); } const back = await style(p, '.tp-keep', 'backgroundColor'), ink = await apart(p, await style(p, '.tp-keep', 'color'), back), b = await box(p, '.tp-keep'); assert.match(await p.locator('.tp-keep').innerText(), /^Keep 400 coins$/);
    assert.ok(ink >= 4.5 && b.h >= 44, `${look}, ${size}: its words are ${ink.toFixed(1)} to 1, and it is ${Math.round(b.h)} high`); });
};
const ROOMS = [['kitchen', 'You cook there.'], ['garden', 'Flowers grow there.'], ['bathroom', 'You wash there.'], ['window', 'You look out of it.'], ['ceiling', 'It is over your head.'], ['cupboard', 'Plates are kept in it.']];
const VERBS = [['make', 'made | maked | maden'], ['go', 'went | goed | gone'], ['eat', 'ate | eated | eaten'], ['buy', 'bought | buyed | boughted'], ['write', 'wrote | writed | written'], ['teach', 'taught | teached | taughted'], ['see', 'saw | seed | seen'], ['take', 'took | taked | taken'], ['find', 'found | finded | founded']];
WORDS.noughts = { short: VERBS, long: [['put up with somebody', 'put up with somebody for a long time | putted up with somebody for a long time | puts up with somebody for a long time'], ['look forward to', 'looked forward to | look forwarded to | looks forward to'], ...VERBS], pictures: [['cat', 'cat | dog | cow'], ['kitchen', 'kitchen | garden | window'], ...VERBS] };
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
  for (const [name, path, top] of [['Battleships', 'grid.html?kind=ships', '.gg-plate'], ['Secret picture', 'grid.html?kind=secretPicture', '.gg-plate'], ['Go fish', 'fish.html?', '.gft-ask']]) for (const size of USUAL) {
    const p = await browser.newPage({ viewport: SIZES[size] }); await p.goto(`${BASE}/test/${path}&look=simple&motion=0`); await p.waitForSelector(`${top} :is(.mini-plate, .gft-says)`, { timeout: 60000 }); await p.waitForTimeout(1200);
    for (const last of ['simple.css', name === 'Go fish' ? 'fishTable.css' : 'grid.css']) {
      const moved = await p.evaluate((last) => { const e = [...document.querySelectorAll('style')].find((x) => (x.dataset.viteDevId ?? '').endsWith('/' + last)); if (e) document.head.append(e); return !!e; }, last); assert.ok(moved, `${last} is not there`);
      const t = await box(p, `${top} :is(.mini-plate, .gft-says)`), at = await p.locator(`${top} :is(.mini-plate, .gft-says)`).first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41); if (SHOTS) await p.screenshot({ path: `${SHOTS}/line-${name}-${size}-${last}.png` });
      assert.ok(Math.abs(at) < 1 && t.x >= 0 && t.r <= SIZES[size].width, `${name}, ${size}, with ${last} last: moved by ${Math.round(at)}, from ${Math.round(t.x)} to ${Math.round(t.r)}`);
    }
    await p.close();
  }
};
const THINGS = ['a set of front door keys', 'a pair of reading glasses', 'a loaf of brown bread', 'a bottle of olive oil', 'a box of coloured pencils', 'an old alarm clock', 'a packet of green tea', 'a bar of dark chocolate'].map((x) => [x, '']);
const SETS = [['cat, dog, *table, cow', 'It isn’t an animal.'], ['red, blue, *seven, green', 'It isn’t a colour.'], ['bus, car, *pear, train', 'It isn’t transport.'], ['bed, sofa, *soup, chair', 'It isn’t furniture.']];
const GROUPS = [['apple', 'Food'], ['chair', 'Furniture'], ['bread', 'Food'], ['table', 'Furniture'], ['cheese', 'Food']], LINES = [['I like tea.', ''], ['She has a dog.', ''], ['We live here.', ''], ['He plays tennis.', '']];
const ITEMS = { track: SHORT, noughts: VERBS, missing: THINGS, odd: SETS, sort: GROUPS, train: LINES, bugs: [['She goes to school.', 'She go to school.'], ['I am a boy.', 'I am boy.'], ['They were late.', 'They was late.'], ['He likes it.', 'He like it.']] };
/** Out of time, or What’s missing played badly to its end: it has no clock of its own. */
const finish = async (p) => { for (let i = 0; i < 160 && !(await p.locator('.is-end').count()); i++) { await p.evaluate(() => [...document.querySelectorAll('.mini-ask .mini-choices button:not(:disabled)')].at(-1)?.click()); await go(p, i < 6 ? 610 : 5); await p.waitForTimeout(250); } await p.waitForSelector('.is-end'); await p.waitForTimeout(700); };
checks['the end of any game keeps Play again and Close whole on a phone held sideways'] = async () => {
  let saved = null; for (const game of ['bridge', 'popup', 'track', 'noughts', 'balloon', 'fruit', 'maze', 'sort', 'missing', 'odd', 'train', 'bugs']) for (const look of ['simple', 'young', 'adult']) await open({ game, look, size: 'side', fill: false, items: ITEMS[game] ?? ROOMS, saved: game === 'noughts' ? saved : null }, async (p) => {
    if (!(await p.locator('.mini.is-full').count())) await p.locator('.mini-tools button[aria-label*="screen" i]').first().click(); await p.waitForSelector('.mini.is-full');
    if (game === 'noughts') { saved = (await playNoughts(p, false)) ?? saved; await p.waitForSelector('.is-end'); await p.waitForTimeout(700); } else await finish(p);
    assert.ok(await p.locator('.is-end .mini-again').count(), `${game}, ${look}: nothing to look at again`);
    const c = await box(p, '.is-end'), m = await box(p, '.mini'); for (const [what, s] of [['Play again', '.is-end .mini-go'], ['Close', '.is-end .mini-other']]) { const b = await box(p, s); assert.ok(b.b <= c.b - 6 && b.x >= c.x && b.r <= c.r && c.b <= m.b && c.y >= m.y, `${game}, ${look}: ${what} ends at ${Math.round(b.b)}, the card at ${Math.round(c.b)}, the game at ${Math.round(m.b)}`); }
  });
};
checks['the simple look keeps its picture behind the result when a phone is turned'] = async () => {
  for (const game of ['odd', 'missing', 'popup', 'track', 'noughts', 'ladder', 'double']) await open({ game, look: 'simple', size: 'phone', items: game === 'ladder' ? [LONG, ...SHORT] : ITEMS[game] ?? (game === 'double' ? SHORT : ROOMS) }, async (p) => {
    if (game === 'noughts') await playNoughts(p); else if (game === 'ladder') await lose(p); else await finish(p);
    for (const size of ['side', 'phone']) {
      await p.setViewportSize(SIZES[size]); await p.waitForTimeout(700);
      const dark = await p.evaluate(() => { const c = document.querySelector('.mini canvas'), g = c.getContext('2d'); let n = 0; for (let x = 1; x < 10; x++) for (let y = 1; y < 10; y++) { const [r, G, b] = g.getImageData(Math.floor((c.width * x) / 10), Math.floor((c.height * y) / 10), 1, 1).data; if (r + G + b < 30) n++; } return n; });
      assert.ok(dark < 20, `${game}, ${size}: ${dark} of 81 places in the picture are black`);
    }
  });
};
checks['What’s missing: the answers stand under the shelves, never over them'] = async () => {
  for (const size of ['laptop', 'side']) for (const look of LOOKS) await open({ game: 'missing', look, size, items: THINGS }, async (p) => {
    for (let i = 0; i < 80 && !(await p.locator('.mini-ask .mini-choices button:enabled').count()); i++) { await go(p, 1); await p.waitForTimeout(150); } await p.waitForTimeout(900);
    const f = await box(p, '.mini-frame'), a = await box(p, '.mini-ask'); assert.ok(f.b <= a.y && f.h > 120, `${look}, ${size}: the shelves end at ${Math.round(f.b)}, the answers start at ${Math.round(a.y)}`);
  });
};
checks['the answers of What’s missing and Noughts and crosses: a number to see, and its letter chooses too'] = async () => {
  for (const look of LOOKS) for (const key of ['b', '2']) for (const game of ['missing', 'noughts']) await open({ game, look, items: ITEMS[game] }, async (p) => {
    const ready = () => p.locator('.mini-ask .mini-choices button:enabled').count();
    for (let i = 0; i < 80 && !(await ready()); i++) { if (game === 'noughts' && i === 4) await p.locator('.mini-hit').first().evaluate((e) => e.click()); await go(p, 1); await p.waitForTimeout(150); }
    const all = p.locator('.mini-ask .mini-choices button'), shows = await all.evaluateAll((l) => l.map((e) => getComputedStyle(e, '::before').width)); assert.ok(shows.length > 2 && shows.every((x) => parseFloat(x) >= 18), `${game}, ${look}: no numbers (${shows})`);
    await p.evaluate(() => { window.said = ''; document.addEventListener('click', (e) => { window.said ||= e.target.closest('.mini-choices button')?.textContent ?? ''; }, true); }); const second = await all.nth(1).textContent(); await p.locator('.mini').focus(); await p.keyboard.press(key);
    assert.equal(await p.evaluate(() => window.said), second, `${game}, ${look}: ${key}`);
  });
};
checks['a long question leaves the score, the tries and how many in a row uncovered'] = async () => {
  const marks = { 0: { r: 1, t: 6, u: 'me' }, 1: { r: 1, t: 12, u: 'me' } }, long = ['to going out more often | going out more often | to go out more often', 'I am really looking forward ___ when the weather gets warmer.'];
  for (const size of USUAL) await open({ game: 'track', look: 'simple', size, marks, items: [...SHORT.slice(0, 2), long, SHORT[2]] }, async (p) => {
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
checks['where the words say “press the number”, a number is on every answer from the start'] = async () => {
  for (const [game, least, items] of [['popup', 2, ROOMS], ['noughts', 9, VERBS], ['balloon', 1, ROOMS], ['fruit', 1, ROOMS], ['odd', 4, SETS], ['sort', 2, GROUPS]]) for (const look of LOOKS) await open({ game, look, fill: false, items }, async (p) => {
    for (let i = 0; i < (['balloon', 'fruit'].includes(game) ? 40 : 9) && !(i > 8 && (await p.locator('.mini-hit').count()) >= least); i++) { await go(p, 0.3); await p.waitForTimeout(120); } const all = await p.locator('.mini-hit[data-key]').evaluateAll((l) => l.map((e) => { const c = getComputedStyle(e, '::before'); return { say: e.getAttribute('aria-label'), key: e.dataset.key, shows: c.content, wide: parseFloat(c.width) }; })); assert.ok(all.length >= least, `${game}, ${look}: ${all.length} words`);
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
  try { await run(); console.log(`ok   ${name}`); } catch (e) { process.exitCode = 1; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 30).join('\n     ')}`); }
}
await browser.close();
