// Calendar: cancelled lessons, days without lessons, making one up and the count. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const read = (p, key) => p.evaluate((key) => JSON.parse(localStorage.mockfs)[key], key);
const all = (p, re) => p.evaluate((re) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(re).test(k)).map(([path, v]) => ({ path, ...v })), re);
const parts = (p) => ({ box: p.locator('.ttb-ev'), card: p.locator('.ttb-card'), ask: p.locator('.ttb-scope'), form: p.locator('.ttb-dialog'), toast: p.locator('.ttb-toast'), days: p.locator('.ttb-offdays'), win: p.locator('.tell-class') });
const settle = (p) => p.waitForTimeout(600); // a click right after saving counts as the second of a double click

export const offDaysJourneys = {
  'Calendar: a cancelled lesson stays, marked “Cancelled”, is next nowhere, and comes back with its lesson': async (s, BASE) => {
    const { p } = s, d = await world(s), { box, card, ask, toast, win } = parts(p), item = `${d.C}/items/old`, before = [await read(p, 'sessions/w'), await read(p, item)];
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await box.first().click(); await card.getByRole('button', { name: 'Cancel this lesson' }).click();
    assert.deepEqual(await ask.getByRole('radio').evaluateAll((l) => l.map((x) => x.querySelector('b').textContent)), ['Only this one', 'This one and the ones after']);
    await ask.getByRole('button', { name: 'Cancel the lesson' }).click(); await toast.getByText('Cancelled Wed 10 Mar').waitFor();
    await toast.getByRole('button', { name: 'Tell the class' }).click(); assert.match(await win.getByLabel('Message', { exact: true }).inputValue(), /\nOur class on Wednesday 10 March is cancelled\./); await win.getByRole('button', { name: 'Cancel' }).click();
    assert.deepEqual([(await read(p, 'sessions/w')).skip, (await read(p, item)).schedule], [[0], null]);
    await settle(p);
    for (const view of ['Day', 'Week', 'Month', 'Schedule']) {
      await p.getByRole('radio', { name: view, exact: true }).click(); const ev = p.locator('[data-occ="w:0"]'); await ev.waitFor(); assert.ok(await ev.evaluate((e) => e.classList.contains('off')), view);
      assert.match(`${await ev.getAttribute('aria-label')} ${await ev.innerText()}`, /Cancelled/, view); assert.equal(await p.locator('[data-occ="w:0"]').count(), 1);
    }
    await p.getByRole('radio', { name: 'Day', exact: true }).click(); await box.first().click();
    await card.getByText('Cancelled', { exact: true }).waitFor(); assert.deepEqual(await card.locator('.ttb-card-go button').allInnerTexts(), ['Choose another day', 'Put it back']);
    // Next on Home and in Classes is the week after, without the lesson that lost its time.
    await p.goto(`${BASE}/`); await p.locator('.hm-desk').getByText('Next · Wed 17 March, 18:00').waitFor(); await p.goto(`${BASE}/classes`); await p.locator('.ch-next').getByText(/17 Mar/).first().waitFor();

    // A learner sees “Cancelled” in its place, and then the next one.
    const l = await s.ctx.newPage(); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await l.goto(`${BASE}/`); const off = l.locator('.next-card.is-off'); await off.waitFor(); assert.match(await off.innerText(), /Cancelled[\s\S]*B1 Evening[\s\S]*Today, 18:00/i); assert.match(await l.locator('.next-card:not(.is-off)').innerText(), /17 March/);
    if (process.env.TELL_SHOTS) await l.screenshot({ path: `${process.env.TELL_SHOTS}/19-learner-computer-light.png` });
    await l.close();

    // Put back: everything as it was. Cancelled again with the ones after, and one of those put back.
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.evaluate(() => sessionStorage.getItem('mockuid')); await box.first().click(); await card.getByRole('button', { name: 'Put it back' }).click(); await toast.getByText('Wed 10 Mar is on again').waitFor();
    const { off: _o, ...now } = await read(p, 'sessions/w'); assert.deepEqual([now, await read(p, item)], before);
    await p.goto(`${BASE}/timetable?day=2027-03-17`); await box.first().click(); await card.getByRole('button', { name: 'Cancel this lesson' }).click(); await ask.getByRole('radio', { name: /^This one and the ones after/ }).click(); await ask.getByRole('button', { name: 'Cancel the lesson' }).click(); await toast.getByText(/and the ones after\.$/).waitFor();
    await p.goto(`${BASE}/timetable?day=2027-04-21`); await box.first().click(); await card.getByText('Cancelled', { exact: true }).waitFor(); await card.getByRole('button', { name: 'Put it back' }).click(); await toast.getByText('Wed 21 Apr is on again').waitFor(); await settle(p);
    await box.first().click(); await card.getByRole('button', { name: 'Cancel this lesson' }).waitFor();
    // Removed for good from a cancelled one: gone from the calendar, still not taught.
    await p.goto(`${BASE}/timetable?day=2027-04-14`); await box.first().click(); await card.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click(); await toast.getByText('Removed Wed 14 Apr').waitFor(); await box.first().waitFor({ state: 'detached' }); assert.equal(await box.count(), 0); assert.ok((await read(p, 'sessions/w')).skip.includes(5));
    await toast.getByRole('button', { name: 'Undo' }).click(); await box.first().waitFor();
  },
  'Calendar: days without lessons cancel the classes in them, say how many, can be told to each class, and give everything back': async (s, BASE) => {
    const { p } = s, d = await world(s, "fs['sessions/w'].start = +new Date('2027-03-03T18:00'); fs[C].learnerCount = 6; fs['classes/a2'] = { ...fs[C], name: 'A2 Morning', code: 'ZZZZZZ' }; fs['sessions/a'] = { ...fs['sessions/w'], classId: 'a2', title: 'A2 Morning', start: +new Date('2027-03-02T09:00'), repeat: { freq: 'week', every: 1, days: [2], end: 'count', count: 10 } }; fs['sessions/m'] = { ...fs['sessions/w'], kind: 'meeting', classId: null, title: 'Planning', start: +new Date('2027-03-24T12:00'), repeat: null };");
    const { box, card, form, toast, days, win } = parts(p), kept = async () => (await all(p, '^sessions/')).map(({ off: _o, ...x }) => x), before = await kept(), item = `${d.C}/items/old`;
    const date = async (label, v) => { const i = days.getByLabel(label, { exact: true }).first(); await i.fill(v); await i.press('Tab'); };
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.getByRole('button', { name: 'Days without lessons' }).click(); await days.getByLabel('Name').fill('Spring holiday'); await date('First day', '22 March 2027'); await date('Last day', '31 March 2027');
    await days.getByText(/^This cancels 4 lessons: (2 in B1 Evening, 2 in A2 Morning|2 in A2 Morning, 2 in B1 Evening)\./).waitFor(); assert.equal((await all(p, '^users/teacher1/holidays/')).length, 0);
    await days.getByRole('button', { name: 'Save', exact: true }).click(); await toast.getByText('Spring holiday: 4 lessons cancelled').waitFor();
    const [h] = await all(p, '^users/teacher1/holidays/'); assert.deepEqual([h.name, h.from, h.to, h.classes], ['Spring holiday', '2027-03-22', '2027-03-31', 'all']);
    // Each class is told, one after the other.
    const told = []; await toast.getByRole('button', { name: 'Tell the class' }).click();
    for (let i = 0; i < 2; i++) { const t = win.getByLabel('Message', { exact: true }); await win.getByText(/^(Goes to|A2|B1)/).waitFor(); const words = await t.inputValue(); told.push(words.includes('Tue') ? 'a' : 'w'); assert.match(words, /are cancelled \(Spring holiday\)\./); await win.getByRole('button', { name: 'Send', exact: true }).click(); if (!i) await p.waitForFunction((w) => { const e = document.querySelector('.tell-class textarea'); return e && e.value !== w; }, words); }
    await win.waitFor({ state: 'detached' }); assert.deepEqual(told.sort(), ['a', 'w']);
    // The day has its name; the meeting is on; a new session there is said in one line.
    await p.locator('.ttb-head-day .ttb-off-name', { hasText: 'Spring holiday' }).waitFor(); assert.ok(!(await p.locator('[data-occ="m:0"]').evaluate((e) => e.classList.contains('off'))));
    for (const [view, at] of [['Week', '.ttb-head-day'], ['Month', '.ttb-mday'], ['Schedule', '.ttb-sday']]) {
      await p.getByRole('radio', { name: view, exact: true }).click(); await p.locator(`${at} .ttb-off-name`).first().waitFor();
      // Its name opens that holiday; Back leads to the others.
      await p.locator(`${at} .ttb-off-name`).first().click(); const one = p.getByRole('dialog', { name: 'Edit “Spring holiday”' }); await one.waitFor(); assert.equal(await one.getByLabel('Name').inputValue(), 'Spring holiday');
      await one.getByRole('button', { name: 'Back' }).click(); await p.getByRole('dialog', { name: 'Days without lessons' }).getByRole('button', { name: 'Close' }).last().click(); await p.locator('.ttb-offdays').waitFor({ state: 'detached' });
    }
    await p.getByRole('radio', { name: 'Day', exact: true }).click();

    // Made up: the form has the class and its length; both say so, and the count too.
    await p.locator('[data-occ="w:3"]').click(); await card.getByText('Cancelled: Spring holiday').waitFor(); await card.getByRole('button', { name: 'Choose another day' }).click();
    await form.getByText(/^This is instead of the lesson on Wednesday 24 March\. “Spring holiday” is from 22 to 31 March\. Your class is still added on those days\.$/).waitFor();
    await form.getByLabel('Day', { exact: true }).first().fill('8 April 2027'); await form.getByLabel('Day', { exact: true }).first().press('Tab'); assert.equal(await form.getByText(/Spring holiday/).count(), 0);
    await form.getByRole('button', { name: 'Add', exact: true }).click(); await form.waitFor({ state: 'detached' });
    const made = (await all(p, '^sessions/')).find((x) => x.makesUp); assert.deepEqual([made.classId, made.mins, new Date(made.start).toISOString().slice(0, 10), made.makesUp], [d.classId, 60, '2027-04-08', +new Date('2027-03-24T18:00')]);
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.locator('[data-occ="w:3"]').click(); await card.getByText('The other day is Thursday 8 April, 18:00').waitFor(); assert.equal(await card.getByRole('button', { name: 'Choose another day' }).count(), 0); await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Lessons given' }).click(); const row = p.locator('.ttb-count li', { hasText: 'B1 Evening' }); await row.getByText('1 given (1 h) · 2 cancelled · 2 to come').waitFor(); assert.match(await row.innerText(), /Cancelled: Wed 24 Mar \(now on Thu 8 Apr\), Wed 31 Mar/);
    await p.locator('.ttb-count').getByRole('button', { name: 'The month after' }).click(); await row.getByText(/^0 given · 0 cancelled · 5 to come$/).waitFor(); await p.locator('.ttb-count').getByRole('button', { name: 'Close' }).last().click();
    // The cursor is in Name though days are listed: a name with a space in it removes nothing. Words typed on after a window closed under them are no shortcuts.
    await p.getByRole('button', { name: 'Days without lessons' }).click(); await days.getByLabel('Name').and(p.locator(':focus')).waitFor(); await p.keyboard.type('Half term week', { delay: 30 });
    assert.equal(await days.getByLabel('Name').inputValue(), 'Half term week'); assert.equal((await all(p, '^users/teacher1/holidays/')).length, 1);
    await date('First day', '10 May 2027'); assert.match(await days.getByLabel('Last day', { exact: true }).first().inputValue(), /10 May/, 'the last day doesn’t follow'); await date('Last day', '12 May 2027'); await date('First day', '11 May 2027'); assert.match(await days.getByLabel('Last day', { exact: true }).first().inputValue(), /12 May/, 'a last day that was set moved');
    await days.locator('.wn-foot').getByRole('button', { name: 'Close' }).focus(); await p.keyboard.type(' mnwd', { delay: 40 }); await days.waitFor({ state: 'detached' }); await p.waitForTimeout(300);
    assert.equal(await p.getByRole('dialog').count(), 0, 'letters typed in the window opened another'); assert.ok(await p.getByRole('radio', { name: 'Day', exact: true }).isChecked(), 'letters typed in the window changed the view'); await p.waitForTimeout(900); await p.keyboard.press('m'); await p.locator('.ttb-mday').first().waitFor(); await p.getByRole('radio', { name: 'Day', exact: true }).click();
    // Changed in the same form: it says what comes back and what goes, in one line, and one Undo puts it all back.
    const all0 = [await all(p, '^sessions/'), await all(p, '^users/teacher1/holidays/')];
    await p.getByRole('button', { name: 'Days without lessons' }).click(); await days.getByRole('button', { name: 'Edit Spring holiday' }).click(); const change = p.getByRole('dialog', { name: 'Edit “Spring holiday”' }); await change.waitFor();
    assert.equal(await change.getByLabel('Name').inputValue(), 'Spring holiday'); assert.ok(await change.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'there is nothing to save yet');
    await change.getByRole('button', { name: 'Back' }).click(); await days.getByRole('button', { name: 'Edit Spring holiday' }).click();
    await change.getByLabel('Name').fill('Half-term'); await date('First day', '15 March 2027'); await date('Last day', '24 March 2027'); await change.getByText('Two lessons come back. Two more are cancelled.', { exact: true }).waitFor();
    await change.getByRole('button', { name: 'Save', exact: true }).click(); await toast.getByText('Changed Half-term: 2 lessons back, 2 lessons cancelled').waitFor();
    const named = async () => (await all(p, '^sessions/[wa]$')).map((x) => [x.path.slice(-1), x.off.flatMap((o) => o.weeks.map((n) => `${n} ${o.name}`)).sort()]).sort();
    assert.deepEqual(await named(), [['a', ['2 Half-term', '3 Half-term']], ['w', ['2 Half-term', '3 Half-term']]]); const [h2] = await all(p, '^users/teacher1/holidays/'); assert.deepEqual([h2.name, h2.from, h2.to, h2.at], ['Half-term', '2027-03-15', '2027-03-24', h.at]);
    await toast.getByRole('button', { name: 'Undo' }).click(); await p.waitForFunction((n) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith('users/teacher1/holidays/') && v.name === n), 'Spring holiday'); assert.deepEqual([await all(p, '^sessions/'), await all(p, '^users/teacher1/holidays/')], all0); await settle(p);
    // Out again: as it was.
    await p.getByRole('button', { name: 'Days without lessons' }).click(); await days.getByText(/22 to 31 March · All my classes · 4 lessons cancelled/).waitFor(); await days.getByRole('button', { name: 'Remove Spring holiday' }).click(); await toast.getByText('Removed Spring holiday. 4 lessons back in your calendar').waitFor();
    assert.deepEqual((await kept()).filter((x) => !x.makesUp), before); assert.equal((await all(p, '^users/teacher1/holidays/')).length, 0); assert.ok(await read(p, item));
  },
  'Calendar: a message with Undo stands beside an open card, its Close leaves the card open, and what was sent is in the same message': async (s, BASE) => {
    const { p } = s; await world(s, "Object.assign(fs['sessions/w'], { start: +new Date('2027-03-10T20:00') }); fs['sessions/early'] = { ...fs['sessions/w'], repeat: null, start: +new Date('2027-03-10T10:00') };"); const { card, toast, win } = parts(p), apart = async () => { const a = await card.boundingBox(), b = await toast.boundingBox(); return a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height; };
    for (const [width, height] of [[1280, 800], [1440, 900], [1000, 760]]) {
      await p.setViewportSize({ width, height }); await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('[data-occ="w:0"]').click(); await card.getByRole('button', { name: 'Choose a lesson' }).click(); await p.getByRole('menuitem', { name: 'Sleep' }).click(); await toast.getByText(/^Lesson for Wed 10 Mar/).waitFor(); await p.waitForTimeout(300);
      assert.ok(await apart(), `the message covers the card at ${width}`);
      if (process.env.SMOKE_SHOTS && width === 1280) await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/message-beside-card.png` });
      await toast.getByRole('button', { name: 'Close' }).click(); await toast.waitFor({ state: 'detached' }); assert.ok(await card.isVisible(), 'the card closed with the message');
      await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (/\/items\/sleep$/.test(k)) fs[k].schedule = null; fs['sessions/w'].itemId = null; localStorage.mockfs = JSON.stringify(fs); });
    }
    await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('[data-occ="early:0"]').click(); await card.getByRole('button', { name: 'Cancel this lesson' }).click(); await toast.getByText(/^Cancelled Wed 10 Mar/).waitFor();
    await toast.getByRole('button', { name: 'Tell the class' }).click(); await win.getByText(/^Goes to/).waitFor(); await win.getByRole('button', { name: 'Send', exact: true }).click();
    await toast.getByText(/^Sent to B1 Evening\. Cancelled Wed 10 Mar/).waitFor(); assert.equal(await p.locator('.wn-toast, .toasts > *').count(), 0, 'one message at a time');
  },
};
