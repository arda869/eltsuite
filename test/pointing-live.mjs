// Seeing what the others point at and click, while a task is taught live: a teacher and two learners.
// It is a journey of test/smoke.mjs. On its own, with the test dev server running:
//   BASE_URL=http://localhost:5197 node test/pointing-live.mjs
//   POINT_SHOTS=dir saves 2x pictures of the teacher's and a learner's screens side by side.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';

const mark = '.pt-mark';
const until = async (p, what, f, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f()) return; await p.waitForTimeout(60); } assert.fail(what); };

export async function pointingLive({ ctx, p: T, demo: d }, BASE, { axe = async () => {}, shots, big = false } = {}) {
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.evaluate(async (d) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`, R = `${C}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R) || k.startsWith(`${C}/groupSets/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
    const L = Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), first: v.displayName.split(' ')[0] }));
    const [mia, leo] = ['Mia', 'Leo'].map((n) => L.find((l) => l.first === n).id), rest = L.map((l) => l.id).filter((id) => id !== mia && id !== leo);
    fs[`${C}/groupSets/together`] = { name: 'Together', createdAt: 1, groups: [{ id: 'p1', name: 'Group 1', members: [mia, leo] }, { id: 'p2', name: 'Group 2', members: rest }] };
    fs[`${C}/groupSets/apart`] = { name: 'Apart', createdAt: 2, groups: [{ id: 'q1', name: 'Group 1', members: [mia, ...rest] }, { id: 'q2', name: 'Group 2', members: [leo] }] };
    localStorage.mockfs = JSON.stringify(fs);
    const tx = (text) => ({ type: 'text', text }), para = (...content) => ({ type: 'paragraph', content });
    const ask = (id, words, options, correct) => para(tx(words + ' '), { type: 'choice', attrs: { id, display: 'radio', options, correct } });
    const questions = (v = '') => [para(tx('Mira walked to the harbour before breakfast and watched the small boats leave.')), ask('o1' + v, 'Where did Mira go?', ['To the market', 'To the harbour', 'To the station'], 1), ask('o2' + v, 'When did she go?', ['Before breakfast', 'After lunch', 'At night'], 0), para(tx('Mira '), { type: 'gap', attrs: { id: 'g1' + v, answers: ['watched'] } }, tx(' the boats.'))];
    const card = (title, words) => ({ type: 'pickCard', attrs: { title }, content: [para(tx(words))] });
    const put = async (n, id, title, content, flags) => { await addTask(d.classId, d.itemId, n, 'task', { title, instructions: 'Talk about it together.', content: { type: 'doc', content } }, { id }); await setTaskFlags(d.classId, d.itemId, id, flags); };
    await put(0, 'ask', 'The harbour', questions(), { interaction: 'class' });
    await put(1, 'game', 'Board game', [communicativeFixture('board')], { interaction: 'groups', grouping: 'together' });
    await put(2, 'pick', 'Card pack', [para(tx('Talk for one minute.')), { type: 'randomPick', attrs: { id: 'pk1', mode: 'cards', repeat: false, play: 'class', whoDraws: 'anyone' }, content: [card('A place', 'Describe a favourite place.'), card('A meal', 'Describe a favourite meal.'), card('A friend', 'Describe a good friend.')] }], { interaction: 'class' });
    await put(3, 'far', 'Two groups', questions('f'), { interaction: 'groups', grouping: 'apart' });
    await put(4, 'ab', 'Partners', questions('a'), { interaction: 'groups', grouping: 'together', variant: 'A', variants: ['ab-b'], dist: { mode: 'role', groupSetId: 'together', roleMap: ['ab', 'ab-b'] } });
    await put(4.5, 'ab-b', 'Partners', questions('b'), { interaction: 'groups', grouping: 'together', family: 'ab', variant: 'B' });
    await put(5, 'test', 'Short test', questions('t'), { interaction: 'own', exam: { minutes: 10 } });
  }, d);
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=ask`);
  await T.locator('.mode-btn').click();
  await T.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await T.locator('.live-panel').waitFor();
  // big: the teacher teaches in full screen, where the task is larger. The list of copies and End the lesson are outside it.
  const goBig = async () => { if (big) { await T.locator('body').press('f'); await T.locator('main.task-frame[data-big]').waitFor(); await T.waitForTimeout(400); } };
  const outside = async (run) => { if (big) { await T.locator('body').press('Escape'); await T.locator('main.task-frame:not([data-big])').waitFor(); } await run(); if (big) await T.waitForTimeout(400); await goBig(); };
  if (big) { await T.setViewportSize({ width: 1920, height: 1080 }); await goBig(); }
  const learner = async (name, width) => {
    const p = await ctx.newPage();
    await p.setViewportSize({ width, height: 820 });
    await p.goto(`${BASE}/dev.html?as=${name}`);
    await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await p.goto(`${BASE}/learn/${d.itemId}?task=ask`);
    await p.locator('.task-frame .task-title').first().waitFor();
    return p;
  };
  const M = await learner('Mia', 1180), L = await learner('Leo', 900);
  const uid = (p) => p.evaluate(() => sessionStorage.getItem('mockuid')), [mia, leo] = [await uid(M), await uid(L)], teacher = await uid(T).then((u) => u ?? 'teacher1');
  const open = async (title) => {
    // Until Start, a test shows a learner only its cover, with its name.
    // One after another: the stand-in database keeps only the last of two changes made at the same moment.
    for (const p of [T, M, L]) { await p.locator('.task-list :is(.task-pick, button)', { hasText: title }).first().dispatchEvent('click'); await p.locator('.task-frame .task-title', { hasText: title }).or(p.locator('.task-frame').getByRole('heading', { name: title })).first().waitFor(); await p.waitForTimeout(500); }
  };
  const aside = (p) => p.mouse.move(4, 4);
  /** Whose mark lies on this thing here, whatever the size of the screen: on all of it, or round what it shows. */
  const on = (p, thing) => thing.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [...document.querySelectorAll('.pt-mark')].filter((m) => { const b = m.getBoundingClientRect(); return getComputedStyle(m).visibility === 'visible' && b.width * b.height > r.width * r.height * 0.3 && b.left > r.left - 2 && b.top > r.top - 2 && b.right < r.right + 2 && b.bottom < r.bottom + 2; })
      .flatMap((m) => [...m.querySelectorAll('.pt-one')].filter((o) => !o.classList.contains('is-fading')).map((o) => o.dataset.who));
  });
  /** How far this person's outline lies outside something, on each side: its outer line and its inner one. */
  const round = (p, who, thing) => thing.evaluate((el, who) => {
    const ring = document.querySelector(`.pt-one[data-who="${who}"] .pt-ring`), b = ring.getBoundingClientRect(), range = document.createRange();
    range.selectNodeContents(el);
    const own = parseFloat(getComputedStyle(el).borderTopWidth) > 0, all = own ? [el.getBoundingClientRect()] : [...range.getClientRects()].filter((r) => r.width > 2), wide = parseFloat(getComputedStyle(ring).borderTopWidth);
    const out = [Math.min(...all.map((r) => r.left)) - b.left, Math.min(...all.map((r) => r.top)) - b.top, b.right - Math.max(...all.map((r) => r.right)), b.bottom - Math.max(...all.map((r) => r.bottom))];
    return { most: Math.max(...out), room: Math.min(out[0], out[2]) - wide, over: Math.min(out[1], out[3]) - wide, corner: parseFloat(getComputedStyle(ring).borderTopLeftRadius) - parseFloat(getComputedStyle(el).borderTopLeftRadius) };
  }, who);
  const sees = (p, thing, who, what) => until(p, what, async () => (await on(p, thing)).includes(who));
  const none = async (p, what) => assert.equal(await p.locator(mark).count(), 0, what);
  /** What each person has said they point at, anywhere: nothing may even be sent where it may not be seen. */
  const said = (id) => T.evaluate((id) => { const out = []; const walk = (n) => { if (!n || typeof n !== 'object') return; for (const [k, v] of Object.entries(n)) { if (k === id && v?.h) out.push(v.h.k); walk(v); } }; walk(JSON.parse(localStorage.mockrtdb ?? '{}').copies); return out; }, id);
  const pair = async (name, a, b) => {
    if (!shots) return;
    const [x, y] = [await a.screenshot(), await b.screenshot()], page = await ctx.newPage();
    const [w1, w2] = [a.viewportSize(), b.viewportSize()];
    await page.setViewportSize({ width: w1.width + w2.width + 48, height: Math.max(w1.height, w2.height) + 32 });
    await page.setContent(`<body style="margin:0;padding:16px;display:flex;gap:16px;background:#8b8781;align-items:flex-start">${[[x, w1], [y, w2]].map(([s, v]) => `<img src="data:image/png;base64,${s.toString('base64')}" style="width:${v.width}px;border-radius:8px">`).join('')}</body>`);
    await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png` }); await page.close();
  };

  // An ordinary question, whole class. The teacher and Mia point at the same answer; Leo sees both on it, on his smaller screen.
  const option = (p, words) => p.locator('.task-frame .frame-body').getByText(words, { exact: true }).locator('xpath=ancestor-or-self::*[self::label or self::button][1]');
  await option(T, 'To the harbour').waitFor(); await option(M, 'To the harbour').waitFor(); await option(L, 'To the harbour').waitFor();
  await T.waitForTimeout(600);
  const tall = await L.locator('.frame-body').evaluate((e) => [e.scrollHeight, e.scrollWidth]);
  await option(M, 'To the harbour').hover();
  await sees(L, option(L, 'To the harbour'), mia, 'Leo does not see what Mia points at');
  await sees(T, option(T, 'To the harbour'), mia, 'the teacher does not see what Mia points at');
  await none(M, 'Mia sees her own pointing');
  await option(T, 'To the harbour').hover(); await option(M, 'To the harbour').hover({ position: { x: 6, y: 6 } });
  await until(L, 'Leo does not see the teacher and Mia on one answer', async () => (await on(L, option(L, 'To the harbour'))).length === 2);
  const look = await L.evaluate(({ mia, teacher }) => {
    const ring = (id) => getComputedStyle(document.querySelector(`.pt-one[data-who="${id}"] .pt-ring`)), m = document.querySelector('.pt-mark'), tags = [...m.querySelectorAll('.pt-tags b')].map((b) => ({ name: b.textContent, size: parseFloat(getComputedStyle(b).fontSize), r: b.getBoundingClientRect().toJSON() }));
    const layer = document.querySelector('.pt-layer'), b = m.getBoundingClientRect();
    return { t: parseFloat(ring(teacher).borderTopWidth), m: parseFloat(ring(mia).borderTopWidth), glow: ring(teacher).boxShadow, quiet: ring(mia).boxShadow, colours: [ring(teacher).borderTopColor, ring(mia).borderTopColor], arrow: !!document.querySelector(`.pt-one[data-who="${teacher}"] .pt-arrow`), tags, box: b.toJSON(), hidden: layer.getAttribute('aria-hidden'), clicks: getComputedStyle(layer).pointerEvents };
  }, { mia, teacher });
  assert.ok(look.t >= look.m * 2 && look.glow !== 'none' && look.quiet === 'none' && look.arrow, 'the teacher’s mark is not the stronger one: ' + JSON.stringify(look));
  assert.notEqual(look.colours[0], look.colours[1], 'the teacher’s colour is Mia’s');
  assert.ok(look.tags[0].size > look.tags[1].size && look.tags[1].name === 'Mia', 'the teacher’s name is not the larger, or Mia’s is missing');
  assert.ok(look.tags[0].r.right <= look.tags[1].r.left, 'the two names lie on each other');
  for (const { r } of look.tags) { assert.ok(r.bottom <= look.box.top || r.top >= look.box.bottom || r.left >= look.box.right || r.right <= look.box.left, 'a name covers the words of the answer'); assert.ok(r.left >= 0 && r.right <= 900 && r.top >= 0, 'a name is off the screen'); }
  assert.deepEqual([look.hidden, look.clicks], ['true', 'none'], 'the marks can be read out or clicked');
  assert.deepEqual(await L.locator('.frame-body').evaluate((e) => [e.scrollHeight, e.scrollWidth]), tall, 'the marks move the page');
  await axe(L, 'A learner sees what others point at');
  // An answer has no line of its own, so the outline leaves it room; the second person's goes round the first.
  const [near, far] = [await round(L, teacher, option(L, 'To the harbour')), await round(L, mia, option(L, 'To the harbour'))];
  assert.ok(near.room >= 7 && near.over >= 3 && near.most <= 16, 'the outline sits too close to the answer, or too far: ' + JSON.stringify(near));
  assert.ok(far.room >= near.room + 4, 'the two outlines lie on each other: ' + JSON.stringify([near, far]));
  await option(T, 'To the harbour').hover({ position: { x: 9, y: 9 } }); await option(M, 'Before breakfast').hover(); await sees(L, option(L, 'Before breakfast'), mia, 'Mia’s mark does not move on'); await pair('ordinary-task', T, L);
  // They stop: a moment later the marks are gone, with nothing more said.
  const words = await said(mia);
  await until(L, 'the marks do not fade', async () => !(await L.locator(mark).count()), 6000);
  assert.deepEqual(await said(mia), words, 'a still pointer goes on writing');
  // A click shows as a pulse on the thing.
  await option(M, 'Before breakfast').click();
  await L.locator(`.pt-one[data-who="${mia}"] .pt-pulse`).waitFor({ state: 'attached' });
  // Running text: the same word on both screens. Leaving the task takes the mark off at once.
  const word = (p, w) => p.evaluate((w) => { const walk = document.createTreeWalker(document.querySelector('.frame-body'), NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { const i = n.data.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); return r.getBoundingClientRect().toJSON(); } } }, w);
  const wordAt = async (p, w) => { const r = await word(p, w); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); };
  await wordAt(T, 'breakfast');
  await until(L, 'Leo does not see the word the teacher points at', async () => { const r = await word(L, 'breakfast'); return L.locator('.pt-mark.is-teacher').evaluateAll((all, r) => all.some((m) => Math.abs(m.getBoundingClientRect().x - r.x) < 2 && Math.abs(m.getBoundingClientRect().y - r.y) < 2), r); });
  // Selected words: the same ones are shaded on the others' screens for as long as they are selected, never on one's own.
  const pick = async (p, from, to) => { const [a, b] = [await word(p, from), await word(p, to)]; await p.mouse.move(a.x + 1, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(b.right - 1, b.y + b.height / 2, { steps: 8 }); await p.mouse.up(); };
  const shaded = (p, who) => p.evaluate((who) => [...document.querySelectorAll(`.pt-text[data-text="${who}"] .pt-shades i`)].map((i) => i.getBoundingClientRect().toJSON()), who);
  const lies = async (p, who, from, to) => { const [a, b, s] = [await word(p, from), await word(p, to), await shaded(p, who)]; return s.length > 0 && Math.abs(s[0].left - a.left) < 3 && Math.abs(s.at(-1).right - b.right) < 3; };
  await pick(T, 'walked', 'breakfast'); await pick(M, 'watched', 'boats');
  await until(L, 'Leo does not see the words the teacher selects', () => lies(L, teacher, 'walked', 'breakfast'));
  await until(L, 'Leo does not see the words Mia selects', () => lies(L, mia, 'watched', 'boats'));
  await until(T, 'the teacher does not see the words Mia selects', () => lies(T, mia, 'watched', 'boats'));
  assert.equal((await shaded(M, mia)).length, 0, 'Mia sees her own selection twice');
  await L.waitForTimeout(3200); assert.ok(await lies(L, mia, 'watched', 'boats'), 'the shading fades while the words are still selected');
  assert.ok(!(await said(mia)).join().includes('watched'), 'the words themselves are sent');
  await pair('selected-words', T, L);
  for (const p of [T, M]) { const r = await word(p, 'Where'); await p.mouse.click(r.x + 2, r.y - 4); await p.evaluate(() => getSelection().removeAllRanges()); }
  await until(L, 'the shading stays when nothing is selected', async () => !(await L.locator('.pt-text').count()), 4000);
  await wordAt(T, 'breakfast'); await L.locator('.pt-mark.is-teacher').waitFor();
  await aside(T);
  await until(L, 'the mark stays when the teacher leaves the task', async () => !(await L.locator('.pt-mark.is-teacher').count()), 1200);
  // Less motion: the outline alone, nothing grows.
  await L.emulateMedia({ reducedMotion: 'reduce' });
  await option(T, 'To the market').click();
  await sees(L, option(L, 'To the market'), teacher, 'with less motion there is no outline');
  assert.equal(await L.locator('.pt-pulse').first().evaluate((e) => getComputedStyle(e).display), 'none', 'with less motion the click still moves');
  await L.emulateMedia({ reducedMotion: 'no-preference' });
  // How much one learner writes, pointing all the time: at most eight a second.
  await L.evaluate(() => { window.__wrote = 0; addEventListener('storage', (e) => { if (e.key === 'mockrtdb') window.__wrote++; }); });
  const from = Date.now(); let turn = 0;
  while (Date.now() - from < 4000) { const r = await option(M, ['To the market', 'To the harbour', 'To the station'][turn++ % 3]).boundingBox(); await M.mouse.move(r.x + 12, r.y + r.height / 2, { steps: 4 }); }
  const wrote = await L.evaluate(() => window.__wrote) / ((Date.now() - from) / 1000);
  assert.ok(wrote > 1 && wrote <= 8.5, `one learner pointing without a rest writes ${wrote.toFixed(1)} times a second`);
  await aside(M);

  // A board game in a group: the square, on the partner's screen, and on the teacher's once in their copy.
  await open('Board game');
  const square = (p, n) => p.locator(`.task-frame .bg-board [data-sq="${n}"]`);
  await square(M, 5).waitFor({ timeout: 30000 }); await square(L, 5).waitFor({ timeout: 30000 });
  await T.locator('.gb-is-opening').waitFor({ state: 'detached' }).catch(() => {}); await L.locator('.gb-is-opening').waitFor({ state: 'detached' }); await M.locator('.gb-is-opening').waitFor({ state: 'detached' });
  await square(M, 5).hover();
  await sees(L, square(L, 5), mia, 'Leo does not see the square Mia points at');
  await none(T, 'the teacher sees a group’s pointing without being in its copy');
  await outside(() => T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').click()); await square(T, 5).waitFor();
  await T.waitForTimeout(500); await square(T, 7).hover();
  await sees(L, square(L, 7), teacher, 'Leo does not see the square the teacher points at'); await sees(M, square(M, 7), teacher, 'Mia does not see the square the teacher points at');
  await square(M, 3).hover(); await sees(T, square(T, 3), mia, 'the teacher does not see the square Mia points at');
  await square(T, 7).hover({ position: { x: 14, y: 14 } }); await square(M, 3).hover({ position: { x: 14, y: 14 } }); await L.waitForTimeout(250); await pair('board-game', T, L);
  // The outline has the corners of what it goes round: soft on a soft square.
  const soft = await L.locator(`.pt-one[data-who="${mia}"] .pt-ring`).evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
  assert.ok(!/^0(px|%)?$/.test(soft), 'the outline of a soft square has square corners: ' + soft);

  // Random pick: the pile lights up, and the draw is seen as a click.
  await aside(M); await aside(T); await open('Card pack');
  const pile = (p) => p.locator('.task-frame .pk-deck').first();
  await pile(M).waitFor(); await pile(L).waitFor(); await pile(M).hover();
  await sees(L, pile(L), mia, 'Leo does not see Mia over the pile'); await sees(T, pile(T), mia, 'the teacher does not see Mia over the pile');
  await pile(T).hover(); await pile(M).hover({ position: { x: 20, y: 30 } }); await L.waitForTimeout(200); await pair('random-pick', T, L);
  await pile(M).click();
  await L.locator(`.pt-one[data-who="${mia}"] .pt-pulse`).waitFor({ state: 'attached' }); await L.locator('.pk-card').waitFor();
  await aside(M); await aside(T);

  // Two groups: neither sees the other, not even while the teacher is in one of them.
  await open('Two groups'); await option(M, 'To the harbour').hover(); await M.waitForTimeout(500);
  assert.deepEqual(await said(mia), [], 'Mia’s pointing is sent though nobody is in her group');
  await outside(() => T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').click()); await T.waitForTimeout(600);
  await option(M, 'To the market').hover(); await sees(T, option(T, 'To the market'), mia, 'the teacher in Mia’s group does not see her pointing');
  await option(T, 'At night').hover(); await sees(M, option(M, 'At night'), teacher, 'Mia does not see the teacher in her group'); await L.waitForTimeout(500);
  await none(L, 'Leo sees the other group’s pointing');
  await aside(M); await aside(T);

  // Versions A and B in one group: nothing is even sent, though the same words are on both screens.
  await open('Partners');
  for (const p of [M, L]) await option(p, 'To the harbour').waitFor();
  assert.notEqual(await M.locator('[data-qid]').first().getAttribute('data-qid'), await L.locator('[data-qid]').first().getAttribute('data-qid'), 'the partners have the same version');
  await option(M, 'To the harbour').hover(); await wordAt(L, 'harbour'); await M.waitForTimeout(600);
  assert.deepEqual([await said(mia), await said(leo)], [[], []], 'pointing in one version is sent to the other');
  await none(L, 'Leo sees pointing from another version'); await none(M, 'Mia sees pointing from another version');
  // The teacher in the group is on one version: only the learner with that version sees the teacher's pointing.
  await outside(() => T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').click()); await T.waitForTimeout(700);
  await option(T, 'After lunch').hover(); await T.waitForTimeout(500);
  assert.deepEqual([(await M.locator(mark).count()), (await L.locator(mark).count())].sort(), [0, 1], 'the teacher’s pointing in one version shows in the other');
  await aside(M); await aside(L); await aside(T);

  // A test: nobody's pointing is sent, the teacher's in a learner's copy included.
  await open('Short test');
  await outside(() => T.locator('.copy-row', { hasText: 'Mia' }).locator('button').click()); await T.waitForTimeout(600);
  await wordAt(T, 'To the harbour'); await wordAt(M, 'Start the exam').catch(() => {}); await T.waitForTimeout(500);
  assert.deepEqual([await said(teacher), await said(mia)], [[], []], 'pointing is sent in a test');

  // The lesson ends: nothing more is said.
  await open('The harbour');
  if (big) await T.locator('body').press('Escape');
  await T.getByRole('button', { name: 'End the lesson' }).first().click();
  await T.getByRole('dialog').getByRole('button', { name: /^End/ }).first().click();
  await M.waitForFunction(() => !document.querySelector('.cp-faces'));
  if (await option(M, 'To the harbour').isVisible()) await option(M, 'To the harbour').hover();
  await M.waitForTimeout(500);
  assert.deepEqual(await said(mia), [], 'pointing is sent after the lesson');
  await M.close(); await L.close();
  return { wrote };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const BASE = process.env.BASE_URL ?? 'http://localhost:5197', shots = process.env.POINT_SHOTS;
  const browser = await chromium.launch({ headless: true }), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }), p = await ctx.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); ctx.on('page', (x) => x.on('pageerror', (e) => errors.push(e.message)));
  try {
    await p.goto(BASE + '/dev.html?seed&as=teacher'); await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 }); await p.waitForLoadState('networkidle');
    const r = await pointingLive({ ctx, p, demo: await p.evaluate(() => JSON.parse(localStorage.mockdemo)) }, BASE, { shots });
    assert.deepEqual(errors, [], 'page errors');
    console.log(`PASS pointing live; pointing without a rest writes ${r.wrote.toFixed(1)} times a second`);
  } catch (e) { if (shots) for (const [i, x] of ctx.pages().entries()) await x.screenshot({ path: `${shots}/work/live-fail-${i}.png` }).catch(() => {}); throw e; } finally { await browser.close(); }
}
