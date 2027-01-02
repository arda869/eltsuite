// A learner's writing and files opened again after handing in, and answering on a keyboard, a phone and offline: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p, path) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), path);
export const asLearner = async (ctx, BASE, size) => {
  const p = await ctx.newPage(); if (size) await p.setViewportSize(size);
  await p.goto(`${BASE}/dev.html?as=Mia`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
export const practice = (p, d, id, tasks) => p.evaluate(({ d, id, tasks }) => {
  const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${id}`;
  fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'At home', type: 'practice', order: 95, hidden: false, locked: false, topicId: null, schedule: null, due: null, taskCount: tasks.length };
  tasks.forEach((t, n) => {
    fs[`${at}/tasks/${id}-${n}`] = { kind: 'task', title: t.title, instructions: 'Answer.', order: n, hidden: false, locked: false, content: { type: 'doc', content: t.content } };
    fs[`${at}/tasks/${id}-${n}/private/key`] = t.key ?? {};
  });
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, tasks });
const letter = { title: 'A letter', content: [{ type: 'writing', attrs: { id: 'w', points: 10, rubric: 'none', criteria: [], prompt: 'Write to a friend.' } }] };
const poster = { title: 'A poster', content: [{ type: 'upload', attrs: { id: 'u', kinds: ['any'], maxMB: 5, maxFiles: 2, note: '' } }] };

async function newVersion(s, BASE) {
  const { p: T, ctx, demo: d } = s, answers = `classes/${d.classId}/answers/home-`;
  await practice(T, d, 'home', [letter, poster]);
  const M = await asLearner(ctx, BASE), work = async (n) => (await store(M, answers + n))[0];
  M.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  const box = M.locator('.writing-q textarea'), handIn = M.getByRole('button', { name: 'Hand in', exact: true }), again = M.getByRole('button', { name: 'Do it again', exact: true });
  const toMark = async () => { await T.goto(`${BASE}/class/${d.classId}?tab=reports`); await T.getByRole('tab', { name: /^To mark/ }).click({ timeout: 30000 }); };
  const open = async (words) => { await toMark(); await T.locator('.rp-marks button').filter({ hasText: words }).first().click(); await T.locator('.mark-box').waitFor(); };
  const done = () => T.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click();
  await M.goto(`${BASE}/learn/home?task=home-0`); await box.fill('Dear Anna, I goed to Izmir.');
  await handIn.click(); await again.waitFor();

  // Marked, with a note on a word.
  await open('At home');
  await T.getByLabel(/^Mark, out of/).fill('7'); await T.getByLabel('A comment for the learner').fill('Check the past.');
  await done(); await until(T, 'the mark is not saved', async () => (await work(0)).marks?.w?.score === 7);
  const uid = (await work(0)).learnerUid;
  await T.evaluate(async ({ d, uid }) => {
    const { addAnnotation } = await import('/src/lib/annotations.ts');
    await addAnnotation(d.classId, { taskId: 'home-0', target: 'answer', qid: 'w', learnerUid: uid, start: 13, end: 17, quote: 'goed', kind: 'code', code: 'T', visibility: 'private', replies: [] }, 'home');
  }, { d, uid });
  await M.locator('.am-coded').filter({ hasText: 'goed' }).waitFor();

  // Do it again keeps the words, and the mark goes with the version it was for.
  await again.click(); await box.waitFor();
  assert.equal(await box.inputValue(), 'Dear Anna, I goed to Izmir.', 'Do it again emptied the writing');
  const old = M.locator('.ver-old'), last = M.locator('.wr-last'); await M.locator('.wr-last-b').click(); await last.waitFor();
  assert.match(await last.innerText(), /You wrote this last time · .+\n[\s\S]*7 \/ 10[\s\S]*Check the past\./);
  assert.equal(await M.locator('.writing-q .t-mark').count(), await last.locator('.t-mark').count(), 'the mark is shown for the new words');
  if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT + '-again.png' });
  await M.reload(); await box.waitFor(); assert.equal(await box.inputValue(), 'Dear Anna, I goed to Izmir.');
  await box.fill('Hello Ben, my sister cooked for all of us.');
  await until(M, 'the new words are not saved', async () => /Ben/.test((await work(0)).responses?.w));
  assert.equal((await work(0)).handedIn?.responses.w, 'Dear Anna, I goed to Izmir.'); assert.equal((await work(0)).marks.w.score, 7);

  // Handed in: it waits for the teacher, and the old mark and notes are only on the earlier version.
  await handIn.click(); await again.waitFor();
  assert.equal((await work(0)).waiting, true, 'the new version does not wait for a mark');
  await M.getByText('Your teacher has it', { exact: false }).first().waitFor();
  assert.equal(await M.locator('.writing-q .t-mark, .writing-q .am-coded').count(), 0, 'the old mark or notes are shown on the new words');
  await old.getByRole('button').click(); await old.locator('.am-coded').filter({ hasText: 'goed' }).waitFor();
  if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT + '-new.png' });
  await open('At home');
  const paper = T.locator('.mark-paper');
  assert.match(await paper.locator('.wr-teacher .am-text').innerText(), /^Hello Ben/); assert.equal(await paper.locator('.am-coded').count(), 0);
  assert.equal(await T.getByLabel(/^Mark, out of/).inputValue(), '', 'the old mark is filled in for the new version');
  await paper.locator('.ver-old button').first().click(); await paper.locator('.ver-old .am-coded').waitFor();
  assert.match(await paper.locator('.ver-old').innerText(), /Earlier version · .+ · 7 \/ 10[\s\S]*Check the past\./);
  if (process.env.SMOKE_SHOT) await T.screenshot({ path: process.env.SMOKE_SHOT + '-teacher.png' });

  // A mark for this version does not land on one handed in while the teacher was marking.
  await T.getByLabel(/^Mark, out of/).fill('9');
  await T.evaluate(async ({ d, uid }) => {
    const { doc, updateDoc, getFirestore } = await import('/test/mock/firestore.ts');
    await updateDoc(doc(getFirestore(), `classes/${d.classId}/answers/home-0_${uid}`), { 'responses.w': 'A third letter.', 'earlier.w': [{ response: 'x', submittedAt: 1, at: Date.now() }] });
  }, { d, uid });
  await T.waitForTimeout(500); await done();
  await T.getByText('handed in a new version while you were marking', { exact: false }).waitFor();
  assert.equal((await work(0)).marks?.w, undefined, 'a mark landed on words the teacher had not read'); await T.getByRole('button', { name: 'Got it', exact: true }).click();

  // Files: they stay, and taking one out leaves the teacher's copy.
  await M.goto(`${BASE}/learn/home?task=home-1`);
  const add = (name) => M.locator('.task-upload input[type=file]').first().setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(name) });
  await add('first.txt'); await M.locator('.up-name').getByText('first.txt').waitFor(); await handIn.click(); await again.click();
  await handIn.waitFor(); const mine = M.locator('.task-upload > .up, .task-upload > :not(.ver-old) .up').last();
  await mine.getByText('first.txt').waitFor();
  const id = (await work(1)).handedIn.responses.u.files[0].id;
  await mine.getByRole('button', { name: /first\.txt/ }).last().click(); await until(M, 'the file is still in the new version', async () => !(await work(1)).responses.u?.files?.length);
  await M.waitForTimeout(300);
  assert.ok(JSON.stringify(await M.evaluate((id) => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => k.endsWith('/' + id)), id)) !== '[]', 'the file the teacher has was deleted');
  await toMark(); await T.locator('.rp-marks button').filter({ hasText: 'first.txt' }).first().waitFor();
  await M.close();
}

async function sentWithDone(s, BASE) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}/`, answers = `${C}answers/sent-`;
  await practice(T, d, 'sent', [letter, poster, { title: 'A line and a letter', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'gap', attrs: { id: 'g' } }, { type: 'text', text: ' it.' }] }, ...letter.content], key: { g: { kind: 'gap', answers: ['like'] } } }]);
  const M = await asLearner(ctx, BASE), work = async (n) => (await store(M, answers + n))[0], handIn = M.getByRole('button', { name: 'Hand in', exact: true });
  M.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await M.goto(`${BASE}/learn/sent?task=sent-0`); await M.locator('.writing-q textarea').fill('My first letter.'); await handIn.click(); await until(M, 'not handed in', async () => (await work(0)).checked);
  const box = T.getByLabel(/^Mark, out of/), comment = T.getByLabel('A comment for the learner'), row = T.locator('.rp-marks button').filter({ hasText: 'My first letter.' });
  const toMark = async () => { await T.goto(`${BASE}/class/${d.classId}?tab=reports`); await T.getByRole('tab', { name: /^To mark/ }).click({ timeout: 30000 }); };
  const done = () => T.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click(), drafts = async () => (await store(T, C + 'examMarks/t_sent-0~'))[0]?.given ?? {};
  // Closed without Done: kept for the teacher, with nothing of it on the learner's answer, and still to mark.
  await toMark(); await row.click(); await box.fill('6'); await comment.fill('Half a comm'); await T.keyboard.press('Escape');
  await until(T, 'the draft is not kept', async () => (await drafts()).w?.mark.comment === 'Half a comm');
  assert.deepEqual([(await work(0)).marks ?? {}, (await work(0)).waiting], [{}, true], 'a mark went to the learner before Done');
  await toMark(); await row.click(); await until(T, 'the draft does not come back', async () => (await comment.inputValue()) === 'Half a comm' && (await box.inputValue()) === '6');
  await comment.fill('A whole comment.'); await done();
  await until(T, 'Done did not send the mark', async () => (await work(0)).marks?.w?.comment === 'A whole comment.' && (await work(0)).marks.w.score === 6 && !(await work(0)).waiting);
  await until(T, 'the draft stays after Done', async () => !Object.keys(await drafts()).length);
  await M.locator('.t-mark').filter({ hasText: 'A whole comment.' }).waitFor();

  // A file is not handed in until the learner says so, and every place agrees.
  const home = T.locator('main'), card = home.getByText('Mia Chan handed in mine.txt'), file = T.locator('.rp-marks button').filter({ hasText: 'mine.txt' });
  await M.goto(`${BASE}/learn/sent?task=sent-1`); await M.locator('.task-upload input[type=file]').first().setInputFiles({ name: 'mine.txt', mimeType: 'text/plain', buffer: Buffer.from('mine') });
  await M.getByText('Not handed in yet. Press “Hand in” when you’re ready.').waitFor(); await until(M, 'the file is not saved', async () => (await work(1))?.responses?.u?.files?.length === 1);
  await T.goto(`${BASE}/`); await T.waitForTimeout(3000); assert.equal(await home.getByText('handed in mine.txt').count(), 0, 'Home says a file is handed in before it is');
  await handIn.click(); await until(M, 'the file is not handed in', async () => (await work(1)).checked); await until(M, 'it still says “Not handed in yet”', async () => !await M.getByText('Not handed in yet', { exact: false }).count());
  await T.goto(`${BASE}/`); await card.waitFor(); await toMark(); await file.first().click(); await box.fill('4'); await done(); await until(T, 'the file is not marked', async () => (await work(1)).marks?.u?.score === 4);
  await T.goto(`${BASE}/`); await T.waitForTimeout(3000); assert.equal(await card.count(), 0, 'the card stays after the file is marked');

  // Nothing written: nothing is said about writing.
  await M.goto(`${BASE}/learn/sent?task=sent-2`); await M.getByRole('textbox', { name: /^Question 1(:|$)/ }).fill('like'); await M.getByRole('button', { name: 'Check answers', exact: true }).click(); await M.getByRole('button', { name: 'Check now', exact: true }).click();
  const foot = M.locator('.frame-foot .score'); await foot.getByText('right', { exact: false }).waitFor(); assert.doesNotMatch(await foot.innerText(), /writing|handed in/i);
  await M.close();
}

async function gapsAndFoot(s, BASE) {
  const { p: T, ctx, demo: d } = s, gap = (id) => ({ type: 'gap', attrs: { id } }), line = (id) => ({ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, gap(id), { type: 'text', text: ' it.' }] });
  const choice = { type: 'mcq', attrs: { id: 'c', options: ['yes', 'no'], display: 'list', prompt: 'Is it?' } };
  await practice(T, d, 'keys', [{ title: 'Phrases', content: [...['g1', 'g2', 'g3'].map(line), choice, ...Array.from({ length: 14 }, () => ({ type: 'paragraph', content: [{ type: 'text', text: 'More to read.' }] }))], key: { ...Object.fromEntries(['g1', 'g2', 'g3'].map((id) => [id, { kind: 'gap', answers: ['like'] }])), c: { kind: 'mcq', correct: 0 } } }, letter]);
  const M = await asLearner(ctx, BASE); M.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await M.goto(`${BASE}/learn/keys?task=keys-0`);
  const q = (n) => M.getByRole('textbox', { name: new RegExp(`^Question ${n}(:|$)`) }), now = () => M.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
  await q(1).click(); await M.keyboard.type('one'); await M.keyboard.press('Tab'); await M.keyboard.type('two'); await M.keyboard.press('Tab'); await M.keyboard.type('three');
  assert.deepEqual([await q(1).inputValue(), await q(2).inputValue(), await q(3).inputValue()], ['one', 'two', 'three'], 'Tab lost a word');
  await M.keyboard.press('Shift+Tab'); assert.equal(await now(), await q(2).getAttribute('aria-label'));
  // The numbers are still in reach: the first by Tab, the others with the arrow keys.
  await M.keyboard.press('Shift+Tab'); await M.keyboard.press('Shift+Tab'); assert.match(await now(), /^Question 1: mark it/);
  await M.keyboard.press('ArrowDown'); assert.match(await now(), /^Question 2: mark it/); await M.keyboard.press('Enter');
  assert.equal(await M.getByRole('button', { name: /^Question 2: you marked it/ }).getAttribute('aria-pressed'), 'true');
  await M.keyboard.press('Tab'); assert.equal(await now(), await q(2).getAttribute('aria-label'));
  // After the last gap Tab goes on to whatever is next.
  await q(3).focus(); await M.keyboard.press('Tab'); assert.notEqual(await now(), await q(3).getAttribute('aria-label'));

  // A phone, offline: the message covers no button, wherever the page is scrolled to.
  await M.setViewportSize({ width: 390, height: 700 });
  const covered = () => M.evaluate(() => {
    const b = document.querySelector('.conn-banner').getBoundingClientRect(), hit = [...document.querySelectorAll('.frame-foot button, .frame-foot a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.top < b.bottom && r.bottom > b.top; });
    return b.height > 20 && b.bottom <= innerHeight + 1 ? hit.length : 'the message is not on screen';
  });
  for (const task of ['keys-0', 'keys-1']) {
    await M.goto(`${BASE}/learn/keys?task=${task}`); await M.locator('.frame-foot button').first().waitFor();
    await ctx.setOffline(true); await M.locator('.conn-banner').waitFor();
    for (const y of [0, 150, 99999]) { await M.evaluate((y) => window.scrollTo(0, y), y); await M.waitForTimeout(150); assert.equal(await covered(), 0, `${task}: the offline message covers the buttons (scrolled ${y})`); }
    if (process.env.SMOKE_SHOT) await M.screenshot({ path: `${process.env.SMOKE_SHOT}-${task}.png` });
    await ctx.setOffline(false); await M.locator('.conn-banner').waitFor({ state: 'detached' });
  }

  // Handed in on a phone: the words at the foot are whole, and a button that can't be pressed yet never looks pressed.
  await M.locator('.writing-q textarea').fill('Hello.'); await M.getByRole('button', { name: 'Hand in', exact: true }).click();
  const foot = M.locator('.frame-foot .score, .frame-foot > .hint').first(); await foot.getByText('Your teacher has your writing', { exact: true }).waitFor();
  assert.ok(await foot.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'the words at the foot are cut off');
  await M.locator('.writing-q').first().waitFor(); await M.getByRole('button', { name: 'Do it again', exact: true }).click(); await M.locator('.writing-q textarea').fill('');
  const button = M.getByRole('button', { name: 'Hand in', exact: true });
  await until(M, 'an empty task can be handed in', () => button.isDisabled());
  const look = () => button.evaluate((e) => getComputedStyle(e).backgroundColor), away = await (await M.mouse.move(5, 5), await M.waitForTimeout(400), look());
  await button.hover({ force: true }); await M.waitForTimeout(400); assert.equal(await look(), away, 'a button that can’t be pressed goes dark');
  await M.close();
}

export const againJourneys = {
  'Do it again keeps a learner’s writing and files, and a new version goes back to the teacher with the old mark beside it': newVersion,
  'A mark reaches the learner with Done, and a file is handed in when the learner says so: Home, To mark and the learner agree': sentWithDone,
  'A learner’s gaps by keyboard, and the foot of a task on a phone: offline, handed in and opened again': gapsAndFoot,
};
