// What a learner is told is true: an exam goes on part by part, green is only for their own right answers, the end page
// opens at its top with the next thing to do, and one count of done tasks is everywhere.
// Journeys of test/smoke.mjs. TRUTH_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { learner } from './phone-learner.mjs';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 30000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.TRUTH_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.TRUTH_SHOTS}/${name}.png` }); } };
const t = (text) => ({ type: 'text', text }), para = (...content) => ({ type: 'paragraph', content }), gap = (id) => ({ type: 'gap', attrs: { id, answers: [] } }), G = (w) => ({ kind: 'gap', answers: [w] });
const pq = (id, kind, data) => ({ type: 'pq', attrs: { id, kind, data } });
const wide = (b) => b.evaluate((e) => ({ main: e.classList.contains('primary'), width: e.getBoundingClientRect().width }));

/** On every part but the last the wide button goes on. With something empty, the main answer is to answer the rest. */
async function exam(s, BASE, axe) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { exam: true, style }), { f } = x, foot = f.locator('.frame-foot'), hand = foot.getByRole('button', { name: 'Hand in the exam' }), next = foot.getByRole('button', { name: 'Next part' });
    const parts = () => f.locator('.lp-line i').evaluateAll((l) => l.map((e) => (e.classList.contains('is-done') ? 'done' : e.classList.contains('is-read') ? 'read' : 'empty') + (e.classList.contains('is-now') ? ' now' : '')));
    await f.goto(`${BASE}/learn/${x.it}`); await f.getByRole('button', { name: 'Start the exam' }).tap(); await f.locator('.gap-input').first().waitFor(); await f.waitForTimeout(500);
    assert.equal(await hand.count(), 0, `${style}: the first part has no hand-in`); const on = await wide(next); assert.ok(on.main && on.width > 200, `${style}: “Next part” is the wide button`);
    assert.deepEqual(await parts(), ['empty now', 'read', 'empty', 'empty', 'empty', 'empty']);
    for (const [i, w] of ['went', 'xxx', 'had'].entries()) await f.locator('.gap-input').nth(i).fill(w); await f.evaluate(() => document.activeElement.blur());
    await until(f, 'A part with every answer is done', async () => (await parts())[0] === 'done now' || parts()); await pic(f, `exam-part-${style}`);
    if (style === 'adult') await axe(f, 'A part of an exam on a phone');
    for (const name of ['Three pictures', 'Words to put in', 'Two columns', 'Match them', 'A long one']) { assert.equal(await hand.count(), 0); await f.waitForTimeout(200); await next.tap(); await x.on('Next part goes on', name); }
    assert.equal(await next.count(), 0); assert.ok((await wide(hand)).main, `${style}: the last part hands in`); assert.deepEqual(await parts(), ['done', 'read', 'empty', 'empty', 'empty', 'empty now']);
    assert.equal(await f.locator('.task-frame :is(.right, .wrong, .tick, .the-answer)').count(), 0, 'an exam says nothing of right or wrong');
    await hand.tap(); const box = f.locator('.ask'), rest = box.getByRole('button', { name: 'Answer the rest' }); await box.getByText(/answers are empty/).waitFor(); await pic(f, `exam-ask-${style}`);
    assert.ok((await wide(rest)).main); assert.equal((await wide(box.getByRole('button', { name: 'Hand in anyway' }))).main, false, 'handing in with gaps is the quiet choice'); if (style === 'adult') await axe(f, 'An exam with empty answers on a phone');
    await rest.tap(); await x.on('The first part with something empty', 'Words to put in'); await until(f, 'What is empty is marked', async () => await f.locator('[data-missing]').count() === 2);
    // Every other part marks what is empty too, and an answer takes the mark away. Nothing was handed in.
    await f.locator('.bank-word').first().tap(); await f.locator('.drop-slot').first().tap(); await until(f, 'One is answered', async () => await f.locator('[data-missing]').count() === 1);
    await next.tap(); await x.on('On to the next', 'Two columns'); await until(f, 'It is marked too', async () => await f.locator('[data-missing]').count() === 1);
    assert.equal(await f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.includes('/examRuns/i_phone-exam') && v.submittedMs)), false);
    await x.ctx.close();
  }
  // A computer has the same buttons, and an empty gap gets the cursor.
  const x = await learner(s, BASE, { exam: true }), { f } = x; await f.setViewportSize({ width: 1300, height: 900 }); await f.goto(`${BASE}/learn/${x.it}`); await f.getByRole('button', { name: 'Start the exam' }).click(); await f.locator('.gap-input').first().waitFor();
  for (let i = 0; i < 5; i++) { await f.getByRole('button', { name: 'Next part' }).click(); await f.waitForTimeout(250); }
  await f.getByRole('button', { name: 'Hand in the exam' }).click(); await f.locator('.ask').getByRole('button', { name: 'Answer the rest' }).click(); await x.on('Back to the first part', 'Three gaps');
  await until(f, 'The cursor is in the first empty gap', async () => f.evaluate(() => document.activeElement === document.querySelector('.gap-input'))); await x.ctx.close();
}

const KINDS = [
  ['gaps', [para(t('She '), gap('g1'), t(' to Rome.')), para(t('They '), gap('g2'), t(' home.')), para(t('We '), gap('g3'), t(' tea.'))], { g1: G('went'), g2: G('walked'), g3: G('had') }, { g1: 'went', g2: 'walk' }],
  ['choice', [{ type: 'mcq', attrs: { id: 'q1', prompt: 'One', options: ['yes', 'no'] } }, { type: 'mcq', attrs: { id: 'q2', prompt: 'Two', options: ['yes', 'no'] } }, { type: 'mcq', attrs: { id: 'q3', prompt: 'Three', options: ['yes', 'no'] } }, para(t('She '), { type: 'choice', attrs: { id: 'q4', options: ['go', 'goes'], display: 'dropdown' } }, t('.'))], { q1: { kind: 'mcq', correct: 0 }, q2: { kind: 'mcq', correct: 0 }, q3: { kind: 'mcq', correct: 0 }, q4: { kind: 'mcq', correct: 1 } }, { q1: 0, q2: 1 }],
  ['match', [{ type: 'match', attrs: { id: 'm1', left: ['put off', 'give up', 'set off'], right: ['stop', 'do later', 'leave'] } }], { m1: { kind: 'match', map: [1, 0, 2] } }, { m1: [1, 2, -1] }],
  ['order', [{ type: 'order', attrs: { id: 'o1', words: ['home', 'went', 'She'] } }], { o1: { kind: 'order', answer: 'She went home' } }, {}],
  ['sorts', [pq('c1', 'categorise', { cats: ['Land', 'Sea'], items: ['cliff', 'wave', 'field'] }), pq('s1', 'sentences', { items: ['Then she left.', 'She woke up.'] }), pq('d1', 'odd', { words: ['cat', 'dog', 'car'] })], { c1: { kind: 'pack', t: 'categorise', k: { map: [0, 1, 0] } }, s1: { kind: 'pack', t: 'sentences', k: { order: [1, 0] } }, d1: { kind: 'pack', t: 'odd', k: { odd: 2 } } }, { c1: [0, 0, -1] }],
];
const OWN = { gaps: 1, choice: 1, match: 1, order: 0, sorts: 1 };
/** Green and ticks are only for what the learner got right; the rest is in ink, and says it is the answer. */
async function answers(s, BASE, axe) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style }), { f } = x;
    await f.evaluate(([kinds, c]) => {
      const fs = JSON.parse(localStorage.mockfs), uid = sessionStorage.mockuid, me = Object.entries(fs).find(([k]) => k === `users/${uid}`)?.[1], at = `classes/${c}/items/phone-lesson`;
      for (const k in fs) if (k.startsWith(at + '/tasks/')) delete fs[k];
      kinds.forEach(([id, content, key, responses], i) => { fs[`${at}/tasks/${id}`] = { kind: 'task', title: id, instructions: 'Read and answer.', order: i, hidden: false, locked: false, content: { type: 'doc', content } }; fs[`${at}/tasks/${id}/private/key`] = key; fs[`classes/${c}/answers/${id}_${uid}`] = { learnerUid: uid, learnerId: me.learnerId, itemId: 'phone-lesson', taskId: id, responses, checked: true, score: 1, total: 3 }; });
      fs[at].taskCount = kinds.length; localStorage.mockfs = JSON.stringify(fs);
    }, [KINDS, s.demo.classId]);
    for (const [id] of KINDS) {
      await f.goto(`${BASE}/learn/phone-lesson?task=${id}`); await f.locator('.task-frame .the-answer').first().waitFor(); await f.waitForTimeout(400);
      const seen = await f.evaluate(() => {
        const body = document.querySelector('.task-frame .task-body'), probe = document.createElement('i'); body.append(probe); const says = getComputedStyle(body), greens = ['--right', '--yl-ok', '--yl-ok-line'].map((v) => { probe.style.color = says.getPropertyValue(v) ? `var(${v})` : ''; return v && says.getPropertyValue(v) ? getComputedStyle(probe).color : ''; }).filter(Boolean); probe.remove();
        const green = (e) => { const c = getComputedStyle(e); return greens.includes(c.color); };
        return { ticks: body.querySelectorAll('.tick').length, given: body.querySelectorAll('.right').length, labels: [...body.querySelectorAll('.the-answer')].filter((e) => e.getClientRects().length).length,
          green: [...body.querySelectorAll('.fix, .missed, .the-answer, .pq-belongs')].flatMap((e) => [e, ...e.querySelectorAll('*')]).filter(green).map((e) => e.outerHTML.slice(0, 120)), fits: document.documentElement.scrollWidth <= innerWidth };
      });
      assert.equal(seen.given, OWN[id], `${style} ${id}: only their own right answers look right: ${JSON.stringify(seen)}`); assert.ok(seen.ticks <= OWN[id], `${style} ${id}: no tick for an answer they didn’t give`);
      assert.deepEqual(seen.green, [], `${style} ${id}: the answers are not green`); assert.ok(seen.labels > 0 && seen.fits, `${style} ${id}: ${JSON.stringify(seen)}`); await pic(f, `answers-${id}-${style}`);
      // A choice inside a sentence has the ring only; a screen reader still hears the words.
      if (id === 'choice') { assert.deepEqual(await f.locator('.slash-opt.missed').evaluateAll((l) => l.map((e) => [e.querySelectorAll('.the-answer').length, /The answer/.test(e.textContent), getComputedStyle(e).borderTopStyle])), [[0, true, 'dashed']]); assert.equal(await f.locator('.mcq-q .opt.missed .the-answer').count(), 2); }
      if (id === 'gaps') assert.equal((await f.locator('.frame-foot .score').innerText()).replace(/\s+/g, ' '), '1 of 3 right. Look at numbers 2 and 3.');
      // A row of matching says the meaning, not a letter to look up; the list goes from a phone when every meaning is shown.
      if (id === 'match') {
        const rows = await f.locator('.match-left > li').evaluateAll((l) => l.map((e) => { const box = e.querySelector('.match-item').getBoundingClientRect(), of = (q) => (e.querySelector(`${q} .match-said`)?.innerText ?? '').replace(/\s+/g, ' ').trim(); return { given: of('.ans'), fix: of('.fix'), inside: [...e.querySelectorAll('.match-l, .ans, .fix, .tick')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1; }), whole: e.querySelector('.match-l').getClientRects().length === 1 }; }));
        assert.deepEqual(rows.map((r) => [r.given, r.fix]), [['do later', ''], ['leave', 'stop'], ['', 'leave']], style); assert.ok(rows.every((r) => r.inside && r.whole), `${style}: ${JSON.stringify(rows)}`); assert.equal(await f.locator('.match-right').isVisible(), false);
      }
      if (id === 'gaps') { await f.locator('.foot-num', { hasText: '3' }).tap(); await until(f, 'The number goes to its question', async () => f.evaluate(() => document.activeElement?.dataset.qid === 'g3')); }
      if (id === 'choice') await axe(f, `Checked answers, ${style}`);
    }
    // Sentences nobody has moved are not right because of where they stood.
    assert.equal(await f.locator('.pq-sent:is(.right, .wrong)').count(), 0); await x.ctx.close();
  }
}

/** One count: the bar, the list of tasks, the end page, the row on Home and My progress. */
async function count(s, BASE, axe) {
  const x = await learner(s, BASE), { f } = x, pieces = () => f.locator('.lp-line i').evaluateAll((l) => l.map((e) => (e.classList.contains('is-done') ? 'done' : e.classList.contains('is-read') ? 'read' : 'todo') + (e.classList.contains('is-now') ? ' now' : '')).join());
  const row = () => f.locator('.item', { hasText: 'By the sea' }).locator('.lh-mark').innerText(), home = async () => { await f.goto(`${BASE}/?show=lessons`); await f.locator('.item', { hasText: 'By the sea' }).waitFor(); };
  await home(); await until(f, 'It is new', async () => (await row()) === 'New' || row()); await pic(f, 'lessons-new');
  // Opened at the last task with nothing done: nothing is filled.
  await x.open('last'); await until(f, 'Where you are is not what is done', async () => (await pieces()) === 'todo,read,todo,todo,todo,todo now' || pieces());
  await x.open('match'); const L = f.locator('.match-left .match-item'), R = f.locator('.match-right .match-item'); await L.nth(0).tap(); await R.nth(1).tap(); await L.nth(1).tap(); await R.nth(0).tap(); await f.locator('.frame-foot').getByRole('button', { name: 'Check' }).tap();
  await until(f, 'One is done', async () => (await pieces()) === 'todo,read,todo,todo,done now,todo' || pieces()); await pic(f, 'bar');
  await f.locator('.mobile-task-toggle').tap(); const list = f.getByRole('dialog', { name: 'Tasks' }); await list.getByText('1 of 5 tasks with answers is done').waitFor(); assert.deepEqual(await f.locator('.task-row:has(.task-done) .task-pick').allInnerTexts().then((l) => l.map((e) => e.replace(/\s+/g, ' ').trim())), ['5 Match them done']); await axe(f, 'The list of tasks on a phone'); await pic(f, 'tasks'); await list.getByRole('button', { name: 'Close' }).tap(); await list.waitFor({ state: 'detached' });
  await x.open('last'); await f.evaluate(() => window.scrollTo(0, 9999)); await f.locator('.frame-foot').getByRole('button', { name: 'Finish' }).tap(); await f.getByText('1 of 5 tasks is done.').waitFor(); await f.waitForTimeout(500);
  // The end opens at its top, whole, and its main button is the next thing to do.
  const ring = await f.locator('.le-ring').boundingBox(), bar = await f.locator('.topbar').boundingBox(); assert.equal(await f.evaluate(() => window.scrollY), 0); assert.ok(ring.y > bar.y + bar.height, 'the ring is whole'); await pic(f, 'end');
  const main = f.locator('.le-acts .btn.primary'); assert.deepEqual(await main.allInnerTexts(), ['Go to “Three gaps”']); await axe(f, 'The end of a lesson with tasks left');
  await home(); await until(f, 'The row says the same', async () => (await row()) === '1 of 5 done' || row()); await pic(f, 'lessons-part'); await f.goto(BASE); await f.locator('.lh-carry').getByText('1 of 5 tasks is done').waitFor();
  const all = () => f.locator('.lh-progress .hint').first().innerText(), before = (await all()).match(/^(\d+) of (\d+) lessons? done$/); assert.ok(before, await all());
  // The rest is checked on another device.
  await f.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs), uid = sessionStorage.mockuid; for (const id of ['gaps', 'words', 'columns', 'last']) fs[`classes/${c}/answers/${id}_${uid}`] = { learnerUid: uid, learnerId: fs[`users/${uid}`].learnerId, itemId: 'phone-lesson', taskId: id, responses: {}, checked: true, score: 0, total: 1 }; localStorage.mockfs = JSON.stringify(fs); }, s.demo.classId);
  await f.reload(); await until(f, 'One more lesson is done', async () => (await all()) === `${+before[1] + 1} of ${before[2]} ${before[2] === '1' ? 'lesson' : 'lessons'} done` || all()); await home(); await until(f, 'Done', async () => (await row()).trim() === 'Done' || row()); await axe(f, 'Lessons on a learner’s phone'); await pic(f, 'lessons-done');
  await x.open('last'); await f.locator('.frame-foot').getByRole('button', { name: 'Finish' }).tap(); await f.locator('.le').getByText('All 5 tasks are done').waitFor(); assert.deepEqual(await main.allInnerTexts(), ['Back to my class']);
  // Somebody else's file: a learner is called by their name, never by the sign-in name we made for them.
  await f.goto(`${BASE}/doc/not-hers`); await f.getByText(/You’re signed in as|You can’t open this file/).first().waitFor(); const said = await f.locator('body').innerText(); assert.doesNotMatch(said, /@/); assert.match(said, /You’re signed in as Mia/);
  await x.ctx.close();
}

/** Always something to do next: the questions are found, trying again is the main button, and handing in is one button. */
async function next(s, BASE, axe) {
  const LONG = Array.from({ length: 6 }, () => para(t('The wind moves over the water and pushes it into small waves, and a wind that blows for days makes them long and high.')));
  const TASKS = [
    ['short', { layout: 'two', afterCheck: 'retry' }, [para(t('We use the past simple with a finished time.')), { type: 'columnBreak' }, para(t('I '), gap('s1'), t(' her.')), para(t('They '), gap('s2'), t(' home.'))], { s1: G('saw'), s2: G('went') }],
    ['long', { layout: 'two' }, [...LONG, { type: 'columnBreak' }, para(t('The '), gap('l1'), t(' makes waves.')), para(t('It '), gap('l2'), t(' for days.'))], { l1: G('wind'), l2: G('blows') }],
    ['odd', {}, [pq('d1', 'odd', { words: ['cat', 'dog', 'car'] }), pq('d2', 'odd', { words: ['red', 'ten', 'blue'] }), pq('o1', 'sentences', { items: ['Then she left.', 'She woke up.'] })], { d1: { kind: 'pack', t: 'odd', k: { odd: 2 } }, d2: { kind: 'pack', t: 'odd', k: { odd: 1 } }, o1: { kind: 'pack', t: 'sentences', k: { order: [1, 0] } } }],
    ['write', {}, [{ type: 'writing', attrs: { id: 'w1', minWords: 10 } }], { w1: { kind: 'writing', model: '' } }],
  ];
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style }), { f } = x, foot = f.locator('.frame-foot'), button = (name) => foot.getByRole('button', { name, exact: true });
    await f.evaluate(([tasks, c]) => {
      const fs = JSON.parse(localStorage.mockfs), at = `classes/${c}/items/phone-lesson`; for (const k in fs) if (k.startsWith(at + '/tasks/')) delete fs[k];
      tasks.forEach(([id, more, content, key], i) => { fs[`${at}/tasks/${id}`] = { kind: 'task', title: id, instructions: 'Read and answer.', order: i, hidden: false, locked: false, content: { type: 'doc', content }, ...more }; fs[`${at}/tasks/${id}/private/key`] = key; });
      fs[at].taskCount = tasks.length; localStorage.mockfs = JSON.stringify(fs);
    }, [TASKS, s.demo.classId]);
    const open = async (id) => { await f.goto(`${BASE}/learn/phone-lesson?task=${id}`); await f.locator('.task-frame .task-title', { hasText: id }).waitFor(); await f.locator('.task-frame .task-body').first().waitFor(); };
    // A short text stands above its questions. With a wrong answer and another try allowed, trying again is the main button.
    await open('short'); await f.locator('.gap-input').first().waitFor(); assert.equal(await f.getByRole('tab').count(), 0, `${style}: a short text has no tabs`); await f.getByText('We use the past simple').waitFor(); await pic(f, `next-short-${style}`);
    await f.locator('.gap-input').first().fill('saw'); await f.locator('.gap-input').nth(1).fill('goed'); await button('Check').tap(); await button('Try the wrong ones again').waitFor(); assert.ok((await wide(button('Try the wrong ones again'))).main);
    await button('Try the wrong ones again').tap(); await f.locator('.gap-input').last().fill('went'); await button('Check').tap(); await foot.getByText('Both right').waitFor(); assert.equal(await foot.locator('.foot-tick').isVisible(), true); await button('Next task').waitFor(); await pic(f, `next-right-${style}`);
    // A long text has tabs, and the main button goes to the questions until they have been seen.
    await open('long'); const go = button('Go to the questions'); await go.waitFor(); assert.ok((await wide(go)).main); assert.equal(await button('Check').count(), 0, `${style}: Check waits until the questions have been seen`); assert.ok((await f.getByRole('tab').first().boundingBox()).height >= 44); await pic(f, `next-long-${style}`);
    if (style === 'adult') await axe(f, 'A long text on a phone');
    // The button changes with the questions: at no moment are both there, or a quick second tap would press the wrong thing.
    await f.evaluate(() => { window.__both = 0; new MutationObserver(() => { if (document.querySelector('.task-frame .gap-input') && [...document.querySelectorAll('.frame-foot button')].some((b) => b.textContent === 'Go to the questions')) window.__both++; }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await go.tap(); await f.locator('.gap-input').first().waitFor(); assert.equal(await go.count(), 0, `${style}: “Go to the questions” is still there beside the questions`); assert.equal(await f.evaluate(() => window.__both), 0, `${style}: “Go to the questions” stayed for a moment beside the questions`); await f.getByRole('tab', { name: 'Text' }).tap(); await button('Check').waitFor(); await f.getByRole('tab', { name: /Questions/ }).tap();
    // What is empty is found from the other tab too.
    await f.locator('.gap-input').first().fill('wind'); await f.getByRole('tab', { name: 'Text' }).tap(); await button('Check').tap(); await button('Go back').tap(); await until(f, 'It goes to the empty gap', async () => f.evaluate(() => document.activeElement?.closest('[data-qid]')?.dataset.qid === 'l2'));
    await open('odd'); const hints = f.getByText('Tap the one that is different.'); await hints.first().waitFor(); assert.deepEqual(await hints.evaluateAll((l) => l.map((e) => e.getClientRects().length > 0)), [true, false], 'said once'); assert.ok((await f.getByRole('button', { name: 'Move down' }).first().boundingBox()).width >= 44); assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await pic(f, `next-odd-${style}`);
    // Writing on the last task: the words are counted, going on writing is the coloured answer, and there is one way to hand in.
    await open('write'); await f.locator('.writing-q textarea').fill('We went to the sea.'); await foot.getByText('5 of 10 words').waitFor(); await f.waitForTimeout(900); assert.equal(await button('Finish').count(), 0, `${style}: Hand in stands alone`); await pic(f, `next-write-${style}`);
    await button('Hand in').tap(); const ask = f.getByRole('dialog'); await ask.waitFor(); assert.ok((await wide(ask.getByRole('button', { name: 'Keep writing' }))).main); assert.equal((await wide(ask.getByRole('button', { name: 'Hand in now' }))).main, false); await pic(f, `next-ask-${style}`);
    await ask.getByRole('button', { name: 'Hand in now' }).tap(); await button('Finish').waitFor(); assert.ok((await wide(button('Finish'))).main); await x.ctx.close();
  }
}

/** Around the lesson: Home says what to do first, joining says what to check, and a set of cards says what each way is. */
async function around(s, BASE, axe) {
  const item = await s.p.evaluate(async (d) => {
    const { addItem } = await import('/src/lib/classes.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts');
    const words = [['put off', 'do something later'], ['look after', 'take care of'], ['give up', 'stop trying'], ['take off', 'leave the ground'], ['run out of', 'have no more'], ['set off', 'start a journey'], ['find out', 'get information']];
    const deck = { setId: 'truth', title: 'Phrasal verbs', copiedAt: Date.now(), cfg: { fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' }, cards: words.map(([word, meaning], i) => ({ id: 'c' + i, order: i, f: { word, meaning } })) };
    const id = await addItem(d.classId, null, 'Phrasal verbs', 0, 'flashcards', null, { deck, deckUse: { ways: ['flashcards', 'learn', 'write', 'match'], who: 'individual', ask: 'back' }, hidden: false });
    await updateDoc(doc({}, 'classes', d.classId, 'items', id), { hidden: false }); return id;
  }, s.demo);
  const x = await learner(s, BASE), { f } = x, top = async (l) => (await l.boundingBox()).y;
  // Begun work is first on Home, in the first half of the screen, and nobody is asked for a picture straight after finishing.
  await x.open('gaps'); await f.locator('.gap-input').first().fill('went'); await f.locator('.frame-foot').getByRole('button', { name: 'Check' }).tap(); await f.locator('.frame-foot').getByRole('button', { name: 'Check now' }).tap(); await f.locator('.frame-foot .score').waitFor();
  await f.goto(`${BASE}/learn/phone-lesson?end=1`); await f.locator('.le-ring').waitFor();
  await f.goto(BASE); const carry = f.locator('.lh-carry'); await carry.waitFor(); await f.waitForTimeout(1200); assert.equal(await f.getByRole('dialog').count(), 0, 'no picture to choose now'); assert.ok(await top(carry) < 400, `Carry on is at ${await top(carry)}`); await axe(f, 'Home with work begun, on a phone'); await pic(f, 'around-home');
  // A live lesson: its name has a whole line, and the button is under it.
  await f.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs); fs[`classes/${c}/live/state`] = { teaching: true, itemId: 'phone-lesson', taskId: 'gaps', teacherName: 'Arda', picked: null, startedAt: Date.now() }; localStorage.mockfs = JSON.stringify(fs); }, s.demo.classId);
  await f.reload(); const live = f.locator('.live-card', { hasText: 'Live now' }); await live.waitFor(); const said = await live.getByText('By the sea').boundingBox(), join = await live.getByRole('link', { name: 'Join lesson' }).boundingBox(); assert.ok(join.y >= said.y + said.height, 'Join is under the name'); assert.ok(join.width > 250); await pic(f, 'around-live');
  // The cards: Practise first, a few words for each other way, and every tile of a race in view.
  await f.goto(`${BASE}/learn/${item}`); await f.getByRole('heading', { name: 'Other ways to study' }).waitFor(); await f.getByText('Choose the answer, then write it').waitFor(); await axe(f, 'Ways to study on a phone'); await pic(f, 'around-ways');
  // The lesson starts while they study: its button can be read here too, over the cards' own colour.
  for (const teaching of [false, true]) { await f.evaluate(async ({ c, teaching }) => { const fire = await import('/test/mock/firestore.ts'); await fire.setDoc(fire.doc({}, 'classes', c, 'live', 'state'), { teaching, itemId: 'phone-lesson', taskId: 'gaps', teacherName: 'Arda', picked: null, startedAt: Date.now() }); }, { c: s.demo.classId, teaching }); await f.waitForTimeout(600); }
  const news = f.getByRole('status', { name: 'The lesson has started' }); await news.getByRole('button', { name: 'Join', exact: true }).waitFor(); await axe(f, 'The lesson starts while they study cards'); await news.getByRole('button', { name: 'Later', exact: true }).tap(); await news.waitFor({ state: 'detached' });
  await f.locator('.st-mode', { hasText: 'Match' }).tap(); await f.getByRole('button', { name: 'Start', exact: true }).tap(); await f.locator('.st-tile').first().waitFor(); const last = await f.locator('.st-tile').last().boundingBox(); assert.equal(await f.locator('.st-tile').count(), 12); assert.ok(last.y + last.height <= 844, `the last tile ends at ${last.y + last.height}`); await pic(f, 'around-pairs');
  // Practise counts its questions down, one for each answer.
  await f.goto(`${BASE}/learn/${item}`); await f.locator('.st-go').tap(); const left = async () => Number((await f.locator('.fl-left').innerText()).match(/^(\d+) questions left/)?.[1]); await f.locator('.fl-left').waitFor(); const before = await left(); assert.ok(before > 7, `${before}`);
  await f.getByRole('button', { name: 'Turn it over', exact: true }).tap(); await f.getByRole('button', { name: 'I know it', exact: true }).tap(); await until(f, 'One fewer', async () => (await left()) === before - 1 || left()); await pic(f, 'around-practise'); await x.ctx.close();
}

// With TRUTH_SHOTS, a journey that fails leaves a picture of each page.
const shown = (run) => async (s, ...rest) => { try { await run(s, ...rest); } catch (e) { if (process.env.TRUTH_SHOTS) for (const [i, p] of s.ctx.browser().contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: `${process.env.TRUTH_SHOTS}/failed-${run.name}-${i}.png`, timeout: 5000 }).catch(() => {}); throw e; } };
export const learnerTruthJourneys = {
  'A learner is told the truth: an exam goes on part by part, and what is empty is opened before it is handed in': shown(exam),
  'A learner is told the truth: green is only for their own right answers, and the rest says “The answer”': shown(answers),
  'A learner is told the truth: the next thing to do is the main button, and the questions are easy to find': shown(next),
  'A learner is told the truth: Home, a live lesson, joining it and a set of cards say what to do first': shown(around),
  'A learner is told the truth: one count of done tasks in the lesson, at its end and on Home': shown(count),
};
