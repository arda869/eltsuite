// A phone's Back, and what a small screen has room for: an exam, a discussion, words not saved yet, menus and tabs. Real touches and
// the phone's own Back. Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { calendarDates, device, onCalendarDays, teachOnPhone } from './phone-teacher.mjs';
import { learner } from './phone-learner.mjs';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const back = async (p) => { await p.evaluate(() => void setTimeout(() => history.back(), 0)); await p.waitForTimeout(500); };
const where = (p) => p.evaluate(() => location.pathname);
/** A finger held on something. */
const hold = async (f, on, x = 0.2) => { await f.locator('.wait-cover').waitFor({ state: 'detached' }); await on.scrollIntoViewIfNeeded(); const b = await on.boundingBox(), cdp = await f.context().newCDPSession(f); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width * x, y: b.y + b.height / 2 }] }); await f.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const keyboard = (p, px) => p.evaluate((px) => { const h = document.documentElement; h.style.setProperty('--kb', `${px}px`); h.style.setProperty('--vv-h', `${innerHeight - px}px`); h.toggleAttribute('data-keyboard', px > 0); }, px);

async function exam(s, BASE) {
  for (const [minutes, says] of [[30, 'Press Back again to leave. Your time keeps running.'], [null, 'Press Back again to leave. Your answers are kept.']]) {
    const x = await learner(s, BASE, { exam: true, width: 360, height: 740, seed: `(() => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (/items\\/phone-exam$/.test(k)) fs[k].exam = { minutes: ${minutes} }; localStorage.mockfs = JSON.stringify(fs); })()` }), { f } = x;
    await f.goto(`${BASE}/`); await f.goto(`${BASE}/learn/${x.it}`); await f.getByRole('button', { name: 'Start the exam' }).tap(); await f.locator('.task-frame .task-title').waitFor();
    const gap = f.locator('.gap-input').first(); await gap.fill('went'); await f.waitForTimeout(600);
    const clock = f.locator('.learner-top').getByRole('timer');
    if (minutes) {
      assert.match(await clock.innerText(), /^29:\d\d$|^30:00$/);
      const seen = () => clock.evaluate((e) => { const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [parseFloat(getComputedStyle(e).fontSize) >= 14, e === top, r.right <= innerWidth && r.top >= 0]; });
      assert.deepEqual(await seen(), [true, true, true], 'the time is in the bar'); await pic(f, `exam-time-${minutes}`);
      await gap.tap(); await keyboard(f, 300); assert.deepEqual(await seen(), [true, true, true], 'and with the keyboard open'); await pic(f, 'exam-typing'); await keyboard(f, 0);
      assert.equal(await f.getByRole('timer').filter({ hasText: /\d:\d\d/ }).count(), 1, 'one clock, not two');
    } else assert.equal(await clock.count(), 0, 'no time to show');
    await back(f); await f.getByText(says).waitFor({ timeout: 3000 }); assert.equal(await where(f), `/learn/${x.it}`, 'one Back leaves an exam'); await pic(f, `exam-back-${minutes}`);
    assert.equal(await gap.inputValue(), 'went');
    await back(f); await until(f, 'Back twice stays in the exam', async () => (await where(f)) === '/');
    const run = await f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => /examRuns\/i_phone-exam_/.test(k))?.[1]); assert.ok(run && !run.submittedMs, 'leaving hands nothing in');
    await x.ctx.close();
  }
}

async function discussion(s, BASE) {
  const { demo: d } = s, now = Date.now();
  await put(s.p, { [`classes/${d.classId}/threads/walk`]: { title: 'A place you walk to', body: 'Where do you like to walk?', by: 'teacher1', byName: 'Arda', teacher: true, at: now - 6e5, lastAt: now - 6e5, approved: true, hidden: false, pinned: false, locked: false, replyCount: 0 } });
  const x = await learner(s, BASE), { f } = x, steps = () => f.evaluate(() => history.length);
  await f.goto(`${BASE}/`); await f.goto(`${BASE}/discuss`); const row = f.locator('.disc-row a').first(), open = f.locator('.thread'); await row.waitFor();
  let was = await steps(); await row.tap(); await open.waitFor(); assert.equal((await steps()) - was, 1, 'opening a discussion is one step');
  await back(f); assert.equal(await where(f), '/discuss', 'one Back is the list again'); await row.waitFor();
  await row.tap(); await open.waitFor(); was = await steps(); await f.getByRole('button', { name: 'All discussions' }).tap(); await row.waitFor(); assert.equal(await steps(), was, 'All discussions adds no step');
  await back(f); await until(f, 'one Back from the list leaves it', async () => (await where(f)) === '/');
  // Opened from a notice: All discussions is the list, and Back is where the learner was.
  await f.goto(`${BASE}/discuss/walk`); await open.waitFor(); await f.getByRole('button', { name: 'All discussions' }).tap(); await row.waitFor(); assert.equal(await where(f), '/discuss');
  await back(f); await until(f, 'Back goes to the discussion again', async () => (await where(f)) === '/');
  await x.ctx.close();
}

async function wordsStay(s, BASE) {
  const { demo: d } = s, now = Date.now(), at = `classes/${d.classId}/items/${d.itemId}/tasks/back-one`, said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: now - 6e4, text: 'Is the lesson at six?' };
  const mine = { by: 'teacher1', name: 'Arda', role: 'teacher', at: now - 3e4, text: 'Yes, at six.' }, doc = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
  await put(s.p, {
    [at]: { kind: 'task', title: 'Talk about it', instructions: '', order: -5, hidden: false, locked: false, content: doc('Ask follow-up questoins.') }, [`${at}/private/key`]: {},
    'chats/back': { kind: 'dm', title: '', members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' }, createdBy: 'teacher1', classId: null, at: now - 9e6, lastAt: mine.at, last: { id: 'm2', ...mine }, seen: { teacher1: now }, read: {}, got: {}, hidden: {} },
    'chats/back/msgs/m1': { ...said, content: doc(said.text) }, 'chats/back/msgs/m2': { ...mine, content: doc(mine.text) },
  });
  const f = await device(s, 390, 844), url = `/class/${d.classId}/lesson/${d.itemId}`, ask = f.getByRole('dialog', { name: 'Discard what you typed?' });
  // A word being corrected.
  await f.goto(`${BASE}/class/${d.classId}`); await f.goto(`${BASE}${url}?task=back-one`); const sheet = f.getByRole('dialog', { name: 'Correct these words' }), words = f.locator('.frame-inner').getByText('questoins');
  await f.locator('.fix-spot').first().waitFor(); // the lesson is open and its words can be corrected
  await hold(f, words); await sheet.waitFor(); await back(f); assert.deepEqual([await sheet.count(), await ask.count()], [0, 0], 'nothing changed: Back closes it'); assert.equal(await where(f), url);
  await hold(f, words); await sheet.waitFor(); await sheet.getByRole('textbox').fill('Ask follow-up questions.'); await back(f); await ask.waitFor({ timeout: 3000 }); await pic(f, 'words-asked');
  await ask.getByRole('button', { name: 'Keep writing' }).tap(); await ask.waitFor({ state: 'detached' }); assert.equal(await sheet.getByRole('textbox').inputValue(), 'Ask follow-up questions.');
  await f.waitForTimeout(400); await back(f); await ask.getByRole('button', { name: 'Discard' }).tap(); await sheet.waitFor({ state: 'detached' }); assert.equal(await where(f), url);
  // A reply, and a message being changed.
  await f.goto(`${BASE}/people`); await f.locator('.pp-row').filter({ hasText: 'Mia Chan' }).first().tap(); const bubble = (t) => f.locator('[data-mid]').filter({ hasText: t }).first(), foot = f.locator('.chat-replying'); await bubble('Is the lesson').waitFor(); await f.waitForTimeout(500);
  const inChat = () => f.evaluate(() => new URLSearchParams(location.search).has('c')), menu = async (t, row) => { await bubble(t).dispatchEvent('contextmenu', { bubbles: true, clientX: 150, clientY: 300 }); const sheet = f.locator('.pho-sheet, [role=dialog]').last(); await sheet.getByRole('button', { name: row, exact: true }).tap(); await foot.waitFor(); await f.waitForTimeout(400); };
  await menu('Is the lesson', 'Reply'); await f.locator('.chat .ProseMirror').last().fill('See you there'); await back(f); assert.equal(await foot.count(), 0, 'Back takes the reply away'); assert.ok(await inChat(), 'and the chat stays'); assert.match(await f.locator('.chat .ProseMirror').last().innerText(), /See you there/);
  await menu('Yes, at six', 'Edit'); await f.locator('.chat .ProseMirror').last().fill('Yes, at seven.'); await back(f); await ask.waitFor({ timeout: 3000 }); await ask.getByRole('button', { name: 'Discard' }).tap(); await foot.waitFor({ state: 'detached' });
  assert.ok(await inChat()); assert.match(await f.locator('.chat .ProseMirror').last().innerText(), /See you there/, 'what was being written is there again');
  await f.waitForTimeout(400); await back(f); await until(f, 'then Back is the list', async () => !(await inChat()));
  await f.context().close();
}

const doc = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
/** A chat with Mia, and a group, in the store. */
const chats = (now) => {
  const said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: now - 6e4, text: 'Is the lesson at six?' }, all = { read: {}, got: {}, hidden: {}, createdBy: 'teacher1', at: now - 9e6, lastAt: said.at, last: { id: 'm1', ...said }, seen: { teacher1: now } };
  return {
    'chats/back': { ...all, kind: 'dm', title: '', classId: null, members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' } }, 'chats/back/msgs/m1': { ...said, content: doc(said.text) },
    'chats/many': { ...all, kind: 'group', title: 'Saturday walkers', classId: null, members: ['teacher1', 'mia', 'leo'], names: { teacher1: 'Arda', mia: 'Mia Chan', leo: 'Leo Costa' }, roles: { teacher1: 'teacher', mia: 'learner', leo: 'learner' } }, 'chats/many/msgs/m1': { ...said, content: doc(said.text) },
  };
};

/** A new document opens for writing: back to reading it. */
const read = async (f) => { const done = f.getByRole('button', { name: 'Done', exact: true }), menu = f.getByRole('button', { name: 'Menu', exact: true }); await done.or(menu).first().waitFor({ timeout: 60000 }); await f.waitForTimeout(600); if (await done.isVisible()) { await done.tap(); await done.waitFor({ state: 'hidden' }); await f.waitForTimeout(300); } };

async function levels(s, BASE) {
  const { demo: d } = s, now = Date.now(), cls = `/class/${d.classId}`;
  await put(s.p, { ...chats(now), [`classes/${d.classId}/threads/walk`]: { title: 'A place you walk to', body: 'Where do you like to walk?', by: 'teacher1', byName: 'Arda', teacher: true, at: now - 6e5, lastAt: now - 6e5, approved: true, hidden: false, pinned: false, locked: false, replyCount: 0 } });
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Speaking club plan'));
  const f = await device(s, 390, 844), sheet = f.locator('.ctx-sheet'), row = (name) => sheet.getByRole('menuitem', { name, exact: true });
  // A document's menus: a level at a time, then closed, then the page.
  await f.goto(`${BASE}/collab`); await f.goto(`${BASE}/doc/${id}`); await read(f); await f.getByRole('button', { name: 'Menu', exact: true }).tap(); await row('More').tap(); await row('View').tap(); await row('All menus').waitFor(); await f.waitForTimeout(400);
  await back(f); await row('View').waitFor({ timeout: 3000 }); assert.equal(await row('All menus').count(), 0, 'Back in a menu is all the menus'); await back(f); await row('More').waitFor({ timeout: 3000 }); await back(f); assert.equal(await sheet.count(), 0, 'then it closes'); assert.equal(await where(f), `/doc/${id}`);
  await f.getByRole('button', { name: 'Menu', exact: true }).tap(); await row('More').tap(); await row('View').tap(); await row('Page on screen').tap(); await row('Back').waitFor(); for (const there of ['All menus', 'View', 'More']) { await f.waitForTimeout(100); await back(f); await row(there).waitFor({ timeout: 3000 }); }
  await back(f); assert.equal(await sheet.count(), 0); await back(f); await until(f, 'one Back leaves the document', async () => (await where(f)) === '/collab');
  // A class: another tab, or a discussion, goes back a step at a time.
  await f.goto(`${BASE}/classes`); await f.goto(`${BASE}${cls}`); const tabs = f.getByRole('navigation', { name: 'Class sections' }), on = () => tabs.locator('.on').innerText(); await tabs.waitFor();
  await tabs.getByRole('button', { name: 'Reports' }).tap(); await tabs.getByRole('button', { name: 'Discussion' }).tap(); await f.locator('.disc-row button').first().tap(); await f.locator('.thread').waitFor();
  await back(f); assert.equal(await f.locator('.thread').count(), 0, 'from a discussion to the list'); assert.equal(await on(), 'Discussion'); await back(f); assert.equal(await on(), 'Lessons', 'from another tab to the first'); assert.equal(await where(f), cls);
  await back(f); await until(f, 'from the first tab, out of the class', async () => (await where(f)) === '/classes');
  // A chat: what was shared, the chat, the list.
  await f.goto(`${BASE}/people`); await f.locator('.pp-row').filter({ hasText: 'Mia Chan' }).first().tap(); const shared = f.getByRole('tab', { name: 'Shared materials' }).or(f.getByRole('button', { name: 'Shared materials' })).first(); await shared.tap(); await f.waitForTimeout(400);
  const at = () => f.evaluate(() => { const q = new URLSearchParams(location.search); return [q.has('c') || q.has('p'), q.get('tab')]; }); assert.deepEqual(await at(), [true, 'shared']);
  await back(f); assert.deepEqual(await at(), [true, null], 'Back is the chat'); await back(f); await until(f, 'then the list', async () => !(await at())[0]);
  await f.context().close();
}

async function narrow(s, BASE) {
  await put(s.p, chats(Date.now())); await s.p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); for (const t of ['Plan one', 'Plan two']) await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', t); });
  const f = await device(s, 360, 740);
  await f.goto(`${BASE}/people`); await f.locator('.pp-row').filter({ hasText: 'Saturday walkers' }).first().tap(); const name = f.locator('.chat-head-t b'); await name.waitFor();
  assert.ok(await name.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1), 'a group’s name is cut off'); await pic(f, 'group-name');
  const who = f.getByRole('button', { name: 'Saturday walkers. About this group' }), pane = f.getByRole('complementary', { name: 'About this group' }); assert.ok((await who.boundingBox()).height >= 44);
  await who.tap(); await pane.waitFor(); await back(f); assert.equal(await pane.count(), 0); await f.getByRole('button', { name: 'More', exact: true }).tap(); assert.equal(await f.getByRole('menuitem', { name: 'About this group' }).count(), 1); await f.getByRole('menuitem', { name: 'About this group' }).tap(); await pane.waitFor();
  // The calendar's dates, in every view, into next year.
  await f.goto(`${BASE}/timetable`); const title = f.locator('.ttb-title'); await title.waitFor();
  for (const view of ['Schedule', '3 days', 'Day']) { await f.getByRole('radio', { name: view, exact: true }).tap(); for (let i = 0; i < 5; i++) { const over = await title.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect(), b = e.getBoundingClientRect(), bar = e.closest('.ttb-bar').getBoundingClientRect(); return w.right > bar.right + 0.5 || w.left < b.left - 0.5 ? e.innerText : ''; }); assert.equal(over, '', `${view}: the date has no room`); await f.locator('.ttb-arrow').last().tap(); await f.waitForTimeout(150); } }
  // Whatever today is: over two months and over two years. On the smallest phone the second date goes under the first, whole.
  await f.getByRole('radio', { name: 'Schedule', exact: true }).tap();
  for (const w of [360, 320]) { await f.setViewportSize({ width: w, height: w === 320 ? 568 : 740 }); await onCalendarDays(f, async (day) => { const t = await calendarDates(f); assert.ok(!t.out && t.lines <= (w === 320 ? 2 : 1), `Schedule at ${w} on ${day}: the date has no room: ${JSON.stringify(t)}`); if (day === '2026-12-29') await pic(f, `calendar-dates-${w}`); }); }
  await f.setViewportSize({ width: 360, height: 740 });
  // What can be done with a chosen file, all in sight.
  await f.goto(`${BASE}/my-files?show=files`); const file = f.locator('[data-sel]').filter({ hasText: 'Plan one' }).first(); await file.waitFor();await hold(f, file); await f.getByRole('menuitem', { name: 'Choose several' }).tap();
  await f.locator('.pho-picks').waitFor(); await f.waitForTimeout(300);
  const acts = await f.locator('.pho-picks-acts > button').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), r.width >= 44, r.left >= 0 && r.right <= innerWidth, b.scrollWidth <= b.clientWidth + 1]; }));
  assert.ok(acts.length >= 5, JSON.stringify(acts)); assert.deepEqual(acts.filter((a) => !a[1] || !a[2] || !a[3]), [], 'an action is cut off'); await pic(f, 'file-actions');
  await f.context().close();
}

async function menus(s, BASE) {
  const f = await device(s, 360, 740), sheet = f.locator('.ctx-sheet');
  /** Where the last row in sight is cut, as a part of it; Close, with the menu's name, over the rows. */
  const looks = () => sheet.evaluate((el) => { const r = el.getBoundingClientRect(), x = el.querySelector('.pho-x'), c = x.getBoundingClientRect(), rows = [...el.querySelectorAll('.ctx-item')].map((x) => x.getBoundingClientRect()), last = rows.filter((x) => x.top < r.bottom).at(-1); return { close: c.top >= r.top && c.bottom <= r.bottom && c.top >= 0 && c.width >= 44 && c.height >= 44 && x.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)), cut: (r.bottom - last.top) / last.height, goesOn: el.scrollHeight > el.clientHeight + 1 }; });
  for (const [page, button] of [['/', 'Make'], ['/my-files?show=files', 'New']]) {
    await f.goto(`${BASE}${page}`); await f.getByRole('button', { name: button, exact: true }).tap({ timeout: 60000 }); await sheet.waitFor(); await f.waitForTimeout(350); const at = `${button} on ${page}`;
    const names = (await sheet.locator('.ctx-item .ctx-l').allInnerTexts()).map((w) => w.trim()); assert.deepEqual(names.slice(-3), ['Online lesson', 'Face-to-face, with devices', 'Face-to-face, with printouts'], at); assert.equal(await sheet.locator('.is-why', { hasText: 'On a computer or tablet' }).count(), 3, at);
    const l = await looks(); assert.ok(l.goesOn && l.close, `${at}: ${JSON.stringify(l)}`); assert.ok(l.cut > 0.35 && l.cut < 0.8, `${at}: the last row ends at ${l.cut}`); await pic(f, `menu-${button}`);
    await sheet.evaluate((e) => e.scrollTo(0, 9999)); await f.waitForTimeout(200); const end = await looks(); assert.ok(end.close && end.cut >= 1, `${at}, at its end: ${JSON.stringify(end)}`); await pic(f, `menu-${button}-end`);
    await sheet.getByRole('button', { name: 'Close', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
  }
  await f.context().close();
}

async function notSent(s, BASE) {
  const soon = new Date(); soon.setDate(soon.getDate() + 1); soon.setHours(18, 0, 0, 0);
  await put(s.p, { ...chats(Date.now()), [`classes/${s.demo.classId}/items/${s.demo.itemId}`]: { schedule: { at: +soon } } });
  const f = await device(s, 390, 844), row = f.locator('.pp-row').filter({ hasText: 'Mia Chan' }).first();
  await f.goto(`${BASE}/people`); await row.tap(); const box = f.locator('.chat .ProseMirror').last(); await box.waitFor(); await f.waitForTimeout(500); await box.fill('Bring your book');
  await f.waitForTimeout(100); await back(f); await until(f, 'the list doesn’t say what was not sent', async () => /Not sent: ?Bring your book/.test(await row.innerText()), 5000); await pic(f, 'not-sent');
  await row.tap(); await box.waitFor(); await until(f, 'the words have gone', async () => /Bring your book/.test(await box.innerText())); await box.fill(''); await f.waitForTimeout(400); await back(f); await until(f, 'it still says Not sent', async () => !/Not sent/.test(await row.innerText()) && /Is the lesson/.test(await row.innerText()), 5000);
  // A session's card.
  await f.goto(`${BASE}/timetable`); const view = f.getByRole('radio', { name: 'Schedule' }); await view.tap(); const card = f.locator('.ttb-pop-sheet'), open = async () => { await f.locator('.ttb-view button').filter({ hasText: '18:00' }).first().tap(); await card.waitFor(); await f.waitForTimeout(400); };
  await open(); await pic(f, 'session-card'); const r = await card.boundingBox(), day = await f.getByRole('radio', { name: 'Day', exact: true }).boundingBox();
  await f.touchscreen.tap(day.x + day.width / 2, day.y + day.height / 2); await card.waitFor({ state: 'detached' }); assert.equal(await view.getAttribute('aria-checked'), 'true', 'a tap beside the card pressed what was under it');
  await open(); const t = await card.locator('header').boundingBox(), c = await f.context().newCDPSession(f); const send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x: 120, y: t.y + t.height - 8 }]); for (let i = 1; i <= 12; i++) { await send('touchMove', [{ x: 120, y: t.y + t.height - 8 + i * 18 }]); await f.waitForTimeout(20); } await send('touchEnd', []);
  await card.waitFor({ state: 'detached', timeout: 3000 }); assert.ok(r.height > 0);
  await f.context().close();
}

async function onlyWhatWorks(s, BASE) {
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Speaking club plan'));
  const f = await device(s, 390, 844), sheet = f.locator('.ctx-sheet'), row = (name) => sheet.getByRole('menuitem', { name, exact: true }).or(sheet.getByRole('menuitemradio', { name, exact: true }));
  await f.goto(`${BASE}/doc/${id}`); await read(f); await f.getByRole('button', { name: 'Menu', exact: true }).tap(); await row('More').tap(); await row('View').waitFor(); for (const m of (await sheet.locator('.ctx-item').allInnerTexts()).filter((x) => ['View', 'Tools', 'Edit'].includes(x.trim()))) { await row(m.trim()).tap(); await row('All menus').waitFor(); for (const not of ['Show ruler', 'New window', 'Keyboard shortcuts']) assert.equal(await row(not).count(), 0, `${m}: ${not}`); await row('All menus').tap(); await row('View').waitFor(); }
  await sheet.getByRole('button', { name: 'Close', exact: true }).tap();
  // Settings: a part has its name and the arrow in the bar.
  await f.goto(`${BASE}/`); await f.goto(`${BASE}/settings`); const places = f.getByRole('navigation', { name: 'Settings' }), title = f.locator('.topbar .suite-title'); await places.waitFor(); assert.equal(await places.getByText('Keyboard shortcuts').count(), 0);
  await places.getByText('Appearance').tap(); await until(f, 'the bar doesn’t say where they are', async () => (await title.innerText()) === 'Appearance'); assert.equal(await f.getByText(/under your pointer/).count(), 0); assert.equal(await f.locator('.stg-back:visible').count(), 0); await pic(f, 'settings-part');
  await f.getByRole('button', { name: 'Back to Settings' }).tap(); await places.waitFor(); await back(f); await until(f, 'one Back leaves Settings', async () => (await where(f)) === '/');
  await f.goto(`${BASE}/settings#set-group-look`); await f.getByRole('button', { name: 'Back to Settings' }).tap(); await places.waitFor(); assert.equal(await where(f), '/settings');
  await f.context().close();
}

/** Leaves by the arrow at the top left. */
const arrow = async (f, name) => { await f.getByRole('link', { name: `Back to ${name}` }).or(f.getByRole('button', { name: `Back to ${name}` })).first().tap(); await f.waitForTimeout(500); };

async function theArrow(s, BASE) {
  const { demo: d } = s, cls = `/class/${d.classId}`, id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Speaking club plan'));
  const f = await device(s, 390, 844), files = '/my-files', plan = f.locator('[data-sel]').filter({ hasText: 'Speaking club plan' }).first();
  // Opened from My Files: the arrow is a step back, and Back then leaves My Files.
  await f.goto(`${BASE}/`); await f.goto(`${BASE}${files}?show=files`); await plan.tap({ timeout: 60000 }); await until(f, 'the document opens', async () => (await where(f)) === `/doc/${id}`); await read(f);
  await arrow(f, 'My Files'); await until(f, 'the arrow leads to My Files', async () => (await where(f)) === files); await plan.waitFor(); await back(f); await until(f, 'Back after the arrow leaves My Files', async () => (await where(f)) === '/');
  // Opened from a link: the class takes the lesson's place.
  await f.goto(`${BASE}${cls}/lesson/${d.itemId}`); await f.locator('.pho-back').waitFor({ timeout: 60000 }); await f.locator('.pho-back').tap(); await until(f, 'the arrow leads to the class', async () => (await where(f)) === cls); await back(f); await until(f, 'Back doesn’t open the lesson again', async () => (await where(f)) === '/');
  await f.context().close();
}

async function layers(s, BASE) {
  const { demo: d } = s, url = `/class/${d.classId}/lesson/${d.itemId}`, f = await device(s, 390, 844), plan = f.getByRole('region', { name: 'Lesson plan' });
  await f.goto(`${BASE}/class/${d.classId}`); await f.goto(`${BASE}${url}`); const more = f.locator('.suite-topbar').getByRole('button', { name: /^(More|File)/ }).last(); await more.waitFor({ timeout: 60000 });
  // The menu itself is a sheet, and goes first too.
  const box = f.getByRole('dialog', { name: 'More', exact: true }); await more.tap(); await box.waitFor(); await f.waitForTimeout(400); await back(f); await box.waitFor({ state: 'detached', timeout: 3000 }); assert.equal(await where(f), url, 'Back closes More');
  for (const leave of [() => back(f), () => arrow(f, 'the task')]) { await more.tap(); await f.getByRole('button', { name: /^Lesson plan/ }).or(f.getByRole('menuitem', { name: /^Lesson plan/ })).first().tap(); await plan.waitFor(); await f.waitForTimeout(400); await leave(); await plan.waitFor({ state: 'detached', timeout: 3000 }); assert.equal(await where(f), url, 'the lesson stays'); }
  // How a task is done, in a live lesson.
  await teachOnPhone(f, `${BASE}${url}`); const way = f.locator('.tp-pick[aria-haspopup]').first(), list = f.getByRole('listbox', { name: 'Interaction' }); await way.waitFor({ timeout: 60000 }); await f.waitForTimeout(600); await way.tap(); await list.waitFor(); await pic(f, 'live-way');
  await back(f); assert.equal(await list.count(), 0, 'Back closes the ways to do a task'); assert.equal(await f.getByText('Press Back again to leave').count(), 0); assert.equal(await where(f), url);
  // A sheet opened from Tools goes back to Tools.
  const tools = f.getByRole('dialog', { name: 'Tools', exact: true }); await f.getByRole('group', { name: 'Teaching', exact: true }).getByRole('button', { name: 'Tools', exact: true }).tap(); await tools.getByRole('button', { name: /^More/ }).tap(); const rest = f.getByRole('dialog', { name: 'More', exact: true }); await rest.waitFor(); assert.equal(await rest.getByText(/separate window/).count(), 0); await f.waitForTimeout(400);
  await back(f); await tools.waitFor({ timeout: 3000 }); assert.equal(await rest.count(), 0); await back(f); assert.equal(await tools.count(), 0); await f.waitForTimeout(300);
  await back(f); await f.getByText(/Press Back again to leave/).first().waitFor({ timeout: 3000 });
  await f.context().close();
}

async function samePlace(s, BASE) {
  const { demo: d } = s, cls = `/class/${d.classId}`, now = Date.now(), docs = {};
  for (let n = 0; n < 40; n++) {
    docs[`classes/${d.classId}/items/long${n}`] = { type: 'lesson', title: `Long lesson ${n}`, order: 1000 + n, status: 'published', topicId: null, at: now };
    docs[`resourceHubPublished/long${n}`] = { id: `long${n}`, resourceType: 'lesson', collectionId: 'upr', number: `${n}`, title: `Hub lesson ${n}`, summary: 'Every learner asks and answers.', focus: 'Present simple', level: 'B1', minutes: 25, interaction: 'Pairs', prep: 'None', energy: 2, mode: 'Face-to-face and online', publishedAt: now - n, edition: 1, sections: [] };
  }
  await put(s.p, docs); await s.p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); for (let n = 0; n < 24; n++) await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', `Long plan ${n}`); });
  const f = await device(s, 390, 844);
  for (const [page, row, ways] of [[cls, (n) => f.locator('a').filter({ hasText: `Long lesson ${n}` }), ['back', 'arrow']], ['/my-files?show=files', (n) => f.locator('[data-sel]').filter({ hasText: `Long plan ${n}` }), ['back', 'arrow']], ['/resource-hub?level=B1', (n) => f.locator('.hb-card').filter({ hasText: `Hub lesson ${n}` }), ['back']]]) for (const way of ways) {
    await f.goto(`${BASE}${page}`); const path = page.split('?')[0], card = row(12).first(); await card.waitFor({ timeout: 60000 }); await f.waitForTimeout(500); await card.scrollIntoViewIfNeeded(); await card.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await f.waitForTimeout(300);
    const top = async () => Math.round((await row(12).first().boundingBox()).y), was = await top(); await card.tap({ position: { x: 60, y: 14 } }); await until(f, `${page}: it opens`, async () => (await where(f)) !== path || (await f.getByRole('button', { name: 'Add to a class' }).count()) > 0); await f.waitForTimeout(900);
    if (path === '/my-files') await read(f); if (way === 'back') await back(f); else await f.locator('.pho-back').tap(); await until(f, `${page}, ${way}: the list has moved`, async () => (await where(f)) === path && (Math.abs((await top()) - was) < 4 || [was, await top()]), 10000);
  }
  // A place along the bottom opens where it was, and at its start the second time.
  await f.goto(`${BASE}${cls}`); const nav = f.getByRole('navigation', { name: 'Main', exact: true }), at = () => f.evaluate(() => location.pathname + location.search); await f.getByRole('navigation', { name: 'Class sections' }).getByRole('button', { name: 'Reports' }).tap(); await f.waitForTimeout(300);
  await nav.getByRole('link', { name: 'Calendar' }).tap(); await until(f, 'the calendar opens', async () => (await where(f)) === '/timetable'); await nav.getByRole('link', { name: 'Classes' }).tap(); await until(f, 'Classes is where it was', async () => (await where(f)) === cls); assert.equal(await f.getByRole('navigation', { name: 'Class sections' }).locator('.on').innerText(), 'Reports');
  await nav.getByRole('link', { name: 'Classes' }).tap(); await until(f, 'pressed again, its start', async () => (await at()) === '/classes');
  await f.context().close();
}

export const phoneBackJourneys = {
  'A phone’s Back in an exam says first that the time keeps running, and the time is in the bar while typing': exam,
  'A phone’s Back from a discussion is the list, and from the list the page before it': discussion,
  'A phone’s Back never throws words away: a correction asks, and a reply goes before the chat does': wordsStay,
  'A phone’s Back goes up one menu, and from another tab to the first one, before it leaves': levels,
  'A small phone: a group’s name, the calendar’s date and every action on a file have room': narrow,
  'A phone’s long menus: what works here first, Close always in sight, and the last row cut in half': menus,
  'A phone’s chat list says what was not sent, and a session’s card is pulled by its top': notSent,
  'A phone leaves out what needs a computer, and a part of Settings has its name and the arrow in the bar': onlyWhatWorks,
  'The arrow at the top left of a phone goes back a step, and never leads round in a circle': theArrow,
  'A phone’s Back closes the lesson plan, and the ways to do a task while teaching live, before the lesson': layers,
  'A phone keeps the place in a long list, and each place along the bottom opens where it was': samePlace,
};
