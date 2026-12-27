// Full screen while teaching: the whole task card half as large again, with everything drawn over it in its place.
// Journeys of test/smoke.mjs. BIG_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { lesson as games, learner as player } from './minigame-play.mjs';
import { pointingLive } from './pointing-live.mjs';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.BIG_SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.BIG_SHOTS}/full-${name}.png` }); } };
const say = (text) => ({ type: 'text', text }), para = (...content) => ({ type: 'paragraph', content }), gap = (id, word) => ({ type: 'gap', attrs: { id, answers: [word] } });
const choice = (id, options, correct) => ({ type: 'choice', attrs: { id, display: 'radio', options, correct } });
const cell = (type, ...content) => ({ type, content: [para(...content)] }), row = (type, ...cells) => ({ type: 'tableRow', content: cells.map((c) => cell(type, ...[c].flat())) });
const TASKS = [
  ['walk', 'The Sunday walk', 'Read the text. Then answer the questions.', [
    para(say('When Leila moved to the coast three years ago, she didn’t know anybody. She worked from home, the winter was long, and some weeks the only person she spoke to was the woman in the bakery.')),
    para(say('Then she saw a small card in the library window. It said: “Sunday walk. Everybody welcome. Bring a flask.” She nearly didn’t go. It was raining, and she wasn’t sure that her shoes were good enough.')),
    para(say('Why did Leila nearly stay at home? '), choice('w1', ['She was tired.', 'The weather was bad.', 'She had to work.'], 1)),
    para(say('The walk '), gap('w2', 'is'), say(' for everybody. Leila '), gap('w3', 'saw'), say(' the card in a library.'))]],
  ['rule', 'The present perfect', 'Look at the table. Complete it.', [
    { type: 'table', content: [row('tableHeader', say('Subject'), say('Have or has'), say('Past participle')), row('tableCell', say('I, you, we, they'), say('have'), say('lived')), row('tableCell', say('he, she, it'), gap('r1', 'has'), say('lived'))] },
    { type: 'bulletList', content: ['I have lived here for ten years.', 'She has worked from home since May.'].map((t) => ({ type: 'listItem', content: [para(say(t))] })) }]],
];
const at = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
const pt = (loc) => loc.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects()[0].height; });
// The title is one line, so its width says it best: a line's height is whole pixels.
const wide = (loc) => loc.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; });
const full = (T) => T.evaluate(() => !!document.fullscreenElement);

async function larger({ ctx, p: T, demo: d }, BASE, axe) {
  await T.setViewportSize({ width: 1920, height: 1080 });
  await T.evaluate(async ({ d, TASKS }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), fs = JSON.parse(localStorage.mockfs), R = `classes/${d.classId}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R)) delete fs[k];
    localStorage.mockfs = JSON.stringify(fs);
    for (const [n, [id, title, instructions, content]] of TASKS.entries()) { await addTask(d.classId, d.itemId, n, 'task', { title, instructions, content: { type: 'doc', content } }, { id }); await setTaskFlags(d.classId, d.itemId, id, { interaction: 'class' }); }
  }, { d, TASKS });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=walk&teach=1`); await T.locator('.live-panel').waitFor({ timeout: 60000 });
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1'); await M.goto(`${BASE}/learn/${d.itemId}?task=walk`);
  const gaps = (p) => p.locator('.task-frame .gap-input'), body = T.locator('.task-frame .frame-body'), text = body.getByText('When Leila moved'), title = T.locator('.task-frame .task-title').first(), foot = T.locator('.task-frame .frame-foot'), card = T.locator('main.task-frame');
  await gaps(M).first().waitFor({ timeout: 60000 }); await text.waitFor(); await T.waitForTimeout(500);
  const before = { text: await pt(text), title: await wide(title), foot: (await at(foot)).h, learner: (await at(gaps(M).first())).h };

  // F, and everything in the card is half as large again; what stands round it is as it was.
  await T.locator('body').press('f'); await T.locator('main.task-frame[data-big]').waitFor(); await T.waitForTimeout(700); assert.equal(await full(T), true);
  const near = (a, b, what) => assert.ok(Math.abs(a / b - 1.5) < 0.06, `${what} is ${(a / b).toFixed(2)} times as large`);
  near(await pt(text), before.text, 'the text'); near(await wide(title), before.title, 'the title');
  const f = await at(foot), c = await at(card); assert.ok(f.h / before.foot < 1.25, 'the foot grew too: ' + f.h); assert.ok(Math.abs(f.b - c.b) <= 2 && Math.abs(f.w - c.w) <= 4, 'the foot lies along the bottom of the card: ' + JSON.stringify([f, c]));
  assert.ok(await body.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'the task scrolls sideways'); assert.ok(c.r <= 1920 && c.b <= 1080);
  assert.equal(Math.round((await at(gaps(M).first())).h), Math.round(before.learner), 'a learner’s own page changed');
  await pic(T, 'reading'); await axe(T, 'Full screen while teaching');

  // Mia types: her name and cursor stand in her gap, at 1.5 and at 1.75.
  await gaps(M).first().click(); await M.keyboard.type('is');
  await until(T, 'the word is not on the board', async () => (await gaps(T).first().inputValue()) === 'is');
  const lines = async (what) => until(T, `${what}: Mia’s cursor is not in her gap`, async () => { const g = await at(gaps(T).first()), k = await at(T.locator('.cp-cur').first()); return (k.x > g.x && k.x < g.r && Math.abs(k.y - g.y) < 4 && Math.abs(k.b - g.b) < 4) || { g, k }; });
  await lines('1.5');
  const name = await at(T.locator('.cp-cur b').first()), g = await at(gaps(T).first()); assert.ok(name.b <= g.y + 6 && Math.abs(name.x - g.x) < g.w, 'her name is not by the gap: ' + JSON.stringify([name, g])); await pic(T, 'name');
  await card.evaluate((e) => e.style.setProperty('--ts', '1.75')); await T.waitForTimeout(400); await lines('1.75'); await pic(T, 'name-175'); await card.evaluate((e) => e.style.setProperty('--ts', '1.5'));

  // What opens in the card opens at its button, on the screen. Showing the answers works as before.
  await foot.getByRole('button', { name: 'Show the answers' }).first().click(); await until(T, 'the answers are not shown', async () => /saw/.test(await body.innerText()) || /saw/.test((await gaps(T).evaluateAll((l) => l.map((x) => x.value))).join()));
  const way = T.locator('.cp-way .tp-pick'); await way.click(); const list = T.locator('.cp-way [role=listbox]'); await list.waitFor(); const [w, l] = [await at(way), await at(list)];
  assert.ok(l.x >= 0 && l.r <= 1920 && l.b <= 1080 && Math.abs(l.y - w.b) < 24 && l.r > w.x && l.x < w.r, 'the list is not at its button: ' + JSON.stringify([w, l])); await way.click(); await list.waitFor({ state: 'hidden' });

  // The next task keeps the size. Escape and F lead out, and the page is as it was.
  await foot.getByRole('button', { name: 'Next task' }).click(); await body.getByText('Past participle').waitFor(); assert.equal(await T.locator('main.task-frame[data-big]').count(), 1);
  assert.ok(await body.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'the table scrolls the page sideways'); await pic(T, 'table');
  await foot.getByRole('button', { name: 'Previous task' }).click(); await text.waitFor();
  await T.locator('body').press('Escape'); await T.locator('main.task-frame:not([data-big])').waitFor(); await T.waitForTimeout(500); assert.ok(Math.abs((await pt(text)) - before.text) < 0.5, 'out of full screen the size stays');
  await T.locator('body').press('f'); await T.locator('main.task-frame[data-big]').waitFor(); await T.locator('body').press('f'); await T.locator('main.task-frame:not([data-big])').waitFor();
  await M.close();
}

/** A minigame on the board with everyone: whole on the screen, and its buttons are where they are drawn. */
async function gameOnBoard({ ctx, p: T, demo: d }, BASE) {
  await T.addInitScript(() => { window.__miniQuality = 0; window.__miniPlain = true; });
  await games(T, d, BASE, [{ id: 'big', title: 'Animals', game: 'bridge', way: 'class', words: [['cat', 'It says miaow.'], ['dog', 'It barks.']] }]);
  await T.setViewportSize({ width: 1920, height: 1080 });
  const M = await player(ctx, BASE, d, 'Mia', 'big', { width: 1180, height: 820 });
  await T.locator('body').press('f'); await T.locator('main.task-frame[data-big]').waitFor();
  const mini = T.locator('.task-frame .mini').first(); await mini.waitFor({ timeout: 60000 }); await T.locator('.mini-go').click(); const letter = (p, ch) => p.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first();
  await letter(T, 'c').waitFor({ timeout: 60000 }); await T.waitForTimeout(600); await pic(T, 'game');
  const all = await T.locator('.mini-choices button').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && !!top && (b === top || b.contains(top)); }));
  assert.ok(all.length > 2 && all.every(Boolean), 'a letter is off the screen or covered: ' + JSON.stringify(all));
  const before = await mini.innerText(); await letter(T, 'c').click(); await until(T, 'the letter does nothing', async () => (await mini.innerText()) !== before);
  await M.close();
}

/** Every communicative activity, with the whole class: all of it in the card, nothing cut or on top of something else. */
async function activities({ p: T, demo: d }, BASE) {
  await T.addInitScript(() => { window.__miniQuality = 0; }); await T.setViewportSize({ width: 1920, height: 1080 });
  const kinds = await T.evaluate(async (d) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts'), { OFFERED_KINDS } = await import('/src/communicative/model.ts');
    const fs = JSON.parse(localStorage.mockfs), R = `classes/${d.classId}/items/${d.itemId}/tasks/`; for (const k of Object.keys(fs)) if (k.startsWith(R)) delete fs[k]; localStorage.mockfs = JSON.stringify(fs);
    const all = OFFERED_KINDS.filter((k) => k !== 'speaking');
    for (const [n, kind] of all.entries()) { const node = communicativeFixture(kind); node.attrs.id = 'big-' + kind; delete node.attrs.settings?.mode; await addTask(d.classId, d.itemId, n, 'task', { title: `Big ${kind}`, instructions: 'Work together.', content: { type: 'doc', content: [node] } }, { id: 'big-' + kind }); await setTaskFlags(d.classId, d.itemId, 'big-' + kind, { interaction: 'class' }); }
    return all;
  }, d);
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=big-${kinds[0]}&teach=1`); await T.locator('.live-panel').waitFor({ timeout: 60000 }); await T.locator('body').press('f'); await T.locator('main.task-frame[data-big]').waitFor();
  const wrong = [];
  for (const [n, kind] of kinds.entries()) {
    if (n) await T.locator('.frame-foot').getByRole('button', { name: 'Next task' }).click();
    await T.locator('.task-frame .task-title', { hasText: `Big ${kind}` }).waitFor(); const start = T.getByRole('button', { name: 'Start the activity', exact: true }), there = T.locator(`.ca-kind-${kind}, .cal-pair`).first();
    await Promise.race([there.waitFor({ timeout: 30000 }), start.waitFor({ timeout: 30000 }).then(() => start.click())]).catch(() => {}); await there.waitFor({ timeout: 30000 }); await T.waitForFunction(() => !document.querySelector('.gb-is-opening'), null, { timeout: 15000 }).catch(() => {});
    const faults = () => T.evaluate(() => {
      const out = [], ca = document.querySelector('.frame-body .ca, .frame-body .cal-pair'), frame = ca.closest('.frame-body');
      for (const el of [...(() => { const up = []; for (let e = ca.parentElement; e; e = e.parentElement) up.push(e); return up; })(), ...ca.querySelectorAll('*')]) if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight - el.clientHeight > 1) out.push(`${String(el.className).split(' ')[0] || el.tagName} scrolls by ${el.scrollHeight - el.clientHeight}`);
      const f = frame.getBoundingClientRect(), b = ca.getBoundingClientRect(); if (b.bottom > f.bottom + 1 || b.right > f.right + 1) out.push('the activity is past its frame');
      // The card of what to do holds its words.
      for (const c of ca.querySelectorAll('.prc-card')) { const r = c.getBoundingClientRect(); for (const x of c.children) { const q = x.getBoundingClientRect(); if (x.textContent.trim() && (q.height < 8 || q.bottom > r.bottom + 2 || x.scrollHeight > x.clientHeight + 2)) out.push('the card is too small for what is in it'); } }
      return [...new Set(out)];
    });
    let found = await faults(); for (let i = 0; found.length && i < 12; i++) { await T.waitForTimeout(500); found = await faults(); }
    if (found.length) wrong.push(`${kind}: ${found.join('; ')}`); await pic(T, 'activity-' + kind);
  }
  assert.deepEqual(wrong, []);
}

export const fullScreenJourneys = {
  'Full screen while teaching: every communicative activity is whole in the card': activities,
  'Full screen while teaching: the whole task is half as large again, names stand in their gaps, and F and Escape work': larger,
  'Full screen while teaching: a minigame with everyone is whole on the screen and its buttons answer': gameOnBoard,
  'Full screen while teaching: what the others point at lies where they point, in tasks and games': (s, BASE) => pointingLive(s, BASE, { big: true, shots: process.env.BIG_SHOTS }),
};
