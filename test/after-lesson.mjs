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

async function lastLesson(s, BASE, axe) {
  const { p, demo: d } = s, at = Date.now() - 6 * DAY, task = (title) => ({ title, content: [{ type: 'writing', attrs: { id: 'w', points: 10, rubric: 'none', criteria: [], prompt: 'Write.' } }] });
  await only(p, d, { market: { title: 'At the market', type: 'lesson', mode: 'online', tasks: [task('Warm up'), task('Reading: the market'), task('Writing')], taskCount: 3 }, next: { title: 'Shops and prices', type: 'lesson', mode: 'online' } });
  const open = async () => { await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.ch-next').waitFor(); }, card = p.getByRole('region', { name: 'Last time' });
  await open(); await p.waitForTimeout(600); assert.equal(await card.count(), 0, 'a class never taught has a last time');
  const mia = (await learnersOf(p, d)).find((l) => l.name.startsWith('Mia'));
  await change(p, d, (fs, C, { at, mia }) => {
    fs[C + '/live/state'] = { teaching: false, itemId: 'market', taskId: 'market-1', teacherUid: 'teacher1', teacherName: 'Teacher', startedAt: { __ts: at }, updatedAt: { __ts: at + 36e5 } };
    const note = (id, uid, text, when, itemId = 'market') => { fs[`${C}/privateNotes/${id}`] = { uid, itemId, text, at: when }; };
    note('n1', 'teacher1', 'Go over “much” and “many” again.', at + 1e6); note('n2', 'teacher1', 'Tom needs more time to write.', at + 2e6); note('n3', 'someone', 'Not mine', at + 2e6); note('n4', 'teacher1', 'An older note', at - 1e6);
    fs[`${C}/answers/market-1_${mia.uid}`] = { learnerUid: mia.uid, learnerId: mia.id, itemId: 'market', taskId: 'market-1', responses: { w: 'I went to the market.' }, checked: true, toMark: ['w'], waiting: true, submittedAt: at + 2e6 };
  }, { at, mia });
  await open(); await card.waitFor(); const said = await card.innerText();
  assert.match(said, /Last time · [\s\S]*At the market[\s\S]*You stopped at “Reading: the market”[\s\S]*Go over “much” and “many” again\.[\s\S]*Tom needs more time[\s\S]*1\s*answer to mark in “At the market”/);
  assert.ok(!/Not mine|older note/.test(said)); assert.equal(await p.locator('.cw-needs').count(), 1, 'what waits is said twice');
  await axe(p, 'Last time on a class'); await pic(p, 'last-1-class'); await dark(p, true); await pic(p, 'last-1-class-dark'); await dark(p, false);
  await p.setViewportSize(SMALL); await open(); await card.waitFor(); await fits(p, 'Last time'); await card.scrollIntoViewIfNeeded(); await pic(p, 'last-2-class-phone'); await p.setViewportSize(WIDE);
  await open(); await card.locator('.cw-needs').click(); await p.locator('.mark-box').waitFor(); await p.keyboard.press('Escape');
  await open(); await card.getByRole('link', { name: 'You stopped at “Reading: the market”' }).press('Enter'); await p.waitForURL(/\/lesson\/market\?task=market-1/);
  // While a lesson is on there is only that lesson. A deleted one is no last time.
  await change(p, d, (fs, C) => { Object.assign(fs[C + '/live/state'], { teaching: true, startedAt: { __ts: Date.now() }, updatedAt: { __ts: Date.now() } }); }); await open(); await p.getByText('Teaching now').waitFor(); await p.waitForTimeout(400); assert.equal(await card.count(), 0);
  await change(p, d, (fs, C, { at }) => { Object.assign(fs[C + '/live/state'], { teaching: false, itemId: 'gone', startedAt: { __ts: at }, updatedAt: { __ts: at + 36e5 } }); }, { at }); await open(); await p.locator('.cw-needs').waitFor(); assert.equal(await card.count(), 0);
}

async function whatsNext(s, BASE, axe) {
  const { p, demo: d } = s, now = Date.now(), M = await asLearner(s, BASE, 'Mia', PHONE), card = M.locator('.lh-carry');
  await only(p, d, {
    secret: { title: 'Secret', hidden: true, due: now + HOUR }, shut: { title: 'Locked', locked: true, due: now + HOUR },
    food: { title: 'Food words', due: now + DAY }, test: { title: 'Unit test', type: 'exam', due: now + 3 * DAY, exam: { minutes: 20 } },
    letter: { title: 'A letter home' }, fresh: { title: 'New things', createdAt: { __ts: now } }, later: { title: 'Next week', type: 'lesson', mode: 'devices', schedule: { at: now + 7 * DAY } },
  });
  const says = async (...words) => { await M.goto(BASE); await card.waitFor(); await until(M, `Home doesn't say ${words.join(', ')}: ${await card.innerText()}`, async () => { const t = (await card.innerText()).replace(/\s+/g, ' '); return words.every((w) => t.toLowerCase().includes(w.toLowerCase())); }); assert.equal(await card.count(), 1); };
  const answer = (id) => change(M, d, (fs, C, { id, uid, learnerId, now }) => { fs[`${C}/answers/${id}-0_${uid}`] = { learnerUid: uid, learnerId, itemId: id, taskId: id + '-0', responses: { w: 'Hello.' }, checked: true, submittedAt: now }; if (id === 'test') fs[`${C}/answers/__exam___test_${uid}`] = { learnerUid: uid, learnerId, itemId: id, taskId: '__exam__', examSubmittedMs: now }; }, { id, uid: me.uid, learnerId: me.id, now });
  const me = (await learnersOf(p, d)).find((l) => l.name.startsWith('Mia'));
  await says('What’s next?', 'Food words', 'Due tomorrow', 'Start'); assert.equal(await M.getByText('Secret', { exact: true }).count(), 0); await axe(M, 'What’s next, on a phone'); await pic(M, 'next-1-due-phone'); await dark(M, true); await pic(M, 'next-1-due-phone-dark'); await dark(M, false);
  await M.setViewportSize(SMALL); await fits(M, 'What’s next'); await M.setViewportSize(WIDE); await pic(M, 'next-2-due'); await M.setViewportSize(PHONE);
  // The exam is named as one, and opens on its start page.
  await answer('food'); await says('Unit test', 'Exam · Due', 'Open the exam'); await pic(M, 'next-3-exam-phone'); await card.click(); await M.getByRole('button', { name: 'Start the exam' }).waitFor(); assert.ok(!Object.entries(await store(M)).some(([k, v]) => k.includes('/answers/') && v.itemId === 'test'), 'the exam started by itself');
  // Then what is begun, then the newest.
  await answer('test'); await says('New things', 'New', 'Start');
  await M.goto(`${BASE}/learn/letter?task=letter-0`); await M.locator('.writing-q textarea').fill('Dear all'); await until(M, 'not saved', async () => Object.keys(await store(M)).some((k) => k.includes('/answers/letter-0_'))); await says('A letter home', 'Carry on'); await pic(M, 'next-4-begun-phone');
  await answer('letter'); await says('New things'); await answer('fresh');
  await M.goto(BASE); await M.getByText('You’ve done everything for now. Well done.').waitFor(); assert.equal(await card.count(), 0); await axe(M, 'All done, on a phone'); await pic(M, 'next-5-done-phone');
  // A lesson being taught is first, and it is the only button.
  await change(p, d, (fs, C, { now }) => { fs[C + '/items/food'].due = now; fs[C + '/live/state'] = { teaching: true, itemId: 'fresh', taskId: 'fresh-0', teacherName: 'Arda', startedAt: { __ts: now }, updatedAt: { __ts: now } }; }, { now });
  await M.goto(BASE); await M.getByRole('link', { name: 'Join lesson' }).waitFor(); assert.equal(await card.count() + await M.locator('.lh-alldone').count(), 0); await pic(M, 'next-6-live-phone');
  await M.close();
}

async function lastWords(s, BASE, axe) {
  const { p, demo: d } = s;
  await only(p, d, { home: { title: 'At home' } });
  const M = await asLearner(s, BASE, 'Mia', WIDE), box = M.locator('.writing-q textarea'), handIn = M.getByRole('button', { name: 'Hand in', exact: true }), again = M.getByRole('button', { name: 'Do it again', exact: true });
  M.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  const first = 'Dear Anna,\nLast summer I goed to Izmir with my family. We swam every day and we ate fish near the sea.';
  await M.goto(`${BASE}/learn/home?task=home-0`); await box.fill(first); await handIn.click(); await again.waitFor();

  // Nothing from the teacher yet: the same words are not offered back.
  const old = M.locator('.wr-last'), open = M.locator('.wr-last-b');
  await again.click(); await box.waitFor(); await M.waitForTimeout(400); assert.equal(await open.count(), 0, 'the same words are offered');
  await box.fill('Something else.'); await open.waitFor(); assert.equal((await open.innerText()).trim(), 'What you wrote last time'); assert.equal(await old.count(), 0, 'it opens by itself');
  await box.fill(first); await handIn.click(); await again.waitFor();
  await change(p, d, (fs) => { const [, v] = Object.entries(fs).find(([k]) => k.includes('/answers/home-0_')); v.marks = { w: { score: 7, max: 10, comment: 'A clear letter. Check your past forms.', at: Date.now() } }; });
  await M.reload(); await again.click(); await box.waitFor(); await box.fill('Dear Anna,\nLast summer I went to Izmir with my family.');
  assert.match(await open.innerText(), /Last time, with your teacher’s comments/); assert.equal(await old.count(), 0); assert.equal(await open.getAttribute('aria-expanded'), 'false'); assert.ok(!(await M.locator('body').innerText()).includes('Check your past forms'));
  await pic(M, 'wrote-1-closed');
  await open.press('Enter'); await old.waitFor(); assert.match(await old.innerText(), /You wrote this last time[\s\S]*goed to Izmir[\s\S]*7 \/ 10[\s\S]*Check your past forms/);
  assert.equal(await box.inputValue(), 'Dear Anna,\nLast summer I went to Izmir with my family.', 'opening it lost the new words'); assert.equal(await old.locator('textarea, [contenteditable=true]').count(), 0, 'it can be changed');
  const a = await box.boundingBox(), b = await old.boundingBox(); assert.ok(b.x >= a.x + a.width, 'it is not beside the new words');
  await axe(M, 'What a learner wrote last time'); await pic(M, 'wrote-2-beside'); await dark(M, true); await pic(M, 'wrote-2-beside-dark'); await dark(M, false);
  await M.setViewportSize(PHONE); await M.waitForTimeout(600); const c = await box.boundingBox(), e = await old.boundingBox(); assert.ok(e.y >= c.y + c.height, 'on a phone it is not below'); await fits(M, 'Last time’s words');
  await M.setViewportSize(SMALL); await M.waitForTimeout(400); await fits(M, 'Last time’s words at 360'); await M.setViewportSize(PHONE); await open.scrollIntoViewIfNeeded(); await pic(M, 'wrote-3-below-phone');
  await open.click(); await old.waitFor({ state: 'detached' }); await handIn.click(); await again.waitFor(); assert.equal(await open.count(), 0, 'the button stays after handing in');
  await M.close();
}

export const afterLessonJourneys = {
  'After a lesson: a reminder goes only to those who haven’t started, once a day, in the class’s times': reminding,
  'After a lesson: Last time on a class says where it stopped, the teacher’s notes and what is to mark': lastLesson,
  'After a lesson: What’s next is one thing to open on a learner’s Home': whatsNext,
  'After a lesson: what a learner wrote last time opens beside the new words': lastWords,
};
