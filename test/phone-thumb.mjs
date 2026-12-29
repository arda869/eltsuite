// One hand, one thumb: on a phone everything pressed has 44 px, a thumb's slip does nothing that can't be taken back, and
// nothing covers anything else that is pressed. Real touches, by CDP. Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { device as phone, teachOnPhone } from './phone-teacher.mjs';
import { seedPeople } from './people-seed.mjs';
import { learner as learnersPhone } from './phone-learner.mjs';

// The phone in use, so that a journey that fails leaves a picture of it.
let now = null;
const device = async (...a) => (now = await phone(...a)), learner = async (...a) => { const x = await learnersPhone(...a); now = x.f; return x; };
const seen = (name, run) => async (...a) => { try { await run(...a); } catch (e) { if (process.env.PHONE_SHOTS) await now?.screenshot({ path: `${process.env.PHONE_SHOTS}/fail-${name}.png` }).catch(() => {}); throw e; } };

const WAIT = Number(process.env.PHONE_WAIT) || 20000;
const until = async (p, what, f, ms = WAIT) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
/** A finger rests on something, and is lifted. */
const hold = async (p, l, ms = 750) => { await p.locator('.wait-cover').waitFor({ state: 'detached' }); const [x, y] = await middle(l), c = await p.context().newCDPSession(p), T = (type) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await T('touchStart'); await p.waitForTimeout(ms); await T('touchEnd'); await c.detach(); await p.waitForTimeout(350); };
/** What can't be pressed 21 px from its middle, each way: where a finger lands. Half off the screen or under a bar doesn't count. */
const small = (p, where) => p.locator(where).evaluateAll((all) => all.flatMap((e) => {
  const r = e.getBoundingClientRect(); if (r.width < 2 || e.disabled || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
  const x = r.left + r.width / 2, y = r.top + r.height / 2, own = (a, b) => { const t = document.elementFromPoint(a, b); return !!t && (e.contains(t) || t.closest('label')?.contains(e)); };
  if (y < 22 || y > innerHeight - 22 || x < 22 || x > innerWidth - 22 || !own(x, y)) return [];
  const body = e.closest('.wn-body')?.getBoundingClientRect(); if (body && ((y < body.bottom && y > body.bottom - 22) || (y > body.top && y < body.top + 22))) return []; // cut by the edge of the window's scrolling part: seen whole a scroll later
  const w = r.width >= 43.5 || (own(x - 21, y) && own(x + 21, y)), h = r.height >= 43.5 || (own(x, y - 21) && own(x, y + 21));
  return w && h ? [] : [`${(e.getAttribute('aria-label') || e.innerText || e.className).trim().slice(0, 40)} ${Math.round(r.width)}×${Math.round(r.height)}`];
}));
const room = async (p, where, what) => assert.deepEqual(await small(p, where), [], `${what}: too small for a finger`);
const PRESS = (box) => ['button', 'a[href]', 'input', 'select', 'textarea', '[role=tab]', '[role=radio]', '[role=switch]'].map((q) => `${box} ${q}`).join(', ');

async function windows(s, BASE) {
  const f = await device(s, 390, 844), w = f.locator('.wn').last();
  const look = async (what) => {
    await w.waitFor(); await f.waitForTimeout(450); await pic(f, `window-${what.replace(/\W+/g, '-')}`);
    for (let i = 0; i < 6; i++) { await room(f, PRESS('.wn'), what); if (!(await w.locator('.wn-body').evaluate((b) => { const was = b.scrollTop; b.scrollTop += b.clientHeight * .7; return b.scrollTop - was > 5; }))) break; await f.waitForTimeout(150); }
    const foot = await w.locator('.wn-foot').evaluate((e) => { const main = e.querySelector('.btn.primary').getBoundingClientRect(), all = [...e.querySelectorAll('.btn')].map((b) => b.getBoundingClientRect()), css = getComputedStyle(e); return Math.round(e.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - all.reduce((n, r) => n + r.width, 0) - 8 * (all.length - 1)) + (main.width < 160 ? 1000 : 0); });
    assert.ok(Math.abs(foot) < 3, `${what}: the main button leaves ${foot} px beside it`);
    await w.locator('.win-x, [aria-label^="Close"]').first().tap(); await w.waitFor({ state: 'detached' });
  };
  await f.goto(`${BASE}/classes`); await f.getByRole('button', { name: 'Make a class' }).first().tap();
  // Colour comes after the ages, with no hole between them, and choosing an age moves nothing.
  const under = () => w.evaluate((e) => { const says = e.querySelector('.ages-says'), t = says.querySelector('#ages-says'), c = e.querySelector('.nc-colours').parentElement, R = (x) => x.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(t); return { hole: Math.round(R(c).top - r.getBoundingClientRect().bottom), at: Math.round(R(c).top - R(says).top), size: [e.offsetWidth, e.offsetHeight] }; });
  await w.locator('.ages-says').waitFor(); await f.waitForTimeout(450); const before = await under(); assert.ok(before.hole <= 24 + 20, `an empty space of ${before.hole} px before Colour`);
  for (const age of ['Under 13', '13 to 17', 'Adults']) { await w.getByRole('radio', { name: age }).tap(); const now = await under(); assert.deepEqual([now.at, now.size], [before.at, before.size], `${age} moves what is under it`); await pic(f, `ages-${age.replace(/ /g, '-')}`); }
  await f.goto(`${BASE}/classes`); await f.getByRole('button', { name: 'Make a class' }).first().tap(); await look('Make a class');
  await f.goto(`${BASE}/timetable`); await f.locator('.pho-main').tap(); await look('Add to Calendar');
  await f.goto(`${BASE}/my-files?show=files`); await f.locator('.pho-main').tap(); await f.getByRole('menuitem', { name: /^(New folder|Folder)$/ }).tap(); await look('A new folder');
  await f.context().close();
}

async function gaps(s, BASE) {
  for (const style of ['adult', 'young', 'exam']) {
    const x = await learner(s, BASE, { style, reduce: true }), { f } = x, g = f.locator('.gap-input'), at = () => f.evaluate(() => [...document.querySelectorAll('.gap-input')].indexOf(document.activeElement));
    await x.open('gaps'); const size = await g.nth(1).evaluate((e) => [e.offsetWidth, e.offsetHeight]);
    await x.tap(...await middle(f.locator('.task-body .q-num').nth(1))); assert.equal(await at(), 1, `${style}: a question’s number opens its gap`);
    assert.equal(await f.locator('.q-num.flagged').count(), 0, `${style}: a number marks nothing`);
    await f.evaluate(() => document.activeElement.blur());
    const b = await g.nth(2).boundingBox(), off = Math.max(b.height / 2, 21) - 1; await x.tap(b.x + b.width / 2, b.y + b.height / 2 + off); assert.equal(await at(), 2, `${style}: just under a gap opens it`);
    await f.evaluate(() => document.activeElement.blur()); await g.first().tap(); assert.equal(await at(), 0, `${style}: a gap itself is never its neighbour’s`);
    if (style === 'adult') assert.ok(size[1] < 40, `the gap is drawn as before (${size})`);
    await pic(f, `gaps-${style}`);
    // A swipe that starts on a gap nobody is writing in is a swipe; one in the gap being written in is the gap's own.
    await f.evaluate(() => document.activeElement.blur()); const [gx, gy] = await middle(g.first()); await x.touch([[[gx + 30, gy], [gx - 170, gy + 4]]]); await x.on(`${style}: a swipe from a gap is the next task`, 'Three pictures'); await x.touch([[[60, 560], [330, 565]]]); await x.on('and back', 'Three gaps');
    await g.first().tap(); await x.touch([[[gx + 30, gy], [gx - 170, gy + 4]]]); assert.equal(await x.title(), 'Three gaps', `${style}: writing in a gap doesn't turn the page`); await f.evaluate(() => document.activeElement.blur());
    // To look at again: in the list of tasks, with words, and still there after a reload.
    const list = f.locator('.task-list'), open = f.getByRole('button', { name: /Task 1 of|Tasks/ }).first();
    await open.tap(); const row = list.getByRole('switch', { name: /^Look at task 1 again/ }); await row.waitFor(); await room(f, '.task-list [role=switch]', 'Look at task 1 again');
    await row.tap(); await until(f, 'The task has its flag', async () => (await list.getByText('to look at again').count()) === 1); await pic(f, `look-again-${style}`);
    await until(f, 'It is kept', () => f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => /\/answers\/gaps_/.test(k) && v.flags?.length === 1)));
    await x.open('last'); await open.or(f.getByRole('button', { name: /Task 6 of/ })).first().tap(); await until(f, 'Another task’s list shows it', async () => (await list.getByText('to look at again').count()) === 1);
    await x.ctx.close();
  }
}

async function marks(s, BASE) {
  const { p: T, demo: d } = s, C = `classes/${d.classId}`, long = 'Last summer I went to Japan with my cousin. It surprised me because the trains were very quiet.';
  await T.evaluate(({ C, item, long }) => {
    const fs = JSON.parse(localStorage.mockfs), at = `${C}/items/${item}/tasks`; for (const k in fs) if (k.startsWith(at + '/') || k.startsWith(`${C}/answers/`)) delete fs[k];
    fs[`${at}/w`] = { kind: 'task', title: 'Your experiences', instructions: 'Write.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'q', minWords: 0, points: 10, rubric: 'none', criteria: [] } }] } }; fs[`${at}/w/private/key`] = {};
    Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`) && k.split('/').length === 4).slice(0, 4).forEach(([k, l], i) => { const id = k.split('/')[3]; l.authUid ||= 'u' + i; fs[`${C}/answers/w_u${i}`] = { learnerUid: l.authUid, learnerId: id, itemId: item, taskId: 'w', responses: { q: `${l.displayName}. ${long}` }, submittedAt: 1e12 + i, checked: true, toMark: ['q'], updatedAt: 1e12 + i }; });
    localStorage.mockfs = JSON.stringify(fs);
  }, { C, item: d.itemId, long });
  const f = await device(s, 390, 844), w = f.getByRole('dialog'), where = async () => Number((await w.innerText()).match(/(\d) of 4/)?.[1]);
  await f.goto(`${BASE}/class/${d.classId}?tab=reports`); await f.getByRole('tab', { name: /^To mark/ }).tap({ timeout: 30000 }); await f.locator('.rp-marks button').first().tap(); await w.locator('.mark-box .am-text').first().waitFor(); await f.waitForTimeout(800);
  const next = w.locator('.wn-foot .btn.primary'); assert.equal(await where(), 1); assert.equal(await next.innerText(), 'Skip', 'no mark yet: the button says so'); await room(f, '.wn-foot .btn', 'Marking'); await pic(f, 'marking-skip');
  // Two quick presses: one learner further, not two.
  const [x, y] = await middle(next); await f.touchscreen.tap(x, y); await f.waitForTimeout(120); await f.touchscreen.tap(x, y); await f.waitForTimeout(1200); assert.equal(await where(), 2, 'a double tap jumps over a learner');
  await w.locator('.mark-box input').first().fill('7'); await until(f, 'With a mark it is Next', async () => (await next.innerText()) === 'Next'); await pic(f, 'marking-next');
  await next.tap(); await until(f, 'One further', async () => (await where()) === 3); await f.context().close();
}

async function make(s, BASE) {
  const { demo: d } = s, C = `classes/${d.classId}`, docs = {};
  for (let i = 0; i < 14; i++) { docs[`${C}/items/thumb${i}`] = { type: 'lesson', title: `Lesson with a name ${i + 1}`, topicId: null, order: 800 + i, hidden: false, mode: 'online', taskCount: 1, createdAt: Date.now() - i * 1e6 }; docs[`sharedDocs/thumb${i}`] = { ownerUid: 'teacher1', kind: 'doc', title: `A document ${i + 1}`, members: ['teacher1'], createdAt: Date.now() - i * 1e6, updatedAt: Date.now() - i * 1e6 }; }
  await put(s.p, docs); let stepped = 0;
  for (const width of [390, 320, 430]) {
    const f = await device(s, width, width === 320 ? 568 : 844), b = f.locator('.pho-main');
    for (const path of [`/class/${d.classId}`, '/my-files?show=files', '/my-files?show=recent', '/']) {
      await f.goto(BASE + path); await b.waitFor(); await f.waitForTimeout(900);
      for (let y = 0, last = -1, n = 0; n < 14; n++, y += 53) {
        const got = await f.evaluate((y) => { const e = [...document.querySelectorAll('.page-frame, .page, body *')].find((x) => x.scrollHeight > x.clientHeight + 60 && /auto|scroll/.test(getComputedStyle(x).overflowY)) ?? document.scrollingElement; e.scrollTop = y; return e.scrollTop; }, y);
        if (got === last) break; last = got; await f.waitForTimeout(430);
        const under = await b.evaluate((el) => { const a = el.getBoundingClientRect(); return [...document.querySelectorAll('button, a[href], input, select, [role=button]')].filter((e) => { if (e === el || e.closest('.pho-bar, .suite-topbar') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.width <= 140 && Math.min(a.right, r.right) - Math.max(a.left, r.left) > 1 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 1; }).map((e) => (e.getAttribute('aria-label') || e.innerText).slice(0, 40)); });
        assert.deepEqual(under, [], `${path} at ${width} px, ${got} px down: the round button covers it`);
        const r = await b.boundingBox(); assert.ok(r.x >= 8 && r.x + r.width <= width, 'the round button is on the screen'); if (r.x + r.width < width - 40) { if (!stepped++) await pic(f, `make-aside-${width}`); }
      }
      // At the end of the page there is room under the last row: the round button is in its corner, over nothing.
      const end = await f.evaluate(async () => { const b = document.querySelector('.pho-main'), e = [...document.querySelectorAll('.page-frame, .lib-shell')].find((x) => /auto|scroll/.test(getComputedStyle(x).overflowY)); e.scrollTop = 1e6; await new Promise((r) => setTimeout(r, 700)); const top = b.getBoundingClientRect(), low = Math.max(...[...e.querySelectorAll('button, a, p, li, h2, h3')].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => r.bottom)); return [Math.round(low) <= Math.round(top.top), Math.round(innerWidth - top.right)]; });
      assert.deepEqual(end, [true, 16], `${path} at ${width} px: the last row is under the round button`);
    }
    await f.context().close();
  }
  assert.ok(stepped, 'the round button never had to step aside: this checks nothing');
}

async function chat(s, BASE) {
  const d = await seedPeople(s.p, BASE), { p } = s, at = Date.now(), id = `chats/${d.miaChat}`, mia = await p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].members.find((m) => m !== 'teacher1'), id), msg = (by, role, text, ago) => ({ by, name: by === mia ? 'Mia Chan' : 'Arda', role, text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, at: at - ago });
  await put(p, { [id]: { lastAt: at, last: msg(mia, 'learner', 'Is the lesson at six?', 0) }, [`${id}/msgs/a`]: msg(mia, 'learner', 'Hello.', 9e5), [`${id}/msgs/b`]: msg(mia, 'learner', 'Is the lesson at six?', 6e4) });
  for (const width of [390, 320]) {
    const f = await device(s, width, width === 320 ? 568 : 844), bub = f.locator('.bub').filter({ hasText: 'Is the lesson at six?' }).last(), sheet = f.getByRole('dialog', { name: 'Message from Mia' });
    await f.goto(`${BASE}/people?c=${d.miaChat}`); await bub.waitFor(); await f.waitForTimeout(500); await room(f, PRESS('.chat-head') + ', ' + PRESS('.chat-compose'), `A chat at ${width} px`); await pic(f, `chat-${width}`);
    const top = f.locator('.chat-head'); assert.ok(await top.evaluate((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e.querySelector('.pho-back')).color === getComputedStyle(document.body).color), 'the arrow is the usual one');
    assert.equal(await top.getByRole('button', { name: /^About/ }).count(), 0, 'About is not there twice'); await top.getByRole('button', { name: /^Mia Chan/ }).tap(); await f.locator('.pp-pan').waitFor(); await f.waitForTimeout(400); await pic(f, `chat-about-${width}`); await f.locator('.pp-pan').getByRole('button', { name: /^(Close|Back)/ }).first().tap(); await f.locator('.pp-pan').waitFor({ state: 'detached' });
    await hold(f, bub.locator('.bub-box')); await sheet.waitFor(); await f.waitForTimeout(400); await room(f, PRESS('.bub-sheet'), 'What can be done with a message'); await pic(f, `chat-sheet-${width}`);
    assert.ok(await sheet.evaluate((e) => e.getBoundingClientRect().bottom >= innerHeight - 1 && e.scrollWidth <= e.clientWidth), 'it comes from below, all of it on the screen');
    await sheet.getByRole('button', { name: 'Reply', exact: true }).tap(); await sheet.waitFor({ state: 'detached' }); await f.locator('.chat-replying').waitFor();
    await bub.locator('.bub-box').tap(); await sheet.locator('.bub-emo button').first().tap(); await sheet.waitFor({ state: 'detached' }); await until(f, 'The message has it', async () => (await bub.locator('.bub-react').count()) === 1);
    await f.locator('.chat-head .pho-back').tap(); await f.locator('.pp-search').waitFor(); await f.waitForTimeout(300); await room(f, PRESS('.pp-side'), `People at ${width} px`); await pic(f, `people-${width}`); await f.context().close();
  }
}

async function account(s, BASE) {
  const look = async (f, who) => {
    const sheet = f.getByRole('dialog', { name: 'Account', exact: true }); await f.getByRole('button', { name: /^(Account|You)/ }).first().tap(); await sheet.waitFor(); await f.waitForTimeout(450); await pic(f, `account-${who}`);
    const bad = await sheet.evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.abs(r.bottom - innerHeight) > 1 && 'not at the foot', r.top < 0 && 'over the top', ...[...e.querySelectorAll('.menu-link')].filter((x) => x.getBoundingClientRect().height < 47.5).map((x) => x.innerText + ' is low'), ...[...e.querySelectorAll('button, a')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && (b.left < 0 || b.right > innerWidth || x.scrollWidth > x.clientWidth + 1); }).map((x) => (x.innerText || x.ariaLabel) + ' is cut')].filter(Boolean); });
    assert.deepEqual(bad, [], `${who}: the account sheet`);
    for (let i = 0; i < 4; i++) { await room(f, PRESS('.account-sheet'), `${who}: Account`); if (!(await sheet.evaluate((e) => { const was = e.scrollTop; e.scrollTop += 300; return e.scrollTop > was + 4; }))) break; await f.waitForTimeout(120); }
    await f.evaluate(() => history.back()); await sheet.waitFor({ state: 'detached' });
  };
  for (const width of [390, 320]) {
    const f = await device(s, width, width === 320 ? 568 : 844); await f.goto(`${BASE}/`); await f.locator('.suite-topbar .avatar').waitFor(); await look(f, `teacher-${width}`); assert.equal(new URL(f.url()).pathname, '/'); await f.context().close();
    const x = await learner(s, BASE, { width, height: width === 320 ? 568 : 844 }); await x.f.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1')); await x.f.goto(`${BASE}/`); await x.f.waitForTimeout(900); await look(x.f, `learner-${width}`); await x.ctx.close();
  }
}

async function notices(s, BASE) {
  const { demo: d } = s, C = `classes/${d.classId}`, docs = {};
  for (let i = 0; i < 9; i++) docs[`${C}/items/said${i}`] = { type: 'lesson', title: `Lesson ${i + 1} to hide`, topicId: null, order: 900 + i, hidden: false, mode: 'online', taskCount: 1, createdAt: Date.now(), ...(i === 8 ? { schedule: { at: Date.now() + 36e5 } } : {}) };
  await put(s.p, docs);
  const f = await device(s, 390, 844), top = f.locator('.pho-main');
  await f.goto(`${BASE}/class/${d.classId}`); await top.waitFor(); await f.getByRole('button', { name: 'More for Lesson 8 to hide' }).waitFor(); await f.waitForTimeout(600);
  for (const n of [4, 9]) {
    const more = f.getByRole('button', { name: `More for Lesson ${n} to hide` }), row = f.locator('.cw-row').filter({ has: more });
    // As low on the screen as it goes: where the notice comes.
    await row.evaluate((e) => { let p = e.parentElement; while (!(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; p.scrollTop += e.getBoundingClientRect().bottom - innerHeight + 150; }); await f.waitForTimeout(600);
    const [x, y] = await middle(row), c = await f.context().newCDPSession(f), T = (type, X) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y }] }); await T('touchStart', x + 135); for (let i = 1; i <= 10; i++) { await T('touchMove', x + 135 - i * 28); /* all the way across hides it */ await f.waitForTimeout(16); } await T('touchEnd'); await c.detach(); await f.locator('.undo-toast').waitFor(); await f.waitForTimeout(1300); if (n === 9) await pic(f, 'notice');
    const at = await f.evaluate((n) => { const t = document.querySelector('.undo-toast').getBoundingClientRect(), r = [...document.querySelectorAll('.cw-row')].find((e) => e.innerText.includes(`Lesson ${n} to hide`)).getBoundingClientRect(); return [r.bottom <= t.top, r.top > 0, Math.round(t.width)]; }, n); assert.deepEqual(at, [true, true, 358], `Lesson ${n}: the notice covers the row it is about`);
    await f.locator('.undo-toast-x').tap(); await f.locator('.undo-toast').waitFor({ state: 'detached' });
  }
  // The two buttons of the next lesson are the same height in Classes, also after another page's styles have loaded.
  await f.getByRole('navigation', { name: 'Main', exact: true }).getByText('Classes', { exact: true }).tap(); const acts = f.locator('.ch-next-acts .btn'); await acts.first().waitFor(); await f.waitForTimeout(500); await pic(f, 'classes-next');
  assert.deepEqual([...new Set(await acts.evaluateAll((l) => l.map((b) => Math.round(b.getBoundingClientRect().height))))], [44], 'Teach live and Open the lesson'); await f.context().close();
}

const gap = (n, w) => ({ type: 'paragraph', content: [{ type: 'text', text: 'We ' }, { type: 'gap', attrs: { id: n, answers: [w] } }, { type: 'text', text: ' there.' }] });
async function yourClass(s, BASE) {
  const { p, demo: d } = s, root = `classes/${d.classId}/items/${d.itemId}/tasks/`;
  await p.evaluate(({ root, d, content }) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(root)) delete fs[k];
    fs[root + 'one'] = { kind: 'task', title: 'Where did you go?', instructions: 'Write one word in each gap.', order: 0, hidden: false, locked: false, content }; fs[`${root}one/private/key`] = { g1: { kind: 'gap', answers: ['went'] }, g2: { kind: 'gap', answers: ['stayed'] } };
    Object.entries(fs).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`) && k.split('/').length === 4).slice(0, 3).forEach(([k, v], i) => { if (i === 0) v.displayName = 'Alexandria Montgomery-Fitzgerald'; fs[`classes/${d.classId}/presence/pt-${i}`] = { name: v.displayName, learnerId: k.split('/')[3], itemId: d.itemId, taskId: 'one', at: { __ts: Date.now() + 6e6 } }; });
    localStorage.mockfs = JSON.stringify(fs);
  }, { root, d, content: { type: 'doc', content: [gap('g1', 'went'), gap('g2', 'stayed')] } });
  for (const width of [390, 320]) {
    const f = await device(s, width, width === 320 ? 568 : 844), pane = f.locator('.live-panel'), rows = pane.locator('.lgrid .lg-row');
    await teachOnPhone(f, `${BASE}/class/${d.classId}/lesson/${d.itemId}`); await f.getByRole('group', { name: 'Teaching', exact: true }).waitFor();
    await f.evaluate(async (c) => { const { setSignal } = await import('/src/lib/session.ts'), fs = JSON.parse(localStorage.mockfs), who = fs[`classes/${c}/presence/pt-0`]; await setSignal(c, 'pt-0', { name: who.name, learnerId: who.learnerId, hand: true, handAt: Date.now() - 6e4 }); }, d.classId);
    await f.getByRole('button', { name: 'Your class', exact: true }).tap(); await rows.first().waitFor(); await pane.getByRole('button', { name: /^Seen/ }).waitFor(); await f.waitForTimeout(500); await pic(f, `your-class-${width}`);
    assert.equal(await rows.locator('button, [role=button]').count(), 0, 'a learner’s row is one button'); assert.equal(await rows.first().getAttribute('role'), 'button'); assert.match(await rows.first().getAttribute('aria-label'), /: 0 of 2 answered/);
    const got = await pane.evaluate((e) => { const R = (x) => x.getBoundingClientRect(), h = R(e.querySelector('.pho-grab')), over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1, seen = R(e.querySelector('.pseen')); return { handle: Math.round(h.top - R(e).top) <= 16 && h.width > 30, covered: [...e.querySelectorAll('.pname, .psig, .person')].filter((x) => !x.contains(e.querySelector('.pseen')) && over(R(x), seen)).map((x) => x.innerText), low: [...e.querySelectorAll('.lg-row')].filter((r) => R(r).height < 44).length }; });
    assert.deepEqual(got, { handle: true, covered: [], low: 0 }, `Your class at ${width} px`); await room(f, '.live-panel button', 'Your class');
    const b = await rows.first().boundingBox(); await f.touchscreen.tap(b.x + b.width - 20, b.y + b.height / 2); await f.locator('.detail-dialog').waitFor(); await f.context().close();
  }
}

async function comeBack(s, BASE) {
  const { demo: d } = s, f = await device(s, 390, 844), url = `${BASE}/class/${d.classId}/lesson/${d.itemId}`, bar = f.getByRole('group', { name: 'Teaching', exact: true }), at = async () => (await f.locator('.suite-topbar').innerText()).match(/Task (\d+) of/)?.[1];
  await teachOnPhone(f, url); await bar.waitFor(); await until(f, 'It starts at the first task', async () => (await at()) === '1');
  for (const n of ['2', '3']) { await bar.getByRole('button', { name: 'Next', exact: true }).tap(); await until(f, `Task ${n}`, async () => (await at()) === n); } await f.waitForTimeout(600);
  const on = () => f.evaluate((k) => JSON.parse(localStorage.mockfs)[k].taskId, `classes/${d.classId}/live/state`), left = await on();
  await f.goto(`${BASE}/classes`); await f.getByRole('link', { name: 'Back to the lesson' }).first().tap(); await bar.waitFor(); await f.waitForTimeout(1200); await pic(f, 'back-to-lesson'); assert.equal(await at(), '3', 'Back to the lesson opens another task than the one you left');
  assert.equal(await on(), left, 'the class was moved to another task');
  await f.context().close();
}

async function edges(s, BASE) {
  const Q = { id: 'edge', title: 'What can be seen', content: [{ type: 'choice', attrs: { id: 'e1', display: 'radio', options: ['one', 'two'], answer: null } }, { type: 'dropgap', attrs: { id: 'e2', answer: '' } }, { type: 'gap', attrs: { id: 'e3', answers: [] } }] };
  for (const style of ['adult', 'young', 'exam']) for (const theme of ['light', 'dark']) {
    const x = await learner(s, BASE, { style }), { f } = x;
    await f.evaluate(({ Q, theme }) => { const fs = JSON.parse(localStorage.mockfs), at = Object.keys(fs).find((k) => k.endsWith('/items/phone-lesson/tasks/gaps')); fs[at].content.content.push({ type: 'paragraph', content: Q.content }); localStorage.mockfs = JSON.stringify(fs); localStorage.setItem('ll.theme', theme); }, { Q, theme });
    await x.open('gaps'); await f.locator('.task-body .drop-slot').waitFor(); await pic(f, `edges-${style}-${theme}`);
    const low = await f.evaluate(() => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (c, on) => { cv.clearRect(0, 0, 1, 1); if (on) { cv.fillStyle = `rgb(${on})`; cv.fillRect(0, 0, 1, 1); } cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      const back = (e) => { const all = []; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; all.push(c); if (rgb(c)[3] === 255) break; } return all.reverse().reduce((on, c) => rgb(c, on).slice(0, 3), [255, 255, 255]); };
      const L = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
      return [...document.querySelectorAll('.task-body :is(.radio, .gap-input, .drop-slot)')].flatMap((e) => { const c = getComputedStyle(e), on = back(e.parentElement), line = c.boxShadow !== 'none' && c.borderBottomWidth === '0px' ? c.boxShadow.match(/^(?:rgba?|color)\([^)]*\)/)[0] : c.borderBottomColor; if (e.matches('.radio') && c.borderBottomColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(e, '::before').content !== 'none') return []; const r = ratio(rgb(line, on).slice(0, 3), on); return r >= 3 ? [] : [`${e.className} ${r.toFixed(2)}`]; });
    });
    assert.deepEqual(low, [], `${style}, ${theme}: too pale to see`); await x.ctx.close();
  }
}

async function listening(s, BASE) {
  const { demo: d } = s;
  const media = await s.p.evaluate(async (c) => { const { saveSound } = await import('/src/lib/archive.ts'), { encodeMp3 } = await import('/src/lib/audioEncode.ts'); return (await saveSound(c, await encodeMp3(Float32Array.from({ length: 16000 * 4 }, (_, i) => Math.sin(i / 12) * 0.3), 16000, 'small'), { title: 'At the harbour', script: [{ who: 'Ana', text: 'Where did you go?', t: 0 }, { who: 'Ben', text: 'We went to the harbour.', t: 2 }], duration: 4 })).mediaId; }, d.classId);
  await put(s.p, { [`classes/${d.classId}/items/${d.itemId}/tasks/heard`]: { kind: 'task', title: 'Listen', instructions: 'Listen and write.', order: 900, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'media', attrs: { media, kind: 'audio', title: 'At the harbour', scriptMode: 'button', plays: 0 } }, gap('h1', 'went')] } } });
  for (const width of [390, 320]) {
    const f = await device(s, width, 844); await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await f.goto(`${BASE}/learn/${d.itemId}?task=heard`); await f.locator('.mp-play').waitFor(); await f.waitForTimeout(900); await pic(f, `listening-${width}`); await room(f, '.mp button', `A recording at ${width} px`);
    assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await f.context().close();
  }
  // The teacher's notes while teaching: the field and Done.
  const f = await device(s, 390, 844); await teachOnPhone(f, `${BASE}/class/${d.classId}/lesson/${d.itemId}`); await f.locator('.pt-strip').tap(); const notes = f.getByRole('dialog', { name: 'Your notes' }); await notes.waitFor(); await notes.locator('[contenteditable=true]').waitFor(); await f.waitForTimeout(450); await pic(f, 'notes-writing');
  assert.deepEqual((await notes.locator('.pt-notes button:visible').allInnerTexts()), ['Done']); const done = await notes.getByRole('button', { name: 'Done' }).boundingBox(); assert.ok(done.width > 300 && done.height >= 44, 'Done is as wide as the sheet');
  // Nothing is written smaller than 12 px, on the screens a teacher opens most.
  const tiny = () => f.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = new Set(); for (let t = w.nextNode(); t; t = w.nextNode()) { const e = t.parentElement; if (!t.data.trim() || e.closest('svg, script, style, sup, .task-body, .sr-only, [aria-hidden=true], .hm-paper, .ws') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; const r = e.getBoundingClientRect(), px = parseFloat(getComputedStyle(e).fontSize); if (r.width > 1 && px < 12) out.add(`${e.className || e.tagName} ${px} “${t.data.trim().slice(0, 20)}”`); } return [...out]; });
  for (const path of ['/', '/classes', `/class/${d.classId}`, `/class/${d.classId}?tab=learners`, `/class/${d.classId}?tab=reports`, `/class/${d.classId}/lesson/${d.itemId}`, '/timetable', '/people', '/my-files?show=files', '/lessons', '/language-feedback', '/settings#set-group-plan']) { await f.goto(BASE + path); await f.waitForTimeout(1500); assert.deepEqual(await tiny(), [], `${path}: words under 12 px`); }
  await f.context().close();
}

export const phoneThumbJourneys = {
  'A thumb on a phone: Close, the buttons at the foot and the choices of a window': seen('windows', windows),
  'A thumb on a phone: a question’s number opens its gap, and the list of tasks says what to look at again': seen('gaps', gaps),
  'A thumb on a phone: marking doesn’t jump over a learner, and Skip says there is no mark': seen('marks', marks),
  'A thumb on a phone: the round Add button never covers a row’s own button': seen('make', make),
  'A thumb on a phone: everything in a chat has room, and Reply, React and More are a sheet from below': seen('chat', chat),
  'A thumb on a phone: a notice at the foot leaves its row in sight, and the next lesson’s buttons are one height': seen('notices', notices),
  'A thumb on a phone: your picture opens a sheet from below, with nothing cut': seen('account', account),
  'A thumb on a phone: Your class while teaching has one button for a learner': seen('yourClass', yourClass),
  'A thumb on a phone: Back to the lesson opens the task you left': seen('comeBack', comeBack),
  'A thumb on a phone: circles and gap lines can be seen, light and dark, in every lesson style': seen('edges', edges),
  'A thumb on a phone: a recording’s buttons, the notes while teaching, and no words under 12 px': seen('listening', listening),
};
