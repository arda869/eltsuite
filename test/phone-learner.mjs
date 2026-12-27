// A learner's phone: what fingers do (src/lib/touch.ts), and small faults put right. Real touches, by CDP.
// Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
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
  f.on('pageerror', (e) => s.errors.push('Phone: ' + e.message)); f.setDefaultTimeout(30000);
  await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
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
  const quiet = () => e.f.getByRole('button', { name: 'Hand in the exam' }).evaluate((b) => !b.classList.contains('primary')); assert.ok(await quiet()); await pic(e.f, 'exam-part');
  for (let i = 0; i < 5; i++) { await e.f.locator('.foot-next').tap(); await e.f.waitForTimeout(250); } assert.equal(await quiet(), false);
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

async function flashcards(s, BASE) {
  const item = await s.p.evaluate(async (d) => {
    const { doc, updateDoc } = await import('/test/mock/firestore.ts'), { addItem } = await import('/src/lib/classes.ts');
    const words = [['put off', 'postpone'], ['look after', 'take care of'], ['give up', 'stop trying'], ['take off', 'leave the ground'], ['run out of', 'have no more']];
    const deck = { setId: 'phone', title: 'Phrasal verbs', copiedAt: Date.now(), cfg: { fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' }, cards: words.map(([word, meaning], i) => ({ id: 'c' + i, order: i, f: { word, meaning } })) };
    const id = await addItem(d.classId, null, 'Phrasal verbs', 0, 'flashcards', null, { deck, deckUse: { ways: ['flashcards', 'learn', 'match'], who: 'individual', ask: 'back' }, hidden: false });
    await updateDoc(doc({}, 'classes', d.classId, 'items', id), { hidden: false }); return id;
  }, s.demo);
  const x = await learner(s, BASE), { f } = x, card = f.locator('.st-fc-card .fc'), pos = () => f.locator('.st-sort .fs-pos').innerText(), counts = () => f.locator('.st-sort-n').allInnerTexts();
  const saved = () => f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k.includes('/deckProgress/'))?.[1].cards?.c0);
  const go = [[[110, 300], [300, 305]]], back = [[[300, 300], [90, 305]]];
  await f.goto(`${BASE}/learn/${item}`); await f.locator('.st-mode', { hasText: 'Flashcards' }).tap(); await card.waitFor(); await f.waitForTimeout(500);
  assert.match(await f.locator('.st-fc > .hint').innerText(), /^Tap to turn\. Swipe right/); await pic(f, 'flashcards');
  await card.tap(); await f.locator('.st-fc-card .fc.flipped').waitFor();
  await x.touch([[[200, 300], [235, 302]]], { ms: 500 }); assert.equal(await pos(), '1 / 5', 'let go early, it stays');
  await x.touch(go, { mid: () => pic(f, 'flashcard-know') }); await until(f, 'Swiped right', async () => await pos() === '2 / 5'); assert.deepEqual(await counts(), ['0', '1']); assert.equal((await saved()).right, 1);
  await f.getByRole('button', { name: 'Undo the last answer' }).tap(); await until(f, 'The answer is taken back', async () => await pos() === '1 / 5'); assert.deepEqual(await counts(), ['0', '0']);
  await until(f, 'And in what is saved', async () => { const c = await saved(); return (c.right === 0 && !c.ev && !c.log) || c; });
  await x.touch(back, { mid: () => pic(f, 'flashcard-learning') }); await until(f, 'Swiped left', async () => await pos() === '2 / 5'); assert.deepEqual(await counts(), ['1', '0']);
  await f.setViewportSize({ width: 844, height: 390 }); await f.waitForTimeout(300); assert.ok((await box(f.locator('.st-table > .st-sort'))).bottom <= 390 && (await box(f.locator('.st-fc-card'))).y >= 0, 'the card and both answers fit'); await pic(f, 'flashcards-side');
  await f.setViewportSize({ width: 390, height: 844 }); await f.getByRole('button', { name: 'Undo the last answer' }).tap(); await f.waitForTimeout(400);
  // Practise: the same card and the same swipe, once it is turned.
  await f.goto(`${BASE}/learn/${item}`); await f.getByRole('button', { name: 'Practise', exact: true }).tap(); const flip = f.locator('.fl-flip .fc'), front = () => flip.locator('.fc-face.front').innerText();
  await flip.waitFor(); await f.waitForTimeout(400); const word = await front();
  await x.touch(go); assert.equal(await front(), word, 'not before it is turned'); await flip.tap(); await f.getByRole('button', { name: 'Still learning', exact: true }).waitFor(); await f.waitForTimeout(400);
  await x.touch(go, { mid: () => pic(f, 'practise-swiped') }); await until(f, 'The next word', async () => await front() !== word);
  await f.getByRole('button', { name: 'Undo the last answer' }).tap(); await until(f, 'Back to the word', async () => await front() === word); await pic(f, 'practise');
  await x.ctx.close();
}

async function notebookAndQuiz(s, BASE) {
  await s.p.evaluate(async () => {
    const { ref, set } = await import('/test/mock/database.ts'), q = { index: 2, total: 8, kind: 'choice', seconds: 20, points: 1000, poll: false, qids: ['q1'], prompt: 'Which word means “postpone”?', options: ['put off', 'give up', 'look after', 'take off'], multi: false };
    await set(ref({}, 'quizLive/phone1'), { title: 'Phrasal verbs', code: '482193', total: 8, mode: 'live', phase: 'question', slide: 2, startsAt: Date.now() - 3000, endsAt: Date.now() + 400000, q: JSON.stringify(q), guests: true, players: { p1: { n: 'Mia', s: 0 } } });
  });
  const x = await learner(s, BASE), { f } = x;
  await f.goto(`${BASE}/notebook`); await f.locator('.cnb-sheet').waitFor(); await f.waitForTimeout(1200);
  await f.touchscreen.tap(250, 340); await f.waitForTimeout(500); await f.keyboard.type('Words from today: harbour, cliff, flask'); const note = f.locator('.cnb-note').last(); await note.waitFor();
  const at = await box(note), slides = () => f.locator('.cnb-scroll').evaluate((e) => e.scrollWidth - e.clientWidth); assert.ok(at.x >= 0 && at.right <= 390, `the note is on the screen: ${at.x} to ${at.right}`); assert.ok(await slides() <= 1, 'the page does not slide sideways'); await pic(f, 'notebook-note');
  const small = await f.locator('.cnb-tools .tool, .cnb-bar-end > .tool').evaluateAll((l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).length); assert.equal(small, 0, 'every tool is 44 px');
  const wide = () => f.locator('.cnb-note').last().boundingBox().then((b) => b.width), before = await wide();
  await x.touch([[[160, 500], [80, 500]], [[230, 500], [310, 500]]]); assert.ok(await wide() > before * 1.4, 'two fingers zoom the page while writing'); assert.equal(await f.evaluate(() => window.visualViewport.scale), 1); await pic(f, 'notebook-pinched');
  await f.evaluate(() => sessionStorage.setItem('quiz.seat', JSON.stringify({ runId: 'phone1', pid: 'p1', token: 't', name: 'Mia' })));
  await f.goto(`${BASE}/game/482193`); await f.setViewportSize({ width: 844, height: 390 }); await f.locator('.qz-card').nth(3).waitFor(); await f.waitForTimeout(500);
  assert.ok((await box(f.locator('.qz-card').nth(3))).bottom <= 390, 'all four answers are on the screen'); await pic(f, 'quiz-side');
  await x.ctx.close();
}

export const phoneLearnerJourneys = {
  'A learner’s phone: a picture is pinched, moved, swiped and pulled closed, and Back closes it': pictures,
  'A learner’s phone: a swipe is the next task, never in an exam or while the teacher moves the class': tasks,
  'A learner’s phone: words are carried by a finger, and the keyboard goes on to the next gap': words,
  'A learner’s phone: flashcards are swiped, and the last answer can be taken back': flashcards,
  'A learner’s phone: the notebook is pinched and its notes fit, and a quiz fits on its side': notebookAndQuiz,
};
