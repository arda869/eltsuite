// Faults found by looking at ELT Suite as a teacher and as a learner would: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const starts = (p, start) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), start);
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
/** Mia, on this browser or on a phone of her own with the same class. */
const asMia = async (s, BASE, phone = false) => {
  const ctx = phone ? await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...PHONE }) : s.ctx, p = await ctx.newPage();
  await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1')); return p;
};
const gap = (id, before, after) => ({ type: 'paragraph', content: [{ type: 'text', text: before }, { type: 'gap', attrs: { id } }, { type: 'text', text: after }] });
const order = (id, words) => ({ type: 'order', attrs: { id, words } });
/** Lessons with tasks, and Mia's answers. items: [{ id, more, tasks: [{ id, title, content, key, more, answer }] }] */
const put = (p, demo, items) => p.evaluate(({ demo, items }) => {
  const fs = JSON.parse(localStorage.mockfs), C = `classes/${demo.classId}`, [path, mia] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && String(v.displayName).startsWith('Mia')), uid = path.slice(6);
  for (const { id, more, tasks } of items) {
    fs[`${C}/items/${id}`] = { type: 'lesson', title: id, topicId: null, order: 90, hidden: false, locked: false, schedule: null, taskCount: tasks.length, createdAt: Date.now(), ...more };
    tasks.forEach((t, at) => {
      fs[`${C}/items/${id}/tasks/${t.id}`] = { kind: 'task', title: t.title, instructions: 'Do the task.', order: at, hidden: false, locked: false, content: { type: 'doc', content: t.content }, ...t.more };
      fs[`${C}/items/${id}/tasks/${t.id}/private/key`] = t.key;
      if (t.answer) fs[`${C}/answers/${t.id}_${uid}`] = { itemId: id, taskId: t.id, learnerId: mia.learnerId, learnerUid: uid, checked: true, submittedAt: Date.now() - 3600e3, score: 0, total: 0, ...t.answer };
    });
  }
  localStorage.mockfs = JSON.stringify(fs); return { uid, learnerId: mia.learnerId };
}, { demo, items });
const right = (word) => ({ kind: 'gap', answers: [word] });

// Live: a hidden lesson opens for the class as it starts, and the teacher can hide it again at the end.
async function hiddenLive(s, BASE, axe) {
  const { p: T, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}`;
  await change(T, at, { hidden: true }); const M = await asMia(s, BASE);
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await T.getByText('This lesson was hidden. Your learners can see it now.').waitFor({ timeout: 30000 });
  await pic(T, 'ux-hidden-teacher');
  assert.equal((await read(T, at)).hidden, false); await M.goto(`${BASE}/learn/${d.itemId}`); await M.locator('.task-frame h1').first().waitFor();
  assert.equal(await M.getByText('Your teacher hasn’t added tasks to this lesson yet.').count(), 0); assert.ok(await M.locator('.task-row').count() > 0, 'the learner has no tasks');
  const end = T.getByRole('button', { name: 'End the lesson' });
  await end.first().click(); await T.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click();
  const hide = T.getByRole('button', { name: 'Hide the lesson again' }); await hide.waitFor(); await axe(T, 'The lesson is over, and was hidden'); await pic(T, 'ux-hidden-over');
  assert.equal((await read(T, at)).hidden, false, 'it was hidden before the teacher said so');
  await hide.click(); await until(T, 'the lesson is not hidden again', async () => (await read(T, at)).hidden === true);
  // A lesson learners could see already starts and ends without a word about it.
  await change(T, at, { hidden: false }); await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await end.first().waitFor({ timeout: 30000 });
  assert.equal(await T.getByText(/This lesson was/).count(), 0); await M.close();
}

// A mark is on the learner's Home, in the lists and on the task until it is read; an exam's waits for its results.
async function feedbackRead(s, BASE, axe) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`, story = 'Last summer we go to the sea with my family and it was beautiful.';
  const writing = (id, more, answer) => ({ id, title: 'Write about your day', content: [{ type: 'writing', attrs: { id: 'w', lines: 5 } }], key: { w: { kind: 'writing' } }, more, answer: { responses: { w: story }, toMark: ['w'], ...answer } });
  const { uid } = await put(T, d, [
    { id: 'wr', more: { title: 'A day to remember' }, tasks: [writing('wr1', {}, { waiting: true }), { id: 'wr2', title: 'One more', content: [gap('x', 'I ', ' home.')], key: { x: right('went') } }] },
    { id: 'ex', more: { title: 'Unit test', type: 'exam', exam: {}, examReleased: false }, tasks: [writing('ex1', {}, { marks: { w: { score: 2, max: 5, comment: 'Secret' } } })] },
  ]);
  await T.evaluate(({ C, uid }) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/examRuns/i_ex_${uid}`] = { scope: 'i_ex', learnerUid: uid, startMs: Date.now() - 9e6, submittedMs: Date.now() - 8e6 }; localStorage.mockfs = JSON.stringify(fs); }, { C, uid });
  const M = await asMia(s, BASE), card = M.locator('.lh-carry.is-read'), foot = M.locator('.frame-foot');
  await M.goto(`${BASE}/`); await M.getByRole('heading', { name: /^Hello/ }).waitFor(); await M.waitForTimeout(1200); assert.equal(await card.count(), 0, 'Home says something before the teacher wrote anything');
  await M.goto(`${BASE}/learn/wr?task=wr1`); await foot.getByText('Your teacher has your writing').waitFor();
  // Marked while she is on another page: the card comes first, and the lists say it too.
  await M.goto(`${BASE}/`); await M.getByRole('heading', { name: /^Hello/ }).waitFor();
  await change(T, `${C}/answers/wr1_${uid}`, { marks: { w: { score: 4, max: 5, comment: 'Look at the verbs again.' } }, waiting: false });
  await card.getByText(/has looked at your writing$/).waitFor(); assert.match(await card.innerText(), /A day to remember/); await pic(M, 'ux-feedback-home');
  assert.ok(await M.evaluate(() => !(document.querySelector('.lh-carry.is-read').compareDocumentPosition(document.querySelector('.todo, .home-tabs, .lh-carry:not(.is-read)')) & 2)), 'the card is not first');
  await M.locator('.item', { hasText: 'A day to remember' }).getByText('Feedback to read').waitFor(); assert.equal(await M.getByText('Feedback to read').count(), 1, 'the exam’s mark is hinted at');
  await axe(M, 'Home with feedback to read');
  // The same mark in the task list, from another task; then it is opened and read.
  await M.goto(`${BASE}/learn/wr?task=wr2`); const row = M.locator('.task-row').first(); await row.getByText('feedback to read').waitFor({ state: 'attached' });
  await M.goto(`${BASE}/`); await card.click(); await M.getByText('Look at the verbs again.').first().waitFor(); await foot.getByText('Your teacher has looked at your writing').waitFor(); await pic(M, 'ux-feedback-task');
  assert.equal(await M.getByText('Your teacher has it', { exact: false }).count(), 0); await until(M, 'it is not kept as read', async () => !!(await read(M, `users/${uid}`)).workSeen?.wr1);
  assert.equal(await row.getByText('feedback to read').count(), 0);
  await M.goto(`${BASE}/`); await M.getByRole('heading', { name: /^Hello/ }).waitFor(); await M.waitForTimeout(1200); assert.equal(await card.count(), 0, 'it is still new after it was read');
  // A comment in the words is new again. The exam's mark comes with its results.
  await T.evaluate(async ({ C, uid }) => { const { addDoc, collection, serverTimestamp } = await import('/test/mock/firestore.ts'); await addDoc(collection({}, `${C}/annotations`), { taskId: 'wr1', target: 'answer', qid: 'w', learnerUid: uid, start: 0, end: 4, quote: 'Last', kind: 'comment', visibility: 'private', replies: [{ by: 'teacher1', name: 'T', text: 'A good start.', at: Date.now(), teacher: true }], at: serverTimestamp() }); }, { C, uid });
  await card.waitFor(); await card.click(); await until(M, 'the comment is not read', async () => (await read(M, `users/${uid}`)).workSeen.wr1.n > 0);
  await change(T, `${C}/items/ex`, { examReleased: true }); await M.goto(`${BASE}/`); await card.getByText(/Unit test/).waitFor(); await M.close();
}

// With no time set, Home, Classes and the class's own page offer the same lesson.
async function oneNext(s, BASE) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`;
  await T.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith('sessions/') || k.startsWith(`${C}/items/`)) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, C);
  const t = (id) => [{ id, title: 'A task', content: [gap('x', 'I ', ' home.')], key: { x: right('went') } }];
  await put(T, d, [{ id: 'one', more: { title: 'The first lesson', order: 1, createdAt: 1000 }, tasks: t('o1') }, { id: 'two', more: { title: 'The newest lesson', order: 2 }, tasks: t('o2') }]);
  for (const [path, place] of [[`/class/${d.classId}`, '.ch-next'], ['/classes', '.ch-next'], ['/', '.hm-said']]) {
    await T.goto(BASE + path); const box = T.locator(place).filter({ hasText: 'lesson' }).first(); await box.getByText('The first lesson').waitFor();
    assert.match(await box.innerText(), /Next lesson · No date yet/i, path); assert.match(await box.innerText(), /the next lesson in your list/, path);
  }
}

// Self-practice: all right leads on; mistakes are tried again alone; what was done stays done, and the first try is kept.
async function practiceAgain(s, BASE, axe) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`;
  await put(T, d, [{ id: 'pr', more: { type: 'practice', title: 'Past simple at home' }, tasks: [
    { id: 'pr1', title: 'Last weekend', content: [gap('a', 'I ', ' (go) out.'), gap('b', 'We ', ' (eat) fish.')], key: { a: right('went'), b: right('ate') } },
    { id: 'pr2', title: 'A sentence', content: [order('o', ['home', 'went', 'She'])], key: { o: { kind: 'order', answer: 'She went home' } } },
  ] }]);
  for (const phone of [false, true]) {
    const M = await asMia(s, BASE, phone), box = (n) => M.getByRole('textbox', { name: new RegExp(`^Question ${n}(:|$)`) }), on = M.getByRole('button', { name: 'Next task', exact: true }), main = M.locator('.frame-foot .btn.primary');
    const answer = async () => (await starts(M, `${C}/answers/pr1_`))[0];
    await M.goto(`${BASE}/learn/pr?task=pr1`); await box(1).fill('went'); await box(2).fill('eated'); await M.getByRole('button', { name: /^Check/ }).click();
    const wrong = M.getByRole('button', { name: 'Try the wrong ones again' }); await wrong.waitFor(); assert.equal(await main.count(), 1); assert.equal(await main.innerText(), 'Try the wrong ones again');
    const done = () => M.locator('.task-count, .lp-at .sr-only').filter({ hasText: /done/ }).first().textContent(), was = await done(); assert.match(was, /1 of 2 tasks is done/);
    await wrong.click(); await box(2).waitFor(); assert.equal(await box(2).inputValue(), ''); assert.equal(await box(1).inputValue(), 'went', 'a right answer went too');
    assert.equal(await done(), was, 'the task isn’t done any more'); let a = await answer(); assert.equal(a.checked, false); assert.deepEqual([a.first.score, a.first.total, a.attempts], [1, 2, 1]);
    await box(2).fill('ate'); await M.getByRole('button', { name: /^Check/ }).click(); await on.waitFor(); await M.waitForTimeout(1100);
    assert.equal((await main.innerText()).trim(), 'Next task'); const again = M.getByRole('button', { name: 'Do it again', exact: true }); assert.ok(!/primary/.test(await again.getAttribute('class')));
    await pic(M, `ux-practice-${phone ? 'phone' : 'wide'}`); await axe(M, 'Self-practice, all right');
    a = await answer(); assert.deepEqual([a.score, a.total, a.attempts, a.first.score], [2, 2, 2, 1], 'the first try changed');
    await again.click(); await box(1).waitFor(); assert.equal(await box(1).inputValue(), ''); assert.equal(await done(), was);
    await box(1).fill('went'); await box(2).fill('ate'); await M.getByRole('button', { name: /^Check/ }).click(); await on.waitFor(); await M.waitForTimeout(1100); await on.click();
    // Word order: “The answer” is on the line of the right sentence, under what the learner wrote.
    await M.getByRole('heading', { name: 'A sentence' }).waitFor(); for (const w of ['home', 'went', 'She']) await M.getByRole('button', { name: w, exact: true }).first().click();
    await M.getByRole('button', { name: /^Check/ }).click(); const q = M.locator('.order-q'), line = q.locator('.fix-line'); await line.waitFor(); await pic(M, `ux-order-${phone ? 'phone' : 'wide'}`);
    assert.equal((await line.innerText()).replace(/\s+/g, ' '), 'The answer She went home');
    const [mine, theirs] = [await q.locator('.ans').boundingBox(), await line.boundingBox()]; assert.ok(theirs.y >= mine.y + mine.height - 2, 'the answer is beside the learner’s own sentence');
    await T.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(`${C}/answers/pr`)) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, C);
    if (phone) await M.context().close(); else await M.close();
  }
}

// The learner's Home has no empty boxes, counts only the mistakes that can be practised today, and lists work once.
async function tidyHome(s, BASE) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`, t = (id) => [{ id, title: 'A task', content: [gap('x', 'I ', ' home.')], key: { x: right('went') } }];
  await T.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (['items', 'threads', 'notebook', 'mistakes', 'topics', 'answers'].some((x) => k.startsWith(`${C}/${x}/`))) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, C);
  const { uid, learnerId } = await put(T, d, [{ id: 'hw', more: { type: 'practice', title: 'Due tomorrow', due: Date.now() + 864e5 }, tasks: t('h1') }, { id: 'hw2', more: { type: 'practice', title: 'Due next week', due: Date.now() + 5 * 864e5 }, tasks: t('h2') }]);
  const mistake = (id, nextAt) => T.evaluate(({ C, id, nextAt, uid, learnerId }) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/mistakes/${id}`] = { learnerUid: uid, learnerId, itemId: 'hw', taskId: 'h1', qid: id, type: 'gap', prompt: 'I ____ home.', answer: 'went', wrong: 'goed', wrongCount: 1, rightDays: [], nextAt, done: false }; localStorage.mockfs = JSON.stringify(fs); }, { C, id, nextAt, uid, learnerId });
  await mistake('later', Date.now() + 3 * 864e5);
  const M = await asMia(s, BASE), words = M.getByRole('region', { name: 'My words' }); await M.goto(`${BASE}/`); await M.locator('.lh-carry-title').getByText('Due tomorrow').waitFor(); await M.waitForTimeout(800);
  assert.equal(await words.count(), 0, 'My words is there with nothing in it'); assert.equal(await M.getByRole('heading', { name: 'Discussion', exact: true }).count(), 0);
  assert.deepEqual(await M.locator('.todo-item .title').allInnerTexts(), ['Due next week'], 'What’s next is in To do as well');
  await mistake('now', Date.now() - 1000); await M.reload(); await words.getByText('mistake to practise', { exact: true }).waitFor(); assert.equal(await words.locator('.lh-words-due b').innerText(), '1');
  await words.getByRole('button', { name: 'Practise mistakes' }).click(); assert.equal(await M.getByText('Nothing to review today').count(), 0); await M.close();
}

// Someone who only spoke in a live lesson is thanked; where the teacher is stays in sight on a phone.
async function liveOnPhone(s, BASE) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`, long = Array.from({ length: 24 }, (_, i) => gap(`g${i}`, `Line ${i + 1}: I `, ' home.')), key = Object.fromEntries(long.map((_, i) => [`g${i}`, right('went')]));
  await put(T, d, [{ id: 'lv', more: { title: 'Talking today' }, tasks: [{ id: 'l1', title: 'Warm up', content: long, key }, { id: 'l2', title: 'Your turn', content: [gap('x', 'I ', ' home.')], key: { x: right('went') } }] }]);
  await T.goto(`${BASE}/class/${d.classId}/lesson/lv?teach=1`); await T.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 30000 });
  const state = `${C}/live/state`, F = await asMia(s, BASE, true); await F.goto(`${BASE}/learn/lv`); await F.locator('.task-frame h1').first().waitFor();
  // The phone has a copy of the class: the teacher moves on there too.
  await change(F, state, { taskId: 'l2', sync: false, updatedAt: Date.now() }); const line = F.locator('.teacher-banner'); await line.getByText(/is on “Your turn”\. Go there/).waitFor();
  await F.evaluate(() => scrollTo(0, 400)); await F.waitForTimeout(300); await pic(F, 'ux-teacher-is-on');
  const [b, next] = [await line.boundingBox(), await F.locator('.foot-acts').boundingBox()]; assert.ok(b.y > 0 && b.y + b.height <= next.y + 1 && next.y + next.height <= 845, `the line is out of sight: ${JSON.stringify([b, next])}`); assert.ok(b.height >= 44);
  await line.click(); await F.getByRole('heading', { name: 'Your turn' }).waitFor(); assert.equal(await line.count(), 0);
  await change(F, state, { teaching: false, endedAt: Date.now(), updatedAt: Date.now() }); await F.getByRole('heading', { name: /^The lesson is over/ }).waitFor();
  await F.getByText('Thank you for coming.').waitFor(); assert.equal(await F.locator('.task-frame').getByText(/tasks are done/).count(), 0); await pic(F, 'ux-only-spoke'); await F.context().close();
}

// The class page is found again at the same tab, after a refresh and after a lesson.
async function tabKept(s, BASE) {
  const { p: T, demo: d } = s, at = () => T.evaluate(() => location.search), on = (name) => T.locator('.cw-tabs button.on').filter({ hasText: name }).waitFor(), tab = (name) => T.locator('.cw-tabs').getByRole('button', { name }).click();
  await T.goto(`${BASE}/class/${d.classId}`); await tab(/^Reports/); await until(T, 'the tab is not in the address', async () => await at() === '?tab=reports'); await T.reload(); await on('Reports');
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await T.goBack(); await on('Reports');
  await tab(/^Learners/); await until(T, 'Learners is not in the address', async () => await at() === '?tab=learners');
  // A learner's own page too, and there a message starts, as on a phone.
  await T.getByRole('button', { name: /Mia/ }).first().click(); await T.locator('.ld-head').waitFor(); await until(T, 'the learner is not in the address', async () => /tab=learners&learner=/.test(await at())); await T.reload(); await T.locator('.ld-head h2', { hasText: 'Mia' }).waitFor();
  await pic(T, 'ux-learner-message'); await T.locator('.ld-acts').getByRole('button', { name: 'Message', exact: true }).click(); await T.waitForURL(/\/people\?c=/);
  await T.goBack(); await T.locator('.ld-head').waitFor(); await T.locator('.ld-back').click(); await tab(/^Lessons/); await until(T, 'the first tab leaves something in the address', async () => await at() === '');
}

export const uxFaultJourneys = {
  'Teach live on a hidden lesson: learners see it, the teacher is told, and can hide it again': hiddenLive,
  'A learner is told that a teacher has looked at their work, until they read it': feedbackRead,
  'Home, Classes and the class page offer the same lesson when no time is set': oneNext,
  'Self-practice: all right leads to the next task, mistakes are tried again alone, and done stays done': practiceAgain,
  'A learner’s Home has no empty boxes, no work twice and only the mistakes for today': tidyHome,
  'A live lesson on a phone: where the teacher is stays in sight, and someone who only spoke is thanked': liveOnPhone,
  'The class page keeps its tab, and a learner’s page on a computer has Message': tabKept,
};
