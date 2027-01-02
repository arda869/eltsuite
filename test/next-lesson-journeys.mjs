// The next lesson is the same on Home, in Classes, on the class's page, in Calendar and on a learner's Home. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const at = (s) => +new Date(s);
const read = (p, path) => p.evaluate((path) => JSON.parse(localStorage.mockfs)[path], path);
/** A class every Wednesday at 18:00, a lesson dated to the first of them, and two more with no date. It is Wednesday morning. */
export async function world(s, more = '') {
  const { p } = s;
  await s.ctx.clock.setSystemTime(new Date('2027-03-10T09:40:00'));
  return p.evaluate(([start, more]) => {
    const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), C = 'classes/' + d.classId;
    for (const k of Object.keys(fs)) if (k.startsWith('sessions/') || (k.startsWith('classes/') && k !== C && !k.startsWith(C + '/'))) delete fs[k];
    for (const k of Object.keys(fs)) if (k.startsWith(C + '/items/') && k.split('/').length === 4) Object.assign(fs[k], { schedule: null, hidden: true });
    Object.assign(fs[C], { name: 'B1 Evening', video: null, meeting: null });
    const lesson = (id, title, order, schedule) => { fs[`${C}/items/${id}`] = { type: 'lesson', mode: 'online', title, order, topicId: null, hidden: false, locked: false, schedule }; fs[`${C}/items/${id}/tasks/talk`] = { kind: 'task', title: 'Talk about it', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'What can you see?' }] }] }, order: 0, hidden: false, locked: false }; };
    lesson('old', 'Old photographs', 9001, { at: start }); lesson('job', 'A job interview', 9002, null); lesson('sleep', 'Sleep', 9003, null);
    fs['sessions/w'] = { owner: 'teacher1', ownerName: 'Teacher', kind: 'class', title: 'B1 Evening', classId: d.classId, itemId: null, start, mins: 60, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, repeat: { freq: 'week', every: 1, days: [3], end: 'never' }, weeks: 1, skip: [], online: true, attendees: [], names: {}, live: null };
    new Function('fs', 'C', more)(fs, C);
    localStorage.mockfs = JSON.stringify(fs);
    return { ...d, C };
  }, [at('2027-03-10T18:00'), more]);
}

export const nextLessonJourneys = {
  'The next lesson is the same on Home, in Classes, a class, Calendar and a learner’s Home, and moves with its time': async (s, BASE) => {
    const { p } = s, d = await world(s), item = (id) => `${d.C}/items/${id}`;
    const says = async (where, box, words) => { await p.goto(BASE + where); const el = p.locator(box).first(); await el.getByText(words[0], { exact: true }).first().waitFor(); const t = await el.innerText(); for (const w of words) assert.ok(t.toLowerCase().includes(w.toLowerCase()), `${where} doesn’t say “${w}”: ${t}`); };
    await says('/', '.hm-desk', ['Old photographs', 'Next · Today, 18:00']);
    assert.equal(await p.locator('.hm-later li').count(), 0, 'one time is on Home twice');
    await says('/classes', '.ch-next', ['Old photographs', 'Next · Today, 18:00']);
    await says(`/class/${d.classId}`, '.ch-next', ['Old photographs', 'Next lesson · Today, 18:00', 'Teach live', 'Open the lesson']);

    // The tabs are in one place on every tab, and only Lessons has the banner.
    const tabs = p.locator('.cw-tabs button'), top = async () => (await p.locator('.cw-top').boundingBox()).y, y = await top();
    for (const n of [1, 2, 3, 4]) { await tabs.nth(n).click(); await p.waitForTimeout(300); assert.equal(await p.locator('.ch-next').count(), 0, 'another tab has the banner'); assert.equal(await top(), y, 'the tabs moved'); }
    await tabs.first().click();

    // Set a date offers the class's next times: the first is chosen, the arrow keys go through them, Enter saves.
    await p.getByRole('button', { name: 'More for A job interview', exact: true }).click(); await p.getByRole('menuitem', { name: 'Set a date' }).click();
    const win = p.getByRole('dialog');
    await win.getByRole('group', { name: 'B1 Evening’s next times' }).waitFor();
    assert.deepEqual((await win.locator('.dt-times label').allInnerTexts()).map((t) => t.trim()), ['Wed 17 March, 18:00', 'Wed 24 March, 18:00', 'Wed 31 March, 18:00', 'Another time…'], 'the time that has a lesson isn’t offered');
    assert.ok(await win.getByRole('radio', { name: 'Wed 17 March, 18:00' }).isChecked());
    await win.getByRole('radio', { name: 'Wed 17 March, 18:00' }).focus();
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Enter');
    await win.waitFor({ state: 'detached' });
    assert.equal((await read(p, item('job'))).schedule.at, at('2027-03-17T18:00'));
    // Another time is still the teacher's own.
    await p.getByRole('button', { name: 'More for Sleep', exact: true }).click(); await p.getByRole('menuitem', { name: 'Set a date' }).click();
    await win.getByRole('radio', { name: 'Another time…' }).click(); await win.getByLabel('Date and time: day').fill('2027-03-18'); await win.getByLabel('Date and time: time').fill('12:15'); await win.getByRole('button', { name: 'Save' }).click(); await win.waitFor({ state: 'detached' });

    // Calendar: one box for each time, with its lesson; the other time has a box of its own.
    await p.goto(`${BASE}/timetable?day=2027-03-17`); const box = p.locator('.ttb-ev');
    await box.filter({ hasText: 'A job interview' }).waitFor(); assert.equal(await box.count(), 1);
    // Taken out this once: the lesson loses its date, and Undo gives it back.
    const press = async () => { await box.first().click(); await p.locator('.ttb-card').waitFor(); };
    await press(); assert.match(await p.locator('.ttb-card').innerText(), /A job interview/); await p.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click();
    await p.locator('.ttb-scope').locator('.btn.primary').click();
    await p.getByText('Removed').waitFor(); assert.equal((await read(p, item('job'))).schedule, null);
    await p.getByRole('button', { name: 'Undo' }).click(); await box.filter({ hasText: 'A job interview' }).waitFor();
    assert.equal((await read(p, item('job'))).schedule.at, at('2027-03-17T18:00'));
    assert.equal((await read(p, 'sessions/w')).itemId ?? null, null, 'nothing about the session was changed');
    // Another lesson, chosen on a time without one: that time only, and the session stays whole.
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.locator('.ttb-ev[aria-label*="No lesson yet"]').waitFor(); await press();
    await p.getByRole('button', { name: 'Choose a lesson' }).click(); await p.getByRole('menuitem', { name: 'Sleep' }).click();
    await box.filter({ hasText: 'Sleep' }).waitFor(); assert.equal((await read(p, item('sleep'))).schedule.at, at('2027-03-24T18:00'));
    assert.equal(await p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => k.startsWith('sessions/')).length), 1);
    // Start teaching opens this time's lesson.
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await box.filter({ hasText: 'Old photographs' }).waitFor(); await press();
    await p.getByRole('button', { name: 'Start teaching' }).click(); await p.waitForURL(/\/lesson\/old/);

    // The learner sees the same, and never the name of a hidden one.
    const l = await s.ctx.newPage(); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    const card = l.locator('.next-card, .live-card').first();
    await p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(C + '/live/')) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, d.C);
    await p.close(); s.p = l;
    await l.goto(BASE + '/'); await card.getByText('Old photographs').waitFor(); assert.match(await card.innerText(), /Today, 18:00/i);
    await l.evaluate((k) => { const fs = JSON.parse(localStorage.mockfs); fs[k].hidden = true; localStorage.mockfs = JSON.stringify(fs); }, item('old'));
    await l.goto(BASE + '/'); await card.getByText('B1 Evening').waitFor(); assert.ok(!(await l.locator('body').innerText()).includes('Old photographs'));
  },
  'A class time without a lesson offers the next one in the list, and saves nothing': async (s, BASE) => {
    const { p } = s, d = await world(s, "fs[C + '/items/old'].schedule = { at: +new Date('2027-03-03T18:00') };");
    const before = await p.evaluate(() => localStorage.mockfs);
    for (const [where, box] of [['/', '.hm-desk'], ['/classes', '.ch-next'], [`/class/${d.classId}`, '.ch-next']]) {
      await p.goto(BASE + where); const el = p.locator(box); await el.getByText('the next lesson in your list').waitFor();
      assert.match(await el.innerText(), /Today, 18:00/i); assert.equal(await el.locator('h2').innerText(), 'A job interview');
    }
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('.ttb-ev[aria-label*="No lesson yet"]').waitFor();
    const dates = (fs) => Object.entries(JSON.parse(fs)).filter(([k]) => /^(sessions\/|classes\/[^/]+\/items\/[^/]+$)/.test(k)).map(([k, v]) => [k, v.itemId ?? null, v.schedule ?? null]);
    assert.deepEqual(dates(await p.evaluate(() => localStorage.mockfs)), dates(before));
  },
  'Calendar: a time without a lesson offers the next one in the list, the one the class’s page names, and Start teaches it': async (s, BASE) => {
    const { p } = s, d = await world(s, "for (const k of Object.keys(fs)) if (k.startsWith(C + '/items/') && !/^(old|job|sleep)$/.test(k.split('/')[3])) delete fs[k]; fs[C + '/items/old'].schedule = null;"), card = p.locator('.ttb-card');
    await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.ch-next').getByText('Old photographs', { exact: true }).first().waitFor();
    const open = async (day) => { await p.goto(`${BASE}/timetable?day=${day}`); await p.locator('.ttb-ev').first().click(); await card.waitFor(); };
    // Only the next time has it. Later ones say that nothing is chosen, and lead to the class.
    await open('2027-03-17'); await card.getByText('No lesson chosen').waitFor(); await card.getByRole('button', { name: 'Open the class' }).waitFor(); assert.equal(await card.getByRole('button', { name: /^Start/ }).count(), 0);
    await open('2027-03-10'); await card.getByText('Old photographs', { exact: true }).waitFor(); await card.getByText(/^The next lesson in your list · Online lesson/).waitFor(); await card.getByRole('button', { name: 'Choose a lesson' }).waitFor();
    assert.equal((await read(p, `${d.C}/items/old`)).schedule, null, 'it is only offered');
    await card.getByRole('button', { name: 'Start teaching' }).click(); await p.waitForURL(/\/lesson\/old/);
    await p.setViewportSize({ width: 390, height: 844 }); await open('2027-03-10'); await card.getByText('Old photographs', { exact: true }).waitFor(); assert.equal(await card.getByRole('button', { name: /^Start/ }).count(), 0, 'a phone can’t teach live');
    await card.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\/old$/);
  },
};
