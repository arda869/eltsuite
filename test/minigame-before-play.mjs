// What a minigame looks like before Play: its own first scene, sharp, with the teacher's words, its name over it and Play under it.
// And a new game's sample words. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const GAMES = ['bridge', 'popup', 'maze', 'balloon', 'fruit', 'sort', 'track', 'ladder', 'double', 'safari', 'drums', 'potato', 'train', 'bugs', 'echo', 'noughts', 'odd', 'missing'];
const idOf = (p) => new URL(p.url()).pathname.split('/').pop();
const mini = (p) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id], idOf(p));
/** Counts the drawings of the page: how many are open, the most at once, and pictures drawn after it settled. */
const watch = (p) => p.addInitScript(() => {
  window.__miniQuality = 0; window.__miniScene = true;
  const open = new Set(), G = (window.__gl = { most: 0, made: 0, open: () => [...open].filter((c) => !c.isContextLost()).length, frames: 0 });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...x) { const c = get.call(this, kind, ...x); if (c && /webgl/.test(kind) && !open.has(c)) { open.add(c); G.made++; G.most = Math.max(G.most, G.open()); const draw = c.drawElements; c.drawElements = function (...a) { G.frames++; return draw.apply(this, a); }; } return c; };
});
const scene = (p) => p.locator('.mini-scene img');
const drawn = (p, at = 0) => scene(p).nth(at).evaluate((i) => i.decode().then(() => i.naturalWidth));

export async function beforePlay(s, base, axe, out) {
  const p = await s.ctx.newPage(); await watch(p); const lost = []; p.on('console', (m) => /still picture/.test(m.text()) && lost.push(m.text()));
  await p.setViewportSize({ width: 800, height: 600 }); await p.goto(`${base}/test/minigames.html?game=popup`);
  const sets = await p.evaluate(async (games) => { const m = await import('/src/startPages/wordSets.ts'); return Object.fromEntries(games.map((g) => [g, m.sampleSet(g).items])); }, GAMES);
  const open = async (game, look, more = '') => { await p.goto(`${base}/test/minigames.html?game=${game}&look=${look}&fill=1&items=${encodeURIComponent(JSON.stringify(sets[game]))}${more}`); await scene(p).waitFor({ timeout: 60000 }).catch(() => assert.fail(`${game}, ${look}: no scene. ${lost.join()}`)); };
  // Every game has a scene in Simple, and in the two drawn looks (a few here; all share the way it is made).
  for (const g of GAMES) { await open(g, 'simple'); assert(await drawn(p) > 400, g); assert.equal(await p.locator('canvas').count(), 0, 'nothing of the game stays on the page'); }
  for (const [g, look] of [['balloon', 'adult'], ['maze', 'young'], ['missing', 'adult'], ['ladder', 'young']]) {
    await open(g, look); assert(await drawn(p) > 400); await p.waitForTimeout(400);
    const n = await p.evaluate(() => [__gl.open(), __gl.frames]); await p.waitForTimeout(700);
    assert.deepEqual([n[0], await p.evaluate(() => __gl.frames)], [0, n[1]], `${g}: drawn once, and its graphics are given back`);
  }
  // The name stands over the picture and Play under it: between them is room for the whole frame, so neither lies over an answer.
  await open('balloon', 'adult'); const at = async () => p.evaluate(() => { const [a, f, m, g] = ['.mini-name', '.mini-foot', '.mini', '.mini-go'].map((q) => document.querySelector(q).getBoundingClientRect()), inside = (c) => c.right <= m.right + 1 && c.left >= m.left - 1 && c.top >= m.top - 1 && c.bottom <= m.bottom + 1; return { between: (f.top - a.bottom) / m.height, in: inside(a) && inside(f) && inside(g) && g.bottom <= f.bottom + 1, low: g.top > m.top + m.height * 0.6, high: a.bottom < m.top + m.height * 0.35, play: g.height }; }), right = (x) => assert(x.in && x.low && x.high && x.between > 0.4 && x.play >= 44, JSON.stringify(x));
  right(await at()); await axe(p, 'A minigame before Play', out);
  // Its words have changed: the scene is drawn again. The same words give the same picture without drawing.
  // What’s missing keeps its things to itself: with other words the picture is the same one.
  const look = async (items) => { await p.goto(`${base}/test/minigames.html?game=missing&look=simple&fill=1&items=${encodeURIComponent(JSON.stringify(items))}`); await scene(p).waitFor({ timeout: 60000 }); return scene(p).evaluate(async (i) => { await i.decode(); const c = document.createElement('canvas'); c.width = 200; c.height = 150; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 200, 150); return [...x.getImageData(0, 0, 200, 150).data]; }); };
  const names = (l) => l.map((w) => ({ w, c: '' })), a = await look(names(['cat', 'dog', 'hen', 'fox', 'pig', 'cow'])), b = await look(names(['owl', 'bat', 'ant', 'bee', 'eel', 'emu']));
  assert(a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length < 2, 'What’s missing shows its words before Play');
  // A phone: the card is whole, Play can be pressed at once, and the game starts.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${base}/test/minigames.html?game=balloon&look=adult`); await p.locator('.mini-go').waitFor(); right(await at()); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.locator('.mini-go').click(); await p.locator('.mini-canvas').waitFor({ timeout: 60000 }); await p.locator('.mini-frame').first().waitFor({ timeout: 60000 }); assert.equal(await scene(p).count(), 0); await p.waitForTimeout(1500);
  assert.equal(await p.evaluate(() => __gl.open()), 1, 'only the game that is played is drawn'); assert.equal(await p.locator('canvas').count(), 1);
  await p.close();
  // Without graphics hardware (as here) the drawn looks keep the still picture, and nothing holds the page up.
  const q = await s.ctx.newPage(); await q.goto(`${base}/test/minigames.html?game=balloon&look=adult`); await q.locator('.mini-go').waitFor(); await q.waitForTimeout(2500);
  assert.equal(await scene(q).count(), 0); assert(await q.locator('.mini-back img').evaluate((i) => i.naturalWidth > 0)); await q.close(); return s;
}

/** Several games in one lesson: each has its scene, drawn one after another, and none goes on behind its card. */
export async function manyBefore(s, base) {
  const { demo } = s, p = await s.ctx.newPage(); await watch(p); await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(`${base}/dev.html?as=teacher`);
  await p.evaluate(async ({ classId, itemId }) => {
    const f = await import('/test/mock/firestore.ts'), { MINI_SETTINGS } = await import('/src/minigames/model.ts'), { sampleSet } = await import('/src/startPages/wordSets.ts');
    const game = (id, k) => ({ type: 'miniGame', attrs: { id, board: false, mini: { game: k, title: '', look: 'adult', items: sampleSet(k).items, settings: { ...MINI_SETTINGS } } } });
    await f.setDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'games'), { kind: 'task', order: 95, title: 'Three games', content: { type: 'doc', content: [game('g1', 'balloon'), game('g2', 'fruit'), game('g3', 'bridge')] } });
  }, demo);
  // The first tab writes too. What it writes over is put back by this page (test/mock/store.ts), if this page is still here.
  const kept = () => p.evaluate(({ classId, itemId }) => !!JSON.parse(localStorage.mockfs)[`classes/${classId}/items/${itemId}/tasks/games`], demo);
  await p.waitForTimeout(600); assert.ok(await kept(), 'the task with the games was not kept');
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher&task=games`); await p.locator('.mini-card').first().waitFor({ timeout: 60000 }).catch(async (e) => { throw Error(`${e.message}\nThe task is ${await kept() ? 'there' : 'gone'}. The page says: ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400)}`); });
  for (let i = 0; i < 3; i++) { await p.locator('.mini-outer').nth(i).scrollIntoViewIfNeeded(); await p.locator('.mini-outer').nth(i).locator('.mini-scene img').waitFor({ timeout: 60000 }); }
  await p.waitForTimeout(500); const n = await p.evaluate(() => [__gl.most, __gl.open(), __gl.frames]); await p.waitForTimeout(800);
  assert.deepEqual(n.slice(0, 2), [1, 0], 'one at a time, and none left'); assert.equal(await p.evaluate(() => __gl.frames), n[2]);
  await p.close(); return s;
}

/** A new game opens with samples: it can be played, says what they are, gives way to typing, and isn't shared by accident. */
export async function sampleWords(s, base, axe, out) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(base + '/minigames');
  await p.locator('.mk-cards').getByRole('button', { name: /^Maze run/ }).click(); await p.waitForURL('**/doc/*');
  const title = p.locator('.dp-title').first(), note = p.locator('.mini-sample'), word = (n) => p.getByLabel(`Word ${n}`, { exact: true }), clue = (n) => p.getByLabel(`Clue ${n}`, { exact: true });
  await p.locator('.mini-go').waitFor({ timeout: 30000 }); assert.equal(await title.inputValue(), 'Jobs'); await note.getByText('These words are samples', { exact: false }).waitFor(); assert.equal(await word(1).innerText(), 'nurse');
  await axe(p, 'A new minigame with sample words', out);
  // Turning on the link asks first, and leads back to the words.
  const share = async () => { await p.locator('.dp-share').click(); await p.getByRole('menuitem', { name: 'Share a link to play…', exact: true }).click(); await p.getByRole('button', { name: 'Turn on the link', exact: true }).last().click(); await p.getByText('This game still has the sample words.', { exact: false }).waitFor(); };
  await share(); await p.getByRole('button', { name: 'Change the words', exact: true }).click(); await word(1).waitFor(); assert.equal(await p.getByLabel('Link to play', { exact: true }).count(), 0);
  // Typing takes a sample's place, and its clue goes with it: it belonged to the other word.
  await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Word 1' && String(getSelection()) === 'nurse'); await p.keyboard.type('baker', { delay: 40 }); await p.waitForFunction(() => document.querySelector('[aria-label="Word 1"]')?.innerText === 'baker');
  assert.equal((await clue(1).innerText()).trim(), ''); await note.getByText('7 items are still samples.').waitFor();
  await p.keyboard.press('Enter'); await p.keyboard.type('This person makes bread.'); await p.waitForTimeout(900);
  assert.deepEqual((await mini(p)).mini.items[0].c, 'This person makes bread.');
  // The rest can be cleared, and Undo has them back. What the teacher wrote stays.
  await note.getByRole('button', { name: 'Clear the samples' }).click(); await p.waitForFunction(() => document.querySelectorAll('.mini-words ol > li').length === 1); assert.equal(await word(1).innerText(), 'baker'); await p.waitForFunction(() => document.querySelector('.dp-title')?.value === 'Untitled minigame');
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await word(8).waitFor(); await note.waitFor();
  // Wanted as they are: said once, and never asked again.
  await note.getByRole('button', { name: 'Keep them' }).click(); await note.waitFor({ state: 'detached' }); await p.waitForTimeout(900); assert.equal((await mini(p)).mini.sample, undefined);
  await p.reload(); await word(8).waitFor(); assert.equal(await note.count(), 0);
  // A list pasted into the samples takes the place of all of them.
  await p.goto(base + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name: /^Pop-ups/ }).click(); await p.waitForURL('**/doc/*'); await word(3).waitFor();
  await word(3).evaluate((e) => { const d = new DataTransfer(); d.setData('text/plain', 'lamp\tIt gives light.\ndesk\tYou work at this.\nrug\tIt lies on the floor.'); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await p.waitForFunction(() => document.querySelectorAll('.mini-words ol > li').length === 3); await note.waitFor({ state: 'detached' }); await p.waitForTimeout(900); assert.deepEqual((await mini(p)).mini.items.map((i) => i.w), ['lamp', 'desk', 'rug']);
  return s;
}
