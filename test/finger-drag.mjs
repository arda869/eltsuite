// Dragging with a finger: matching and the other answers that are moved, and sessions in the calendar. Real touches, by CDP.
// Journeys of test/smoke.mjs. FINGER_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { learner } from './phone-learner.mjs';
import { device } from './phone-teacher.mjs';

const SHOTS = process.env.FINGER_SHOTS;
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
/** One finger: down, a rest, and on through `path`. `up` is what ends it. */
async function finger(p, path, { rest = 0, steps = 10, step = 20, mid, held, up = 'touchEnd', second } = {}) {
  const c = await p.context().newCDPSession(p), at = ([x, y]) => [{ x, y, id: 0 }], send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', at(path[0])); await p.waitForTimeout(rest); await held?.();
  for (const [i, b] of path.slice(1).entries()) for (let k = 1, a = path[i]; k <= steps; k++) { await send('touchMove', at([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps])); await p.waitForTimeout(step); }
  await mid?.(c);
  if (second) await send('touchStart', [...at(path.at(-1)), { ...second, id: 1 }]);
  await send(up, []); await c.detach(); await p.waitForTimeout(400);
}
const box = async (l) => { const r = await l.boundingBox(); return { ...r, mid: [r.x + r.width / 2, r.y + r.height / 2], bottom: r.y + r.height }; };
const middle = async (l) => (await box(l)).mid;
const carried = (f) => f.locator('[data-carried]').count();

const ORDER = ['First it rained.', 'Then we ran.', 'At last we got home.'], LONG = Array.from({ length: 24 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Line ${i + 1} of the text.` }] }));
/** More tasks: sentences to order, a gapped text, and matching with a long text after it. */
const more = `(() => { const fs = JSON.parse(localStorage.mockfs);
  for (const it of ['phone-lesson', 'phone-exam']) { const at = Object.keys(fs).find((k) => k.endsWith('/items/' + it)); if (!at) continue;
    const add = (id, title, content, key) => { fs[at + '/tasks/' + id] = { kind: 'task', title, instructions: 'Read and answer.', order: 20, hidden: false, locked: false, content: { type: 'doc', content } }; if (key) fs[at + '/tasks/' + id + '/private/key'] = key; fs[at].taskCount++; };
    add('order', 'In order', [{ type: 'pq', attrs: { id: 'o1', kind: 'sentences', data: { items: ${JSON.stringify(ORDER)} } } }], { o1: { kind: 'sentences', order: [2, 1, 0] } });
    add('long', 'Match and read', [{ type: 'match', attrs: { id: 'm2', left: ['put off', 'give up', 'look after', 'run out of'], right: ['stop trying', 'do it later', 'have no more of', 'take care of'] } }, ...${JSON.stringify(LONG)}], { m2: { kind: 'match', map: [1, 0, 3, 2] } });
  } localStorage.mockfs = JSON.stringify(fs); })()`;

const slotsOf = (f) => f.locator('.match-left .match-slot').allInnerTexts().then((l) => l.map((t) => t.trim().toUpperCase()).join('|'));

async function matching(s, BASE, axe) {
  for (const [width, height, style] of [[390, 844, 'adult'], [820, 1180, 'adult'], [390, 844, 'young'], [390, 844, 'exam']]) {
    const x = await learner(s, BASE, { width, height, style, seed: more, reduce: style === 'young', scale: SHOTS ? 3 : 1 }), { f } = x, name = `${style}-${width}`;
    await x.open('match'); const right = f.locator('.match-right .match-item'), left = f.locator('.match-left .match-item'), slots = () => slotsOf(f), is = (want, what) => until(f, what, async () => (await slots()) === want || (await slots()));
    assert.equal(await f.locator('.match-help').innerText(), 'Tap an item, then tap its match. Or drag it.');
    // By its letter, at once. It goes above the finger, and the line it would go to shows.
    const letter = right.nth(1).locator('.letter');
    await finger(f, [await middle(letter), await middle(left.first())], { mid: async () => {
      assert.equal(await carried(f), 1); assert.equal(await f.locator('.match-left li[data-over]').count(), 1, 'the line shows it can take it');
      const card = await box(f.locator('[data-carried]')), at = await middle(left.first()); assert.ok(card.bottom < at[1], `${name}: the finger doesn’t hide it`);
      if (axe && name === 'adult-390') await axe(f, 'An answer in mid-drag'); await pic(f, `matching-drag-${name}`);
    } });
    await is('B|', `${name}: the answer is on its line`); assert.equal(await carried(f), 0); await pic(f, `matching-dropped-${name}`);
    // By its words, after a moment's hold; sideways too, and that is no swipe to the next task.
    const words = await box(right.first()); await finger(f, [[words.x + words.width / 2, words.mid[1]], [words.x + words.width / 2 - 90, words.mid[1] + 6], await middle(left.nth(1))], { rest: 280 });
    await is('B|A', `${name}: held by its words`); assert.equal(await x.title(), 'Match them', 'dragging is no swipe');
    // From one line to another, anywhere else (back), and out to the list.
    await finger(f, [await middle(left.first().locator('.match-slot')), await middle(left.nth(1))]); await is('|B', `${name}: to another line`);
    const slot = await middle(left.nth(1).locator('.match-slot')); await finger(f, [slot, [width / 2, height - 170]]); await is('|B', `${name}: let go elsewhere, it goes back`);
    // A touch the phone takes away, or a second finger, changes nothing.
    await finger(f, [slot, await middle(left.first())], { up: 'touchCancel' }); await is('|B', `${name}: a cancelled touch`); assert.equal(await carried(f), 0);
    await finger(f, [slot, await middle(left.first())], { second: { x: width / 2, y: height - 200 } }); await is('|B', `${name}: a second finger`);
    await finger(f, [slot, await middle(right.first())]); await is('|', `${name}: out again`);
    // A line with no answer goes to one. Then taps, slow ones too, as before.
    const item = await box(left.first()); await finger(f, [[item.x + 20, item.mid[1]], await middle(right.nth(1))], { rest: 280 }); await is('B|', `${name}: a line to its answer`);
    await left.nth(1).tap(); await right.first().tap(); await is('B|A', `${name}: tap, then tap`);
    await left.nth(1).tap(); await is('B|', 'a tap clears it'); const b = await middle(right.first()); await finger(f, [b], { rest: 320 }); await is('B|A', 'a slow tap is a tap');
    await x.ctx.close();
  }
}

async function scrolling(s, BASE) {
  for (const exam of [false, true]) {
    const x = await learner(s, BASE, { exam, seed: more }), { f } = x, y = () => f.evaluate(() => window.scrollY), is = (want, what) => until(f, what, async () => (await slotsOf(f)) === want || (await slotsOf(f)));
    if (exam) {
      await f.goto(`${BASE}/learn/${x.it}`); await f.getByRole('button', { name: 'Start the exam' }).tap(); await f.locator('.task-frame .task-title').waitFor();
      for (let i = 0; i < 12 && (await x.title()) !== 'Match and read'; i++) { await f.getByRole('button', { name: 'Next part' }).tap(); await f.waitForTimeout(300); }
    } else await x.open('long');
    const right = f.locator('.match-right .match-item'), left = f.locator('.match-left .match-item'), words = await box(right.nth(2)), from = [words.x + words.width / 2, words.mid[1]];
    // A quick move over the answers is the page's, and moves nothing.
    await finger(f, [from, [from[0] + 4, from[1] - 260]], { steps: 8, step: 12 }); assert.ok((await y()) > 100, 'the page scrolls'); assert.equal(await slotsOf(f), '|||');
    await f.evaluate(() => window.scrollTo(0, 0)); await f.waitForTimeout(200);
    // Near the bottom the page comes along, and near the top it goes back; the drop is where the finger is then.
    const low = await f.evaluate(() => window.innerHeight - 20), ghost = () => f.locator('[data-carried]').count();
    await finger(f, [await middle(right.nth(1).locator('.letter')), [200, low]], { mid: async () => { await until(f, 'It scrolls at the bottom', async () => (await y()) > 150); assert.equal(await ghost(), 1); } });
    await is('|||', 'nothing moved'); await f.evaluate(() => window.scrollTo(0, 60)); await f.waitForTimeout(200);
    await finger(f, [await middle(right.nth(1).locator('.letter')), [200, 20]], { mid: async (c) => { await until(f, 'It scrolls at the top', async () => (await y()) === 0); const [px, py] = await middle(left.first()); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: px, y: py, id: 0 }] }); } });
    await is('B|||', 'the answer is on its line');
    // In an exam it says no more than that.
    assert.equal(await f.locator('.match-q :is(.right, .wrong, .tick)').count(), 0);
    if (!exam) {
      // Handed in, nothing moves.
      const id = await f.evaluate(() => { const r = [...document.querySelectorAll('.match-item')].map((b) => b.disabled); return r; }); assert.ok(id.every((d) => !d));
      for (const i of [1, 2, 3]) { await left.nth(i).tap(); await right.nth([0, 3, 2][i - 1]).tap(); }
      await is('B|A|D|C', 'all four'); await f.getByRole('button', { name: 'Check', exact: true }).first().tap(); await f.locator('.match-q.is-done').waitFor();
      await f.evaluate(() => window.scrollTo(0, 0)); await f.waitForTimeout(300); const at = await middle(left.first());
      await finger(f, [at, [at[0], at[1] + 60]], { rest: 280, mid: async () => assert.equal(await ghost(), 0, 'what is checked stays') });
    }
    await x.ctx.close();
  }
}

async function ordering(s, BASE) {
  for (const [width, height] of [[390, 844], [820, 1180]]) {
    const x = await learner(s, BASE, { width, height, seed: more, scale: SHOTS ? 3 : 1 }), { f } = x, rows = f.locator('.pq-sent'), texts = async () => (await f.locator('.pq-sent-text').allInnerTexts()).map((t) => ORDER.indexOf(t.trim())).join('');
    await x.open('order'); assert.equal(await texts(), '012');
    await finger(f, [await middle(rows.first().locator('.pq-sent-n')), await middle(rows.nth(2))], { mid: () => pic(f, `sentence-drag-${width}`) }); await until(f, 'Down by its number', async () => (await texts()) === '120' || (await texts()));
    const words = await box(rows.nth(2).locator('.pq-sent-text')); await finger(f, [[words.x + 40, words.mid[1]], await middle(rows.first())], { rest: 280 }); await until(f, 'Up by its words', async () => (await texts()) === '012' || (await texts()));
    await finger(f, [[words.x + 40, words.mid[1]], [200, 120]], { rest: 280, up: 'touchCancel' }); assert.equal(await texts(), '012');
    await rows.first().getByRole('button', { name: 'Move down' }).tap(); await until(f, 'The arrows', async () => (await texts()) === '102');
    await x.ctx.close();
  }
}

const HOUR = 3600e3;
/** Tomorrow at 10:00 and 14:00: a class once, and a meeting every week. */
async function sessions(s) {
  return s.p.evaluate(async ({ HOUR, classId }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), day = new Date(); day.setDate(day.getDate() + (day.getDay() === 6 ? 2 : 1)); day.setHours(0, 0, 0, 0);
    const at = +day, base = { owner: 'teacher1', ownerName: 'Teacher', mins: 60, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, online: false, live: null, weeks: 1 };
    await setDoc(doc({}, 'sessions', 'once'), { ...base, kind: 'class', title: 'Speaking club', classId, start: at + 10 * HOUR });
    await setDoc(doc({}, 'sessions', 'weekly'), { ...base, kind: 'meeting', title: 'Staff meeting', attendees: ['teacher1'], start: at + 14 * HOUR, repeat: { freq: 'week', every: 1, days: [day.getDay()], end: 'never' } });
    const d = new Date(at), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { at, iso };
  }, { HOUR, classId: s.demo.classId });
}
const saved = (f, id) => f.evaluate((k) => JSON.parse(localStorage.mockfs)[`sessions/${k}`]?.start, id);
async function shown(p, scale) { // the same teacher, on a sharper screen for pictures
  if (!scale) return p;
  const kept = await p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]), ctx = await p.context().browser().newContext({ viewport: p.viewportSize(), hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  await ctx.addInitScript(([l, x]) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); }, kept);
  await p.context().close(); return ctx.newPage();
}

async function calendarDay(s, BASE, axe) {
  const { at, iso } = await sessions(s), f = await shown(await (async () => { const d = await device(s, 390, 844); await d.goto(`${BASE}/timetable`); return d; })(), SHOTS);
  await f.goto(`${BASE}/timetable?day=${iso}`); const ev = f.locator('.ttb-ev:not(.landing)', { hasText: 'Speaking club' }), hours = f.locator('.ttb-scroll'), title = f.locator('.ttb-title');
  await ev.waitFor(); await hours.evaluate((e) => { e.scrollTop = 8 * 48; }); await f.waitForTimeout(400);
  const day = await title.innerText(), hour = await f.locator('.ttb-body').evaluate((e) => e.offsetHeight / 24), r = await box(ev), from = [r.x + 80, r.mid[1]], toast = f.locator('.ttb-toast');
  // Held, lifted and moved an hour and a half: it says the time, in steps of 15 minutes.
  await finger(f, [from, [from[0] + 20, from[1] + hour * 1.5 + 3]], { rest: 520, mid: async () => {
    assert.match(await f.locator('.ttb-lift').innerText(), /Speaking club\s+11:30\s*–\s*12:30/); assert.equal(await f.locator('.ttb-ev.landing').count(), 1);
    const card = await box(f.locator('.ttb-lift')), land = await box(f.locator('.ttb-ev.landing')); assert.ok(card.bottom <= land.y + 2, 'the card leaves its place free to see');
    if (axe) await axe(f, 'A session in mid-drag'); await pic(f, 'calendar-day-drag');
  } });
  await until(f, 'It is saved where it was left', async () => (await saved(f, 'once')) === at + 11.5 * HOUR || (await saved(f, 'once')));
  assert.equal(await f.locator('.ttb-pop, .ttb-pop-sheet, .ctx-menu').count(), 0, 'nothing opens after a drag'); assert.equal(await title.innerText(), day); assert.match(await toast.innerText(), /Moved to/); await pic(f, 'calendar-day-dropped');
  await toast.getByRole('button', { name: 'Undo' }).tap(); await until(f, 'Undo puts it back', async () => (await saved(f, 'once')) === at + 10 * HOUR);
  // Cancelled, or let go off the hours: nothing changes. Sideways is no swipe to the next day.
  await finger(f, [from, [from[0], from[1] + 100]], { rest: 520, up: 'touchCancel' }); assert.equal(await saved(f, 'once'), at + 10 * HOUR); assert.equal(await f.locator('.ttb-lift, .ttb-ev.landing').count(), 0);
  await finger(f, [from, [from[0], 30]], { rest: 520, step: 8 }); assert.equal(await saved(f, 'once'), at + 10 * HOUR);
  await hours.evaluate((e) => { e.scrollTop = 8 * 48; }); await f.waitForTimeout(300); const again = await box(ev), here = [again.x + 80, again.mid[1]];
  await finger(f, [here, [here[0] + 180, here[1] + 2]], { rest: 520 }); assert.equal(await title.innerText(), day); assert.equal(await saved(f, 'once'), at + 10 * HOUR);
  // A quick move over a session still scrolls, and a tap still opens it.
  const top = await hours.evaluate((e) => e.scrollTop); await finger(f, [here, [here[0] + 4, here[1] - 150]], { step: 12 }); assert.ok(await hours.evaluate((e) => e.scrollTop) > top + 60, 'the hours scroll'); assert.equal(await saved(f, 'once'), at + 10 * HOUR);
  await hours.evaluate((e) => { e.scrollTop = 8 * 48; }); await f.waitForTimeout(300); await ev.tap(); await f.locator('.ttb-pop-sheet').waitFor(); await f.evaluate(() => history.back()); await f.locator('.ttb-pop-sheet').waitFor({ state: 'detached' });
  // Held still and lifted, its menu; held on, the menu comes by itself, and moving on then closes it and carries the session.
  const menu = f.locator('.ctx-menu.ctx-sheet'), close = async () => { await menu.getByRole('button', { name: 'Close', exact: true }).tap(); await menu.waitFor({ state: 'detached' }); await f.waitForTimeout(300); };
  await finger(f, [here], { rest: 650 }); await menu.waitFor(); assert.ok((await menu.locator('.ctx-l').allInnerTexts()).includes('Edit')); assert.equal(await f.locator('.ttb-lift').count(), 0); await close();
  await finger(f, [here, [here[0], here[1] + 3]], { steps: 2, rest: 650, held: () => menu.waitFor() }); assert.equal(await menu.count(), 1, 'a finger that shakes doesn’t close it'); await close();
  await finger(f, [here, [here[0], here[1] + hour]], { rest: 650, held: () => menu.waitFor(), mid: () => menu.waitFor({ state: 'detached' }) }); await until(f, 'Moved out of its menu', async () => (await saved(f, 'once')) === at + 11 * HOUR || (await saved(f, 'once')));
  await toast.getByRole('button', { name: 'Undo' }).tap(); await until(f, 'and back', async () => (await saved(f, 'once')) === at + 10 * HOUR);
  // At the bottom the hours come along.
  const start = await hours.evaluate((e) => e.scrollTop), end = await box(hours);
  await finger(f, [here, [here[0], Math.min(844, end.bottom) - 12]], { rest: 520, mid: async () => until(f, 'The hours scroll at the edge', async () => (await hours.evaluate((e) => e.scrollTop)) > start + 120), up: 'touchCancel' });
  // One that repeats asks, as with a mouse.
  await hours.evaluate((e) => { e.scrollTop = 11 * 48; }); await f.waitForTimeout(300); const w = await box(f.locator('.ttb-ev:not(.landing)', { hasText: 'Staff meeting' }));
  await finger(f, [[w.x + 80, w.mid[1]], [w.x + 80, w.mid[1] + hour]], { rest: 520 }); const asked = f.getByRole('dialog').filter({ hasText: 'Staff meeting' }); await asked.waitFor(); assert.equal(await saved(f, 'weekly'), at + 14 * HOUR, 'nothing before the answer');
  await pic(f, 'calendar-repeats'); await f.evaluate(() => history.back()); await asked.waitFor({ state: 'detached' }); assert.equal(await saved(f, 'weekly'), at + 14 * HOUR);
  await f.context().close();
}

async function calendarMonth(s, BASE) {
  const { at, iso } = await sessions(s), f = await shown(await (async () => { const d = await device(s, 820, 1180); await d.goto(`${BASE}/timetable`); return d; })(), SHOTS), toast = f.locator('.ttb-toast');
  await f.goto(`${BASE}/timetable?day=${iso}`); await f.getByRole('radio', { name: 'Month', exact: true }).tap(); const chip = f.locator('.ttb-chip:not(.landing)', { hasText: 'Speaking club' }).first(); await chip.waitFor(); await f.waitForTimeout(500);
  // To another day in the same month's page, a week on or back: whichever is on it.
  const place = await f.evaluate((at) => { const days = [...document.querySelectorAll('[data-day]')], i = days.findIndex((d) => Number(d.dataset.day) === at), to = days[i + 8] ?? days[i - 6], r = to.getBoundingClientRect(); return { day: Number(to.dataset.day), x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, at);
  const from = await middle(chip);
  await finger(f, [from, [place.x, place.y]], { rest: 520, mid: async () => {
    assert.equal(await f.locator('.ttb-mday.drop').getAttribute('data-day'), String(place.day)); assert.match(await f.locator('.ttb-lift').innerText(), /10:00/); await pic(f, 'calendar-month-drag');
  } });
  const want = await f.evaluate((d) => new Date(d).setHours(10), place.day);
  await until(f, 'The other day, at the same time', async () => (await saved(f, 'once')) === want || (await saved(f, 'once'))); await until(f, 'and the note', async () => /Moved to/.test(await toast.innerText())); await pic(f, 'calendar-month-dropped');
  await toast.getByRole('button', { name: 'Undo' }).tap(); await until(f, 'Undo', async () => (await saved(f, 'once')) === at + 10 * HOUR);
  await finger(f, [from, [place.x, place.y]], { rest: 520, up: 'touchCancel' }); assert.equal(await saved(f, 'once'), at + 10 * HOUR); assert.equal(await f.locator('.ttb-lift, .ttb-mday.drop').count(), 0);
  await finger(f, [from], { rest: 650 }); await f.locator('.ctx-menu').waitFor(); assert.ok((await f.locator('.ctx-menu .ctx-l').allInnerTexts()).includes('Edit')); await f.keyboard.press('Escape');
  // The week: another day and another time at once.
  await f.getByRole('radio', { name: 'Week', exact: true }).tap(); const ev = f.locator('.ttb-ev:not(.landing)', { hasText: 'Speaking club' }); await ev.waitFor(); await f.locator('.ttb-scroll').evaluate((e) => { e.scrollTop = 7 * 48; }); await f.waitForTimeout(500);
  const r = await box(ev), cols = await f.locator('.ttb-col').evaluateAll((l) => l.map((c) => c.getBoundingClientRect().x)), i = cols.findLastIndex((x) => x <= r.mid[0]), by = i < 6 ? 1 : -1, wide = cols[1] - cols[0];
  await finger(f, [r.mid, [r.mid[0] + by * wide, r.mid[1] - 48]], { rest: 520, mid: () => pic(f, 'calendar-week-drag') });
  const next = await f.evaluate(([at, by]) => { const d = new Date(at); d.setDate(d.getDate() + by); return d.setHours(9); }, [at, by]); await until(f, 'Another day and time', async () => (await saved(f, 'once')) === next || (await saved(f, 'once')));
  await toast.getByRole('button', { name: 'Undo' }).tap(); await until(f, 'Undo in the week', async () => (await saved(f, 'once')) === at + 10 * HOUR);
  await f.context().close();
}

/** Story strips and four-sided tiles, on a tablet in class. */
async function activities(s, BASE) {
  const ids = await s.p.evaluate(async (d) => {
    const fsm = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts'), prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, out = {};
    for (const key of Object.keys(JSON.parse(localStorage.mockfs))) if (key.startsWith(prefix)) await fsm.deleteDoc(fsm.doc({}, key));
    for (const [n, kind] of ['strips', 'tiles'].entries()) { const node = communicativeFixture(kind); node.attrs.id = 'finger-' + kind; out[kind] = await addTask(d.classId, d.itemId, n, 'task', { title: 'By finger ' + kind, instructions: 'Work together.', content: { type: 'doc', content: [node] } }); await fsm.updateDoc(fsm.doc({}, prefix + out[kind]), { interaction: 'class' }); }
    return out;
  }, s.demo);
  for (const [kind, piece, grip, name] of [['strips', '.ca-strip', '.ca-strip-text', 'data-flip'], ['tiles', '.ft-tile', '.ft-face', 'aria-label']]) {
    const f = await device(s, 1180, 820); await f.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}?task=${ids[kind]}&teach=1`); await f.locator('.lesson-layout.teaching').waitFor();
    const pieces = f.locator(piece), order = () => pieces.evaluateAll((l, a) => l.map((e) => e.getAttribute(a).replace(/^Row.*?: /, '')), name); await pieces.nth(1).waitFor();
    await until(f, `${kind}: it has begun`, async () => (await pieces.first().getAttribute('draggable')) === 'true'); await pieces.first().scrollIntoViewIfNeeded(); await f.waitForTimeout(600);
    const was = await order(), a = await middle(pieces.first().locator(grip)), b = await middle(pieces.nth(1).locator(grip));
    await finger(f, [a, b], { rest: 280, mid: async () => { assert.equal(await carried(f), 1); await pic(f, `activity-${kind}`); } });
    await until(f, `${kind}: moved`, async () => { const now = await order(); return (now[0] === was[1] && now[1] === was[0]) || [was, now]; });
    await f.context().close();
  }
}

export const fingerDragJourneys = {
  'Dragging with a finger: story strips and tiles in class': activities,
  'Dragging with a finger: matching, by the letter or the words, to a line, between lines and out': matching,
  'Dragging with a finger: matching scrolls, comes along at the edges, and is the same in an exam': scrolling,
  'Dragging with a finger: sentences in order': ordering,
  'Dragging with a finger: a calendar session in the day, its menu, Undo and one that repeats': calendarDay,
  'Dragging with a finger: a calendar session in the month and the week on a tablet': calendarMonth,
};
