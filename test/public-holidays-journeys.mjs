// Calendar: the public holidays of the teacher's country, on a computer and on a phone. Journeys of test/smoke.mjs.
// PUBLIC_SHOTS=<folder> keeps pictures of them.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const all = (p, re) => p.evaluate((re) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(re).test(k)).map(([path, v]) => ({ path, ...v })), re);
const mine = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs)['users/teacher1'].publicHolidays);
const shot = (p, name) => process.env.PUBLIC_SHOTS && p.waitForTimeout(700).then(() => p.screenshot({ path: `${process.env.PUBLIC_SHOTS}/${name}.png` }));
/** The same teacher in Istanbul: on a computer, or on a phone. */
async function inIstanbul(s, BASE, more) {
  const ctx = await s.ctx.browser().newContext({ timezoneId: 'Europe/Istanbul', locale: 'en-GB', storageState: await s.ctx.storageState(), ...more });
  await ctx.clock.setSystemTime(new Date('2027-03-08T09:40:00+03:00'));
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await p.goto(`${BASE}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone);
  await s.ctx.close(); Object.assign(s, { ctx, p }); return p;
}
const SHARP = process.env.PUBLIC_SHOTS ? 2 : 1;
const TELLS = `fs['classes/' + C.slice(8)].learnerCount = 3;`;

export const publicHolidayJourneys = {
  'Calendar: public holidays are on their days, and the ones the teacher ticks become days without lessons': async (s, BASE, axe) => {
    await world(s, TELLS); const p = await inIstanbul(s, BASE, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHARP });
    const win = p.getByRole('dialog', { name: 'Add public holidays' }), toast = p.locator('.ttb-toast'), tick = (name) => win.getByRole('checkbox', { name }).first(), row = (name) => win.getByRole('listitem').filter({ hasText: name });
    const before = await all(p, '^sessions/');
    // The country is known from the time zone, and nothing is cancelled for it. The name is on its day in every view.
    await p.goto(`${BASE}/timetable?day=2027-03-10`); const name = p.locator('.ttb-main .ttb-off-name'); await name.first().waitFor({ timeout: 90000 }); assert.equal(await name.first().innerText(), 'End of Ramadan (Eid al-Fitr)');
    for (const view of ['Week', 'Month', 'Schedule', 'Day']) { await p.getByRole('radio', { name: view, exact: true }).click(); await name.filter({ hasText: 'End of Ramadan' }).first().waitFor(); }
    assert.deepEqual([await all(p, '^sessions/'), await all(p, '^users/teacher1/holidays/'), await mine(p)], [before, [], undefined]);
    await p.getByRole('radio', { name: 'Month', exact: true }).click(); await name.first().waitFor(); assert.equal(await name.filter({ hasText: 'End of Ramadan' }).count(), 3); await shot(p, 'calendar-month');
    assert.ok(await p.locator('.ttb-mday').evaluateAll((l) => l.every((d) => [...d.querySelectorAll('button')].every((b) => b.getBoundingClientRect().bottom <= d.getBoundingClientRect().bottom + 1))), 'a name pushes a session out of its day');

    // The name opens the list at its day.
    await name.filter({ hasText: 'End of Ramadan' }).nth(1).click(); await win.waitFor(); await tick(/^End of Ramadan/).waitFor();
    assert.ok(await tick(/^End of Ramadan/).evaluate((e) => e === document.activeElement), 'the keys aren’t on the day it was opened at');
    assert.equal(await win.getByRole('button', { name: 'Country' }).innerText(), 'Turkey'); assert.equal(await win.getByRole('button', { name: 'Region' }).count(), 0);
    const names = await win.locator('.pubh-what > b').allInnerTexts(); assert.equal(names.length, 10); assert.equal(names[0], 'End of Ramadan (Eid al-Fitr)'); assert.equal(names.at(-1), 'End of Ramadan (Eid al-Fitr)', 'twelve months, in the order of their days');
    assert.equal(await win.getByRole('checkbox', { checked: true }).count(), 0); assert.ok(await win.getByRole('button', { name: 'Add days without lessons' }).isDisabled());
    assert.match(await row('End of Ramadan').first().innerText(), /9 to 11 March · Tuesday to Thursday[\s\S]*The date may change by a day[\s\S]*1 lesson$/); assert.match(await row('National Sovereignty').innerText(), /23 April · Friday\s*No lessons$/);
    await axe(p, 'The list of public holidays'); await shot(p, 'list-turkey');
    // Two on one Wednesday in May: their lesson is counted once, and the days too.
    await p.keyboard.press('Space'); await win.getByText('This cancels 1 lesson.', { exact: false }).waitFor();
    await tick(/^Feast of the Sacrifice/).check(); await tick(/^Commemoration/).check(); await win.getByText('This cancels 2 lessons. Meetings stay.', { exact: false }).waitFor();
    const box = await win.boundingBox(); await win.getByRole('button', { name: 'Choose all' }).click(); assert.equal(await win.getByRole('checkbox', { checked: true }).count(), 10); await win.getByRole('button', { name: 'Choose none' }).click(); assert.equal(await win.getByRole('checkbox', { checked: true }).count(), 0); assert.deepEqual(await win.boundingBox(), box, 'the window changed its size');
    for (const n of [/^Feast of the Sacrifice/, /^Commemoration/, /^Victory Day/]) await tick(n).check();
    await win.getByRole('button', { name: 'Add 5 days without lessons' }).click(); await toast.getByText('3 public holidays: 1 lesson cancelled').waitFor(); await win.waitFor({ state: 'detached' });
    const held = await all(p, '^users/teacher1/holidays/'); assert.deepEqual(held.map((h) => [h.name, h.from, h.to, h.classes]).sort(), [['Commemoration of Atatürk, Youth and Sports Day', '2027-05-19', '2027-05-19', 'all'], ['Feast of the Sacrifice (Eid al-Adha)', '2027-05-16', '2027-05-19', 'all'], ['Victory Day', '2027-08-30', '2027-08-30', 'all']]);
    assert.equal((await all(p, '^sessions/w$'))[0].off[0].name, 'Feast of the Sacrifice (Eid al-Adha)');
    // The class can be told, as for days the teacher types.
    await toast.getByRole('button', { name: 'Tell the class' }).click(); const tell = p.locator('.tell-class'); assert.match(await tell.getByLabel('Message', { exact: true }).inputValue(), /19 May/); await tell.getByRole('button', { name: 'Cancel' }).click();
    // One Undo takes them all out.
    const gone = () => p.waitForFunction(() => !Object.keys(JSON.parse(localStorage.mockfs)).some((k) => k.startsWith('users/teacher1/holidays/')));
    await toast.getByRole('button', { name: 'Undo' }).click(); await gone(); assert.deepEqual(await all(p, '^sessions/'), before);
    // Added ones are there as added, and can't be added again. Back goes to the days without lessons, where they are.
    await p.waitForTimeout(600); const open = async () => { await p.getByRole('button', { name: 'Days without lessons' }).click(); await p.getByRole('button', { name: 'Add public holidays' }).click(); await win.getByRole('checkbox').first().waitFor(); };
    await open(); await tick(/^Victory Day/).check(); await win.getByRole('button', { name: 'Add 1 day without lessons' }).click(); await toast.getByText('Added Victory Day as a day without lessons').waitFor(); await p.waitForTimeout(600);
    await open(); assert.match(await row('Victory Day').innerText(), /Added$/); assert.equal(await row('Victory Day').getByRole('checkbox').count(), 0); await win.getByRole('button', { name: 'Choose all' }).click(); assert.equal(await win.getByRole('checkbox', { checked: true }).count(), 9);
    await win.getByRole('button', { name: 'Back' }).last().click(); await p.getByRole('dialog', { name: 'Days without lessons' }).getByRole('button', { name: 'Remove Victory Day' }).click(); await gone(); await toast.getByRole('button').last().click(); await toast.waitFor({ state: 'detached' });

    // Another country and its region, found by typing, and kept with the teacher.
    await p.waitForTimeout(600); await open(); await win.getByRole('button', { name: 'Country' }).click(); await p.keyboard.type('united k'); await p.getByRole('option', { name: 'United Kingdom' }).waitFor(); await p.keyboard.press('Enter');
    await win.getByRole('button', { name: 'Region' }).click(); await p.getByRole('option', { name: 'England' }).click(); await row('Summer bank holiday').getByText(/30 August/).waitFor(); assert.deepEqual(await mine(p), { country: 'GB', region: 'ENG', show: true });
    await tick(/^Good Friday/).check(); await tick(/^Easter Monday/).check(); await win.getByText('No lessons to come on these days.', { exact: false }).waitFor(); await win.getByRole('button', { name: 'Add 2 days without lessons' }).waitFor(); await shot(p, 'list-england'); await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });
    await p.reload(); await p.getByRole('radio', { name: 'Month', exact: true }).click(); await p.locator('.ttb-main .ttb-off-name').filter({ hasText: 'Good Friday' }).waitFor(); assert.equal(await p.locator('.ttb-main .ttb-off-name').filter({ hasText: 'Ramadan' }).count(), 0);
    // The names can be turned off: beside what else the calendar shows, and in Settings.
    await p.locator('.ttb-cal').filter({ hasText: 'Public holidays' }).click(); await p.locator('.ttb-main .ttb-off-name').first().waitFor({ state: 'detached' });
    await p.goto(`${BASE}/settings#set-calendar`); const sw = p.getByRole('switch', { name: 'Show public holidays in Calendar' }); await sw.waitFor(); assert.equal(await sw.getAttribute('aria-checked'), 'false'); await sw.click(); assert.equal((await mine(p)).show, true);
    // Files that don't arrive: the calendar is as it was, and the list says so and tries again.
    await p.route('**/holidays/*.json', (r) => r.abort()); await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('.ttb-ev').first().waitFor(); assert.equal(await p.locator('.ttb-main .ttb-off-name').count(), 0);
    await p.getByRole('button', { name: 'Days without lessons' }).click(); await p.getByRole('button', { name: 'Add public holidays' }).click(); await win.getByText('We couldn’t load the public holidays.', { exact: false }).waitFor(); await p.unroute('**/holidays/*.json'); await win.getByRole('button', { name: 'Try again' }).click(); await tick(/^Good Friday/).waitFor();
    await p.keyboard.press('Escape');
  },
  'Calendar on a phone: public holidays by their names, and added from a sheet in the dark': async (s, BASE, axe) => {
    await world(s, TELLS); const p = await inIstanbul(s, BASE, { viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.PUBLIC_SHOTS ? 3 : 1, isMobile: true, hasTouch: true });
    const win = p.getByRole('dialog', { name: 'Add public holidays' }), toast = p.locator('.ttb-toast');
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('.ttb-top .ttb-off-name').filter({ hasText: 'End of Ramadan' }).waitFor();
    const view = async (name) => { await p.locator('.ttb-top-view').tap(); await p.locator('.ttb-vs').getByRole('radio', { name, exact: true }).tap(); await p.locator('.ttb-vs').waitFor({ state: 'detached' }); };
    await view('Week'); await p.locator('.ttb-head-day .ttb-off-name').filter({ hasText: 'End of Ramadan' }).and(p.locator('.is-first')).waitFor(); await shot(p, 'phone-week');
    await view('Month'); const name = p.locator('.ttb-pm-list .ttb-off-name'); await name.filter({ hasText: 'End of Ramadan' }).waitFor(); await p.getByRole('button', { name: /^Wednesday 10 March, End of Ramadan/ }).first().waitFor(); await axe(p, 'The phone’s calendar with a public holiday'); await shot(p, 'phone-calendar');
    await name.tap(); await win.getByRole('checkbox', { name: /^End of Ramadan/ }).first().waitFor();
    const fits = async () => { const b = await win.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 845, `the sheet is outside the screen: ${JSON.stringify(b)}`); assert.ok(await win.evaluate((w) => [...w.querySelectorAll('*')].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX !== 'auto')), 'the sheet goes sideways'); };
    await fits(); await win.getByText('National Sovereignty and Children’s Day').tap(); await win.getByText('End of Ramadan (Eid al-Fitr)').first().tap(); await win.getByText('This cancels 1 lesson.', { exact: false }).waitFor(); await axe(p, 'The sheet of public holidays'); await shot(p, 'phone-sheet');
    assert.ok(await win.locator('.pubh-row').evaluateAll((l) => l.every((r) => r.getBoundingClientRect().height >= 44)), 'a row is too low for a finger');
    await p.emulateMedia({ colorScheme: 'dark' }); await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await axe(p, 'The sheet of public holidays in the dark'); await shot(p, 'phone-sheet-dark');
    await win.getByRole('button', { name: 'Add 4 days without lessons' }).tap(); await toast.getByText('2 public holidays: 1 lesson cancelled').waitFor(); assert.equal((await all(p, '^users/teacher1/holidays/')).length, 2);
    await toast.getByRole('button', { name: 'Undo' }).tap(); await p.waitForFunction(() => !Object.keys(JSON.parse(localStorage.mockfs)).some((k) => k.startsWith('users/teacher1/holidays/')));
  },
};
