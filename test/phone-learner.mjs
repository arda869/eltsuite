// A learner's phone: what fingers do (src/lib/touch.ts), and small faults put right. Real touches, by CDP.
// Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const line = (id, before, after) => ({ type: 'paragraph', content: [{ type: 'text', text: before }, { type: 'gap', attrs: { id, answers: [] } }, { type: 'text', text: after }] });
const hole = (id, before, after) => ({ type: 'paragraph', content: [{ type: 'text', text: before }, { type: 'dropgap', attrs: { id, answer: '' } }, { type: 'text', text: after }] });
const picture = (alt, ar) => ({ type: 'paragraph', content: [{ type: 'picture', attrs: { src: '/test/fixtures/import-shapes.jpg', size: 'm', alt, ...(ar ? { ar, crop: '0 0 1 1' } : {}) }, content: [] }] });
const TASKS = [
  ['gaps', 'Three gaps', [line('g1', 'She ', ' to Rome.'), line('g2', 'They ', ' home.'), line('g3', 'We ', ' tea.')], { g1: { kind: 'gap', answers: ['went'] }, g2: { kind: 'gap', answers: ['walked'] }, g3: { kind: 'gap', answers: ['had'] } }],
  ['pictures', 'Three pictures', [text('Look at these.'), picture('A hill'), picture('A tall tree', 0.4), picture('A lake', 2)]],
  ['words', 'Words to put in', [{ type: 'wordbank', attrs: { words: ['harbour', 'cliff', 'flask'] } }, hole('d1', 'Boats stay in the ', ' at night.'), hole('d2', 'A ', ' keeps tea hot.')], { d1: { kind: 'drop', answer: 'harbour' }, d2: { kind: 'drop', answer: 'flask' } }],
  ['columns', 'Two columns', [{ type: 'pq', attrs: { id: 'c1', kind: 'categorise', data: { cats: ['Land', 'Sea'], items: ['cliff', 'wave', 'field'] } } }], { c1: { kind: 'categorise', map: [0, 1, 0] } }],
  ['match', 'Match them', [{ type: 'match', attrs: { id: 'm1', left: ['put off', 'give up'], right: ['stop trying', 'do it later'] } }], { m1: { kind: 'match', map: [1, 0] } }],
  ['last', 'A long one', [...Array.from({ length: 30 }, (_, i) => text(`Line ${i + 1} of the text.`)), line('g9', 'The end is ', '.')], { g9: { kind: 'gap', answers: ['near'] } }],
];

/** A lesson of these tasks (or an exam of them), and a phone with a learner in it. */
export async function learner(s, BASE, { width = 390, height = 844, style = 'adult', exam = false, live = null, reduce = false, scale = process.env.PHONE_SHOTS ? 3 : 1, seed } = {}) {
  const { p, demo: d } = s, it = exam ? 'phone-exam' : 'phone-lesson';
  await p.evaluate(({ d, it, tasks, style, exam, live }) => {
    const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${it}`;
    fs[at] = { type: exam ? 'exam' : 'lesson', title: 'By the sea', order: 700, hidden: false, locked: false, mode: 'online', taskCount: tasks.length, createdAt: Date.now(), ...(exam ? { exam: { minutes: 30 } } : {}) };
    tasks.forEach(([id, title, content, key], i) => { fs[`${at}/tasks/${id}`] = { kind: 'task', title, instructions: 'Read and answer.', order: i, hidden: false, locked: false, content: { type: 'doc', content } }; if (key) fs[`${at}/tasks/${id}/private/key`] = key; });
    fs[`classes/${d.classId}`].lessonStyle = style;
    delete fs[`classes/${d.classId}/live/state`];
    if (live) fs[`classes/${d.classId}/live/state`] = { teaching: true, itemId: it, taskId: 'gaps', teacherName: 'Arda', picked: null, ...live };
    localStorage.mockfs = JSON.stringify(fs);
  }, { d, it, tasks: TASKS, style, exam, live });
  if (seed) await p.evaluate(seed);
  const kept = await p.evaluate(() => ({ ...localStorage }));
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: reduce ? 'reduce' : 'no-preference', deviceScaleFactor: scale });
  await ctx.addInitScript((l) => { if (!localStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); localStorage.copied = '1'; } }, kept);
  const f = await ctx.newPage();
  f.on('pageerror', (e) => s.errors.push('Phone: ' + e.message)); f.setDefaultTimeout(Number(process.env.PHONE_WAIT) || 30000); // PHONE_WAIT: longer, on a busy computer
  await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  if (Number(process.env.PHONE_SLOW) > 1) await (await ctx.newCDPSession(f)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.PHONE_SLOW) }); // PHONE_SLOW: a slower phone
  const cdp = await ctx.newCDPSession(f), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  /** Fingers, each from one place to another; `mid` before they are lifted. */
  const touch = async (paths, { ms = 160, n = 8, hold = 0, mid } = {}) => {
    const at = (k) => paths.map(([a, b], id) => ({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, id }));
    await send('touchStart', at(0)); if (hold) await f.waitForTimeout(hold);
    for (let i = 1; i <= n; i++) { await send('touchMove', at(i / n)); await f.waitForTimeout(ms / n); }
    if (mid) await mid(); await send('touchEnd', []); await f.waitForTimeout(420);
  };
  const open = async (task) => { await f.goto(`${BASE}/learn/${it}?task=${task}`); await f.locator('.task-frame .task-title').waitFor(); await f.locator('.task-frame .task-body').waitFor(); await f.waitForTimeout(500); };
  const title = () => f.locator('.task-frame .task-title').innerText().then((t) => t.replace(/^\d+\s*/, ''));
  const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  return { f, ctx, touch, open, title, middle, it, tap: (x, y) => f.touchscreen.tap(x, y), on: (what, want) => until(f, what, async () => (await title()) === want || (await title())) };
}

const foot = (f) => f.evaluate(() => { const r = document.querySelector('.frame-foot').getBoundingClientRect(); return Math.abs(window.innerHeight - r.bottom) < 2 && document.documentElement.scrollWidth <= window.innerWidth; });
const box = (l) => l.boundingBox().then((b) => ({ ...b, right: b.x + b.width, bottom: b.y + b.height }));

async function pictures(s, BASE) {
  const x = await learner(s, BASE), { f } = x, viewer = f.locator('.picture-viewer'), name = () => f.locator('.picture-viewer-head strong').innerText();
  const zoom = () => f.locator('.picture-viewer-percent').innerText().then((t) => parseInt(t, 10));
  await x.open('pictures'); const first = f.locator('.task-frame .can-enlarge').first();
  await first.tap(); await viewer.waitFor(); await f.waitForTimeout(400);
  assert.equal(await zoom(), 100, 'a picture opens fitted'); await pic(f, 'picture-open');
  await x.touch([[[150, 450], [80, 450]], [[240, 450], [310, 450]]]); assert.ok(await zoom() > 180, 'two fingers zoom it'); await pic(f, 'picture-pinched');
  assert.equal(await f.evaluate(() => window.visualViewport.scale), 1, 'the page itself is not zoomed');
  const left = () => f.locator('.picture-viewer-stage').evaluate((e) => e.scrollLeft), before = await left();
  await x.touch([[[250, 450], [120, 400]]]); assert.ok(await left() > before, 'one finger moves it'); assert.equal(await name(), 'A hill');
  await x.touch([[[60, 450], [170, 450]], [[330, 450], [220, 450]]]); assert.equal(await zoom(), 100);
  await x.tap(200, 450); await f.waitForTimeout(80); await x.tap(200, 450); await until(f, 'Two taps zoom', async () => await zoom() > 150);
  await x.tap(200, 450); await f.waitForTimeout(80); await x.tap(200, 450); await until(f, 'Two more fit it again', async () => await zoom() === 100);
  await x.touch([[[300, 450], [60, 455]]], { mid: () => pic(f, 'picture-swiped') }); assert.equal(await name(), 'A tall tree', 'a swipe goes to the next picture');
  await x.touch([[[60, 450], [300, 455]]]); assert.equal(await name(), 'A hill');
  await x.touch([[[200, 450], [204, 490]]], { ms: 500 }); assert.equal(await viewer.count(), 1, 'let go early, it stays');
  await x.touch([[[200, 450], [204, 650]]], { mid: () => pic(f, 'picture-pulled') }); await viewer.waitFor({ state: 'detached' });
  await first.tap(); await viewer.waitFor(); await f.waitForTimeout(300); await f.goBack({ waitUntil: 'commit' }).catch(() => {}); await viewer.waitFor({ state: 'detached' });
  assert.match(f.url(), /\/learn\/phone-lesson/, 'Back closes the picture, not the lesson'); assert.equal(await x.title(), 'Three pictures');
  await x.ctx.close();
}

async function tasks(s, BASE) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style, reduce: style === 'young' }), { f } = x, left = [[[330, 560], [60, 565]]], right = [[[60, 560], [330, 565]]];
    await x.open('gaps'); assert.ok(await foot(f), `${style}: the row with Check is at the bottom of the screen`); await pic(f, `task-short-${style}`);
    await x.touch(right); assert.equal(await x.title(), 'Three gaps', 'there is nothing before the first');
    await x.touch(left, { mid: () => pic(f, `task-swiped-${style}`) }); await x.on('A swipe left is the next task', 'Three pictures');
    await x.touch(right); await x.on('A swipe right is the one before', 'Three gaps');
    await x.touch([[[330, 560], [300, 562]]], { ms: 500 }); assert.equal(await x.title(), 'Three gaps', 'let go early, it stays');
    await x.touch([[[386, 560], [100, 562]]]); assert.equal(await x.title(), 'Three gaps', 'the edge is the phone’s own');
    await x.open('last'); await x.touch([[[200, 640], [170, 300]]]); assert.ok(await f.evaluate(() => window.scrollY) > 100, 'up and down still scrolls'); assert.equal(await x.title(), 'A long one'); assert.ok(await foot(f));
    await x.ctx.close();
  }
  // Not while the teacher moves the class, and on its side nothing is printed over anything.
  const l = await learner(s, BASE, { live: { sync: true } }); await l.open('gaps'); await l.touch([[[330, 560], [60, 565]]]); assert.equal(await l.title(), 'Three gaps');
  await l.f.setViewportSize({ width: 844, height: 390 }); await until(l.f, 'Hand up is beside the count', async () => { const a = await box(l.f.locator('.live-float')), b = await box(l.f.locator('.foot-status')); return a.right <= b.x || [a.right, b.x]; }); await pic(l.f, 'live-side');
  await l.ctx.close();
  // Never in an exam, where handing in is quiet until the last part.
  const e = await learner(s, BASE, { exam: true }); await e.f.goto(`${BASE}/learn/${e.it}`); await e.f.getByRole('button', { name: 'Start the exam' }).tap(); await e.f.locator('.task-frame .task-title').waitFor(); await e.f.waitForTimeout(500);
  await e.touch([[[330, 560], [60, 565]]]); assert.equal(await e.title(), 'Three gaps', 'an exam has only its buttons');
  const hand = e.f.getByRole('button', { name: 'Hand in the exam' }), part = e.f.getByRole('button', { name: 'Next part' }); assert.equal(await hand.count(), 0, 'handing in is on the last part'); assert.ok(await part.evaluate((b) => b.classList.contains('primary'))); await pic(e.f, 'exam-part');
  for (let i = 0; i < 5; i++) { await part.tap(); await e.f.waitForTimeout(250); } assert.ok(await hand.evaluate((b) => b.classList.contains('primary')));
  await e.ctx.close();
}

async function words(s, BASE) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style }), { f } = x, slots = f.locator('.drop-slot');
    await x.open('words'); const w = f.locator('.bank-word').first(), said = await w.innerText();
    await x.touch([[await x.middle(w), await x.middle(slots.nth(1))]], { ms: 300, mid: () => pic(f, `word-carried-${style}`) });
    await until(f, 'The word is in the gap', async () => (await slots.nth(1).innerText()).trim() === said); assert.equal(await f.locator('[data-carried]').count(), 0); assert.equal(await x.title(), 'Words to put in');
    const second = f.locator('.bank-word').nth(1); await x.touch([[await x.middle(second), [200, 640]]]); assert.equal((await slots.first().innerText()).trim(), '', 'let go anywhere else, it goes back');
    await second.tap(); await slots.first().tap(); await until(f, 'Tapping still works', async () => (await slots.first().innerText()).trim() === await second.innerText());
    await x.open('columns'); const c = f.locator('.pq-pool button').first(), item = (await c.innerText()).trim();
    await x.touch([[await x.middle(c), await x.middle(f.locator('.pq-col').nth(1))]], { ms: 300, mid: () => pic(f, `column-carried-${style}`) });
    await until(f, 'It is in the column', async () => (await f.locator('.pq-col').nth(1).innerText()).includes(item));
    await x.open('match'); await f.locator('.match-left .match-item').first().tap();
    const under = await f.evaluate(() => document.querySelector('.match-right').getBoundingClientRect().top >= document.querySelector('.match-left').getBoundingClientRect().bottom - 2);
    assert.equal(await f.locator('.match-help').innerText(), under ? 'Now choose its match below.' : 'Now choose its match on the right.'); await pic(f, `match-${style}`);
    await x.ctx.close();
  }
  const x = await learner(s, BASE), { f } = x, gaps = f.locator('.gap-input'), at = () => f.evaluate(() => [[...document.querySelectorAll('.gap-input')].indexOf(document.activeElement), document.activeElement.enterKeyHint || '']);
  await x.open('gaps'); await gaps.first().tap(); assert.deepEqual(await at(), [0, 'next']);
  await f.keyboard.type('went'); await f.keyboard.press('Enter'); assert.deepEqual(await at(), [1, 'next']);
  await f.keyboard.press('Enter'); assert.deepEqual(await at(), [2, 'done']); await f.keyboard.press('Enter'); assert.equal((await at())[0], -1, 'the keyboard closes'); assert.equal(await gaps.first().inputValue(), 'went');
  await x.ctx.close();
}

/** A set of flashcards in the class, given to everyone. */
export const cards = (s) => s.p.evaluate(async (d) => {
  const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { addItem } = await import('/src/lib/classes.ts');
  const words = [['put off', 'postpone'], ['look after', 'take care of'], ['give up', 'stop trying'], ['take off', 'leave the ground'], ['run out of', 'have no more']];
  const deck = { setId: 'phone', title: 'Phrasal verbs', copiedAt: Date.now(), cfg: { fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' }, cards: words.map(([word, meaning], i) => ({ id: 'c' + i, order: i, f: { word, meaning } })) };
  const id = await addItem(d.classId, null, 'Phrasal verbs', 0, 'flashcards', null, { deck, deckUse: { ways: ['flashcards', 'learn', 'match'], who: 'individual', ask: 'back' }, hidden: false });
  await updateDoc(doc({}, 'classes', d.classId, 'items', id), { hidden: false }); return id;
}, s.demo);

async function flashcards(s, BASE, axe) {
  const item = await cards(s);
  const x = await learner(s, BASE), { f } = x, card = f.locator('.st-fc-card > .fc'), pos = () => f.locator('.fcp-n').innerText(), counts = () => f.locator('.st-sort-n').allInnerTexts();
  const saved = () => f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k.includes('/deckProgress/'))?.[1].cards?.c0);
  const go = [[[110, 300], [300, 305]]], back = [[[300, 300], [90, 305]]];
  await f.goto(`${BASE}/learn/${item}`); await f.locator('.st-mode', { hasText: 'Flashcards' }).tap(); await card.waitFor(); await f.waitForTimeout(500);
  assert.match(await f.locator('.st-rest').innerText(), /^Tap to turn\. Swipe right/); assert.equal(await f.locator('.pho-bar').count(), 0, 'cards have the whole screen'); await pic(f, 'flashcards'); await axe(f, 'Flashcards on a phone');
  await card.tap(); await f.locator('.st-fc-card > .fc.flipped').waitFor();
  await x.touch([[[200, 300], [235, 302]]], { ms: 500 }); assert.equal(await pos(), '1 of 5', 'let go early, it stays');
  await x.touch(go, { mid: async () => { assert.equal(await f.locator('.st-let.know').evaluate((e) => getComputedStyle(e).visibility), 'visible', 'it says what letting go means'); await pic(f, 'flashcard-know'); } }); await until(f, 'Swiped right', async () => await pos() === '2 of 5'); assert.deepEqual(await counts(), ['0', '1']); assert.equal((await saved()).right, 1);
  assert.match(await f.locator('.st-was').innerText(), /^put off: I know it/); await pic(f, 'flashcards-undo'); const undo = f.getByRole('button', { name: 'Undo', exact: true }); await undo.tap(); await until(f, 'The answer is taken back', async () => await pos() === '1 of 5'); assert.deepEqual(await counts(), ['0', '0']);
  await until(f, 'And in what is saved', async () => { const c = await saved(); return (c.right === 0 && !c.ev && !c.log) || c; });
  await x.touch(back, { mid: () => pic(f, 'flashcard-learning') }); await until(f, 'Swiped left', async () => await pos() === '2 of 5'); assert.deepEqual(await counts(), ['1', '0']);
  await f.setViewportSize({ width: 844, height: 390 }); await f.waitForTimeout(300); assert.ok((await box(f.locator('.st-table > .st-sort'))).bottom <= 390 && (await box(f.locator('.st-fc-card'))).y >= 0, 'the card and both answers fit'); await pic(f, 'flashcards-side');
  await f.setViewportSize({ width: 390, height: 844 }); await undo.tap(); await f.waitForTimeout(400);
  // The buttons do what a swipe does; the rest is in one sheet; Back goes up one step at a time.
  await f.getByRole('button', { name: /I know it/ }).tap(); await until(f, 'The button sorts it too', async () => await pos() === '2 of 5'); await undo.tap(); await until(f, 'And taken back', async () => await pos() === '1 of 5');
  await f.getByRole('button', { name: 'More for these cards' }).tap(); const sheet = f.getByRole('dialog', { name: 'Flashcards', exact: true }); await sheet.getByRole('switch', { name: /Sort the cards/ }).tap(); await axe(f, 'Flashcards on a phone: more');
  await f.goBack().catch(() => {}); await sheet.waitFor({ state: 'detached' }); assert.equal(await f.locator('.st-sort-b').count(), 0); await f.getByRole('button', { name: 'Next card' }).tap(); assert.equal(await pos(), '2 of 5');
  await f.goBack().catch(() => {}); await f.locator('.fcp').waitFor({ state: 'detached' }); await f.locator('.st-mode').first().waitFor();
  // Practise: the same card and the same swipe, once it is turned.
  await f.goto(`${BASE}/learn/${item}`); await f.getByRole('button', { name: 'Practise', exact: true }).tap(); const flip = f.locator('.fl-flip .fc'), front = () => flip.locator('.fc-face.front').innerText();
  await flip.waitFor(); await f.waitForTimeout(400); const word = await front();
  await x.touch(go); assert.equal(await front(), word, 'not before it is turned'); await flip.tap(); await f.getByRole('button', { name: 'Still learning', exact: true }).waitFor(); await f.waitForTimeout(400);
  await x.touch(go, { mid: () => pic(f, 'practise-swiped') }); await until(f, 'The next word', async () => await front() !== word);
  await f.getByRole('button', { name: 'Undo the last answer' }).tap(); await until(f, 'Back to the word', async () => await front() === word); await pic(f, 'practise');
  await x.ctx.close();
}

// The bar along the bottom, and where it goes away.
async function places(s, BASE, axe) {
  const x = await learner(s, BASE, { seed: () => { document.documentElement.dataset.theme = 'light'; } }), { f } = x, bar = f.locator('.pho-bar'), on = () => bar.locator('[aria-current]').innerText();
  const go = async (name, title) => { await bar.getByRole('link', { name: new RegExp('^' + name) }).tap(); await until(f, `${name} is open`, async () => (await on()).trim() === name || on()); if (title) assert.equal(await f.locator('.suite-title').innerText(), title); };
  await f.goto(BASE); await bar.waitFor(); await f.waitForTimeout(1200);
  // “Later” lies over the places. It is tapped at its far end: a tap on Lessons right after one on the very same spot is a double tap, which the app leaves out on purpose (lib/leaving.ts).
  for (const b of await f.getByRole('button', { name: /^(Later|Not now)$/ }).all()) await b.tap({ position: { x: (await b.boundingBox()).width - 20, y: 22 } });
  assert.deepEqual((await bar.locator('a').allInnerTexts()).map((t) => t.replace(/\d+/, '').trim()), ['Home', 'Lessons', 'Notebook', 'Messages']);
  for (const [name, title] of [['Lessons', 'Lessons'], ['Messages', 'Messages'], ['Home']]) { await go(name, title); await f.waitForTimeout(500); await pic(f, `places-${name.toLowerCase()}`); await axe(f, `${name} on a learner’s phone`); }
  for (const [width, height] of [[360, 640], [430, 932], [844, 390]]) {
    await f.setViewportSize({ width, height }); await f.waitForTimeout(250); const b = await box(bar); assert.ok(Math.abs(b.bottom - height) < 1 && b.width === width, 'the bar is at the bottom');
    assert.ok(await bar.locator('a').evaluateAll((l) => l.every((a) => { const r = a.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && a.scrollWidth <= a.clientWidth + 1; })), `the places fit at ${width}`);
    assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await pic(f, `places-${width}`);
  }
  await f.setViewportSize({ width: 390, height: 844 });
  await f.evaluate(() => document.documentElement.setAttribute('data-keyboard', '')); assert.equal(await bar.isVisible(), false, 'it goes while the keyboard is open'); await f.evaluate(() => document.documentElement.removeAttribute('data-keyboard'));
  await x.open('gaps'); assert.equal(await bar.count(), 0, 'a task has the whole screen'); await f.getByRole('link', { name: 'Back to Home' }).or(f.getByRole('button', { name: 'Back to Home' })).tap(); await bar.waitFor();
  await f.emulateMedia({ colorScheme: 'dark' }); await f.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await f.waitForTimeout(300); await pic(f, 'places-dark'); await axe(f, 'Home on a learner’s phone, dark');
  await x.ctx.close();
}

// One row at the bottom: what is missing, checked, then the next task.
async function checking(s, BASE, axe) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style }), { f } = x, gaps = f.locator('.gap-input'), foot = f.locator('.frame-foot'), press = (name) => foot.getByRole('button', { name, exact: true });
    const after = () => f.evaluate(() => [...document.querySelectorAll('.task-body p')].map((p) => { const t = [...p.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).at(-1), r = document.createRange(); if (!t) return 0; r.selectNodeContents(t); return Math.round(r.getBoundingClientRect().left); }));
    await x.open('gaps'); assert.match(await f.locator('.mobile-task-toggle').innerText(), /1 of 6/);
    await gaps.first().fill('goed'); await press('Check').tap(); await foot.getByText('2 not answered.').waitFor(); await pic(f, `check-missing-${style}`); await axe(f, `Questions not answered on a phone, ${style}`);
    await press('Go back').tap(); await until(f, 'It goes to the first one missing', async () => f.evaluate(() => [...document.querySelectorAll('.gap-input')].indexOf(document.activeElement) === 1));
    await f.keyboard.type('walked'); await f.evaluate(() => document.activeElement.blur()); await gaps.nth(2).fill('drank'); await f.evaluate(() => document.activeElement.blur()); const was = await after();
    await press('Check').tap(); await foot.getByText('1 of 3 right. Look at numbers 1 and 3.').waitFor(); const next = foot.getByRole('button', { name: /^Next task/ }); await next.tap({ noWaitAfter: true }); assert.equal(await x.title(), 'Three gaps', 'a second tap at once does not leave the task');
    await f.waitForTimeout(400); assert.deepEqual(await after(), was, `${style}: the right words don’t move the line`); assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await pic(f, `check-done-${style}`); await axe(f, `A checked task on a phone, ${style}`);
    await f.waitForTimeout(800); await next.tap(); await x.on('Then it goes on', 'Three pictures');
    if (style === 'adult') for (const [width, height] of [[360, 640], [844, 390]]) { await f.setViewportSize({ width, height }); await x.open('gaps'); const b = await box(foot); assert.ok(Math.abs(b.bottom - height) < 2 && b.right <= width + 1, `the row fits at ${width}`); await pic(f, `check-${width}`); }
    await x.ctx.close();
  }
}

async function notebookAndQuiz(s, BASE, axe) {
  await s.p.evaluate(async () => {
    const { ref, set } = await import('/test/mock/database.ts'), q = { index: 2, total: 8, kind: 'choice', seconds: 20, points: 1000, poll: false, qids: ['q1'], prompt: 'Which word means “postpone”?', options: ['put off', 'give up', 'look after', 'take off'], multi: false };
    await set(ref({}, 'quizLive/phone1'), { title: 'Phrasal verbs', code: '482193', total: 8, mode: 'live', phase: 'question', slide: 2, startsAt: Date.now() - 3000, endsAt: Date.now() + 400000, q: JSON.stringify(q), guests: true, players: { p1: { n: 'Mia', s: 0 } } });
  });
  const x = await learner(s, BASE), { f } = x;
  await f.goto(`${BASE}/notebook`); await f.locator('.cnb-sheet').waitFor(); await f.waitForTimeout(1200);
  await f.touchscreen.tap(250, 340); await f.waitForTimeout(400); assert.equal(await f.locator('.cnb-note').count(), 0, 'a page being read is not written on by a tap'); assert.equal(await f.locator('.pho-bar').count(), 0); await axe(f, 'The notebook on a phone');
  await f.getByRole('button', { name: 'Write', exact: true }).tap(); await until(f, 'The cursor is in a note', async () => f.evaluate(() => !!document.activeElement.closest('.cnb-text'))); await f.keyboard.type('Words from today: harbour, cliff, flask'); const note = f.locator('.cnb-note').last(); await note.waitFor();
  const at = await box(note), slides = () => f.locator('.cnb-scroll').evaluate((e) => e.scrollWidth - e.clientWidth); assert.ok(at.x >= 0 && at.right <= 390, `the note is on the screen: ${at.x} to ${at.right}`); assert.ok(await slides() <= 1, 'the page does not slide sideways'); await pic(f, 'notebook-note');
  const small = await f.locator('.wbar .tool, .pho-head button').evaluateAll((l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).length); assert.equal(small, 0, 'every tool is 44 px');
  const wide = () => f.locator('.cnb-note').last().boundingBox().then((b) => b.width), before = await wide();
  await x.touch([[[160, 500], [80, 500]], [[230, 500], [310, 500]]]); assert.ok(await wide() > before * 1.4, 'two fingers zoom the page while writing'); assert.equal(await f.evaluate(() => window.visualViewport.scale), 1); await pic(f, 'notebook-pinched'); await x.touch([[[80, 500], [160, 500]], [[310, 500], [230, 500]]]);
  // Flashcard makes the line a card, and one more press takes it back.
  const card = f.getByRole('button', { name: 'Flashcard' }), tagged = f.locator('.cnb-text [data-cnb-tag=word]'); await card.tap(); await tagged.waitFor(); await card.tap(); await tagged.waitFor({ state: 'detached' }); await card.tap(); await axe(f, 'Writing in the notebook on a phone');
  await f.getByRole('button', { name: 'Text', exact: true }).tap(); await f.getByRole('radio', { name: 'Heading 2' }).tap(); await f.locator('.cnb-text h2').waitFor(); await axe(f, 'The notebook’s text on a phone'); await f.getByRole('dialog', { name: 'Text' }).getByRole('button', { name: 'Close' }).tap();
  await until(f, 'The cursor is back', async () => f.evaluate(() => !!document.activeElement.closest('.cnb-text'))); await f.getByRole('button', { name: 'Add', exact: true }).tap(); await axe(f, 'Add to the notebook on a phone'); await f.getByRole('button', { name: 'Date', exact: true }).tap(); await until(f, 'The date is in the note', async () => /day/.test(await f.locator('.cnb-text').last().innerText()));
  await f.getByRole('button', { name: 'Draw', exact: true }).tap(); const lines = () => f.locator('.cnb-sheet svg path').count(), had = await lines(); await x.touch([[[80, 520], [200, 600]]]); await until(f, 'A finger draws', async () => await lines() > had); await axe(f, 'Drawing in the notebook on a phone'); await pic(f, 'notebook-draw');
  await f.getByRole('button', { name: 'Done' }).tap(); await f.getByRole('button', { name: 'Write', exact: true }).waitFor(); assert.equal(await f.locator('.wbar, .cnb-draw').count(), 0);
  // Up to the list and its bar, down to a page, and Back is the list again.
  await f.getByRole('button', { name: 'Back to the list of pages' }).tap(); await f.locator('.pho-bar').waitFor(); await pic(f, 'notebook-pages'); await axe(f, 'The notebook’s pages on a phone'); await f.locator('.cnb-page').first().tap(); await f.locator('.pho-bar').waitFor({ state: 'detached' }); await f.goBack().catch(() => {}); await f.locator('.pho-bar').waitFor(); assert.match(f.url(), /\/notebook/);
  await f.evaluate(() => sessionStorage.setItem('quiz.seat', JSON.stringify({ runId: 'phone1', pid: 'p1', token: 't', name: 'Mia' })));
  await f.goto(`${BASE}/game/482193`); await f.setViewportSize({ width: 844, height: 390 }); await f.locator('.qz-card').nth(3).waitFor(); await f.waitForTimeout(500);
  assert.ok((await box(f.locator('.qz-card').nth(3))).bottom <= 390, 'all four answers are on the screen'); await pic(f, 'quiz-side');
  await f.setViewportSize({ width: 390, height: 844 }); await f.waitForTimeout(400); const tiles = await f.locator('.qz-card').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.bottom, r.width]; }));
  assert.ok(tiles.every((t, i) => t[0] === tiles[0][0] && t[3] > 340 && (!i || t[1] >= tiles[i - 1][2])) && tiles[3][2] <= 844, 'upright, they are one under another'); await pic(f, 'quiz'); await axe(f, 'A quiz on a phone');
  await x.ctx.close();
}

/** A set that was opened and left before a card was answered doesn't stop Home, and Send in a chat can be seen. */
async function openedAndSend(s, BASE) {
  const x = await learner(s, BASE), { f } = x, uid = await f.evaluate(() => sessionStorage.getItem('mockuid'));
  await f.evaluate(({ classId, uid }) => {
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${classId}`, now = Date.now();
    fs[`${C}/items/opened-set`] = { type: 'flashcards', title: 'Words for the sea', order: 701, hidden: false, locked: false, createdAt: now, deck: { title: 'Words for the sea', cards: ['harbour', 'cliff'].map((front, i) => ({ id: `c${i}`, front, back: 'a place' })) } };
    fs[`${C}/deckProgress/i_opened-set_${uid}`] = { uid, deckKey: 'i_opened-set', itemId: 'opened-set', name: 'Mia', firstAt: now, lastAt: now };
    localStorage.mockfs = JSON.stringify(fs);
  }, { classId: s.demo.classId, uid });
  await f.goto(`${BASE}/?show=lessons`); await f.getByRole('button', { name: 'Later', exact: true }).tap({ timeout: 8000 }).catch(() => {}); await f.getByText(/^Self-practice/).first().tap(); await f.getByText('Words for the sea').first().waitFor(); await f.waitForTimeout(800);
  assert.equal(await f.getByText('We couldn’t open this page').count(), 0, 'a set that was only opened doesn’t stop the page'); assert(await f.getByText('Words for the sea').first().isVisible());
  await f.goto(`${BASE}/people`); await f.locator('.pp-row').filter({ hasText: 'Demo class' }).first().tap(); await f.locator('.chat-compose [contenteditable="true"]').first().tap(); await f.keyboard.type('I will'); await pic(f, 'learner-send');
  const seen = await f.locator('.pp .chat-send').first().evaluate((e) => getComputedStyle(e).backgroundColor); assert(!/transparent|, 0\)$|\/ 0\)/.test(seen), `Send has its colour: ${seen}`);
  await x.ctx.close();
}

// The list of tasks in a sheet, answers as wide as the text, a gap a finger only just missed, and a crossword over the whole screen.
async function easyToHit(s, BASE) {
  const x = await learner(s, BASE, { seed: () => {
    const fs = JSON.parse(localStorage.mockfs), d = JSON.parse(localStorage.mockdemo), at = `classes/${d.classId}/items/phone-lesson/tasks/`;
    const task = (id, order, content, key) => { fs[at + id] = { kind: 'task', title: id, instructions: '', order, hidden: false, locked: false, content: { type: 'doc', content } }; fs[`${at + id}/private/key`] = key; };
    task('choose', 20, [{ type: 'mcq', attrs: { id: 'q1', prompt: 'She ___ home.', options: ['went', 'goes', 'gone'] } }], { q1: { kind: 'mcq', correct: 0 } });
    task('across', 21, [{ type: 'pq', attrs: { id: 'x1', kind: 'crossword', data: { rows: 3, cols: 3, clues: [{ n: 1, dir: 'across', row: 0, col: 0, len: 3, clue: 'It says meow.' }, { n: 1, dir: 'down', row: 0, col: 0, len: 3, clue: 'A place for cows.' }] } } }], { x1: { kind: 'crossword', words: ['CAT', 'COW'] } });
    localStorage.mockfs = JSON.stringify(fs);
  } }), { f } = x, here = () => new URL(f.url()).pathname, active = () => f.evaluate(() => document.activeElement.dataset.rc);
  await x.open('gaps'); const g = await f.locator('.gap-input').first().boundingBox();
  await x.tap(g.x + g.width / 2, g.y - 8); await until(f, 'a tap just above a gap is a tap on it', () => f.evaluate(() => document.activeElement.matches('.gap-input')));
  await f.evaluate(() => document.activeElement.blur()); await f.getByRole('button', { name: /^Task 1/ }).first().tap(); const sheet = f.getByRole('dialog', { name: 'Tasks' }); await sheet.waitFor(); await pic(f, 'tasks-sheet');
  for (const b of await sheet.locator('.task-pick').all()) assert.ok((await b.boundingBox()).height >= 44, 'a row of the list is easy to hit');
  await f.goBack(); await sheet.waitFor({ state: 'detached' }); assert.equal(here(), '/learn/phone-lesson', 'Back closes the list, not the lesson');
  await x.open('choose'); const o = await f.locator('.task-body .opt').nth(1).boundingBox(); assert.ok(o.height >= 44 && o.width > 250, JSON.stringify(o));
  await x.tap(o.x + o.width - 10, o.y + o.height / 2); await until(f, 'the whole line of an answer chooses it', async () => (await f.locator('.task-body input:checked').count()) === 1);
  await x.open('across'); const cell = (k) => f.locator(`input[data-rc="${k}"]`), full = f.locator('.pq-cw.is-full'), now = f.locator('.pq-cw-now');
  assert.ok((await f.locator('.pq-cw-cell').first().boundingBox()).width >= 36); await cell('0,0').tap(); await full.waitFor(); await pic(f, 'crossword');
  assert.ok((await f.locator('.pq-cw-cell').first().boundingBox()).width >= 43); assert.match(await now.innerText(), /1 across[\s\S]*meow/);
  await cell('0,0').tap(); assert.match(await now.innerText(), /1 down[\s\S]*cows/, 'the square again is the other word'); await f.keyboard.type('cow'); assert.equal(await active(), '2,0');
  await now.getByRole('button', { name: 'The next clue' }).tap(); assert.match(await now.innerText(), /1 across/); assert.equal(await active(), '0,1', 'the first empty square of the next word');
  assert.equal(await full.locator('.right, .wrong').count(), 0); await f.goBack(); await full.waitFor({ state: 'detached' }); assert.equal(here(), '/learn/phone-lesson', 'Back closes the crossword, not the lesson'); assert.equal(await cell('1,0').inputValue(), 'O');
  await x.ctx.close();
  const e = await learner(s, BASE, { exam: true }); await e.f.goto(`${BASE}/learn/phone-exam`); await e.f.getByRole('button', { name: 'Start the exam' }).tap(); await e.f.locator('.gap-input').first().waitFor(); await e.f.waitForTimeout(500);
  const leave = e.f.getByRole('dialog', { name: 'Leave the exam?' }), at = () => new URL(e.f.url()).pathname, messages = e.f.getByRole('link', { name: /Messages/ }).first();
  await messages.tap(); await leave.waitFor(); await pic(e.f, 'exam-leave'); await leave.getByRole('button', { name: 'Stay' }).tap(); await leave.waitFor({ state: 'detached' }); assert.equal(at(), '/learn/phone-exam');
  await messages.tap(); await leave.getByRole('button', { name: 'Leave the exam' }).tap(); await until(e.f, 'Leave the exam goes there', async () => at() !== '/learn/phone-exam'); await e.ctx.close();
}

// The words of a shared document are read in the task, and written on a page of their own.
async function sharedDocument(s, BASE) {
  const x = await learner(s, BASE, { seed: () => {
    const fs = JSON.parse(localStorage.mockfs), d = JSON.parse(localStorage.mockdemo);
    fs[`classes/${d.classId}/items/phone-lesson/tasks/story`] = { kind: 'task', title: 'Our story', instructions: '', order: 20, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'collab', attrs: { id: 'co1', docKey: 'phone-story', kind: 'doc', title: 'Our story', scope: 'class', modes: ['edit'], display: 'expand', download: false, start: null } }] } };
    localStorage.mockfs = JSON.stringify(fs);
  } }), { f } = x, page = f.locator('.cd-overlay'), bar = f.getByRole('toolbar', { name: 'Writing tools' });
  await x.open('story'); const write = f.getByRole('button', { name: 'Write', exact: true }); await write.waitFor(); assert.equal(await f.locator('.cd-bar, .co-tab:visible').count(), 0, 'no computer toolbar in the task'); await pic(f, 'story');
  await write.tap(); await page.waitFor(); await until(f, 'the cursor is in the words', () => f.evaluate(() => !!document.activeElement.closest('.cd-overlay .ProseMirror'))); await f.keyboard.type('Once upon a time'); await bar.waitFor(); await pic(f, 'story-writing');
  assert.equal(await f.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await f.goBack(); await page.waitFor({ state: 'detached' }); assert.equal(new URL(f.url()).pathname, '/learn/phone-lesson', 'Back closes the page, not the lesson'); await f.locator('.co-open').getByText('Once upon a time').waitFor(); assert.equal(await bar.count(), 0);
  await write.tap(); await page.getByRole('button', { name: 'Done' }).tap(); await page.waitFor({ state: 'detached' }); await f.locator('.co-open').getByText('Once upon a time').waitFor(); await x.ctx.close();
}

// Home has the three newest lessons, a whole row opens one, and Discussion and Settings are behind the learner’s picture.
async function homeAndAccount(s, BASE) {
  const x = await learner(s, BASE, { seed: () => {
    const fs = JSON.parse(localStorage.mockfs), d = JSON.parse(localStorage.mockdemo);
    for (let i = 0; i < 6; i++) fs[`classes/${d.classId}/items/more${i}`] = { type: 'lesson', title: `Lesson ${i}`, order: 800 + i, hidden: false, locked: false, mode: 'online', taskCount: 1, createdAt: Date.now() - (9 - i) * 1000 };
    localStorage.mockfs = JSON.stringify(fs);
  } }), { f } = x, at = () => { const u = new URL(f.url()); return u.pathname + u.search; }, account = f.getByRole('button', { name: 'Account' });
  await f.evaluate(() => sessionStorage.setItem('ll.pictureLater:' + sessionStorage.mockuid, '1')); // the picture to choose has its own journey
  await f.goto(`${BASE}/`); const rows = f.locator('.lh-newest .item'); await rows.first().waitFor(); assert.equal(await rows.count(), 3); await rows.last().scrollIntoViewIfNeeded(); await f.waitForTimeout(800); await pic(f, 'home');
  const b = await rows.nth(1).boundingBox(); await x.tap(b.x + b.width - 6, b.y + b.height / 2); await until(f, 'the end of a row opens its lesson', async () => at().startsWith('/learn/') || at());
  await f.goto(`${BASE}/`); await f.getByRole('link', { name: 'All lessons' }).tap(); await until(f, 'All lessons', async () => at() === '/?show=lessons' || at()); assert.ok(await f.locator('.lh .item').count() > 3);
  await account.tap(); await f.getByRole('menuitem', { name: /^Discussion/ }).tap(); await until(f, 'Discussion', async () => at() === '/discuss' || at());
  await account.tap(); await pic(f, 'account'); await f.getByRole('menuitem', { name: 'Settings' }).tap(); await until(f, 'Settings', async () => at().startsWith('/settings') || at()); await x.ctx.close();
}

export const phoneLearnerJourneys = {
  'A learner’s phone: everything in a task is easy to hit, a crossword has the whole screen, and leaving an exam asks first': easyToHit,
  'A learner’s phone: a shared document in a task is read there and written on a page of its own': sharedDocument,
  'A learner’s phone: Home has the newest lessons, and Discussion and Settings are easy to find': homeAndAccount,
  'A learner’s phone: a set that was only opened doesn’t stop their lessons, and Send in a chat can be seen': openedAndSend,
  'A learner’s phone: four places along the bottom, away in a task and while typing': places,
  'A learner’s phone: Check says what is missing, the right words keep the line, and Next task takes its place': checking,
  'A learner’s phone: a picture is pinched, moved, swiped and pulled closed, and Back closes it': pictures,
  'A learner’s phone: a swipe is the next task, never in an exam or while the teacher moves the class': tasks,
  'A learner’s phone: words are carried by a finger, and the keyboard goes on to the next gap': words,
  'A learner’s phone: flashcards are swiped, and the last answer can be taken back': flashcards,
  'A learner’s phone: the notebook is pinched and its notes fit, and a quiz fits on its side': notebookAndQuiz,
};
