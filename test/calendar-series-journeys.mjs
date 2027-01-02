// Calendar: a repeating session from one of its times on, the way into an online class's video, and the form. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const at = (s) => +new Date(s);
const sessions = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => /^sessions\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.slice(9), ...v })));
const lesson = (p, d, id) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].schedule?.at ?? null, `${d.C}/items/${id}`);
const phone = (p, on = true) => p.setViewportSize(on ? { width: 390, height: 844 } : { width: 1440, height: 900 });

export const calendarSeriesJourneys = {
  'Calendar: this one and the ones after, for removing, changing and dragging, and Every time says what is over already': async (s, BASE) => {
    const { p } = s;
    // Wednesdays since 17 February: three are over. The lesson of 17 March is in the class.
    const d = await world(s, "Object.assign(fs['sessions/w'], { start: +new Date('2027-02-17T18:00') }); fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [3], end: 'count', count: 12 }; fs[C + '/items/job'].schedule = { at: +new Date('2027-03-17T18:00') };");
    const was = await sessions(p), box = p.locator('.ttb-ev'), ask = p.locator('.ttb-scope'), card = p.locator('.ttb-card');
    const open = async (day) => { await p.goto(`${BASE}/timetable?day=${day}`); await box.first().waitFor(); await box.first().click(); await card.waitFor(); };
    const choices = async () => (await ask.getByRole('radio').locator('b').allInnerTexts()).map((t) => t.trim());
    const undo = async () => { await p.getByRole('button', { name: 'Undo', exact: true }).click(); await p.locator('.ttb-toast').waitFor({ state: 'detached' }); await p.waitForTimeout(200); assert.deepEqual(await sessions(p), was, 'Undo puts everything back'); assert.equal(await lesson(p, d, 'job'), at('2027-03-17T18:00')); };

    // The first time: from here on would be every time.
    await open('2027-02-17'); await card.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click(); await ask.waitFor();
    assert.deepEqual(await choices(), ['Only this one', 'Every time']); await ask.getByRole('button', { name: 'Cancel' }).click();

    await open('2027-03-17'); await card.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click(); await ask.waitFor();
    assert.deepEqual(await choices(), ['Only this one', 'This one and the ones after', 'Every time']);
    assert.ok(await ask.getByRole('radio', { name: /^Only this one/ }).isChecked(), 'the smallest choice is the one made');
    await ask.getByRole('radio', { name: /^Every time.*All 9 lessons still to come, on Wednesdays\. The ones you’ve taught stay\.$/ }).waitFor();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Remove', exact: true }).click();
    await p.locator('.ttb-toast', { hasText: 'and the ones after' }).waitFor();
    let now = await sessions(p); assert.equal(now.length, 1); assert.deepEqual([now[0].start, now[0].repeat.count], [at('2027-02-17T18:00'), 4]);
    assert.equal(await lesson(p, d, 'job'), null); await box.first().waitFor({ state: 'detached' });
    await undo();

    // In the form: the later ones are longer and an hour later.
    await open('2027-03-17'); await card.getByRole('button', { name: 'Edit', exact: true }).click();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Change', exact: true }).click();
    const form = p.locator('.ttb-dialog'); await form.getByText('The lessons before Wed 17 Mar stay as they are.').waitFor();
    assert.equal(await form.getByLabel('How many times').inputValue(), '8');
    await form.locator('input.time-field').fill('19:00'); await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' });
    now = await sessions(p); const [old, later] = [now.find((x) => x.id === 'w'), now.find((x) => x.id !== 'w')];
    assert.deepEqual([now.length, old.repeat.count, old.start, later.start, later.repeat.count, later.from], [2, 4, was[0].start, at('2027-03-17T19:00'), 8, 'w']);
    assert.equal(await lesson(p, d, 'job'), at('2027-03-17T19:00'), 'the lesson goes with its time');
    await undo();

    // Dragged an hour later.
    await p.goto(`${BASE}/timetable?day=2027-03-17`); await box.first().waitFor(); await p.waitForTimeout(700);
    const b = await box.first().boundingBox(); await p.mouse.move(b.x + 60, b.y + 14); await p.mouse.down(); await p.mouse.move(b.x + 60, b.y + 30, { steps: 4 }); await p.mouse.move(b.x + 60, b.y + 14 + 48, { steps: 6 }); await p.mouse.up();
    await ask.getByRole('radio', { name: /^Every time.*This also moves the 3 lessons already taught\.$/ }).waitFor();
    await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Move', exact: true }).click();
    await p.locator('.ttb-toast', { hasText: 'and the ones after' }).waitFor();
    now = await sessions(p); assert.equal(now.length, 2); assert.equal(now.find((x) => x.id !== 'w').start, at('2027-03-17T19:00'));
    await undo();
  },
  'Calendar: in a week of two days only the one that is dragged goes, and Every time removes all that is still to come': async (s, BASE) => {
    const { p } = s;
    // Mondays and Wednesdays at 18:00 since 1 March. It is Wednesday 10 March.
    const d = await world(s, "Object.assign(fs['sessions/w'], { start: +new Date('2027-03-01T18:00') }); fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [1, 3], end: 'count', count: 14 }; fs[C + '/items/job'].schedule = { at: +new Date('2027-03-22T18:00') };");
    const box = p.locator('.ttb-ev'), ask = p.locator('.ttb-scope'), card = p.locator('.ttb-card'), toast = p.locator('.ttb-toast');
    const starts = async () => p.evaluate(async () => { const { occurrences } = await import('/src/lib/sessions.ts'), fs = JSON.parse(localStorage.mockfs); return occurrences(Object.entries(fs).filter(([k, v]) => /^sessions\/[^/]+$/.test(k) && v.kind === 'class').map(([k, v]) => ({ ...v, id: k.slice(9) })), 0, +new Date('2028-01-01')).map((o) => new Date(o.start).toLocaleString('sv').slice(5, 16)); });
    const was = await starts(); assert.equal(was.length, 14);
    // The Monday of 22 March is dragged to the Tuesday, in the week.
    await p.goto(`${BASE}/timetable?day=2027-03-22`); await p.getByRole('radio', { name: 'Week', exact: true }).click(); await box.nth(1).waitFor(); await p.waitForTimeout(700);
    const a = await box.nth(0).boundingBox(), b = await box.nth(1).boundingBox(), step = (b.x - a.x) / 2;
    await p.mouse.move(a.x + 30, a.y + 14); await p.mouse.down(); await p.mouse.move(a.x + 50, a.y + 16, { steps: 4 }); await p.mouse.move(a.x + 30 + step, a.y + 14, { steps: 8 }); await p.mouse.up();
    await ask.getByRole('radio', { name: /^This one and the ones after ?From Mon 22 Mar on, Mondays become Tuesdays: 4 lessons\. Wednesdays stay as they are\.$/ }).click();
    if (process.env.SMOKE_SHOTS) await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/choices-move.png` });
    await ask.getByRole('button', { name: 'Move', exact: true }).click(); await toast.getByText(/and the ones after\. “A job interview” is now on Tue 23 March, 18:00\.$/).waitFor();
    const now = await starts(); assert.deepEqual(now, was.map((t) => ({ '03-22 18:00': '03-23 18:00', '03-29 18:00': '03-30 18:00', '04-05 18:00': '04-06 18:00', '04-12 18:00': '04-13 18:00' })[t] ?? t));
    // From a part that was split off: everything still to come goes, and what was taught stays.
    await p.goto(`${BASE}/timetable?day=2027-03-23`); await box.first().click(); await card.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click();
    await ask.getByRole('radio', { name: /^Every time ?All 11 lessons still to come, on Mondays, Tuesdays and Wednesdays\. The ones you’ve taught stay\.$/ }).click();
    if (process.env.SMOKE_SHOTS) await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/choices-remove.png` });
    await ask.getByRole('button', { name: 'Remove', exact: true }).click(); await toast.getByText(/from Wed 10 Mar on\. “Old photographs” and “A job interview” have no date now\.$/).waitFor();
    assert.deepEqual(await starts(), was.slice(0, 3)); await toast.getByRole('button', { name: 'Undo', exact: true }).click(); await toast.waitFor({ state: 'detached' }); await p.waitForTimeout(200); assert.deepEqual(await starts(), now);
    assert.ok(d.classId);
  },
  'Calendar: a month looks the same after going forward and back': async (s, BASE) => {
    const { p } = s; await world(s, "fs['sessions/two'] = { ...fs['sessions/w'], repeat: null, weeks: 1, start: +new Date('2027-03-24T20:00') };");
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.getByRole('radio', { name: 'Month', exact: true }).click(); const chips = p.locator('.ttb-chip'); await chips.first().waitFor(); await p.waitForTimeout(500); const n = await chips.count(); assert.equal(await p.locator('.ttb-more').count(), 0);
    await p.locator('.ttb-arrow').nth(1).click(); await p.waitForTimeout(500); await p.locator('.ttb-arrow').nth(0).click(); await p.waitForTimeout(500);
    assert.deepEqual([await chips.count(), await p.locator('.ttb-more').count()], [n, 0]);
  },
  'Calendar and Home: an online class opens its video from a quarter of an hour before, beside its lesson, and a phone starts no lesson': async (s, BASE) => {
    const { p } = s, d = await world(s, "fs[C].video = { url: 'mock:class?n=1', room: 'c-demo' };");
    const card = p.locator('.ttb-card'), video = card.getByRole('button', { name: 'Open the video', exact: true }), go = card.locator('.ttb-card-go');
    const open = async () => { await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('.ttb-ev, .ttb-srow').first().click(); await card.waitFor(); };
    const clock = (t) => s.ctx.clock.setSystemTime(new Date(`2027-03-10T${t}:00`));
    const inCall = () => p.evaluate(async () => (await import('/src/lib/calls.ts')).openCallNow()?.classId ?? null);

    await clock('17:40'); await open(); await card.getByText('Old photographs').waitFor(); assert.equal(await video.count(), 0, 'too early');
    await clock('17:46'); await open(); await video.waitFor(); await card.getByText('Old photographs').waitFor(); // The lesson can come a moment after the video.
    assert.deepEqual(await go.getByRole('button').allInnerTexts(), ['Start teaching', 'Open the video', 'Edit', 'Cancel this lesson']);
    assert.deepEqual(await go.locator('.primary').allInnerTexts(), ['Start teaching']);
    await p.goto(BASE + '/'); await p.locator('.hm-acts').getByRole('button', { name: 'Open the video' }).waitFor(); await p.locator('.hm-acts').getByRole('button', { name: 'Teach live' }).waitFor();
    assert.deepEqual((await p.locator('.hm-acts .primary').allInnerTexts()).map((t) => t.trim()), ['Teach live']);

    // A phone: the video, the lesson once, and where teaching live is.
    await phone(p); await open(); await video.waitFor();
    assert.deepEqual(await go.getByRole('button').allInnerTexts(), ['Open the video', 'Edit', 'Cancel this lesson', 'Remove from the calendar']);
    await p.getByRole('button', { name: /^Open (the lesson|Old photographs)$/ }).first().waitFor(); // It can come a moment after the video.
    assert.equal(await p.getByRole('button', { name: /^Open (the lesson|Old photographs)$/ }).count(), 1, 'the lesson opens from one place');
    await card.getByText('To teach live, open the lesson on a computer.').waitFor();
    assert.ok(await go.evaluate((e) => [...e.children].every((x) => x.scrollWidth <= x.clientWidth + 1) && e.scrollWidth <= e.clientWidth + 1), 'the buttons fit');
    await video.click(); await p.waitForFunction(async () => !!(await import('/src/lib/calls.ts')).openCallNow()); assert.equal(await inCall(), d.classId);
    assert.ok(!p.url().includes('teach=1')); assert.equal(await p.evaluate((C) => JSON.parse(localStorage.mockfs)[`${C}/live/state`]?.teaching ?? false, d.C), false, 'no lesson was started');
    await p.goto(BASE + '/'); const acts = p.locator('.hm-acts'); await acts.getByRole('button', { name: 'Open the video' }).waitFor(); await acts.getByRole('link', { name: 'Open the lesson' }).waitFor();
    await acts.getByText('To teach live, open the lesson on a computer.').waitFor(); assert.equal(await acts.getByRole('button', { name: 'Teach live' }).count(), 0);

    // Over, or in the classroom: no video.
    await clock('19:01'); await open(); await p.getByRole('button', { name: /^Open (the lesson|Old photographs)$/ }).first().waitFor(); assert.equal(await video.count(), 0, 'over');
    assert.equal(await p.getByRole('button', { name: /^Open (the lesson|Old photographs)$/ }).count(), 1);
    await clock('18:10'); await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); Object.assign(fs['sessions/w'], { online: false, place: 'Room 4' }); localStorage.mockfs = JSON.stringify(fs); });
    await open(); await card.getByText('Room 4').waitFor(); assert.equal(await video.count(), 0, 'in the classroom');
    await p.goto(BASE + '/'); await acts.getByRole('link', { name: 'Open the lesson' }).waitFor(); assert.equal(await acts.getByRole('button', { name: 'Open the video' }).count(), 0);
  },
  'Calendar: a new session meets where its class does, says what is there already, and one learner makes no groups': async (s, BASE) => {
    const { p } = s;
    // B1 Evening meets online; Ana, one learner, in person, on Thursdays at 11:00.
    const d = await world(s, "fs['classes/ana'] = { ...fs[C], name: 'Ana', classCode: 'ANA-222', learnerCount: 1 }; fs['sessions/a'] = { ...fs['sessions/w'], title: 'Ana', classId: 'ana', online: false, place: 'Room 4', start: +new Date('2027-03-11T11:00'), repeat: { freq: 'week', every: 1, days: [4], end: 'never' } }; localStorage.setItem('ll.ttb.class', 'ana');");
    await p.goto(`${BASE}/timetable?day=2027-03-11`); await p.locator('.ttb-ev', { hasText: 'Ana' }).click();
    const card = p.locator('.ttb-card'); await card.getByText('Room 4').waitFor(); assert.equal(await card.getByRole('button', { name: /groups/ }).count(), 0, 'one learner makes no groups');
    await p.keyboard.press('Escape'); await card.waitFor({ state: 'detached' });
    await p.locator('.ttb-new').click(); const form = p.locator('.ttb-dialog'); await form.waitFor();
    const where = async () => (await form.getByRole('radiogroup', { name: 'Where', exact: true }).locator('[aria-checked=true]').innerText()).trim();
    const pick = async (name) => { await form.getByRole('button', { name: /^Class/ }).or(form.getByRole('combobox', { name: /^Class/ })).first().click(); await p.getByRole('option', { name: new RegExp('^' + name) }).first().click(); };
    assert.equal(await where(), 'In person'); await pick('B1 Evening'); assert.equal(await where(), 'Online', 'it follows the class'); await pick('Ana'); assert.equal(await where(), 'In person');
    await form.getByText('Learners see when the class is. If you choose a lesson, they see its name too, unless the lesson is hidden. Start teaching then opens the lesson live.').waitFor();
    // Over Ana's own lesson: one line, and nothing asked.
    await pick('B1 Evening'); await form.locator('.ttb-when input.time-field').fill('11:30'); const clash = form.getByText('You have Ana at that time.'); await clash.waitFor();
    await form.locator('.ttb-when input.time-field').fill('12:00'); await clash.waitFor({ state: 'detached' }); await form.locator('.ttb-when input.time-field').fill('10:30'); await clash.waitFor();
    // Chosen by hand, it stays.
    await form.getByRole('radio', { name: 'In person' }).click(); await pick('Ana'); await pick('B1 Evening'); assert.equal(await where(), 'In person');
    await form.getByRole('button', { name: 'Add', exact: true }).click(); await form.waitFor({ state: 'detached' });
    const made = (await sessions(p)).find((x) => !['w', 'a'].includes(x.id)); assert.deepEqual([made.classId, made.online], [d.classId, false]);
    // A saved one stays as it is when its class changes, and is never a clash with itself.
    await p.waitForTimeout(600); // just after adding, a click is taken for the second of a double click
    await p.locator('.ttb-ev', { hasText: 'B1 Evening' }).first().click(); await card.getByRole('button', { name: 'Edit', exact: true }).click(); await clash.waitFor();
    assert.equal(await form.getByText('You have B1 Evening at that time.').count(), 0); await pick('Ana'); assert.equal(await where(), 'In person'); await pick('B1 Evening'); assert.equal(await where(), 'In person');
    await p.keyboard.press('Escape');
  },
};
