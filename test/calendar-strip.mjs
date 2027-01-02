// The calendar on a phone is one strip of days (or months) without an end: what is beside is there while a finger moves, a flick
// carries on and rests exactly on a day, and everything else a finger does there still works. Real touches, by CDP, with motion on.
// Journeys of test/smoke.mjs; the numbers of the movement are in test/spring.test.mjs.
import assert from 'node:assert/strict';
import { finger, teacher } from './phone-feel.mjs';
import { calendarView } from './calendar-view.mjs';

const HOUR = 36e5, DAY = 24 * HOUR;
const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(50)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
/** A term of classes and meetings, the same every week, from a year ago. */
export const term = (p, classId) => p.evaluate(async (classId) => {
  const { doc, setDoc, getDocs, collection } = await import('/test/mock/firestore.ts'), tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const other = (await getDocs(collection({}, 'classes'))).docs.find((d) => d.id !== classId && d.data().name === 'B2 Evening')?.id ?? classId;
  const from = new Date(); from.setDate(from.getDate() - 364 - ((from.getDay() + 6) % 7)); from.setHours(0, 0, 0, 0);
  const at = (day, hour) => { const d = new Date(from); d.setDate(d.getDate() + day); d.setHours(0, hour * 60); return +d; };
  const add = (id, kind, title, days, hour, mins, more = {}) => setDoc(doc({}, 'sessions', 'term-' + id), { owner: 'teacher1', ownerName: 'Arda', kind, title, mins, tz, online: false, live: null, weeks: 1, start: at(days[0] - 1, hour), repeat: { freq: 'week', every: 1, days: days.map((d) => d % 7), end: 'never' }, ...more });
  await add('a', 'class', 'B1 Mornings', [1, 3, 5], 9, 90, { classId }); await add('b', 'class', 'B2 Evening', [2, 4], 18, 90, { classId: other, online: true });
  await add('c', 'class', 'Exam practice', [2, 4], 11, 60, { classId }); await add('d', 'meeting', 'Staff meeting', [1], 13, 45, { attendees: [] }); await add('e', 'meeting', 'Observation with Lena', [3], 14, 60, { attendees: [] });
  await add('f', 'class', 'Speaking club', [5], 12, 60, { classId: other }); await add('g', 'class', 'Saturday workshop', [6], 10, 120, { classId }); await add('h', 'meeting', 'Plan the week', [7], 17, 30, { attendees: [] });
}, classId);
/** The days at the left and right edges of the strip, and how far the left one is from it. */
export const seen = (p) => p.evaluate(() => {
  const w = document.querySelector('.ttb-body .ttb-win').getBoundingClientRect(), say = (l) => [...l].map((e) => ({ r: e.getBoundingClientRect(), e })).filter(({ r }) => r.right > w.left + 1 && r.left < w.right - 1).sort((a, b) => a.r.left - b.r.left);
  const cols = say(document.querySelectorAll('.ttb-col')), heads = say(document.querySelectorAll('.ttb-head-day')), named = (e) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(Number(e.dataset.day)).replace(',', '');
  let end = w.left, hole = 0; for (const { r } of cols) { hole = Math.max(hole, r.left - Math.max(end, w.left)); end = Math.max(end, r.right); }
  return { off: cols[0] ? cols[0].r.left - w.left : NaN, hole: Math.max(hole, w.right - end), n: cols.length, days: cols.map(({ e }) => named(e)), heads: heads.map(({ e }) => e.getAttribute('aria-label').replace(', open the day', '').replace(`, ${e.querySelector('.ttb-off-name')?.innerText}`, '')) /* without the day’s holiday, which the day’s column doesn’t say */, apart: Math.max(0, ...heads.map(({ r }, i) => Math.max(Math.abs(r.left - (cols[i]?.r.left ?? 1e9)), Math.abs(r.top - heads[0].r.top), Math.abs(cols[i].r.top - cols[0].r.top)))), evs: cols.map(({ e }) => e.querySelectorAll('.ttb-ev').length), reach: cols.filter(({ e }) => !e.inert).length, inert: document.querySelectorAll('.ttb-col[inert]').length, title: document.querySelector('.ttb-title').innerText, top: document.querySelector('.ttb-scroll').scrollTop, hours: document.querySelector('.ttb-hours').getBoundingClientRect().left };
});
/** From here on, in every picture: the widest gap between the days that are seen, and how far the strip has ever gone back. */
const watched = (p) => p.evaluate(() => {
  window.worst = 0; window.pictures = 0; const end = (window.watching = {});
  const look = () => { if (window.watching !== end) return; const w = document.querySelector('.ttb-body .ttb-win')?.getBoundingClientRect(); if (w) { let at = w.left; for (const r of [...document.querySelectorAll('.ttb-col')].map((c) => c.getBoundingClientRect()).sort((a, b) => a.left - b.left)) { if (r.left > w.right || r.right < w.left) continue; window.worst = Math.max(window.worst, r.left - at); at = Math.max(at, r.right); } window.worst = Math.max(window.worst, w.right - at); window.pictures++; } requestAnimationFrame(look); };
  look();
});
const view = async (p, name) => { await calendarView(p, name); await p.waitForTimeout(400); };
const rested = async (p) => { let was = ''; await until(p, 'it doesn’t come to rest', async () => { const n = JSON.stringify(await seen(p)), same = n === was; was = n; return same && !(await p.locator('.ttb-view[data-moving]').count()); }); const n = await seen(p); assert.ok(Math.abs(n.off) < 1 && n.hole < 1 && n.apart < 1, `it rests beside an edge: ${JSON.stringify(n)}`); assert.equal(n.reach, n.n, 'a day in sight can’t be reached'); if (n.n > 1) assert.deepEqual(n.heads, n.days); return n; };
const name = (t) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(t).replace(',', '');
const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return +d; };

async function open(s, BASE) {
  const p = await teacher(s); await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/timetable`); await p.locator('.ttb-top-view').waitFor(); await term(p, s.demo.classId); await p.waitForTimeout(500);
  return { p, f: await finger(p) };
}

async function days(s, BASE) {
  const { p, f } = await open(s, BASE);
  await view(p, 'Day'); let n = await rested(p); assert.deepEqual(n.days, [name(day(0))]); assert.ok(n.inert >= 4, 'the days beside it can be reached, or aren’t there');
  // In mid-drag the next day is beside it, under its own name, with its sessions; the hours stay where they are.
  const hours = n.hours; await f.down(320, 500); await f.by(-170, 0, 300); n = await seen(p);
  assert.deepEqual(n.days, [name(day(0)), name(day(1))]); assert.ok(Math.abs(n.off + 160) < 12 && n.hole < 1 && n.apart < 1 && n.evs[1] > 0 && n.hours === hours, JSON.stringify(n));
  await f.by(150, 0, 300); await f.rest(200); await f.up(100); n = await rested(p); assert.deepEqual(n.days, [name(day(0))], 'let go early it is the same day');
  await f.down(320, 500); await f.by(-100, 0, 200); await f.by(100, 0, 200); await f.rest(150); await f.up(100); await rested(p); await p.waitForTimeout(300); assert.equal(await p.locator('.ttb-pop-sheet').count(), 0, 'there and back again adds something');
  // A flick is one day; a button, the same; and up and down is the hours.
  await f.down(300, 500); await f.by(-110, 0, 110); await f.up(); n = await rested(p); assert.deepEqual(n.days, [name(day(1))], 'a flick is one day'); assert.equal(await p.locator('.ttb-pop-sheet').count(), 0, 'a swipe adds nothing');
  await p.keyboard.press('ArrowLeft'); n = await rested(p); assert.deepEqual(n.days, [name(day(0))]);
  // From the middle of the day: in the evening the day opens at its last hours, with nothing left below them.
  await p.locator('.ttb-scroll').evaluate((e) => { e.scrollTop = (e.scrollHeight - e.clientHeight) / 2; }); n = await rested(p);
  await f.down(200, 600); await f.by(20, -160, 250); await f.by(-120, -20, 200); await f.up(200); const down = await seen(p); assert.ok(down.top > n.top + 60, 'the hours don’t scroll'); assert.ok(Math.abs(down.off) < 1, 'it goes sideways as well');
  // Forty days on, and forty back, without a gap in any picture.
  await watched(p); const many = async (by) => { for (let i = 0; i < 40; i++) { await f.down(by < 0 ? 310 : 110, 500); await f.by(by * 100, 0, 90, 4); await f.up(); await p.waitForTimeout(470); } return rested(p); };
  n = await many(-1); assert.deepEqual(n.days, [name(day(40))]); n = await many(1); assert.deepEqual(n.days, [name(day(0))]);
  const [worst, pictures] = await p.evaluate(() => { const was = [window.worst, window.pictures]; window.watching = null; return was; }); assert.ok(worst < 1 && pictures > 200, `a gap of ${worst} px in ${pictures} pictures`);
  // Far away it goes straight there.
  await p.goto(`${BASE}/timetable?day=2027-06-09`); await rested(p); await p.getByRole('button', { name: 'Today' }).tap(); n = await rested(p); assert.deepEqual(n.days, [name(day(0))]);
  await p.context().close();
}

async function several(s, BASE) {
  const { p, f } = await open(s, BASE);
  // Three days may begin on any day, and so may a week: where the finger leaves them.
  await view(p, '3 days'); let n = await rested(p); assert.equal(n.n, 3);
  const toWed = ((3 - new Date().getDay() + 7) % 7) || 7, w = (334 / 3); for (let left = toWed; left > 0; left -= Math.min(2, left)) { await f.down(330, 500); await f.by(-Math.min(2, left) * w - 8, 0, 500); await f.rest(250); await f.up(200); await rested(p); }
  n = await rested(p); assert.deepEqual(n.days, [0, 1, 2].map((i) => name(day(toWed + i))), 'it doesn’t rest on a Wednesday'); assert.match(n.title, new RegExp(String(new Date(day(toWed)).getDate())));
  // A flick goes on over several days, and the title goes with it.
  await p.evaluate(() => { window.titles = new Set(); new MutationObserver(() => window.titles.add(document.querySelector('.ttb-title').innerText)).observe(document.querySelector('.ttb-title'), { childList: true, subtree: true, characterData: true }); });
  await f.down(310, 500); await f.by(-130, 0, 90); await f.up(); n = await rested(p); const went = Array.from({ length: 8 }, (_, i) => i).find((i) => n.days[0] === name(day(toWed + i))); assert.ok(went >= 3 && went <= 7, `a flick goes ${went} days`); assert.ok((await p.evaluate(() => window.titles.size)) >= 2, 'the title waits');
  // A finger put down stops it where it is, and then it rests on a day all the same.
  await p.evaluate(() => { const animate = Element.prototype.animate; window.slowed = []; Element.prototype.animate = function (k, o) { const a = animate.call(this, k, o); if (this.classList.contains('ttb-rail')) { a.playbackRate = 0.1; } return a; }; });
  await f.down(310, 500); await f.by(-130, 0, 90); await f.up(); await p.waitForTimeout(350); await f.down(250, 500); const at = await seen(p); await p.waitForTimeout(250); const still = await seen(p); assert.deepEqual([still.days, still.off], [at.days, at.off], 'it goes on under the finger'); assert.notEqual(Math.round(at.off), 0);
  await f.up(200); await p.waitForTimeout(400); assert.equal(await p.locator('.ttb-pop-sheet').count(), 0, 'the finger that stops it adds something'); await p.reload(); await rested(p);
  // A week, from any day too; its arrows go a week, Today is this week.
  await view(p, 'Week'); n = await rested(p); assert.equal(n.n, 7); assert.match(n.days[0], /^Monday/); await f.down(300, 500); await f.by(-2 * (350 / 7) - 8, 0, 400); await f.rest(250); await f.up(200); n = await rested(p); assert.match(n.days[0], /^Wednesday/); const left = n.days[0];
  await p.keyboard.press('ArrowRight'); await rested(p); await p.keyboard.press('ArrowLeft'); n = await rested(p); assert.equal(n.days[0], left); await p.keyboard.press('ArrowRight'); await rested(p); await p.getByRole('button', { name: 'Today' }).tap(); n = await rested(p); assert.match(n.days[0], /^Monday/); assert.ok(n.days.includes(name(day(0))));
  // With less movement asked for it is there at once.
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.keyboard.press('ArrowRight'); n = await seen(p); assert.ok(Math.abs(n.off) < 1 && !n.days.includes(name(day(0)))); await f.down(300, 500); await f.by(-90, 0, 90); await f.up(); await p.waitForTimeout(60); assert.ok(Math.abs((await seen(p)).off) < 1);
  await p.context().close();
}

async function others(s, BASE) {
  const { p, f } = await open(s, BASE); const start = (id) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[`sessions/${k}`]?.start, id);
  const at = new Date(day(1)); at.setHours(10, 0, 0, 0); await p.evaluate(async ([at, classId]) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'sessions', 'one'), { owner: 'teacher1', ownerName: 'Arda', kind: 'class', title: 'Book club', classId, start: at, mins: 60, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, online: false, live: null, weeks: 1 }); }, [+at, s.demo.classId]);
  // Held at the side, what is carried goes to the next day, and the one after; the day it was taken from can be far behind.
  await view(p, 'Day'); await p.keyboard.press('ArrowRight'); await rested(p); await p.locator('.ttb-scroll').evaluate((e) => { e.scrollTop = 7 * 56; }); const ev = p.locator('.ttb-ev:not(.landing)', { hasText: 'Book club' }), b = await ev.boundingBox();
  await f.down(b.x + 60, b.y + 20); await p.waitForTimeout(520); await f.by(365 - b.x - 60, 56, 400); await until(p, 'the days don’t move on', async () => (await seen(p)).days[0] === name(day(3)));
  await f.by(-120, 0, 200); await p.waitForTimeout(500); assert.match(await p.locator('.ttb-lift').innerText(), /11:00/); assert.equal(await p.locator('.ttb-ev.landing').count(), 1); const to = (await seen(p)).days[0]; await f.up();
  const want = (() => { const d = new Date(at); while (name(d) !== to) d.setDate(d.getDate() + 1); return d.setHours(11, 0, 0, 0); })(); await until(p, 'it isn’t where it was left', async () => (await start('one')) === want || [await start('one'), want]); assert.equal((await rested(p)).days[0], to);
  // A tap opens it, Back closes it; a tap on an empty time adds there. Two fingers make the hours taller.
  await p.waitForTimeout(500); await ev.tap(); await p.locator('.ttb-pop-sheet').waitFor(); await p.goBack(); await p.locator('.ttb-pop-sheet').waitFor({ state: 'detached' }); await p.waitForTimeout(300);
  await p.touchscreen.tap(330, 700); await p.locator('.ttb-pop-sheet').waitFor(); await p.goBack(); await p.locator('.ttb-pop-sheet').waitFor({ state: 'detached' }); await p.waitForTimeout(300);
  const tall = () => p.locator('.ttb-body').evaluate((e) => e.offsetHeight), was = await tall(), c = await p.context().newCDPSession(p), two = (d) => [{ x: 200, y: 500 - d, id: 1 }, { x: 205, y: 500 + d, id: 2 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(40) }); for (let d = 45; d <= 80; d += 5) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) }); await p.waitForTimeout(16); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(300); assert.ok((await tall()) > was * 1.4); assert.equal((await rested(p)).days[0], to);

  // Months: the next one is beside it, one a flick, and the chosen day is the same one of its month.
  await view(p, 'Month'); const title = p.locator('.ttb-title'), edge = () => p.evaluate(() => { const w = document.querySelector('.ttb-pm-win').getBoundingClientRect(); return [...document.querySelectorAll('.ttb-pm-days')].map((m) => ({ left: Math.round(m.getBoundingClientRect().left - w.left), dots: m.querySelectorAll('.ttb-strip-b').length, out: m.inert })).filter((m) => m.left > -w.width && m.left < w.width); });
  const first = await title.innerText(), list = () => p.locator('.ttb-pm-list').evaluate((e) => e.getBoundingClientRect().top), lasts = p.locator('.ttb-pm-days:not([inert]) button').last(), under = async () => (await list()) - (await lasts.boundingBox()).y - 50;
  assert.ok(Math.abs((await under()) - 12) < 4); await f.down(310, 320); await f.by(-150, 0, 250); const two_ = await edge(); assert.equal(two_.length, 2); assert.ok(two_.every((m) => m.dots > 20), 'the month beside it is empty'); await f.by(-30, 0, 40); await f.up();
  await until(p, 'the month doesn’t come', async () => (await title.innerText()) !== first && (await edge()).length === 1 && (await edge())[0].left === 0 && !(await edge())[0].out); await p.waitForTimeout(150); assert.ok(Math.abs((await under()) - 12) < 4, 'the list isn’t under the days');
  assert.equal(await p.locator('.ttb-pm-days:not([inert]) [aria-pressed="true"]').count(), 1);
  // Its day is there once the month has come to rest. Back in this month it is today, so there is no Today to press until another day is chosen.
  const said = () => p.locator('.ttb-pm-list').innerText(), month = (await title.innerText()).split(/\s/)[0]; await until(p, 'the day of that month', async () => (await said()).includes(month));
  await p.keyboard.press('ArrowLeft'); await until(p, 'and back', async () => (await title.innerText()) === first && (await edge()).length === 1);
  const now = new Date(), today = `${now.toLocaleDateString('en-GB', { weekday: 'long' })} ${now.getDate()} ${now.toLocaleDateString('en-GB', { month: 'long' })}`; await until(p, 'this month is at today', async () => (await said()).includes(today)); assert.equal(await p.getByRole('button', { name: 'Today' }).count(), 0, 'Today is there on today');
  await p.locator('.ttb-pm-days:not([inert]) [aria-pressed="false"]').nth(14).tap(); await until(p, 'another day is chosen', async () => !(await said()).includes(today));

  // The schedule goes on, down and up, and what is read stays where it is.
  await p.getByRole('button', { name: 'Today' }).tap(); await view(p, 'Schedule'); const box = p.locator('.ttb-sched'), dates = () => p.evaluate(() => [...document.querySelectorAll('[data-sday]')].map((e) => Number(e.dataset.sday))), firsts = (to) => box.evaluate((el, to) => { if (to !== undefined) el.scrollTop = to; const t = el.getBoundingClientRect().top, e = [...el.querySelectorAll('[data-sday]')].find((x) => x.getBoundingClientRect().bottom > t + 24); return [Number(e.dataset.sday), e.getBoundingClientRect().top - t, Number(el.querySelector('[data-sday]').dataset.sday)]; }, to);
  assert.equal(new Date((await firsts())[0]).toDateString(), new Date().toDateString(), 'it opens at today');
  for (let i = 0; i < 8; i++) { await box.evaluate((e) => { e.scrollTop += 2500; }); await p.waitForTimeout(150); } const l = await dates(); assert.ok(l.at(-1) > Date.now() + 90 * DAY, 'it ends'); assert.equal(new Set(l).size, l.length); assert.deepEqual(l, [...l].sort((a, b) => a - b)); assert.notEqual(await title.innerText(), first);
  await p.getByRole('button', { name: 'Today' }).tap(); await p.waitForTimeout(400); const here = await firsts(300), n = here[2]; /* in one go: earlier days come a fifth of a second later */ await until(p, 'no earlier days', async () => (await dates())[0] < n); { const [day, at] = await firsts(); assert.equal(day, here[0], 'the list jumps to another day'); assert.ok(Math.abs(at - here[1]) <= 1, `the list jumps ${at - here[1]} px`); } assert.ok((await box.evaluate((e) => e.scrollTop)) > 600);
  await p.context().close();
}

/** What the line, the strip, the sheets and the sessions look like and lead to. Thursday 14 January 2027, at 10:20. */
async function look(s, BASE, axe) {
  const { p, f } = await open(s, BASE), now = new Date(2027, 0, 14, 10, 20), go = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); };
  await p.evaluate(async (classId) => {
    const { doc, setDoc, getDocs, collection, deleteDoc } = await import('/test/mock/firestore.ts'), tz = Intl.DateTimeFormat().resolvedOptions().timeZone; for (const d of (await getDocs(collection({}, 'sessions'))).docs) await deleteDoc(doc({}, 'sessions', d.id));
    const add = (id, day, h, m, mins, title, kind = 'class') => setDoc(doc({}, 'sessions', id), { owner: 'teacher1', ownerName: 'Arda', kind, title, mins, tz, online: false, live: null, weeks: 1, start: +new Date(2027, 0, day, h, m), ...(kind === 'class' ? { classId } : { attendees: [] }) });
    await add('a', 14, 9, 0, 45, 'Young Explorers'); await add('b', 14, 11, 0, 60, 'Exam practice'); await add('c', 14, 13, 15, 15, 'Speaking check'); await add('d', 14, 13, 30, 60, 'Staff meeting', 'meeting'); await add('e', 20, 8, 0, 60, 'Extraordinarily long name'); await add('f', 20, 18, 0, 90, 'Evening class');
  }, s.demo.classId);
  await p.clock.setFixedTime(now); await p.goto(`${BASE}/timetable`); const top = p.locator('.ttb-top'), month = p.locator('.ttb-top-month'), today = p.locator('.ttb-top-today'), sheet = p.locator('.pho-sheet'), ev = (t) => p.locator('.ttb-col:not([inert]) .ttb-ev', { hasText: t });
  // The Schedule opens at today: what is over is faded, and what is next says when.
  await calendarView(p, 'Schedule'); const next = p.locator('.ttb-srow.next'); await next.waitFor(); assert.match(await next.innerText(), /^11:00\s+12:00\s+Exam practice\s+In 40 minutes/); assert.equal(await next.count(), 1); assert.match(await p.locator('.ttb-srow.past').first().innerText(), /Young Explorers/); assert.equal(await today.count(), 0, 'Today is for when it is out of sight'); assert.equal(await p.locator('.ttb-srow .ttb-bare').count(), 4, 'a class without a lesson has its mark, a meeting has none, and what is over needs none');
  for (const [w, h] of [[360, 740], [390, 844]]) { await go(w, h); await axe(p, `The Schedule at ${w}`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); } await pic(p, 'look-schedule');
  // The next week begins on its Monday, though nothing is on.
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); assert.match(await p.evaluate(() => { const t = document.querySelector('.ttb-sched').getBoundingClientRect().top; return [...document.querySelectorAll('[data-sday]')].find((e) => e.getBoundingClientRect().bottom > t + 24).innerText; }), /Mon\s+18[\s\S]*Nothing on this day|18\s+Mon[\s\S]*Nothing on this day/); assert.equal(await p.locator('.ttb-week-d[aria-pressed=true]').getAttribute('aria-label'), 'Monday 18 January, Martin Luther King Jr. Day, nothing on'); await today.tap(); await next.waitFor();
  // The strip: a day tapped is there; swiped, it is the same day a week on, and the hours go along. Nothing takes the page itself sideways to the days beside it.
  await calendarView(p, 'Day'); await rested(p); assert.equal(await p.locator('.ttb-main').evaluate((e) => { e.scrollLeft = 200; return e.scrollLeft; }), 0, 'the calendar goes sideways'); await p.getByRole('button', { name: /^Friday 15 January, nothing on/ }).tap(); let n = await rested(p); assert.deepEqual(n.days, ['Friday 15 January']); const w = await p.locator('.ttb-week').boundingBox();
  /* Past the middle: this is a week on however slowly the machine hands over the touches. Flicks are in the journeys above. */ await f.down(w.x + 320, w.y + 30); await f.by(-240, 0, 200); await f.up(); await until(p, 'the strip doesn’t lead the day', async () => (await seen(p)).days[0] === 'Friday 22 January'); await rested(p); await f.down(110, 500); await f.by(240, 0, 240); await f.up(); await until(p, 'the strip doesn’t follow the day', async () => (await p.locator('.ttb-week-d[aria-pressed=true]').getAttribute('aria-label')).startsWith('Thursday 21'));
  // Another day starts at its first session, never under it. Today is the present hour, also from today.
  await p.locator('.ttb-scroll').evaluate((e) => { e.scrollTop = 900; }); await p.getByRole('button', { name: /^Wednesday 20 January, 2 sessions/ }).tap(); await rested(p); await until(p, 'the morning is out of sight', () => ev('Extraordinarily').evaluate((e) => e.getBoundingClientRect().top >= document.querySelector('.ttb-scroll').getBoundingClientRect().top));
  const atNow = () => p.evaluate(() => { const e = document.querySelector('.ttb-scroll').getBoundingClientRect(), l = document.querySelector('.ttb-now-at').getBoundingClientRect(); return l.height > 0 && l.top > e.top && l.bottom < e.top + e.height * 0.5; });
  await today.tap(); await until(p, 'today isn’t at the present hour', atNow); assert.equal(await p.locator('.ttb-now-at').innerText(), '10:20'); assert.equal(await today.count(), 0); await p.locator('.ttb-scroll').evaluate((e) => { e.scrollTop = 1e5; }); await today.waitFor(); await today.tap(); await until(p, 'nor from today', atNow);
  // Every session has room and its mark; a short one is high enough and the one after it stays whole.
  n = await p.evaluate(() => [...document.querySelectorAll('.ttb-col:not([inert]) .ttb-ev')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.querySelector('b').innerText, h: r.height, l: r.left, r: r.right, y: r.top, b: r.bottom, mark: !!e.querySelector('.ttb-bare') }; })); const of = (t) => n.find((x) => x.t === t), a = of('Speaking check'), b = of('Staff meeting'); assert.ok(a.h >= 28); assert.ok(b.l >= a.r || a.l >= b.r || b.y >= a.b, 'one covers the next'); assert.deepEqual(['Young Explorers', 'Exam practice', 'Speaking check', 'Staff meeting'].map((t) => of(t).mark), [false, true, true, false]); assert.match(await ev('Exam practice').innerText(), /11:00 · In 40 minutes/); await axe(p, 'The day'); await pic(p, 'look-day');
  // Week: a name is on one line, with its time under it.
  await calendarView(p, 'Week'); await p.keyboard.press('ArrowRight'); await rested(p); const long = await ev('Extraordinarily').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e.querySelector('b')); return [new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, e.innerText]; }); assert.equal(long[0], 1); assert.match(long[1], /08:00/); await axe(p, 'The week');
  // Five months away in three touches; and everything else is behind the view.
  await month.tap(); await sheet.waitFor(); await axe(p, 'Going to a date'); await sheet.getByRole('button', { name: 'June 2027' }).tap(); await sheet.getByRole('button', { name: /^Wednesday 16 June/ }).tap(); await sheet.waitFor({ state: 'detached' }); n = await rested(p); assert.equal(n.days[0], 'Monday 14 June'); assert.equal((await month.innerText()).trim(), 'June'); assert.equal((await top.boundingBox()).height, 48, 'the line is one line');
  await top.getByRole('button', { name: 'Week. View and calendars' }).tap(); assert.equal(await sheet.getByRole('radio').count(), 5); for (const what of ['Call a colleague or learner', 'Taller hours']) await sheet.getByRole('button', { name: what }).waitFor(); await sheet.getByRole('checkbox', { name: 'Meetings' }).waitFor(); await axe(p, 'The views'); await pic(p, 'look-views'); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  // On its side the days share the line, and the hours have more than half of what is under the app's bar.
  await calendarView(p, 'Day'); await go(844, 390); const line = await top.boundingBox(); assert.ok(line.height <= 52, `the line is ${line.height} high`); assert.ok((await p.locator('.ttb-week').boundingBox()).y < line.y + 8); await axe(p, 'The day on its side');
  await p.context().close();
}
const pic = async (p, name) => process.env.LOOK_SHOTS && p.screenshot({ path: `${process.env.LOOK_SHOTS}/${name}.png` });

/** Journey tester 02: the week that holds today comes back with today chosen, + Add isn't in the past by itself, and the second of two
 *  quick taps on Add lands on nothing under the sheet. */
async function backToToday(s, BASE) {
  const { p, f } = await open(s, BASE), sheet = p.locator('.ttb-dialog'), add = p.locator('.pho-main'), now = new Date(), startsOn = () => sheet.getByLabel('Day', { exact: true }).first().inputValue();
  const said = (d) => sheet.getByLabel('Day', { exact: true }).first().evaluate((e, t) => [e.value, new Date(t).getDate(), new Date(t).getMonth()], +d);
  await view(p, 'Week'); await rested(p);
  for (const dx of [-280, -280, 280, 280]) { await f.down(dx < 0 ? 340 : 50, 480); await f.by(dx, 0, 120); await f.up(); await rested(p); }
  assert.ok((await seen(p)).days.includes(name(+now)), 'this week is back');
  await add.tap(); await sheet.waitFor(); let [v, d] = await said(now); const next = new Date(now); next.setDate(next.getDate() + 1); assert.ok([d, next.getDate()].some((n) => new RegExp(`(^|\\D)0?${n}(\\D|$)`).test(v)), `it starts on ${v}`); assert.ok(await startsOn());
  // Two taps, a fifth of a second apart, where Add is.
  const title = sheet.getByLabel(/^Title/); await title.fill('Twice'); await title.evaluate((e) => e.blur()); const go = sheet.getByRole('button', { name: 'Add', exact: true }), b = await go.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  { const c = await p.context().newCDPSession(p), send = (at, type) => new Promise((ok, no) => setTimeout(() => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x, y }] : [] }).then(ok, no), at)); // on a clock, as a finger does: waiting for the page to answer each one makes them half a second apart on a busy computer
    await Promise.all([send(0, 'touchStart'), send(40, 'touchEnd'), send(210, 'touchStart'), send(250, 'touchEnd')]); }
  await sheet.waitFor({ state: 'detached' }); await p.waitForTimeout(700); assert.match(p.url(), /\/timetable/, 'the second tap left the calendar'); await until(p, 'it was added once', async () => (await p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith('sessions/') && v.title === 'Twice').length)) === 1);
  // A day that is over, chosen on purpose, stays the day.
  await view(p, 'Day'); await rested(p); const past = new Date(now); past.setDate(past.getDate() - 1); if (past.getDay() !== 0) { await p.locator('.ttb-week-d').filter({ hasText: new RegExp(`(^|\\D)${past.getDate()}$`) }).first().tap(); await rested(p); await add.tap(); await sheet.waitFor(); [v] = await said(past); assert.match(v, new RegExp(`(^|\\D)0?${past.getDate()}(\\D|$)`)); }
  await p.context().close();
}

export const calendarStripJourneys = {
  'The calendar on a phone: swiped back to this week, today is chosen, a new lesson isn’t in the past, and two taps on Add stay in the calendar': backToToday,
  'The calendar’s days go on without an end: the next day is there in mid-drag, a flick rests on a day, and forty days have no gap': days,
  'The calendar’s three days and week rest on any day, a flick crosses several, and a finger stops it': several,
  'The calendar on a phone: a session is carried over the edge, months side by side, and a schedule that goes on': others,
  'The calendar on a phone: one line with the month and the view, a strip of days, what is next, and every date in three touches': look,
};
