// Five small things: dates in words, names in one line, Print in an online lesson, marking that opens at the
// writing, and notes that wait for Done. Journeys of test/smoke.mjs. SMALL_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const pic = async (p, name) => { if (process.env.SMALL_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMALL_SHOTS}/${name}.png` }); } };
const read = (p, path) => p.evaluate((path) => JSON.parse(localStorage.mockfs)[path], path);
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
/** A phone in the same browser, signed in as the teacher or a learner. */
export async function phoneTab(s, BASE, as = 'teacher', width = 360) {
  const ctx = await s.p.context().browser().newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: process.env.SMALL_SHOTS ? 3 : 1, storageState: await s.ctx.storageState() });
  const f = await ctx.newPage(); f.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await f.goto(`${BASE}/dev.html?as=${as}`); await f.waitForFunction(() => window.__mockDone);
  return f;
}
const whole = (el) => el.evaluate((x) => { const r = x.getBoundingClientRect(); return (r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) || [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; });

async function dates(s, BASE, axe) {
  const { p } = s, d = await world(s); // Wednesday 10 March 2027; the class meets today at 18:00
  const setDate = async () => { await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'More for Sleep', exact: true }).click(); await p.getByRole('menuitem', { name: 'Set a date' }).click(); const w = p.getByRole('dialog', { name: 'Date and time' }); await w.getByRole('radio', { name: 'Another time…' }).check(); return w; };
  let win = await setDate();
  const box = win.getByRole('combobox', { name: 'Date and time: day' }), time = win.getByLabel('Date and time: time'), cal = p.getByRole('dialog', { name: /^Calendar: / }), on = () => p.evaluate(() => document.activeElement.dataset.d);
  // Pressed, the calendar is there, whole, with its choices; the cursor stays in the box for typing.
  await box.click(); await cal.waitFor(); assert.equal(await whole(cal), true); assert.equal(await box.evaluate((x) => x === document.activeElement), true);
  assert.deepEqual((await cal.locator('.df-quick button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['Today', 'Tomorrow', 'Fri 12 March', 'Next lesson Wed 10 March']);
  await pic(p, 'new-date-computer'); await axe(p, 'The calendar of a date box');
  // The next lesson brings its own time; another choice keeps the time that is there.
  await cal.getByRole('button', { name: /^Next lesson/ }).click(); await cal.waitFor({ state: 'detached' });
  assert.deepEqual([await box.inputValue(), await time.inputValue()], ['Wed 10 March', '18:00']);
  await time.fill('12:15'); await box.click(); await cal.getByRole('button', { name: 'Tomorrow' }).click(); assert.deepEqual([await box.inputValue(), await time.inputValue()], ['Thu 11 March', '12:15']);
  // Typed: the words settle as the teacher leaves the box or presses Enter, which doesn't save yet.
  await box.fill('2 april'); await p.keyboard.press('Enter'); assert.equal(await box.inputValue(), 'Fri 2 April'); assert.ok(await win.isVisible());
  await box.fill('2 mango'); await p.keyboard.press('Tab'); await win.getByText('We couldn’t read “2 mango” as a date.').waitFor(); assert.equal(await box.getAttribute('aria-invalid'), 'true');
  await box.fill('02 April 2027'); await p.keyboard.press('Tab'); assert.equal(await win.getByText('We couldn’t read').count(), 0);
  // The keyboard alone: down into the days, along them, a month on, and Enter chooses. Escape closes only the calendar.
  await box.focus(); await p.keyboard.press('ArrowDown'); await cal.waitFor(); await until(p, 'on the day', async () => (await on()) === '2027-04-02' || on());
  for (const [key, day] of [['ArrowRight', '2027-04-03'], ['ArrowDown', '2027-04-10'], ['Home', '2027-04-05'], ['End', '2027-04-11'], ['PageDown', '2027-05-11'], ['Shift+PageDown', '2028-05-11'], ['Shift+PageUp', '2027-05-11']]) { await p.keyboard.press(key); await until(p, key, async () => (await on()) === day || on()); }
  await p.keyboard.press('Escape'); await cal.waitFor({ state: 'detached' }); assert.ok(await win.isVisible()); assert.equal(await box.inputValue(), 'Fri 2 April'); assert.equal(await box.evaluate((x) => x === document.activeElement), true);
  await p.keyboard.press('ArrowDown'); await until(p, 'on the day again', async () => (await on()) === '2027-04-02' || on()); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); await cal.waitFor({ state: 'detached' }); assert.equal(await box.inputValue(), 'Thu 1 April');
  // A year is chosen from its list, and a low window still shows all of the calendar.
  await p.setViewportSize({ width: 1000, height: 480 }); await box.click(); await cal.waitFor(); assert.equal(await whole(cal), true);
  await cal.getByRole('button', { name: 'Year' }).click(); await p.getByRole('option', { name: '2028', exact: true }).click(); await cal.locator('[data-d="2028-04-01"]').waitFor(); assert.ok(await cal.isVisible());
  await p.keyboard.press('Escape'); await cal.waitFor({ state: 'detached' }); await p.setViewportSize({ width: 1300, height: 900 });
  await win.getByLabel('Date and time: time').fill('09:30'); await win.getByRole('button', { name: 'Save' }).click(); await win.waitFor({ state: 'detached' });
  assert.equal((await read(p, `${d.C}/items/sleep`)).schedule.at, +new Date('2027-04-01T09:30'), 'the same moment is saved as before');

  // Course dates: the last day can't be before the first, and no date is still a choice.
  await p.goto(`${BASE}/timetable`); await p.locator('.ttb-new').click(); const form = p.locator('.ttb-dialog'), day = form.getByRole('combobox', { name: 'Day' }); await day.waitFor();
  await day.click(); await cal.getByRole('button', { name: 'Friday 19 March 2027' }).click(); assert.equal(await day.getAttribute('data-day'), '2027-03-19'); await pic(p, 'new-date-session');

  // On a phone it is a sheet: the whole width, everything within reach, nothing off the screen.
  const f = await phoneTab(s, BASE); await f.context().clock.setSystemTime(new Date('2027-03-10T09:40:00')); await f.goto(`${BASE}/class/${d.classId}`);
  await f.getByRole('button', { name: 'More for A job interview', exact: true }).tap(); await f.getByRole('menuitem', { name: 'Set a date' }).tap(); await f.getByRole('radio', { name: 'Another time…' }).check();
  const there = f.getByRole('combobox', { name: 'Date and time: day' }); await there.tap(); const sheet = f.locator('.df-window'); await sheet.waitFor(); await f.waitForTimeout(500);
  const r = await sheet.boundingBox(); assert.ok(r.x === 0 && r.width === 360 && Math.abs(r.y + r.height - 740) < 1, `the sheet is at ${JSON.stringify(r)}`);
  assert.equal(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const small = await sheet.locator('td button, .df-quick button, .df-step').evaluateAll((l) => l.filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 40).map((b) => b.textContent)); assert.deepEqual(small, []);
  await pic(f, 'new-date-phone'); await axe(f, 'The calendar on a phone');
  await sheet.getByRole('button', { name: 'Tomorrow' }).tap(); await sheet.waitFor({ state: 'detached' }); assert.equal(await there.inputValue(), 'Thu 11 March'); await f.context().close();
}

async function names(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`, dlg = p.getByRole('dialog', { name: 'Add learners', exact: true }), box = dlg.locator('textarea');
  const all = () => p.evaluate((C) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(`^${C}/learners/[^/]+$`).test(k)).map(([, l]) => l.displayName), C), had = await all();
  const added = (want) => until(p, `added ${want}`, async () => { const now = (await all()).filter((n) => !had.includes(n)); return JSON.stringify(now.sort()) === JSON.stringify([...want].sort()) || now; });
  const open = async () => { await p.goto(`${BASE}/class/${d.classId}?tab=learners`); await p.getByRole('button', { name: 'Add learners', exact: true }).first().click(); await box.waitFor(); };
  const add = () => dlg.locator('button[type=submit]').click();
  await open(); await box.fill('Mila, Teo, Ines'); await add();
  const q = p.getByRole('dialog', { name: 'Is this 3 learners?' }); await q.waitFor(); assert.deepEqual(await q.getByRole('listitem').allInnerTexts(), ['Mila', 'Teo', 'Ines']); await pic(p, 'new-names'); await axe(p, 'Is this 3 learners?');
  // Cancel goes back to the words as they were typed.
  await q.getByRole('button', { name: 'Cancel' }).click(); await q.waitFor({ state: 'detached' }); assert.equal(await box.inputValue(), 'Mila, Teo, Ines'); await added([]);
  await add(); await q.getByRole('button', { name: 'Yes, 3 learners' }).click(); await added(['Mila', 'Teo', 'Ines']);
  // One person, surname first.
  await open(); await box.fill('Smith, Anna'); await add(); await p.getByRole('dialog', { name: 'Is this 2 learners?' }).getByRole('button', { name: 'Keep as one name' }).click(); await added(['Mila', 'Teo', 'Ines', 'Smith, Anna']);
  // One name on each line is added at once, as before.
  await open(); await box.fill('Noor Aziz\nPau Costa'); await add(); await added(['Mila', 'Teo', 'Ines', 'Smith, Anna', 'Noor Aziz', 'Pau Costa']);
  // On a narrow screen the question is a sheet, with its three answers in reach.
  await open(); await box.fill('Rui; Eva; Kim'); await p.setViewportSize({ width: 360, height: 740 }); await add(); await q.waitFor(); await p.waitForTimeout(400); assert.equal(await whole(q), true); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await pic(p, 'new-names-narrow'); await p.keyboard.press('Escape'); await q.waitFor({ state: 'detached' });
}

async function printing(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`, sheet = p.getByRole('dialog', { name: 'Worksheet', exact: true });
  // The lesson is tomorrow, online, and learners may not print it.
  const title = await p.evaluate(({ C, id }) => { const fs = JSON.parse(localStorage.mockfs), i = fs[`${C}/items/${id}`]; Object.assign(i, { mode: 'online', hidden: false, schedule: { at: Date.now() + 864e5 } }); localStorage.mockfs = JSON.stringify(fs); return i.title; }, { C, id: d.itemId });
  // From the class page, a menu away.
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: `More for ${title}`, exact: true }).click(); await p.getByRole('menuitem', { name: 'Print…', exact: true }).click();
  const button = sheet.getByRole('button', { name: 'Print', exact: true }); await until(p, 'Print is ready', () => button.isEnabled()); assert.match(await button.getAttribute('class'), /primary/); assert.ok(await sheet.getByRole('button', { name: 'PDF', exact: true }).isEnabled());
  await sheet.locator('iframe, .ws-prev img, .pp-page').first().waitFor().catch(() => {}); await p.waitForTimeout(1500); await pic(p, 'new-print'); await axe(p, 'Printing an online lesson'); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
  // From Home, on the card of the next lesson.
  await p.goto(`${BASE}/`); await p.locator('.hm-acts').first().getByRole('link', { name: 'Print', exact: true }).waitFor(); await pic(p, 'new-print-home'); await p.locator('.hm-acts').first().getByRole('link', { name: 'Print', exact: true }).click(); await until(p, 'Print from Home', () => button.isEnabled()); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
  // In the lesson: File, Print, and the window prints with its one main button.
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click(); await p.getByRole('menuitem', { name: /^Worksheet…/ }).click(); await button.waitFor(); await p.keyboard.press('Escape');
  assert.equal((await read(p, `${C}/items/${d.itemId}`)).mode, 'online', 'it is still an online lesson');
  // Learners print only where the class allows it, as before.
  const m = await s.ctx.newPage(); await m.goto(`${BASE}/dev.html?as=Mia`); await m.waitForFunction(() => window.__mockDone); await m.goto(`${BASE}/learn/${d.itemId}`); await m.locator('.task-body, .ls-task, main').first().waitFor(); await m.waitForTimeout(1500); assert.equal(await m.getByRole('button', { name: /^Print/ }).count(), 0); await m.close();
}

// Two learners' writing under a long task: the first piece of work each window should open at.
const LONG = 'Think of a journey you remember well. Say where you went, who was with you and what surprised you. '.repeat(24);
const STORY = 'Last summer I have gone to Japan with my cousin. We wanted to visit Kyoto, but we took the wrong train.';
async function handedIn(s, BASE, id = 'journey', who = ['Mia', 'Leo'], more = {}) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}`;
  // Written as the app writes, so another tab's older copy can't take it away.
  await T.evaluate(async ({ C, of, id, LONG, more }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), at = `${C}/items/${id}`, put = (path, data) => setDoc(doc({}, ...path.split('/')), data);
    await put(at, { ...JSON.parse(localStorage.mockfs)[`${C}/items/${of}`], title: 'A journey', type: 'lesson', order: 97, hidden: false, locked: false, topicId: null, schedule: null, taskCount: 1, work: null, ...more });
    await put(`${at}/tasks/${id}-t`, { kind: 'task', title: 'A journey', instructions: LONG, order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', minWords: 0, points: 10, rubric: 'none', criteria: [] } }] } }); await put(`${at}/tasks/${id}-t/private/key`, {});
  }, { C, of: d.itemId, id, LONG, more });
  for (const as of who) {
    const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=${as}`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await M.goto(`${BASE}/learn/${id}`); await M.locator('.writing-q textarea').fill(`${STORY} ${as}`, { timeout: 120000 }); await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await until(M, `${as}’s work is handed in`, () => M.evaluate(({ id, as }) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, a]) => k.includes('/answers/') && a.taskId === `${id}-t` && a.checked && JSON.stringify(a.responses).includes(as)), { id, as })); await M.close();
  }
}
const toMark = async (p, BASE, d) => { await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).click({ timeout: 60000 }); await p.locator('.rp-marks button').filter({ hasText: 'A journey' }).first().click(); await p.locator('.wn .am-text').first().waitFor(); };

async function markingOpens(s, BASE, axe) {
  const { p, demo: d } = s; await handedIn(s, BASE);
  const at = (q) => q.evaluate(() => { const e = document.querySelector('.wn [data-mark-first]'), b = e.closest('.wn-body'); return { from: Math.round(e.getBoundingClientRect().top - b.getBoundingClientRect().top), down: Math.round(b.scrollTop), end: b.scrollHeight - b.clientHeight - b.scrollTop < 2, focus: document.activeElement === e, says: e.getAttribute('aria-label'), text: e.innerText }; });
  const opens = async (q, what) => { await until(q, what, async () => { const a = await at(q); return (a.from >= 0 && (a.from <= 40 || a.end) && a.down > 100 && a.focus) || a; }); return at(q); };
  await p.setViewportSize({ width: 1280, height: 720 }); await toMark(p, BASE, d);
  const one = await opens(p, 'it opens at the writing'); assert.match(one.says, /^(Mia|Leo)’s writing$/); await p.waitForTimeout(400); await pic(p, 'new-marking-opens'); await axe(p, 'Marking, opened at the writing');
  // The next Tab is the writing and what is beside it, not the top of the window.
  await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => !!document.activeElement.closest('.mark-box')), true);
  // The next learner's too.
  await p.getByRole('dialog').getByRole('button', { name: 'Next', exact: true }).click(); await until(p, 'the next learner', async () => (await at(p)).says !== one.says); const two = await opens(p, 'the next one opens at the writing'); assert.notEqual(two.text, one.text);
  // The page is the teacher's as soon as they move it: something that loads late above the writing moves nothing they chose.
  await p.locator('.wn-body').hover(); await p.mouse.wheel(0, -200); await p.waitForTimeout(400); const mine = (await at(p)).down; assert.ok(mine < two.down, 'the wheel scrolls up');
  await p.locator('.wn .mark-task').evaluate((e) => { e.style.paddingBottom = '40px'; }); await p.waitForTimeout(400); assert.ok(Math.abs((await at(p)).down - mine) <= 41, 'it jumped after the teacher scrolled');
  assert.ok((await at(p)).from > 60, 'it went back to the writing');
  await p.keyboard.press('Escape');
  // On a phone, and with less movement, the same.
  const f = await phoneTab(s, BASE); await f.emulateMedia({ reducedMotion: 'reduce' }); await f.goto(`${BASE}/class/${d.classId}?tab=reports`); await f.getByRole('tab', { name: /^To mark/ }).tap({ timeout: 60000 }); await f.locator('.rp-marks button').filter({ hasText: 'A journey' }).first().tap(); await f.locator('.wn .am-text').first().waitFor(); await opens(f, 'on a phone it opens at the writing'); await f.waitForTimeout(400); await pic(f, 'new-marking-opens-phone'); await f.context().close();
}

async function notesWait(s, BASE, axe) {
  const { p, ctx, demo: d } = s, C = `classes/${d.classId}`; await handedIn(s, BASE, 'journey', ['Mia']);
  const all = (from) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), `${C}/${from}/`);
  const work = async () => (await all('answers')).find((a) => a.taskId === 'journey-t'), drafts = async () => (await all('examMarks')).flatMap((r) => r.given?.['the notes']?.notes ?? []);
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); await M.goto(`${BASE}/learn/journey`); await M.getByText('Last summer I have gone').first().waitFor({ timeout: 120000 });
  const theirs = M.locator('.am-code, .am-coded'), dialog = p.getByRole('dialog'), codes = p.getByRole('group', { name: 'Correction codes' }), on = (words) => p.locator('.wn .am-coded').filter({ hasText: words });
  const choose = (quote, q = p) => q.locator('.wn .am-text').first().evaluate((el, quote) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf(quote); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + quote.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; } throw Error('not there: ' + quote); }, quote);
  await p.setViewportSize({ width: 1280, height: 800 }); await toMark(p, BASE, d);
  await choose('have gone'); await codes.getByRole('button', { name: 'Tense', exact: true }).click(); await on('have gone').waitFor();
  await choose('wrong train'); await p.getByRole('button', { name: 'Comment on these words' }).click(); await p.getByRole('textbox', { name: 'Write a comment' }).fill('Nice detail.'); await p.keyboard.press('Enter');
  await p.getByLabel(/^Mark, out of/).fill('7'); await p.getByRole('button', { name: 'Ask Mia to correct it', exact: true }).click(); await p.getByText('We’ll ask Mia to correct it when you send your notes.').waitFor(); await p.getByText('Mia sees your mark and notes when you press Done.').waitFor();
  await until(p, 'the draft is kept', async () => (await drafts()).length === 2 && JSON.stringify(await all('examMarks')).includes('"score":7')); await p.waitForTimeout(500); await pic(p, 'new-notes-wait'); await axe(p, 'Notes waiting for Done');
  // The learner has nothing yet, and nothing is anywhere they can read.
  const nothing = async (when) => { assert.deepEqual(await all('annotations'), [], when); const a = await work(); assert.equal(a.corrections?.w, undefined, when); assert.equal(a.marks?.w, undefined, when); assert.equal(await theirs.count(), 0, when); };
  await nothing('before Done'); await pic(M, 'new-notes-wait-learner');
  // Closed and opened again after a reload, on another tab: all of it is there. One taken out comes back with Undo.
  await dialog.getByRole('button', { name: /^Close/ }).first().click(); await nothing('closed without Done');
  const again = await ctx.newPage(); await again.goto(`${BASE}/dev.html?as=teacher`); await again.waitForFunction(() => window.__mockDone); await toMark(again, BASE, d); await again.locator('.wn .am-coded').filter({ hasText: 'have gone' }).waitFor(); assert.equal(await again.getByLabel(/^Mark, out of/).inputValue(), '7'); await again.close();
  await toMark(p, BASE, d); await on('have gone').waitFor(); await p.getByRole('button', { name: 'Remove T', exact: true }).click(); await until(p, 'it is out of the draft', async () => (await drafts()).length === 1); await p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await on('have gone').waitFor(); await until(p, 'and back', async () => (await drafts()).length === 2); await nothing('after a reload');
  // Done sends the mark, the notes, the code and the request together, and the draft goes.
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await until(p, 'all of it is sent', async () => { const n = await all('annotations'), a = await work(); return n.length === 2 && n.every((x) => x.learnerUid === a.learnerUid && x.visibility === 'private') && a.marks?.w?.score === 7 && a.corrections?.w?.status === 'open'; }); await until(p, 'the draft is gone', async () => !(await drafts()).length);
  await theirs.first().waitFor(); await pic(M, 'new-notes-sent-learner');
  // What was sent stays with the learner while the teacher writes something new.
  const sent = JSON.stringify(await all('annotations')); await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.waitForTimeout(500); assert.equal(JSON.stringify(await all('annotations')), sent);
  // No connection: Done keeps them on this device and they go when it is back, once each.
  await handedIn(s, BASE, 'second', ['Leo']); await toMark(p, BASE, d); await p.getByRole('dialog', { name: /Leo/ }).waitFor(); await choose('took'); await codes.getByRole('button', { name: 'Tense', exact: true }).click(); await until(p, 'Leo’s draft', async () => (await drafts()).length === 1);
  await ctx.setOffline(true); await dialog.getByRole('button', { name: /^(Next|Done)$/ }).click(); await p.waitForTimeout(800); assert.equal((await all('annotations')).length, 2, 'nothing goes without a connection');
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('notes:')).length), 1); await ctx.setOffline(false); await until(p, 'they go when it is back', async () => (await all('annotations')).length === 3); await until(p, 'and are kept no longer', () => p.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('notes:'))));
  await M.close();
}

async function examNotes(s, BASE) {
  const { p, demo: d } = s, C = `classes/${d.classId}`; await handedIn(s, BASE, 'journey', ['Mia']);
  // The same work as an exam whose results are not out yet: Done puts the notes where only teachers read them.
  // Written as the app writes: opening the first page again would start the sample class afresh.
  await p.evaluate(async (C) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, ...`${C}/items/journey/tasks/journey-t`.split('/')), { exam: { minutes: 0 }, examReleased: false }); }, C);
  await toMark(p, BASE, d);
  await p.locator('.wn .am-text').first().evaluate((el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const n = w.nextNode(), i = n.data.indexOf('have gone'), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 9); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await p.getByRole('group', { name: 'Correction codes' }).getByRole('button', { name: 'Tense', exact: true }).click(); await p.locator('.wn .am-coded').waitFor(); await p.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click();
  const all = () => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), `${C}/annotations/`);
  await until(p, 'the note is put away for the results', async () => (await all()).length === 1); const [n] = await all(); assert.equal(n.visibility, 'held'); assert.equal(n.learnerUid, undefined); assert.ok(n.heldFor);
}

export const smallThings = {
  'Small things: dates are in words, typed or chosen from a calendar, with the next lesson one tap away': dates,
  'Small things: names in one line become one learner each, after asking': names,
  'Small things: an online lesson prints from the class, Home and the lesson, and learners’ printing is unchanged': printing,
  'Small things: marking opens at the learner’s writing, and leaves the page alone once the teacher has scrolled': markingOpens,
  'Small things: notes and codes wait for Done with the mark, on every tab, and go together': notesWait,
  'Small things: on an exam, Done keeps the notes for the results': examNotes,
};
