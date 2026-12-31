// Marks, averages and “learnt” words say only what the work shows:
//  - self-practice with No checking: writing a learner has finished is in To mark, and the mark the teacher gives is in the
//    results and the averages. The learner's own pages say what they said before;
//  - questions left empty are named, never “No question was a problem for the class”;
//  - an average says how many pieces of work it is from, and nobody “Needs help” because of one or two;
//  - a flashcard moves up one step a day at most, and is known after right answers on two different days.
// Run: node test/marks-shown.mjs [--only=part of the name] [--shots=folder]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const port = Number(process.env.SMOKE_PORT || 6612), base = `http://127.0.0.1:${port}`;
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const only = arg('only')?.toLowerCase(), shots = arg('shots');
if (shots) await mkdir(shots, { recursive: true });
const DAY = 86_400_000;
const load = async (file) => {
  const out = await build({ stdin: { contents: `export * from '${file}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', write: false, logLevel: 'error' });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { try { if (await f()) return; } catch (e) { last = e; } } assert.fail(what + (last ? ': ' + last.message : '')); };
const para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t }), gap = (id) => ({ type: 'gap', attrs: { id } });

// ------------------------------------------------------------------ flashcards, without a browser

let seq = 0;
const answer = (o) => ({ id: 'q' + ++seq, card: 'c', mode: 'learn', kind: 'written', dir: 'back', help: 'none', out: 'right', ...o });
// Ten in the morning, so an hour more is still the same day wherever this runs.
const t0 = new Date(2026, 11, 18, 10).getTime();

const plain = {
  async 'a new word that is right five times in one sitting comes back the next day, and is not known yet'() {
    const { applyAttempt, statusOf } = await load('./src/flash/evidence.ts'), { whenLabel } = await load('./src/flash/review.ts');
    let p;
    for (let n = 0; n < 5; n++) p = applyAttempt(p, answer(), t0 + n * 60_000);
    assert.equal(p.box, 1, 'it went up more than one step in a day');
    assert.equal(whenLabel(p.due, t0 + 5 * 60_000), 'tomorrow');
    assert.equal(statusOf(p), 'learning', 'five minutes were enough to call it known');
    // The next day it is right once: known, and one step up.
    p = applyAttempt(p, answer(), t0 + DAY);
    assert.deepEqual([p.box, statusOf(p), whenLabel(p.due, t0 + DAY)], [2, 'known', 'in 3 days']);
    for (let n = 1; n < 4; n++) p = applyAttempt(p, answer({ kind: 'self', out: 'easy' }), t0 + DAY + n * 60_000);
    assert.equal(p.box, 2, 'Easy took it up again on the same day');
  },
  async 'a wrong answer starts the days again, and a word missed today still comes back tomorrow'() {
    const { applyAttempt, statusOf } = await load('./src/flash/evidence.ts');
    let p = applyAttempt(undefined, answer(), t0);
    p = applyAttempt(p, answer({ out: 'wrong' }), t0 + DAY);
    assert.deepEqual([p.box, p.due], [0, t0 + DAY]);
    p = applyAttempt(p, answer(), t0 + DAY + 1000);
    assert.deepEqual([p.box, p.due, statusOf(p)], [1, t0 + 2 * DAY + 1000, 'learning']);
    p = applyAttempt(p, answer(), t0 + 2 * DAY);
    assert.equal(statusOf(p), 'known');
    // “I was right” is the same answer: pressed twice, it still counts for one day and one step.
    const slip = answer({ out: 'wrong' });
    let q = applyAttempt(applyAttempt(undefined, answer(), t0), slip, t0 + DAY);
    for (let n = 0; n < 2; n++) q = applyAttempt(q, { ...slip, ov: true }, t0 + DAY + n);
    assert.deepEqual([q.box, statusOf(q), q.seen], [2, 'known', 2]);
    // Saying “I know it” on two days shows nothing yet.
    const said = [0, 1, 2].reduce((x, n) => applyAttempt(x, answer({ kind: 'self', out: 'know' }), t0 + n * DAY), undefined);
    assert.equal(statusOf(said), 'learning');
  },
  async 'progress saved before is never lost or lowered'() {
    const { applyAttempt, statusOf } = await load('./src/flash/evidence.ts'), tally = { r: 0, w: 0 };
    // Two right answers in a row were enough before: still known, and after another right answer too.
    const before = { box: 5, due: t0 + 30 * DAY, right: 5, wrong: 0, seen: 5, last: t0 - 3 * DAY, ev: { conf: tally, assisted: { r: 2, w: 0 }, unaided: { r: 3, w: 0 }, near: 0, skipped: 0, override: 0, streak: 5 }, log: [{ id: 'z', at: t0 - 3 * DAY, mode: 'learn', kind: 'written', dir: 'back', help: 'none', out: 'right', b0: 4, s0: 4 }] };
    assert.equal(statusOf(before), 'known');
    const more = applyAttempt(before, answer(), t0);
    assert.deepEqual([more.box, statusOf(more), more.seen], [5, 'known', 6]);
    // A card from before answers were kept one by one, known by its box, stays known when it is right again.
    const old = { box: 3, due: t0, right: 4, wrong: 0, seen: 4, last: t0 - 9 * DAY };
    const again = applyAttempt(old, answer(), t0);
    assert.deepEqual([again.box, statusOf(again)], [4, 'known']);
    // Right once before: one more day makes it known.
    const once = { box: 1, due: t0, right: 1, wrong: 0, seen: 1, last: t0 - DAY, ev: { conf: tally, assisted: tally, unaided: { r: 1, w: 0 }, near: 0, skipped: 0, override: 0, streak: 1 }, log: [{ id: 'y', at: t0 - DAY, mode: 'learn', kind: 'written', dir: 'back', help: 'none', out: 'right', b0: 0, s0: 0 }] };
    assert.equal(statusOf(applyAttempt(once, answer(), t0)), 'known');
  },

  // ---------------------------------------------------------------- questions left empty
  async 'questions left empty are counted, with how many left each'() {
    const { leftEmpty, practiseAgain } = await load('./src/lib/practiseAgain.ts');
    const task = { id: 't1', kind: 'task', title: 'Past simple', instructions: 'Complete the sentences.', content: { type: 'doc', content: [
      para(text('Yesterday I '), gap('g1'), text(' home.')), para(text('She '), gap('g2'), text(' a cake.')), { type: 'match', attrs: { id: 'm', left: ['make', 'do'], right: ['a cake', 'homework'] } }, { type: 'writing', attrs: { id: 'w1' } },
    ] }, key: { g1: { kind: 'gap', answers: ['went'] }, g2: { kind: 'gap', answers: ['made'] }, m: { kind: 'match', map: [0, 1] }, w1: { kind: 'writing' } } };
    const said = (n, responses, more = {}) => ({ itemId: 'i1', taskId: 't1', learnerUid: 'u' + n, learnerId: 'l' + n, checked: true, responses, ...more });
    const all = { item: { id: 'i1', type: 'practice' }, tasks: [task], uids: ['u0', 'u1', 'u2', 'u3'], answers: [
      said(0, { g1: 'went', g2: '', m: [0, 1], w1: 'My day' }), said(1, { g1: 'went', m: [0, null], w1: '' }), said(2, { g1: 'goed', g2: 'made', m: [0, 1], w1: 'My day' }), said(3, {}, { checked: false }),
    ] };
    assert.deepEqual(practiseAgain(all).points, [], 'a question left empty is still not a mistake');
    assert.deepEqual(leftEmpty(all).map((q) => [q.question, q.task, q.n, q.of]), [
      ['She ____ a cake.', 'Past simple', 2, 3], ['do', 'Past simple', 1, 3], ['Complete the sentences.', 'Past simple', 1, 3],
    ]);
    assert.deepEqual(leftEmpty({ ...all, answers: [all.answers[2]] }), []);
  },
};

// ------------------------------------------------------------------ in the browser, with Firebase simulated

const shot = async (p, name) => { if (shots) { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${name}.png` }); } };
const store = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
/** The demo class with only these items and answers in it. Its learners: Mia first. */
const clear = (p, d, items) => p.evaluate(({ d, items }) => {
  const fs = JSON.parse(localStorage.mockfs), root = `classes/${d.classId}`, was = fs[`${root}/items/${d.itemId}`];
  for (const k of Object.keys(fs)) if (k.startsWith(`${root}/answers/`) || k.startsWith(`${root}/items/`) || k.startsWith(`${root}/feedbackChecks/`) || k.startsWith(`${root}/attendance/`)) delete fs[k];
  items.forEach(({ id, type = 'practice', title, tasks, own, ...more }, order) => {
    fs[`${root}/items/${id}`] = { ...was, type, title, order, topicId: null, hidden: false, locked: false, schedule: null, due: null, taskCount: tasks.length, ...more,
      ...(own ? { work: { of: id, n: tasks.length, units: tasks.map((t, n) => ({ t: [`${id}-${n}`], own })) } } : {}) };
    tasks.forEach((t, n) => {
      fs[`${root}/items/${id}/tasks/${id}-${n}`] = { kind: 'task', title: t.title, instructions: t.instructions ?? 'Answer.', order: n, hidden: false, locked: false, ...(own ? { afterCheck: 'none' } : {}), content: { type: 'doc', content: t.content } };
      fs[`${root}/items/${id}/tasks/${id}-${n}/private/key`] = t.key ?? {};
    });
  });
  localStorage.mockfs = JSON.stringify(fs);
  return Object.entries(fs).filter(([k]) => k.startsWith(`${root}/learners/`) && k.split('/').length === 4).map(([k, v]) => ({ id: k.split('/')[3], uid: v.authUid, name: v.displayName })).sort((a, b) => (b.name.startsWith('Mia') ? 1 : 0) - (a.name.startsWith('Mia') ? 1 : 0) || a.name.localeCompare(b.name));
}, { d, items });
const answers = (p, d, list) => p.evaluate(({ d, list }) => {
  const fs = JSON.parse(localStorage.mockfs);
  for (const { l, itemId, taskId, ...a } of list) fs[`classes/${d.classId}/answers/${taskId}_${l.uid}`] = { itemId, taskId, learnerUid: l.uid, learnerId: l.id, learnerName: l.name, checked: true, submittedAt: Date.now() - 6e5, updatedAt: { __ts: Date.now() - 6e5 }, ...a };
  localStorage.mockfs = JSON.stringify(fs);
}, { d, list });
const reports = async (p, d) => { await p.goto(`${base}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).waitFor({ timeout: 60000 }); };
const TEST = { title: 'A message to a friend', instructions: 'Complete the sentence, then write to a friend.', content: [para(text('Last week I '), gap('g1'), text(' to Izmir.')), { type: 'writing', attrs: { id: 'w1', points: 20, rubric: 'none', criteria: [], prompt: 'Write to a friend about a trip.' } }], key: { g1: { kind: 'gap', answers: ['went'] }, w1: { kind: 'writing' } } };

const journeys = {
  async 'writing finished with No checking is in To mark, and its mark is in the results and the averages'(s) {
    const { p, ctx, demo: d } = s, [mia] = await clear(p, d, [{ id: 'test', title: 'Unit 4 test', tasks: [TEST], own: 2 }]);
    const path = `classes/${d.classId}/answers/test-0_${mia.uid}`, tab = p.getByRole('tab', { name: /^To mark/ });
    const M = await ctx.newPage(); await M.setViewportSize({ width: 1280, height: 900 });
    await M.goto(`${base}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    const home = async () => { await M.goto(base); await M.getByText('Unit 4 test').first().waitFor(); await M.waitForTimeout(1500); return (await M.locator('main').innerText()).replace(/\s+/g, ' '); };
    await M.goto(`${base}/learn/test?task=test-0`);
    const gapBox = M.locator('.gap-input').first(), box = M.locator('.writing-q textarea');
    await box.waitFor({ timeout: 60000 }); await box.fill('Dear Anna, last week I went to the sea with my family.');
    await until(M, 'the writing is not saved', async () => !!(await store(M, path))?.responses?.w1);
    // Half of the task is done: nothing waits for the teacher.
    const quiet = () => p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); fs[k] = { ...fs[k], updatedAt: { __ts: Date.now() - 10 * 60000 } }; localStorage.mockfs = JSON.stringify(fs); }, path);
    await quiet(); await reports(p, d); await p.waitForTimeout(2500);
    assert.equal((await tab.innerText()).trim(), 'To mark', 'work that isn’t finished is already in To mark');
    await gapBox.fill('went'); await gapBox.blur();
    await until(M, 'the gap is not saved', async () => !!(await store(M, path))?.responses?.g1);
    await M.waitForTimeout(1500); const before = await home(), page = async () => { await M.goto(`${base}/learn/test?task=test-0`); await box.waitFor(); await M.waitForTimeout(1500); return (await M.locator('main').innerText()).replace(/\s+/g, ' '); }, taskBefore = await page();
    await quiet();
    // The class counts it before anybody opens it: Classes, and Home.
    await p.goto(`${base}/classes`);
    await until(p, 'Classes doesn’t say that there is work to mark', async () => /1 to mark/.test(await p.locator('main').innerText()));
    await reports(p, d);
    await until(p, 'the writing is not in To mark', async () => /To mark\s*1/.test(await tab.innerText()));
    await shot(p, '1-results-before-marking');
    assert.equal(await home(), before, 'Mia’s Home says something new because her work waits to be marked');
    assert.equal(await page(), taskBefore, 'Mia’s task says something new because her work waits to be marked');
    await tab.click(); const row = p.locator('.rp-marks button').filter({ hasText: 'Unit 4 test' }).first(); await row.waitFor(); await shot(p, '1-to-mark');
    await row.click(); await p.locator('.mark-box').waitFor(); await p.getByLabel(/^Mark, out of/).fill('14');
    await p.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click();
    await until(p, 'the mark is not saved', async () => (await store(p, path)).marks?.w1?.score === 14);
    await until(p, 'it still waits', async () => (await tab.innerText()).trim() === 'To mark' && !(await store(p, path)).waiting);
    // The learner's row, the lesson's results and the learner's page.
    await reports(p, d); const mine = p.locator('.rp-results tr, .rp-table tr').filter({ hasText: mia.name }).first();
    await until(p, 'the mark is not in Mia’s row', async () => /70%\s*from 1 piece of work[^]*70%/.test(await mine.innerText()));
    await shot(p, '1-results-after-marking');
    await p.locator('.rp-results').getByRole('button', { name: /Unit 4 test/ }).first().click();
    await until(p, 'the lesson’s results don’t say 14 of 20', async () => /14\s*(\/|of)\s*20/.test(await p.locator('.rp-table').first().innerText()) && /Marked/.test(await p.locator('.rp-table').first().innerText()));
    // Mia's pages say what they said before the mark counted.
    assert.equal(await home(), before, 'the mark is on Mia’s Home, where it wasn’t shown before'); await M.close();
    // Writing she takes out again doesn't wait for anybody.
    await p.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); fs[k] = { ...fs[k], marks: {}, waiting: true, responses: { g1: 'went', w1: '' } }; localStorage.mockfs = JSON.stringify(fs); }, path);
    await reports(p, d); await until(p, 'an empty text waits to be marked', async () => { const a = await store(p, path); return !a.toMark?.length && !a.waiting; });
  },

  async 'the results of a lesson name the questions left empty'(s) {
    const { p, demo: d } = s, words = ['went', 'saw', 'ate'], places = ['to the sea', 'a film', 'some fish'];
    const task = { title: 'Last weekend', instructions: 'Complete the sentences.', content: words.map((_, n) => para(text('Last weekend we '), gap('g' + n), text(` ${places[n]}.`))), key: Object.fromEntries(words.map((w, n) => ['g' + n, { kind: 'gap', answers: [w] }])) };
    const learners = await clear(p, d, [{ id: 'week', title: 'Last weekend', tasks: [task] }]);
    assert.ok(learners.length >= 3, 'the demo class has too few learners');
    await answers(p, d, learners.slice(0, 3).map((l, n) => ({ l, itemId: 'week', taskId: 'week-0', responses: { g0: 'went', g1: n < 2 ? '' : 'saw', g2: n ? 'ate' : '' }, score: [1, 2, 3][n], total: 3 })));
    await reports(p, d); await p.locator('.rp-results').getByRole('button', { name: /Last weekend/ }).first().click();
    const part = p.getByRole('region', { name: 'What to practise again' }), words_ = async () => (await part.innerText()).replace(/\s+/g, ' ');
    await until(p, 'nothing is said about the questions', async () => !/One moment/.test(await words_()));
    await part.scrollIntoViewIfNeeded(); await shot(p, '2-left-empty');
    assert.doesNotMatch(await words_(), /No question was a problem/);
    assert.match(await words_(), /some were left empty\. Left empty Last weekend we ____ a film\. Last weekend 2 of 3 learners Last weekend we ____ some fish\. Last weekend 1 of 3 learners/);
  },

  async 'an average says what it is from, and one or two pieces of work never say “Needs help”'(s) {
    const { p, ctx, demo: d } = s, ids = ['one', 'two', 'three'], task = { title: 'Words', content: [para(text('We '), gap('g'), text(' home.'))], key: { g: { kind: 'gap', answers: ['went'] } } };
    const [a, b, c] = await clear(p, d, ids.map((id) => ({ id, title: `Unit ${id}`, tasks: [task] })));
    const low = (l, n) => ids.slice(0, n).map((itemId) => ({ l, itemId, taskId: itemId + '-0', responses: { g: 'x' }, score: 1, total: 4 }));
    await answers(p, d, [...low(a, 2), ...low(b, 3), ...low(c, 1)]);
    await reports(p, d); const row = (l) => p.locator('.rp-table tr').filter({ hasText: l.name }).first();
    await until(p, 'the table doesn’t say what the average is from', async () => /25%\s*from 2 pieces of work/.test(await row(a).innerText()) && /from 3 pieces of work/.test(await row(b).innerText()) && /from 1 piece of work/.test(await row(c).innerText()));
    await shot(p, '3-averages');
    const f = await ctx.newPage(); await f.setViewportSize({ width: 390, height: 844 });
    await f.goto(`${base}/dev.html?as=teacher`); await f.waitForFunction(() => window.__mockDone); await f.goto(`${base}/class/${d.classId}?tab=reports`);
    const item = (l) => f.locator('.pc-list li').filter({ hasText: l.name }).first(); await item(a).waitFor({ timeout: 60000 });
    await shot(f, '3-averages-phone');
    assert.match(await item(b).innerText(), /Needs help/); for (const l of [a, c]) assert.doesNotMatch(await item(l).innerText(), /Needs help/);
    assert.match(await item(a).innerText(), /25%\s*average\s*from 2 pieces of work/);
    assert.ok((await f.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, 'the list is wider than the phone');
    await item(a).locator('button').first().click(); await f.getByText('average from 2 pieces of work', { exact: true }).waitFor(); await shot(f, '3-one-learner-phone');
    assert.equal(await f.getByText('Needs help', { exact: true }).count(), 0);
  },

  async 'eight new words practised in one sitting are right today, not learnt, and come back tomorrow'(s) {
    const { p } = s, words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying'], ['put off', 'do it later']];
    const id = await p.evaluate(async (words) => {
      const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts'), id = 'days' + Date.now();
      const flash = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };
      await setDoc(doc({}, 'sharedDocs/' + id), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title: 'Phrasal verbs', path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
      for (const [i, c] of words.entries()) await setDoc(doc({}, `sharedDocs/${id}/cards/c${i}`), { order: i, f: { word: c[0], meaning: c[1] } });
      return id;
    }, words);
    await p.goto(`${base}/doc/${id}`); await p.locator('.fl-row[data-card]').nth(3).waitFor({ timeout: 60000 });
    await p.getByRole('button', { name: 'Practise', exact: true }).first().click(); await p.locator('.fl-q').waitFor();
    const other = Object.fromEntries(words.flatMap(([a, b]) => [[a, b], [b, a]])), clean = async (q) => (await p.locator(q).first().innerText()).trim();
    for (let n = 0; n < 60 && !(await p.locator('.fl-sum').count()); n++) {
      const kind = /k-(\w+)/.exec(await p.locator('.fl-q').getAttribute('class'))?.[1];
      if (kind === 'flip') { await p.getByRole('button', { name: 'Turn it over', exact: true }).click(); await p.getByRole('button', { name: 'I know it', exact: true }).click(); }
      else if (kind === 'choose') { await p.locator('.st-opt').filter({ hasText: other[await clean('.fl-ask')] }).click(); await p.getByRole('button', { name: 'Continue', exact: true }).click(); }
      else { await p.getByLabel('Your answer').fill(other[await clean('.fl-hint-m')]); await p.getByRole('button', { name: 'Check', exact: true }).click(); await p.getByRole('button', { name: 'Continue', exact: true }).click(); }
      await p.waitForTimeout(80);
    }
    const end = (await p.locator('.fl-sum').innerText()).replace(/\s+/g, ' '); await shot(p, '4-end-of-practice');
    assert.doesNotMatch(end, /learnt/i, 'a few minutes were enough to say learnt'); assert.match(end, /Your next review is tomorrow/); assert.match(end, /Right today/);
    const cards = Object.values((await store(p, `sharedDocs/${id}/study/teacher1`)).cards);
    assert.deepEqual(cards.map((c) => c.box), [1, 1, 1, 1]);
  },
};

// ------------------------------------------------------------------ run

const pick = (list) => Object.entries(list).filter(([n]) => !only || n.toLowerCase().includes(only));
let bad = 0;
const run = async (name, f) => { const at = Date.now(); try { await f(); console.log(`ok   ${name} (${Math.round((Date.now() - at) / 100) / 10} s)`); } catch (e) { bad++; console.log(`FAIL ${name}\n     ${e.stack?.split('\n').slice(0, 6).join('\n     ')}`); } };
for (const [name, f] of pick(plain)) await run(name, f);
if (pick(journeys).length) {
  const up = () => fetch(base).then((r) => r.ok, () => false);
  const vite = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 400 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
  const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  try {
    for (const [name, f] of pick(journeys)) await run(name, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }), p = await ctx.newPage(), crashed = [];
      ctx.on('page', (x) => x.on('pageerror', (e) => crashed.push(e.message))); p.on('pageerror', (e) => crashed.push(e.message));
      let demo;
      for (let i = 0; !demo; i++) try { await p.goto(`${base}/dev.html?seed&as=teacher`); await p.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 120000 }); demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo)); } catch (e) { if (i > 3) throw e; }
      await p.waitForTimeout(1000); await p.goto(`${base}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone); demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
      try { await f({ p, ctx, demo }); assert.deepEqual(crashed, [], 'the page crashed'); } catch (e) { if (shots) for (const [n, x] of ctx.pages().entries()) await x.screenshot({ path: `${shots}/FAILED-${n}-${name.slice(0, 20)}.png` }).catch(() => {}); throw e; } finally { await ctx.close(); }
    });
  } finally { await browser.close(); vite?.kill(); }
}
console.log(bad ? `${bad} failed` : 'All passed');
process.exit(bad ? 1 : 0);
