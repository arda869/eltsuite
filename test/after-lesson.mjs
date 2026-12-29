// After a lesson: reminding those who haven't started, “Last time” on a class's page, what a learner does next, and their earlier
// writing beside the new. Journeys of test/smoke.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const HOUR = 36e5, DAY = 24 * HOUR;
/** Changes the stand-in database: `f(fs, class path, args)`. */
const change = (p, d, f, args = {}) => p.evaluate(([f, C, args]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'C', 'a', `(${f})(fs, C, a)`)(fs, C, args); localStorage.mockfs = JSON.stringify(fs); }, [f.toString(), `classes/${d.classId}`, args]);
const asLearner = async (s, BASE, name, size) => {
  const p = await s.ctx.newPage(); if (size) await p.setViewportSize(size);
  await p.goto(`${BASE}/dev.html?as=${name}`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.getItem('mockuid')}`, '1')); return p; // not asked to choose a picture
};
const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  const v = p.viewportSize(), cdp = await p.context().newCDPSession(p), sharp = v.width < 500 ? 3 : 2;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: sharp, mobile: false }); await p.waitForTimeout(600);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64'));
  await cdp.detach(); await p.setViewportSize({ ...v, height: v.height + 1 }); await p.setViewportSize(v);
};
const dark = async (p, on) => { await p.evaluate((on) => { if (on) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme; }, on); await p.waitForTimeout(200); };
const PHONE = { width: 390, height: 844 }, SMALL = { width: 360, height: 740 }, WIDE = { width: 1300, height: 900 };
const fits = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${what}: the page is wider than the screen`);

/** Only these are in the class: { id: { title, type, … } }, each with one writing task. Nobody has answered anything. */
const only = (p, d, items) => change(p, d, (fs, C, { items }) => {
  const like = Object.entries(fs).find(([k]) => k.startsWith(C + '/items/') && k.split('/').length === 4)[1];
  for (const k of Object.keys(fs)) if (/\/(items|answers|topics|live|announcements|attendance|deckProgress)\//.test(k) && k.startsWith(C + '/') || k.startsWith('sessions/')) delete fs[k];
  Object.entries(items).forEach(([id, { tasks, topic, ...x }], n) => {
    fs[`${C}/items/${id}`] = { ...like, work: null, type: 'practice', mode: null, order: n, hidden: false, locked: false, topicId: null, schedule: null, due: null, taskCount: 1, createdAt: null, ...x };
    (tasks ?? [{ title: 'A letter', content: [{ type: 'writing', attrs: { id: 'w', points: 10, rubric: 'none', criteria: [], prompt: 'Write to a friend.' } }] }]).forEach((t, k) => { fs[`${C}/items/${id}/tasks/${id}-${k}`] = { kind: 'task', title: t.title, instructions: 'Answer.', order: k, hidden: false, locked: false, content: { type: 'doc', content: t.content } }; fs[`${C}/items/${id}/tasks/${id}-${k}/private/key`] = {}; });
  });
}, { items });
const learnersOf = async (p, d) => Object.entries(await store(p)).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), name: v.displayName, uid: v.authUid }));

async function reminding(s, BASE, axe) {
  const { p, demo: d } = s, now = Date.now();
  await only(p, d, { food: { title: 'Food words', due: now + 2 * DAY }, free: { title: 'No date' } });
  const M = await asLearner(s, BASE, 'Mia'), box = M.locator('.writing-q textarea');
  await M.goto(`${BASE}/learn/food?task=food-0`); await box.fill('Dear Tom,'); await until(M, 'Mia has not started', async () => Object.keys(await store(M)).some((k) => k.includes('/answers/food-0_')));
  const people = await learnersOf(p, d), mia = people.find((l) => l.name.startsWith('Mia')), n = people.filter((l) => !l.id.startsWith('preview')).length - 1;
  const results = async (name) => { await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.locator('.rp-th').filter({ hasText: name }).or(p.getByRole('button', { name: /started yet\. Show/ })).first().waitFor(); const more = p.getByRole('button', { name: /started yet\. Show/ }); if (await more.count() && !(await p.locator('.rp-th').filter({ hasText: name }).count())) await more.click(); await p.locator('.rp-th').filter({ hasText: name }).click(); };
  await results('Food words'); const b = p.locator('.remind-b'), win = p.getByRole('dialog', { name: 'Remind learners' });
  await b.waitFor(); assert.equal((await b.innerText()).trim(), `Remind the ${n} who haven’t started`);
  await pic(p, 'remind-1-results');

  // The names first; Mia, who has started, is not there. One is taken out.
  await b.click(); await win.waitFor(); const names = win.locator('.an-people button');
  assert.equal(await names.count(), n); assert.equal(await names.filter({ hasText: 'Mia' }).count(), 0);
  assert.match(await win.locator('.remind-says').innerText(), /“Food words” is waiting for you\. It is due on /);
  await axe(p, 'Remind learners'); await pic(p, 'remind-2-window'); await dark(p, true); await pic(p, 'remind-2-window-dark'); await dark(p, false);
  await names.last().press('Space'); assert.equal(await names.last().getAttribute('aria-pressed'), 'false'); const left = (await names.last().innerText()).trim();
  await win.getByRole('button', { name: `Send to ${n - 1} learners` }).click(); await win.waitFor({ state: 'detached' });
  const sent = async () => Object.entries(await store(p)).filter(([k]) => k.startsWith(`classes/${d.classId}/announcements/`)).map(([, v]) => v);
  assert.equal((await sent()).length, 1); const [one] = await sent();
  assert.equal(one.to.length, n - 1); assert.ok(!one.to.includes(mia.id)); for (const l of people) assert.ok(!one.text.includes(l.name.split(' ')[0]), 'the reminder names a learner');

  // It says when, and only who was left out is offered.
  await p.locator('.remind .hint').filter({ hasText: /^Last reminder: today, \d\d:\d\d$/ }).waitFor(); assert.equal((await b.innerText()).trim(), 'Remind the one who hasn’t started');
  await pic(p, 'remind-3-sent'); await b.click(); await win.getByText('reminded today, so we left them out', { exact: false }).waitFor();
  assert.deepEqual(await names.evaluateAll((l) => l.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent.trim())).then((x) => x.length), 1); assert.ok(left);
  await pic(p, 'remind-4-again'); await win.getByRole('button', { name: 'Send to 1 learner' }).click(); await win.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Remind them again…' }).click(); await win.getByRole('button', { name: 'Send to nobody' }).waitFor(); assert.ok(await win.getByRole('button', { name: 'Send to nobody' }).isDisabled(), 'everyone was reminded today'); await p.keyboard.press('Escape');

  // Mia gets nothing; a learner who hasn't started does.
  const other = people.find((l) => one.to.includes(l.id)); await M.goto(BASE); await M.locator('.lh').waitFor(); await M.waitForTimeout(1000); assert.equal(await M.getByText('is waiting for you').count(), 0); await M.close();
  const T = await asLearner(s, BASE, other.name.split(' ')[0], PHONE); await T.goto(BASE); await T.getByText('“Food words” is waiting for you.', { exact: false }).first().waitFor(); await pic(T, 'remind-5-learner-phone'); await T.close();

  // The class's times for messages: the reminder waits for them.
  await change(p, d, (fs, C, { h }) => { fs[C].messaging = { ...fs[C].messaging, hours: h }; for (const k of Object.keys(fs)) if (k.startsWith(C + '/announcements/')) delete fs[k]; }, { h: closedNow() });
  await results('Food words'); await b.click(); await win.getByText('Your class’s messages are closed now. The reminder goes', { exact: false }).waitFor(); await win.getByRole('button', { name: /^Send to \d learners$/ }).click(); await win.waitFor({ state: 'detached' });
  assert.ok((await sent())[0].sendAt > Date.now() + 60_000, 'a reminder went out in the quiet time'); await p.locator('.remind .hint').filter({ hasText: /^Reminder goes / }).waitFor();

  // Locked, hidden or without a date: no reminder.
  await change(p, d, (fs, C) => { fs[C + '/items/food'].locked = true; for (const k of Object.keys(fs)) if (k.startsWith(C + '/announcements/')) delete fs[k]; });
  await results('Food words'); await b.waitFor(); assert.ok(await b.isDisabled()); assert.match(await b.getAttribute('data-tip'), /is locked/);
  await results('No date'); await p.locator('.rp-summary').waitFor(); assert.equal(await b.count(), 0);
  await change(p, d, (fs, C) => { fs[C + '/items/food'].locked = false; }); await p.setViewportSize(SMALL); await p.goto(BASE); await s.p.setViewportSize(WIDE);
}
// Times that are closed now and open again later today or tomorrow, in this browser's zone (the clock of every year said as UTC minutes).
function closedNow() {
  const at = new Date(Date.now() + 3 * HOUR), from = Math.min(1380, at.getUTCHours() * 60), y = new Date().getUTCFullYear(), line = [0, 9e15, 0, 9e15, 0];
  return { from, to: from + 30, tz: 'UTC', y: { [y]: line, [y + 1]: line } };
}

export const afterLessonJourneys = {
  'After a lesson: a reminder goes only to those who haven’t started, once a day, in the class’s times': reminding,
};
