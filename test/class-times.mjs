// The days and times of a class, set as it is made and changed in its settings. Journeys of test/smoke.mjs; the series
// themselves are in test/class-times.test.mjs, and who may make them in test/class-times-rules.mjs.
import assert from 'node:assert/strict';
import { fillNewClass } from './make-class.mjs';
import { teacher } from './phone-feel.mjs';

const pic = async (p, name) => process.env.TIMES_SHOTS && p.screenshot({ path: `${process.env.TIMES_SHOTS}/${name}.png` });
const until = async (p, what, f, ms = 12000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(60)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const store = (p, start) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([x, v]) => ({ id: x.split('/')[1], path: x, ...v })), start);
const named = async (p, name) => (await store(p, 'classes/')).filter((c) => c.path.split('/').length === 2 && c.name === name);
const timesOf = async (p, id) => (await store(p, 'sessions/')).filter((s) => s.classId === id).sort((a, b) => a.start - b.start);
const clock = (t) => new Date(t).toTimeString().slice(0, 5), weekday = (t) => new Date(t).getDay();
const openNew = async (p, BASE) => { await p.goto(`${BASE}/classes`); await p.getByRole('button', { name: 'Make a class', exact: true }).last().click(); const w = p.getByRole('dialog', { name: 'Make a class', exact: true }); await w.waitFor(); await p.waitForTimeout(400); return w; };
const days = (w, ...names) => names.reduce((done, n) => done.then(() => w.getByRole('group', { name: 'Days' }).getByRole('button', { name: n }).click()), Promise.resolve());
const make = (w) => w.getByRole('button', { name: 'Make the class', exact: true });
const pressed = (w) => w.getByRole('group', { name: 'Days' }).locator('[aria-pressed=true]').count();

async function setting(s, BASE, axe) {
  const phone = await teacher(s);
  for (const p of [s.p, phone]) {
    const at = p === phone ? 'on a phone' : 'on a computer'; if (p !== phone) await p.setViewportSize({ width: 1280, height: 860 });
    // Left empty, it makes the class and nothing else.
    let w = await openNew(p, BASE); await fillNewClass(w, `No times ${at}`); assert.equal(await w.getByLabel('Starts', { exact: true }).count(), 0, 'only the days until one is chosen'); await make(w).click(); await p.waitForURL('**/class/**');
    assert.equal((await timesOf(p, (await named(p, `No times ${at}`))[0].id)).length, 0);
    // Two days, one time: one press, one series.
    w = await openNew(p, BASE); await fillNewClass(w, `A2 Morning ${at}`); const size = await w.evaluate((e) => e.offsetHeight); await days(w, 'Tuesday', 'Thursday');
    await w.getByText('Still needed: a start time').waitFor(); assert.ok(await make(w).isDisabled());
    await w.getByLabel('Starts', { exact: true }).fill('09:30'); await w.getByRole('combobox', { name: 'How long' }).or(w.getByRole('button', { name: /How long/ })).first().click(); await p.getByRole('option', { name: '1 h 30 min', exact: true }).click();
    await w.getByRole('radio', { name: 'In person' }).click(); await w.getByLabel('Place').fill('Room 4'); const now = await w.evaluate((e) => e.offsetHeight); assert.ok(p === phone ? now >= size : now === size, `the window changed size ${at}: ${size} to ${now}`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await axe(p, `Make a class with its times ${at}`); await pic(p, `make-${p === phone ? 'phone' : 'computer'}`);
    await make(w).dblclick({ noWaitAfter: true }).catch(() => {}); await p.waitForURL('**/class/**'); await p.waitForTimeout(400);
    const made = await named(p, `A2 Morning ${at}`); assert.equal(made.length, 1, 'pressed twice, made once'); const list = await timesOf(p, made[0].id); assert.equal(list.length, 1); const [t] = list;
    assert.deepEqual([t.repeat.days, t.repeat.end, t.mins, t.online, t.place, t.title, clock(t.start), t.owner], [[2, 4], 'never', 90, false, 'Room 4', `A2 Morning ${at}`, '09:30', 'teacher1']); assert.ok(t.start > Date.now() && [2, 4].includes(weekday(t.start)));
    // The next class starts with the same length and place to meet, and nothing else of it. A clash is said, and holds nothing back.
    w = await openNew(p, BASE); await fillNewClass(w, `B1 ${at}`); assert.equal(await pressed(w), 0); await days(w, 'Tuesday', 'Friday', 'Sunday'); assert.equal(await w.getByLabel('Starts', { exact: true }).inputValue(), ''); assert.equal(await w.getByRole('radio', { name: 'In person' }).getAttribute('aria-checked'), 'true'); assert.equal(await w.getByLabel('Place').inputValue(), '');
    await w.getByLabel('Starts', { exact: true }).fill('10:00'); await w.getByText(new RegExp(`^You have A2 Morning ${at} at that time`)).waitFor();
    // Another time on one day: a series of its own.
    await w.getByRole('button', { name: 'Different times' }).click(); await w.getByLabel('Friday starts').fill('18:00'); await pic(p, `different-${p === phone ? 'phone' : 'computer'}`); await axe(p, `Different times ${at}`); await make(w).click(); await p.waitForURL('**/class/**');
    const two = await timesOf(p, (await named(p, `B1 ${at}`))[0].id); assert.deepEqual(two.map((x) => [x.repeat.days.join(), clock(x.start), x.mins]).sort(), [['0,2', '10:00', 90], ['5', '18:00', 90]]);
    // They are in the calendar.
    await p.goto(`${BASE}/timetable`); await p.getByText(`B1 ${at}`).first().waitFor();
  }
  // The smallest phone: three days, each with its time, and nothing over the edge.
  await phone.setViewportSize({ width: 360, height: 640 }); const small = await openNew(phone, BASE); await days(small, 'Monday', 'Saturday', 'Sunday'); await small.getByRole('button', { name: 'Different times' }).tap(); assert.deepEqual(await small.locator('.clt').evaluate((e) => [e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('button:not(.link), input, .sel')].filter((x) => x.offsetParent && x.getBoundingClientRect().right > innerWidth - 8).length]), [true, 0]); await pic(phone, 'small'); await phone.setViewportSize({ width: 390, height: 844 });
  // A phone's keyboard: what is written and the button are both in sight.
  const w = await openNew(phone, BASE); await fillNewClass(w, 'Keyboard'); await days(w, 'Monday'); await w.getByLabel('Starts', { exact: true }).fill('09:00'); await w.getByRole('radio', { name: 'In person' }).tap(); await phone.setViewportSize({ width: 390, height: 500 }); await w.getByLabel('Place').tap(); await phone.waitForTimeout(500);
  const [field, button] = [await w.getByLabel('Place').boundingBox(), await make(w).boundingBox()]; assert.ok(field.y > 0 && field.y + field.height <= button.y && button.y + button.height <= 500, `the keyboard covers something: ${JSON.stringify([field, button])}`);
  await phone.context().close();
}

async function once(s, BASE) {
  const { p } = s, fault = (f) => p.evaluate((x) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ count: 1, code: 'unavailable', ...x }])), f);
  const fill = async (name) => { const w = await openNew(p, BASE); await fillNewClass(w, name); await days(w, 'Monday', 'Wednesday'); await w.getByLabel('Starts', { exact: true }).fill('17:00'); return w; };
  // Neither is made when it fails, what was filled in stays, and the same press makes both.
  let w = await fill('Both'); await fault({ op: 'transaction', path: '' }); await make(w).click(); await w.getByRole('alert').getByText('We couldn’t make the class. Try again.').waitFor(); assert.deepEqual([(await named(p, 'Both')).length, await pressed(w)], [0, 2]);
  await make(w).click(); await p.waitForURL('**/class/**'); assert.equal((await named(p, 'Both')).length, 1); assert.equal((await timesOf(p, (await named(p, 'Both'))[0].id)).length, 1);
  // It was made, and the connection went before the answer came: pressed again, there is still one.
  w = await fill('Lost answer'); await fault({ op: 'answer', path: '' }); await make(w).click(); await w.getByRole('alert').waitFor(); assert.equal((await named(p, 'Lost answer')).length, 1);
  // Still away: it can't be asked, so nothing is tried over it.
  await p.waitForTimeout(300); await fault({ op: 'get', path: `classes/${(await named(p, 'Lost answer'))[0].id}`, count: 99 }); await make(w).click(); await until(p, 'the second press never ended', async () => await make(w).isEnabled() && (await p.evaluate(() => JSON.parse(sessionStorage['mockfs-faults'])[0].count)) < 99); await p.waitForTimeout(300); await p.evaluate(() => sessionStorage.removeItem('mockfs-faults')); assert.equal((await named(p, 'Lost answer')).length, 1); assert.ok(await w.isVisible());
  await make(w).click(); await p.waitForURL('**/class/**'); const [c, ...more] = await named(p, 'Lost answer'); assert.equal(more.length, 0); assert.equal((await timesOf(p, c.id)).length, 1); assert.equal((await store(p, 'classCodes/')).filter((x) => x.classId === c.id).length, 1);
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/Error: unavailable/.test(e))); // those that were asked for
  // A last day before the first lesson is said, and nothing is made.
  w = await fill('Too short'); const last = w.getByRole('combobox', { name: 'Last day' }).or(w.getByLabel('Last day', { exact: true })).first(), soon = new Date(); while ([1, 3].includes(soon.getDay())) soon.setDate(soon.getDate() + 1);
  const mondayOrWednesdayToday = [1, 3].includes(new Date().getDay()); if (!mondayOrWednesdayToday) { await last.fill(soon.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })); /* in words: 2/1 is February in some browsers */ await p.keyboard.press('Enter'); await w.getByLabel('Starts', { exact: true }).click(); await make(w).click(); await w.getByText('The last day comes before the first lesson. Choose a later last day.').waitFor(); assert.equal((await named(p, 'Too short')).length, 0); }
  // With Calendar off there is nothing to set, here or in the class's settings.
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'admin', 'features'), { apps: { timetable: false } }); });
  w = await openNew(p, BASE); await fillNewClass(w, 'No calendar'); assert.equal(await w.getByText('Days and times').count(), 0); await make(w).click(); await p.waitForURL('**/class/**');
  const set = await settings(p, BASE, (await named(p, 'No calendar'))[0].id); assert.equal(await set.getByRole('tab', { name: 'Class times' }).count(), 0);
}

const settings = async (p, BASE, id) => { await p.goto(`${BASE}/class/${id}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Class settings', exact: true }).click(); const w = p.getByRole('dialog', { name: 'Class settings' }); await w.waitFor(); await p.waitForTimeout(400); return w; };
async function changing(s, BASE, axe) {
  const { p } = s, id = s.demo.classId; await p.setViewportSize({ width: 1280, height: 860 });
  // A class that has met on Mondays and Wednesdays for five weeks.
  const from = await p.evaluate(async (classId) => { const { doc, setDoc, getDocs, collection, deleteDoc } = await import('/test/mock/firestore.ts'); for (const d of (await getDocs(collection({}, 'sessions'))).docs) await deleteDoc(doc({}, 'sessions', d.id)); const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 35); d.setHours(9, 0, 0, 0); await setDoc(doc({}, 'sessions', 'old'), { owner: 'teacher1', ownerName: 'Arda', kind: 'class', title: 'Demo class', classId, mins: 60, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, online: false, place: 'Room 1', live: null, weeks: 1, start: +d, repeat: { freq: 'week', every: 1, days: [1, 3], end: 'never' } }); return +d; }, id);
  let w = await settings(p, BASE, id); await w.getByRole('tab', { name: 'Class times' }).click(); await w.getByText('Every week on Monday and Wednesday, 09:00–10:00').waitFor(); await axe(p, 'Class times in the settings'); await pic(p, 'settings-computer');
  // Changed here as in the calendar, from the next lesson on. What was taught stays.
  await w.getByRole('button', { name: /^Change Every week/ }).click(); const form = p.getByRole('dialog', { name: 'Change class times' }); assert.ok(await form.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'nothing has changed yet'); await form.getByLabel('Starts', { exact: true }).fill('11:00'); await form.getByText(/^The lessons before .* stay as they are\.$/).waitFor(); await axe(p, 'Change class times'); await pic(p, 'change-computer'); await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' });
  assert.ok(await w.isVisible(), 'the settings stay open'); await w.getByText('Every week on Monday and Wednesday, 11:00–12:00').waitFor(); let list = await timesOf(p, id); assert.deepEqual(list.map((x) => [x.id === 'old', clock(x.start), x.repeat.end]), [[true, '09:00', 'count'], [false, '11:00', 'never']]); assert.equal(list[0].start, from); assert.ok(list[0].repeat.count >= 10 && list[1].start > Date.now());
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await until(p, 'Undo', async () => { const l = await timesOf(p, id); return l.length === 1 && l[0].repeat.end === 'never'; });
  // A lesson moved by hand goes with the old times, said before it is saved; afterwards the class can be told.
  await p.evaluate(async (classId) => { const { doc, setDoc, getDoc } = await import('/test/mock/firestore.ts'), { replaceOccurrence, occurrences } = await import('/src/lib/sessions.ts'); await setDoc(doc({}, 'classes', classId), { learnerCount: 3 }, { merge: true }); const s = { ...(await getDoc(doc({}, 'sessions', 'old'))).data(), id: 'old' }, o = occurrences([s], Date.now() + 7 * 864e5, Date.now() + 21 * 864e5)[0], { id: _i, ...rest } = s; await replaceOccurrence(s, o.week, { ...rest, repeat: null, start: o.start + 2 * 36e5 }); }, id);
  await w.getByText('Every week on Monday and Wednesday, 09:00–10:00').waitFor(); await w.getByRole('button', { name: /^Change Every week/ }).click(); await form.getByLabel('Starts', { exact: true }).fill('11:00'); await form.getByText(/The lesson you moved to .+ goes with the old times\.$/).waitFor(); await pic(p, 'change-moved');
  await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' }); assert.deepEqual((await timesOf(p, id)).map((x) => !!x.repeat), [true, true], 'nothing is left beside the new times');
  const note = p.locator('.undo-toast'); await note.getByText(/^Changed the class times from /).waitFor(); await pic(p, 'changed-note'); await note.getByRole('button', { name: 'Tell the class' }).click(); const tellWin = p.locator('.tell-class'); assert.match(await tellWin.getByLabel('Message', { exact: true }).inputValue(), /classes start at 11:00, not 09:00\./); await tellWin.getByText(/^Goes to/).waitFor(); await tellWin.getByRole('button', { name: 'Send', exact: true }).click(); await note.getByText(/^Sent to .+\. Changed the class times/).waitFor();
  await note.getByRole('button', { name: 'Undo', exact: true }).click(); await until(p, 'Undo of all of it', async () => (await timesOf(p, id)).length === 2 && (await timesOf(p, id)).some((x) => !x.repeat));
  await p.evaluate(async () => { const { doc, deleteDoc, getDocs, collection, updateDoc } = await import('/test/mock/firestore.ts'); for (const d of (await getDocs(collection({}, 'sessions'))).docs) if (d.id !== 'old') await deleteDoc(doc({}, 'sessions', d.id)); await updateDoc(doc({}, 'sessions', 'old'), { skip: [] }); });
  // More options: the calendar's whole form.
  await w.getByRole('button', { name: /^Change Every week/ }).click(); await form.getByRole('button', { name: 'More options' }).click(); await form.getByText('Time zone').first().waitFor(); await form.getByRole('button', { name: 'Cancel', exact: true }).click(); await form.waitFor({ state: 'detached' });
  // Taken out from the next lesson on, with Undo.
  await w.getByRole('button', { name: /^Remove Every week/ }).click(); await w.getByText('No class times yet.').waitFor(); [list] = [await timesOf(p, id)]; assert.deepEqual(list.map((x) => x.repeat.end), ['count']); await p.getByRole('button', { name: 'Undo', exact: true }).click(); await w.getByText('Every week on Monday and Wednesday, 09:00–10:00').waitFor();
  // More of them: the part the new class has.
  await w.getByRole('button', { name: 'Add class times' }).click(); const add = p.getByRole('dialog', { name: 'Add class times' }); assert.ok(await add.getByRole('button', { name: 'Add', exact: true }).isDisabled()); await days(add, 'Friday'); await add.getByLabel('Starts', { exact: true }).fill('14:00'); await axe(p, 'Add class times'); await pic(p, 'add-computer'); await add.getByRole('button', { name: 'Add', exact: true }).click(); await add.waitFor({ state: 'detached' });
  await w.getByText('Every week on Friday, 14:00–15:00').waitFor(); assert.equal((await timesOf(p, id)).length, 2); assert.equal(await w.getByText('You have unsaved changes.').count(), 0, 'they are saved already'); await w.getByRole('button', { name: 'Close', exact: true }).first().click(); await w.waitFor({ state: 'detached' });
  // On a phone the same is one of the parts, and Back goes up one.
  const f = await teacher(s); w = await settings(f, BASE, id); await w.getByRole('button', { name: /^Class times/ }).tap(); await w.getByText('Every week on Friday, 14:00–15:00').waitFor(); assert.equal(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.equal(await w.locator('.clt-list button, .clt-add').evaluateAll((l) => l.filter((e) => e.offsetHeight < 44).length), 0); await axe(f, 'Class times on a phone'); await pic(f, 'settings-phone');
  await w.getByRole('button', { name: /^Change Every week on Friday/ }).tap(); await f.getByRole('dialog', { name: 'Change class times' }).waitFor(); await f.waitForTimeout(400); await pic(f, 'change-phone'); { const d = f.getByRole('dialog', { name: 'Change class times' }), save = d.getByRole('button', { name: 'Save', exact: true }), at = d.getByLabel('Starts', { exact: true }), was = await at.inputValue(); assert.equal(await d.getByPlaceholder(/^Room 4/).inputValue(), ''); await at.fill('15:20'); assert.ok(await save.isEnabled(), 'a place is optional'); await at.fill(was); assert.ok(await save.isDisabled()); } await f.goBack(); await f.getByRole('dialog', { name: 'Change class times' }).waitFor({ state: 'detached' }); assert.ok(await w.getByText('Every week on Friday').isVisible()); await f.context().close();
}

export const classTimesJourneys = {
  'Class times: days and times as the class is made, one press for both, on a computer and a phone': setting,
  'Class times: both or neither, never twice, and no part without Calendar': once,
  'Class times: the class settings show them, and a change leaves what was taught': changing,
};
