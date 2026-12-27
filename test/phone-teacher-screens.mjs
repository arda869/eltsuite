// A teacher's phone screens: the places along the bottom, teaching with one thumb, a class's page. Real touches.
// Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { device } from './phone-teacher.mjs';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await f().catch(() => false)) return; assert.fail(what); };
const back = async (p) => { await p.evaluate(() => history.back()); await p.waitForTimeout(500); };
const at = (p) => new URL(p.url()).pathname;
/** Everything pressed at the top and the bottom has room for a finger, and the page is no wider than the screen. */
const roomy = async (p, what, where) => {
  const bad = await p.evaluate((q) => [...document.querySelectorAll(q)].flatMap((e) => { const r = e.getBoundingClientRect(); if (!r.width) return []; let w = r.width, h = r.height; for (const x of ['::before', '::after']) { const c = getComputedStyle(e, x); if (c.content !== 'none' && c.position === 'absolute') { w = Math.max(w, parseFloat(c.width) || 0); h = Math.max(h, parseFloat(c.height) || 0); } } return w < 43.5 || h < 43.5 ? [`${e.getAttribute('aria-label') || e.textContent.trim()} ${Math.round(w)}×${Math.round(h)}`] : []; }), where);
  assert.deepEqual(bad, [], `${what}: too small for a finger`);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: wider than the screen`);
};
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const swipe = async (p, x, y, dx, dy) => { const c = await p.context().newCDPSession(p), T = (type, X, Y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] }); await T('touchStart', x, y); for (let i = 1; i <= 8; i++) { await T('touchMove', x + (dx * i) / 8, y + (dy * i) / 8); await p.waitForTimeout(16); } await T('touchEnd'); await p.waitForTimeout(400); };
const today = (h, m = 0) => new Date().setHours(h, m, 0, 0);

async function places(s, BASE, axe) {
  const { demo: d } = s, C = `classes/${d.classId}`;
  await put(s.p, { [`${C}/items/${d.itemId}`]: { schedule: { at: today(23, 58) } }, [`${C}/items/second`]: { type: 'lesson', title: 'A second lesson', topicId: null, order: 90, hidden: false, mode: 'online', schedule: { at: today(23, 59) } } });
  const said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: Date.now() - 6e4, text: 'Is the lesson at six?' };
  await put(s.p, { 'chats/touch': { kind: 'dm', title: '', members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' }, createdBy: 'teacher1', classId: null, at: said.at, lastAt: said.at, last: { id: 'm1', ...said }, seen: { teacher1: said.at - 9e5 }, read: {}, got: {}, hidden: {} } });
  const f = await device(s, 390, 844), bar = f.getByRole('navigation', { name: 'Main', exact: true }), place = (name) => bar.getByText(name, { exact: true });
  const on = (name) => until(f, `${name} isn’t the one chosen`, async () => (await bar.locator('.on').allInnerTexts()).join() === name);
  await f.goto(`${BASE}/`); await bar.waitFor(); await f.locator('.hm-later a').waitFor();
  assert.deepEqual((await bar.locator('.pho-word').allInnerTexts()), ['Home', 'Classes', 'Calendar', 'People', 'Apps']); await on('Home');
  assert.equal(await f.locator('.suite-topbar').getByRole('button', { name: /All apps/ }).count() + await f.locator('.suite-topbar').getByRole('link', { name: /^Messages/ }).count(), 0, 'they are along the bottom, once');
  await roomy(f, 'Home', '.suite-topbar button, .suite-topbar a, .pho-bar > *, .pho-main, .hm-acts .btn, .hm-later a'); await pic(f, 'home'); await axe(f, 'Home on a teacher’s phone');
  await bar.getByRole('link', { name: 'People, 1 new', exact: true }).waitFor();
  // Make is only its icon while the page goes down, and the end of the page is clear of it.
  const make = f.getByRole('button', { name: 'Make', exact: true }), page = f.locator('.page-frame'), word = make.locator('span');
  assert.ok(await word.isVisible()); await page.evaluate((e) => { e.scrollTop = 1e6; }); await until(f, 'Make keeps its word', async () => !(await word.isVisible()));
  const under = await page.evaluate((e) => { const last = [...e.children].filter((x) => x.getBoundingClientRect().height).at(-1).getBoundingClientRect().bottom, b = document.querySelector('.pho-main').getBoundingClientRect().top; return [last, b]; }); assert.ok(under[0] <= under[1] + 1, `the end of Home is under Make: ${under}`);
  await page.evaluate((e) => { e.scrollTop = 0; }); await until(f, 'Make stays small', () => word.isVisible());
  await make.tap(); await f.getByRole('menuitem', { name: 'Flashcards', exact: true }).waitFor(); await back(f); assert.equal(at(f), '/');
  // A later lesson is a row of its own.
  await f.locator('.hm-later a').first().tap(); await until(f, 'the later lesson doesn’t open', async () => /\/lesson\//.test(at(f))); assert.equal(await bar.count(), 0, 'a lesson has the whole screen'); await back(f);
  for (const [name, path] of [['Classes', '/classes'], ['Calendar', '/timetable'], ['People', '/people'], ['Home', '/']]) { await place(name).tap(); await until(f, `${name} doesn’t open`, async () => at(f) === path); await on(name); }
  // Every other app is in a sheet: pulled down, or Back, it closes.
  await place('Apps').tap(); const sheet = f.getByRole('dialog', { name: 'Apps', exact: true }); await sheet.waitFor(); await pic(f, 'apps'); await axe(f, 'Apps on a teacher’s phone');
  assert.equal(await sheet.getByRole('link', { name: 'Calendar', exact: true }).count(), 0); await back(f); assert.equal(await sheet.count(), 0);
  await place('Apps').tap(); await sheet.getByRole('link', { name: 'My Files', exact: true }).tap(); await until(f, 'My Files doesn’t open', async () => at(f) === '/my-files'); await on('Apps'); assert.equal(await sheet.count(), 0);
  // An open chat has the whole screen.
  await place('People').tap(); await f.locator('.pp-row').first().tap(); await f.locator('.chat-compose').waitFor(); assert.equal(await bar.count(), 0); await back(f); await bar.waitFor();
  // The calendar: its dates on one line, on the smallest phone too.
  await place('Calendar').tap(); await f.locator('.ttb-title').waitFor(); await pic(f, 'calendar'); await axe(f, 'Calendar on a teacher’s phone');
  for (const [w, h] of [[390, 844], [360, 640]]) {
    await f.setViewportSize({ width: w, height: h }); await f.waitForTimeout(300); await roomy(f, `Calendar at ${w}`, '.ttb-bar button, .pho-bar > *, .pho-main');
    const t = await f.locator('.ttb-title').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), box = e.closest('.ttb-bar').getBoundingClientRect(); return [b.height < 30, b.right <= box.right]; }); assert.deepEqual(t, [true, true], `the dates at ${w}`);
  }
  await f.getByRole('button', { name: 'Add', exact: true }).tap(); await f.getByRole('dialog').first().waitFor(); await back(f);
  // On its side: the bar is lower, and everything still has room.
  await f.setViewportSize({ width: 844, height: 390 }); await f.goto(`${BASE}/`); await bar.waitFor(); await f.locator('.hm-acts').waitFor(); await roomy(f, 'Home on its side', '.suite-topbar button, .suite-topbar a, .pho-bar > *'); await pic(f, 'home-sideways');
  await f.context().close();
  // A computer has none of it.
  await s.p.goto(`${BASE}/`); await s.p.locator('.hm-make').waitFor(); assert.equal(await s.p.locator('.pho-bar, .pho-main').count(), 0); await s.p.getByRole('button', { name: 'All apps', exact: true }).waitFor();
}

const KEYS = [['one', 'Where did you go?', 'Ask first: who went away last summer?'], ['two', 'What did you see?', '']];
async function teaching(s, BASE, axe) {
  const { demo: d } = s, root = `classes/${d.classId}/items/${d.itemId}/tasks/`;
  await s.p.evaluate(({ root, d, KEYS }) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(root)) delete fs[k];
    KEYS.forEach(([id, title, note], order) => {
      const gap = (n, w) => ({ type: 'paragraph', content: [{ type: 'text', text: 'We ' }, { type: 'gap', attrs: { id: id + n, answers: [w] } }, { type: 'text', text: ' there.' }] });
      fs[root + id] = { kind: 'task', title, instructions: 'Write one word in each gap.', order, hidden: false, locked: false, content: { type: 'doc', content: [gap(1, 'went'), gap(2, 'stayed')] } };
      fs[`${root}${id}/private/key`] = { answers: { [id + 1]: ['went'], [id + 2]: ['stayed'] } };
      if (note) fs[`${root}${id}/private/notes`] = { text: note, doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: note }] }] } };
    });
    const L = Object.entries(fs).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`) && k.split('/').length === 4).slice(0, 2);
    L.forEach(([k, v], i) => { fs[`classes/${d.classId}/presence/pt-${i}`] = { name: v.displayName, learnerId: k.split('/')[3], itemId: d.itemId, taskId: 'one', at: { __ts: Date.now() + 6e6 } }; });
    localStorage.mockfs = JSON.stringify(fs);
  }, { root, d, KEYS });
  const f = await device(s, 390, 844), url = `${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`, bar = f.getByRole('group', { name: 'Teaching', exact: true }), press = (name) => bar.getByRole('button', { name, exact: true });
  const top = f.locator('.suite-topbar'), sheet = (name) => f.getByRole('dialog', { name, exact: true }), close = (box) => box.getByRole('button', { name: 'Close', exact: true }).tap(), live = () => f.evaluate((k) => JSON.parse(localStorage.mockfs)[k], `classes/${d.classId}/live/state`);
  await f.goto(url); await bar.waitFor(); await top.getByText('Task 1 of 2', { exact: true }).waitFor(); await top.getByText('Live · 2 here').waitFor();
  assert.deepEqual((await bar.locator('button:visible').allInnerTexts()).map((t) => t.trim()), ['Previous', 'Your class', 'Show answers', 'Tools', 'Next']);
  assert.ok(await press('Previous').isDisabled(), 'there is nothing before the first'); assert.equal(await f.locator('.frame-foot, .tb-teach').count(), 0, 'each thing is in one place');
  // Who needs you.
  const [, who] = await f.evaluate(async (c) => {
    const { setSignal } = await import('/src/lib/session.ts'), fs = JSON.parse(localStorage.mockfs), at = (i) => fs[`classes/${c}/presence/pt-${i}`];
    await setSignal(c, 'pt-0', { name: at(0).name, learnerId: at(0).learnerId, hand: true, handAt: Date.now() - 125e3 }); await setSignal(c, 'pt-1', { name: at(1).name, learnerId: at(1).learnerId, stuck: true, stuckAt: Date.now() - 65e3 }); return [at(0).name, at(1).name];
  }, d.classId);
  const need = top.getByRole('button', { name: '2 need you. See who', exact: true }); await need.waitFor(); await pic(f, 'teaching'); await axe(f, 'Teaching on a phone');
  await roomy(f, 'Teaching', '.suite-topbar button, .suite-topbar a, .pt-bar button, .pt-strip, .frame-head button');
  await need.tap(); await sheet('They need you').waitFor(); await pic(f, 'need-you'); await axe(f, 'Who needs you on a phone'); assert.match(await sheet('They need you').innerText(), /has a hand up\s+For 2 minutes[^]*asks for help\s+For 1 minute/);
  await sheet('They need you').getByRole('button', { name: /^Lower/ }).tap(); const one = f.getByRole('dialog', { name: / needs you$/ }); await one.waitFor(); await one.getByRole('button', { name: /work$/ }).tap(); await f.locator('.detail-dialog').waitFor();
  assert.match(await f.locator('.detail-dialog').innerText(), new RegExp(who.split(' ')[0])); await back(f); assert.equal(await f.locator('.detail-dialog').count(), 0); await f.getByRole('button', { name: 'Back to the task' }).tap();
  await top.getByRole('button', { name: '1 needs you. See who', exact: true }).waitFor();
  // The notes come up with a finger or a press, and can be written.
  const strip = f.locator('.pt-strip'), s1 = await strip.boundingBox(); assert.match(await strip.innerText(), /Ask first/);
  await swipe(f, 195, s1.y + 14, 0, -160); await sheet('Your notes').waitFor(); await pic(f, 'notes-up'); await sheet('Your notes').getByRole('button', { name: 'Edit the notes' }).tap(); await sheet('Your notes').locator('[contenteditable=true]').first().tap(); await f.keyboard.type('And then, '); await sheet('Your notes').getByRole('button', { name: 'Done' }).tap(); await back(f); assert.equal(await sheet('Your notes').count(), 0); await until(f, 'the strip has the old words', async () => /And then/.test(await strip.innerText()));
  // Answers: all of them, away again; then one at a time.
  const shown = () => f.locator('.frame-body .gap-result, .frame-body .gap-revealed, .frame-body [data-revealed]').count();
  await press('Show answers').tap(); await press('Hide answers').waitFor(); assert.equal((await live()).revealed.one, -1); await pic(f, 'answers-on'); await press('Hide answers').tap(); await press('Show answers').waitFor(); assert.ok(!(await live()).revealed.one, `answers stay: ${await shown()}`);
  await press('Tools').tap(); await axe(f, 'Tools on a phone'); await sheet('Tools').getByRole('switch', { name: /^Follow me/ }).tap(); await until(f, 'nobody follows', async () => (await live()).sync === true); await pic(f, 'tools');
  await sheet('Tools').getByRole('button', { name: /^How answers show/ }).tap(); await sheet('How answers show').getByRole('radio', { name: /^One at a time/ }).tap(); await top.getByText('They follow you').waitFor();
  await press('Show answers').tap(); await press('Next answer').tap(); await press('Hide answers').tap(); await press('Show answers').waitFor();
  // The timer: its time is on the button.
  await press('Tools').tap(); await sheet('Tools').getByRole('button', { name: 'Timer', exact: true }).tap(); await sheet('Timer').getByRole('button', { name: '5 min', exact: true }).tap(); await until(f, 'no time on the button', async () => /4:|5:/.test(await bar.innerText())); assert.equal(await f.locator('.pho-sheet').count(), 0);
  await press('Your class').tap(); await f.locator('.live-panel .lgrid').waitFor(); await back(f).catch(() => {}); if (await f.getByRole('button', { name: 'Back to the task' }).isVisible()) await f.getByRole('button', { name: 'Back to the task' }).tap();
  await press('Next').tap(); await top.getByText('Task 2 of 2', { exact: true }).waitFor(); assert.ok(await press('Next').isDisabled());
  await top.getByRole('button', { name: /Choose a task$/ }).tap(); await f.getByRole('menuitemradio', { name: /^1\. / }).or(f.getByRole('menuitem', { name: /^1\. / })).or(f.getByRole('menuitemcheckbox', { name: /^1\. / })).first().tap(); await top.getByText('Task 1 of 2', { exact: true }).waitFor();
  // The smallest phone, then on its side: the same things, all of them in sight.
  await f.setViewportSize({ width: 360, height: 640 }); await f.waitForTimeout(400); await roomy(f, 'Teaching at 360', '.suite-topbar button, .suite-topbar a, .pt-bar button, .frame-head button'); assert.ok(await f.locator('.frame-body').evaluate((e) => e.clientHeight) > 220, 'the task has no room');
  await f.setViewportSize({ width: 844, height: 390 }); await f.waitForTimeout(400); await pic(f, 'teaching-sideways'); await axe(f, 'Teaching on a phone on its side'); await roomy(f, 'Teaching on its side', '.suite-topbar button, .suite-topbar a, .pt-bar button');
  assert.deepEqual(await bar.locator('button:visible').evaluateAll((l) => l.filter((b) => { const r = b.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight || r.right > innerWidth; }).length), 0); await press('Notes').tap(); await sheet('Your notes').waitFor(); await close(sheet('Your notes'));
  // End asks first.
  await top.getByRole('button', { name: 'End the lesson', exact: true }).tap(); await f.getByRole('button', { name: 'End the lesson', exact: true }).last().waitFor(); await f.getByText(/Learners stop following/).waitFor(); await f.getByRole('button', { name: 'Cancel', exact: true }).tap(); assert.ok(await bar.count());
  await f.context().close();
}

export const phoneTeacherScreenJourneys = {
  'Teaching with one thumb: Previous, Your class, Show answers, Tools and Next along the bottom, the notes over them, and who needs you at the top': teaching,
  'A teacher’s phone: Home, Classes, Calendar, People and Apps along the bottom, and Make above them': places,
};
