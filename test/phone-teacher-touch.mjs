// A teacher's phone, worked with fingers: real touches (swipe, hold, two fingers) and the phone's own Back. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { device, teachOnPhone } from './phone-teacher.mjs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
/** Fingers on the glass: `path` is where each of them goes, one step after another. `rest`: how long they stay first. */
async function touch(p, path, { rest = 0, step = 25, last } = {}) {
  const c = await p.context().newCDPSession(p), at = (l) => l.map(([x, y], id) => ({ x, y, id }));
  // Each touch says when the finger moved, as a phone's glass does: a page too busy to answer doesn't make a quick finger a slow one.
  let when = Date.now() / 1000; const send = (type, touchPoints, ms) => c.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: (when += ms / 1000) });
  await send('touchStart', at(path[0]), 0); await p.waitForTimeout(rest);
  for (const [i, l] of path.slice(1).entries()) { await send('touchMove', at(l), step + (i ? 0 : rest)); await p.waitForTimeout(step); }
  await last?.();
  await send('touchEnd', [], step); await c.detach(); await p.waitForTimeout(450);
}
/** The task is there and stays: the cover that says it is opening can come a moment after the bar does. */
const settled = async (p) => { for (let calm = 0; calm < 8; await p.waitForTimeout(150)) calm = (await p.locator('.task-frame :is(.frame-veil, .loader)').count()) ? 0 : calm + 1; };
const line = (x, y, dx, dy, n = 10) => Array.from({ length: n + 1 }, (_, i) => [[x + (dx * i) / n, y + (dy * i) / n]]);
const swipe = (p, x, y, dx, dy, o) => touch(p, line(x, y, dx, dy), o);
const spread = (p, x, y, from, to) => touch(p, Array.from({ length: 11 }, (_, i) => { const d = from + ((to - from) * i) / 10; return [[x, y - d], [x, y + d]]; }));
const hold = async (p, x, y) => { await p.locator('.wait-cover').waitFor({ state: 'detached' }); return touch(p, [[[x, y]]], { rest: 750 }); };
const middle = async (l) => { await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/** The phone's Back. */
const back = async (p) => { await p.evaluate(() => history.back()); await p.waitForTimeout(500); };
const where = (p) => p.evaluate(() => location.pathname);
const store = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const lesson = (f) => f.locator('.cw-row').filter({ has: f.getByRole('button', { name: /^More for (?!the topic)/ }) }).first();

async function goesBack(s, BASE) {
  const { demo: d } = s, f = await device(s, 390, 844), cls = `/class/${d.classId}`;
  const windows = () => f.locator('.wn-back').count(), more = async (what) => { await lesson(f).getByRole('button', { name: /^More for/ }).tap(); await f.getByRole('menuitem', { name: what }).tap(); };
  await f.goto(`${BASE}/classes`); await f.locator(`a[href="${cls}"]`).first().tap(); await lesson(f).waitFor();
  // A menu, the apps, and a window with a list open over it: the top one first.
  await lesson(f).getByRole('button', { name: /^More for/ }).tap(); await f.locator('.ctx-sheet').waitFor(); await back(f); assert.equal(await f.locator('.ctx-sheet').count(), 0, 'Back closes a menu');
  await f.getByRole('button', { name: 'Apps', exact: true }).tap(); await f.locator('.pho-apps').first().waitFor(); await back(f); assert.equal(await f.locator('.pho-apps').count(), 0, 'Back closes the apps');
  await more('Share…'); await f.locator('.wn').getByRole('button', { name: 'Who can open it' }).tap(); await f.locator('.pick').waitFor();
  await back(f); assert.deepEqual([await f.locator('.pick').count(), await windows()], [0, 1], 'the list closes, and the window under it stays');
  await back(f); assert.equal(await windows(), 0, 'then the window'); assert.equal(await where(f), cls, 'and the page stays');
  // Closed with its own button: the next Back is the page's, once.
  await more('Share…'); await f.locator('.wn').getByRole('button', { name: 'Done' }).tap(); await until(f, 'the window stays', async () => !(await windows()));
  await back(f); assert.equal(await where(f), '/classes', 'after a window closed by its button, one Back leaves the page');
  // A reload with a window open: the window has gone, and one Back leaves.
  await f.locator(`a[href="${cls}"]`).first().tap(); await lesson(f).waitFor(); await more('Share…'); await f.locator('.wn').waitFor(); await f.reload(); await lesson(f).waitFor(); assert.equal(await windows(), 0);
  await back(f); await until(f, 'after a reload, one Back leaves the page', async () => (await where(f)) === '/classes');
  // A link pressed in something open: it goes there, and Back comes to the page it was pressed on, with nothing over it.
  await f.locator(`a[href="${cls}"]`).first().tap(); await lesson(f).waitFor(); await f.getByRole('button', { name: 'Apps', exact: true }).tap(); await f.locator('.pho-apps a[href="/my-files"]').first().tap(); await until(f, 'the link goes nowhere', async () => (await where(f)) === '/my-files');
  await back(f); assert.equal(await where(f), cls, 'one Back from the link'); assert.equal(await f.locator('.pho-apps').count(), 0);
  // Teaching: a tool closes first, one Back never ends or leaves the lesson, and a second straight after does leave the page.
  await teachOnPhone(f, `${BASE}${cls}/lesson/${d.itemId}`); await f.locator('.lesson-layout.teaching').waitFor();
  const tools = f.getByRole('dialog', { name: 'Tools', exact: true }); await f.getByRole('button', { name: 'Tools', exact: true }).tap(); await tools.waitFor(); await back(f); assert.equal(await tools.count(), 0, 'Back closes the tools');
  await back(f); await f.getByText('Press Back again to leave. The lesson stays on.').waitFor(); assert.ok(await f.locator('.lesson-layout.teaching').count(), 'one Back leaves a live lesson');
  await f.waitForTimeout(3600); await back(f); assert.ok(await f.locator('.lesson-layout.teaching').count(), 'a Back much later is a first one again');
  await back(f); await until(f, 'Back twice stays in the lesson', async () => !(await f.locator('.lesson-layout.teaching').count()));
  await f.context().close();
}

/** Something in the store before a phone opens on it. */
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);

async function lists(s, BASE) {
  const { demo: d } = s, now = Date.now(), said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: now - 6e4, text: 'Is the lesson at six?' };
  await put(s.p, { 'chats/touch': { kind: 'dm', title: '', members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' }, createdBy: 'teacher1', classId: null, at: now - 9e6, lastAt: said.at, last: { id: 'm1', ...said }, seen: { teacher1: now - 8e6 }, read: {}, got: {}, hidden: {} }, 'chats/touch/msgs/m1': { ...said, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: said.text }] }] }, blocks: 0, mentions: [], key: {} } });
  const f = await device(s, 390, 844); await f.goto(`${BASE}/class/${d.classId}`);
  const row = lesson(f); await row.waitFor(); const id = (await row.getAttribute('id')).slice(5), hidden = async () => !!(await store(f, `classes/${d.classId}/items/${id}`)).hidden, was = await hidden();
  const [x, y] = await middle(row);
  const act = (name) => f.locator('.row-swipe').getByRole('button', { name, exact: true }), shut = async () => {
    await f.locator('.row-swipe:visible').waitFor({ state: 'detached' }); // each topic has its own
    // With less motion a row is back one frame after its buttons go: no finger is that quick, but this one is.
    await until(f, 'the row isn’t back', () => f.evaluate(() => [...document.querySelectorAll('[data-swipes] :is([data-sel], [data-row], [data-menu-row])')].every((r) => getComputedStyle(r).translate === 'none')));
  };
  // A little to the left and back again: nothing. Further: its buttons show and wait, and a touch elsewhere puts the row back.
  await touch(f, [...line(x + 80, y, -120, 0, 8), ...line(x - 40, y, 110, 0, 6)]); assert.equal(await hidden(), was, 'taken back, it changes nothing');
  await swipe(f, x + 80, y, -170, 0); await act('Share').waitFor(); await f.waitForTimeout(400); await pic(f, 'lesson-swiped'); assert.equal(await hidden(), was, 'a look at the buttons does nothing');
  await f.touchscreen.tap(x, 60); await shut(); assert.equal(await where(f), `/class/${d.classId}`, 'the touch that puts it back opens nothing');
  // The button does it. So does going all the way across, and Undo is there each time.
  await swipe(f, x + 80, y, -170, 0); await act(was ? 'Show' : 'Hide').tap(); await until(f, 'the button does nothing', async () => (await hidden()) !== was); await f.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(f, 'Undo doesn’t bring it back', async () => (await hidden()) === was); await shut();
  await swipe(f, x + 140, y, -290, 0); await until(f, 'the lesson isn’t hidden', async () => (await hidden()) !== was); assert.equal(await where(f), `/class/${d.classId}`);
  await f.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(f, 'Undo doesn’t bring it back', async () => (await hidden()) === was);
  // Held: the row's own menu, and lifting the finger opens nothing.
  const [hx, hy] = await middle(row); await hold(f, hx - 40, hy); await f.getByRole('menuitem', { name: /from learners|to learners/ }).waitFor(); assert.equal(await where(f), `/class/${d.classId}`, 'holding opens the lesson');
  assert.equal(await f.getByRole('menuitem', { name: 'Copy the link' }).count(), 0, 'the browser’s own rows are in it');
  // A sheet goes down with the finger: a little, and it is back; further, and it closes.
  const sheet = f.locator('.ctx-sheet'), top = async () => (await sheet.boundingBox()).y, from = await top();
  await touch(f, line(195, from + 40, 0, 60, 12), { step: 40 }); await until(f, 'it doesn’t come back', async () => Math.abs((await top()) - from) < 1);
  await swipe(f, 195, from + 40, 0, 260); assert.equal(await sheet.count(), 0, 'pulled down, it stays');
  // The chats: read, and unread again.
  await f.goto(`${BASE}/people`); const chat = f.locator('.pp-row:has(.pp-new)').first(); await chat.waitFor(); const name = await chat.locator('b').first().innerText(), same = f.locator('.pp-row').filter({ hasText: name }).first();
  let [cx, cy] = await middle(chat); await swipe(f, cx + 80, cy, -180, 0); await act('Delete').waitFor(); assert.ok(await same.locator('.pp-new').count(), 'a look at the buttons reads the chat'); await act('Read').tap(); await until(f, 'the chat isn’t read', async () => !(await same.locator('.pp-new').count())); assert.ok(!/[?&]c=/.test(f.url()), 'the swipe opens the chat');
  await shut(); [cx, cy] = await middle(same); await swipe(f, cx + 140, cy, -290, 0); await until(f, 'the chat isn’t unread', async () => !!(await same.locator('.pp-new').count()));
  // A learner: what is asked first is asked here too.
  await f.goto(`${BASE}/class/${d.classId}?tab=learners`); const person = f.locator('.lr-row').first(); await person.waitFor(); const [lx, ly] = await middle(person); await swipe(f, lx + 80, ly, -180, 0); await act('Remove').waitFor(); await act('PIN').tap(); await f.getByRole('dialog', { name: /PIN$/ }).getByRole('button', { name: /^Give a new PIN/ }).waitFor(); await back(f);
  // Home: the same by a swipe, by holding, and by the •••. What has one button that deletes never does it by going all the way.
  await f.evaluate(async () => { const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'); await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Trip letter', ''); });
  await f.goto(`${BASE}/`); const file = f.locator('.hm-rows li', { hasText: 'Trip letter' }); await file.waitFor(); await file.evaluate((e) => e.scrollIntoView({ block: 'center' })); let [ox, oy] = await middle(file);
  await hold(f, ox - 40, oy); await f.getByRole('menuitem', { name: 'Rename' }).waitFor(); assert.equal(await where(f), '/', 'holding opens the file'); await back(f);
  await file.getByRole('button', { name: 'More for Trip letter' }).tap(); await f.getByRole('menuitem', { name: 'Make a copy' }).waitFor(); await back(f);
  [ox, oy] = await middle(file); await swipe(f, ox + 80, oy, -180, 0); await act('Share').waitFor(); await act('Delete').tap(); await file.waitFor({ state: 'detached' }); await f.getByRole('button', { name: 'Undo', exact: true }).tap(); await file.waitFor();
  await f.context().close();
}

async function calendar(s, BASE) {
  const soon = new Date(); soon.setDate(soon.getDate() + 1); soon.setHours(18, 0, 0, 0);
  await put(s.p, { [`classes/${s.demo.classId}/items/${s.demo.itemId}`]: { schedule: { at: +soon } } });
  const f = await device(s, 390, 844); await f.goto(`${BASE}/timetable`); const view = f.getByRole('radio', { name: 'Schedule' }); await view.waitFor();
  assert.equal(await view.getAttribute('aria-checked'), 'true', 'a phone starts with what is coming up');
  await f.getByRole('radio', { name: 'Day', exact: true }).tap(); const title = f.locator('.ttb-title'), first = await title.innerText();
  await swipe(f, 300, 500, -200, 0, { last: () => pic(f, 'day-swiped') }); const next = await title.innerText(); assert.notEqual(next, first); assert.equal(await f.locator('.ttb-pop-sheet').count(), 0, 'a swipe adds nothing');
  await swipe(f, 90, 500, 200, 0); assert.equal(await title.innerText(), first);
  // Up and down is still the hours.
  const hours = f.locator('.ttb-scroll'), up = await hours.evaluate((e) => (e.scrollTop = 300)); await swipe(f, 200, 600, 8, -200); assert.equal(await title.innerText(), first); assert.ok((await hours.evaluate((e) => e.scrollTop)) > up + 50, 'the hours don’t scroll');
  const tall = () => f.locator('.ttb-body').evaluate((e) => e.offsetHeight), was = await tall();
  await spread(f, 200, 500, 40, 80); const more = await tall(); assert.ok(more > was * 1.4, `two fingers apart: ${was} to ${more}`); await pic(f, 'hours-taller');
  await spread(f, 200, 500, 100, 40); assert.ok((await tall()) < more * 0.7);
  await f.getByRole('button', { name: 'Days and calendars' }).tap(); const now = await tall(); await f.getByRole('button', { name: 'Taller hours' }).tap(); await until(f, 'the button does nothing', async () => (await tall()) > now);
  await back(f); assert.equal(await f.locator('.ttb-drawer-scrim').count(), 0, 'Back closes the side'); assert.equal(await where(f), '/timetable');
  // The view chosen last is there next time.
  await f.reload(); await view.waitFor(); assert.equal(await f.getByRole('radio', { name: 'Day', exact: true }).getAttribute('aria-checked'), 'true');
  // A session's card goes down with the finger.
  await view.tap(); await f.locator('.ttb-view button').filter({ hasText: '18:00' }).first().tap(); const card = f.locator('.ttb-pop-sheet'); await card.waitFor(); await f.waitForTimeout(300); const r = await card.boundingBox();
  await swipe(f, 195, r.y + 12, 0, 220); assert.equal(await card.count(), 0, 'pulled down, the card stays');
  await f.context().close();
}

async function work(s, BASE) {
  const { p: T, ctx, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}/tasks`;
  const write = (id, order, title) => ({ kind: 'task', title, instructions: 'Write about a place you know well. '.repeat(30), order, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id, minWords: 0, points: 10, rubric: 'none', criteria: [] } }] } });
  await T.evaluate(({ at, tasks }) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(at + '/')) delete fs[k]; for (const [id, t] of Object.entries(tasks)) { fs[`${at}/${id}`] = t; fs[`${at}/${id}/private/key`] = {}; } localStorage.mockfs = JSON.stringify(fs); }, { at, tasks: { one: write('w', 0, 'A place you know'), two: write('x', 1, 'A place you’d like to see') } });
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  for (const id of ['one', 'two']) { await M.goto(`${BASE}/learn/${d.itemId}?task=${id}`); await M.locator('.writing-q textarea').fill('A small village near the sea, with one shop.'); await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await until(M, `${id} was not handed in`, () => M.evaluate((id) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, a]) => k.includes('/answers/') && a.taskId === id && a.checked), id)); }
  await M.close();
  const f = await device(s, 390, 844);
  await f.goto(`${BASE}/class/${d.classId}?tab=reports`); await f.getByRole('tab', { name: /^To mark/ }).tap({ timeout: 15000 }); await f.locator('.rp-marks button').first().tap(); await f.locator('.mark-box .am-text').first().waitFor(); await until(f, 'the second piece of work never joins the list', async () => /No mark yet\./.test(await f.locator('.wn').innerText()));
  const say = f.getByLabel('A comment for the learner'), sub = () => f.locator('.wn').innerText(), before = await sub();
  await until(f, 'what the learner wrote isn’t where it opens', () => f.locator('.mark-paper').first().evaluate((e) => { const t = e.getBoundingClientRect().top; return t >= 0 && t < innerHeight / 2; })); // the sheet has come up
  const seen = await f.locator('.mark-paper').first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, innerHeight, document.activeElement.tagName]; });
  assert.ok(seen[0] >= 0 && seen[0] < seen[1] / 2, `what the learner wrote isn’t where it opens: ${seen}`); assert.ok(!/INPUT|TEXTAREA/.test(seen[2]), 'the keyboard is open');
  for (const field of [say, f.locator('.mark-score input')]) assert.ok((await field.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) >= 16, 'a field smaller than 16 px');
  assert.match(before, /No mark yet\./); await say.fill('A clear picture of the place.'); await until(f, 'a comment is a mark too', async () => /when you press Next\./.test(await sub())); const first = await sub();
  const [x, y] = await middle(f.locator('.am-text').first());
  // Words being chosen are not a swipe.
  await f.locator('.am-text').first().evaluate((e) => getSelection().selectAllChildren(e)); await swipe(f, x + 100, y, -200, 0); assert.equal(await sub(), first, 'words are being chosen'); await f.evaluate(() => getSelection().removeAllRanges()); await f.waitForTimeout(300);
  const [x1, y1] = await middle(f.locator('.am-text').first()); await swipe(f, x1 + 100, y1, -200, 0); await until(f, 'the next work isn’t there', async () => (await sub()) !== first && !!(await f.locator('.am-text').count())); assert.equal(await say.inputValue(), '');
  assert.equal((await f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, a]) => k.includes('/answers/') && a.marks && Object.keys(a.marks).length).length)), 0, 'a swipe sends nothing');
  const [x2, y2] = await middle(f.locator('.am-text').first()); await swipe(f, x2 - 100, y2, 200, 0); await until(f, 'what was written has gone', async () => (await say.inputValue()) === 'A clear picture of the place.');
  // The tasks of a lesson, looking through it and teaching.
  await f.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=one`); const title = f.locator('.task-title').first(); await title.waitFor(); await f.waitForTimeout(500);
  const both = async (what) => { await swipe(f, 320, 420, -220, 0); await until(f, `${what}: the next task`, async () => /like to see/.test(await title.innerText())); await swipe(f, 80, 420, 220, 0); await until(f, `${what}: the task before`, async () => /you know/.test(await title.innerText())); };
  await both('Looking through'); await swipe(f, 80, 420, 220, 0); assert.ok(/you know/.test(await title.innerText()), 'there is nothing before the first');
  await teachOnPhone(f, f.url()); await f.locator('.lesson-layout.teaching').waitFor(); await f.locator('.pt-bar').waitFor(); await settled(f); await both('Teaching'); // the task is there, not the cover that says it is opening
  // On its side: the arrows and the answers are on the screen, and the end of the task can be reached.
  await f.setViewportSize({ width: 844, height: 340 }); await f.waitForTimeout(500);
  assert.equal(await f.locator('.pt-bar button:visible').count(), 6); const out = await f.locator('.pt-bar button').evaluateAll((l) => l.map((b) => b.getBoundingClientRect()).filter((r) => r.width && (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth)).length); assert.equal(out, 0, 'what is pressed is cut off sideways'); await pic(f, 'sideways');
  await f.context().close();
}

// Opening something slides it in, going back slides it out, a tab fades and the next task comes from its side.
async function slides(s, BASE) {
  const { demo: d } = s, cls = `/class/${d.classId}`;
  const phone = async (reducedMotion) => {
    const f = await device(s, 390, 844); await f.emulateMedia({ reducedMotion });
    await f.addInitScript(() => {
      const start = document.startViewTransition.bind(document), animate = Element.prototype.animate; window.moved = [];
      document.startViewTransition = (turn) => { const v = start(turn), note = { page: '' }; window.moved.push(note); v.ready.then(() => { note.page = document.documentElement.dataset.slide; }, () => {}); return v; };
      // Not the press itself, which goes in a little under every finger (phone-feel.mjs).
      Element.prototype.animate = function (k, how) { if (k[0]?.scale === undefined) window.moved.push({ part: this.className, ms: how.duration }); return animate.call(this, k, how); };
    });
    return { f, moves: async () => { await f.waitForTimeout(1500); return f.evaluate(() => window.moved.splice(0)); }, into: () => f.locator(`a[href="${cls}"]`).first().tap() };
  };
  const { f, moves, into } = await phone('no-preference'); await f.goto(`${BASE}/classes`); await f.locator(`a[href="${cls}"]`).first().waitFor(); await moves();
  await into(); await lesson(f).waitFor(); assert.deepEqual((await moves()).filter((m) => 'page' in m), [{ page: 'in' }]);
  assert.equal(await f.evaluate(() => document.documentElement.dataset.slide), undefined, 'nothing of it stays');
  await f.getByRole('button', { name: 'Learners', exact: true }).tap(); assert.deepEqual((await moves()).map((m) => m.ms), [180], 'the tab');
  await back(f); await until(f, 'Back isn’t the first tab', async () => (await where(f)) === cls); assert.deepEqual((await moves()).filter((m) => 'page' in m), [], 'back to the first tab, the page stays');
  await back(f); await until(f, 'Back isn’t the classes', async () => (await where(f)) === '/classes'); assert.deepEqual((await moves()).filter((m) => 'page' in m), [{ page: 'back' }]);
  await f.getByRole('link', { name: 'People' }).tap(); await until(f, 'People doesn’t open', async () => (await where(f)) === '/people'); assert.deepEqual((await moves()).filter((m) => 'page' in m), [], 'a place along the bottom changes at once');
  await f.goto(`${BASE}${cls}/lesson/${d.itemId}`); await settled(f); await moves(); const next = f.getByRole('button', { name: /^Next task/ });
  await next.tap(); await settled(f); assert.deepEqual((await moves()).map((m) => [m.part.split(' ')[0], m.ms]), [['frame-head', 180], ['frame-body', 180]]);
  // Never while something is still: an exam, or the screen the class looks at.
  await f.goto(`${BASE}/classes`); await f.locator(`a[href="${cls}"]`).first().waitFor(); await f.evaluate(() => document.body.setAttribute('data-still', '')); await moves(); await into(); await lesson(f).waitFor(); assert.deepEqual(await moves(), [], 'it moves in an exam');
  await f.context().close();
  // And never for someone who has asked for less movement.
  const calm = await phone('reduce'); await calm.f.goto(`${BASE}/classes`); await calm.f.locator(`a[href="${cls}"]`).first().waitFor(); await calm.moves();
  await calm.into(); await lesson(calm.f).waitFor(); await calm.f.getByRole('button', { name: 'Learners', exact: true }).tap(); assert.deepEqual(await calm.moves(), [], 'it moves for someone who asked for less');
  await calm.f.context().close();
}

export const phoneTeacherTouchJourneys = {
  'Moving on a phone: opening slides in and Back slides out, a tab fades, the next task comes from its side, and nothing moves in an exam or with less movement asked for': slides,
  'A phone’s Back closes what is open first: a menu, a list over a window, the apps, a tool; and never leaves a live lesson at once': goesBack,
  'Fingers on a teacher’s lists: a row to the left shows its buttons and waits, all the way across does the first one, held it opens its menu, a sheet pulled down closes': lists,
  'Fingers on the calendar: sideways is the next day, two fingers make the hours taller, a card is pulled down': calendar,
  'Fingers on work and lessons: sideways is the next one, nothing written is lost or sent, and the foot stays when the phone is on its side': work,
};
