// Sheets on a phone: every choice and every window comes from the bottom, looks the same and leaves the keyboard down. Journeys of test/smoke.mjs.
import { calendarView } from './calendar-view.mjs';
import assert from 'node:assert/strict';
import { drag, phone, pic, until, wide } from './phone-files.mjs';

/** An hour of the day with nothing in it: what is in the middle depends on the time of day. */
const freeHour = (p) => p.locator('.ttb-scroll').evaluate((el) => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2; for (let d = 0; d < b.height / 2 - 30; d += 6) for (const y of [b.y + b.height / 2 + d, b.y + b.height / 2 - d]) { const on = [-12, 0, 12].map((n) => document.elementFromPoint(x, y + n)); if (on.every((e) => e && el.contains(e) && !e.closest('.ttb-ev'))) return [x, y]; } return null; });

/** Two sessions in the calendar, today at 18:00 and a meeting at 15:00. */
export const sessions = (s) => s.p.evaluate(async (d) => {
  const { doc, setDoc } = await import('/test/mock/firestore.ts'), at = (h) => new Date().setHours(h, 0, 0, 0);
  const base = { owner: 'teacher1', ownerName: 'Arda', tz: Intl.DateTimeFormat().resolvedOptions().timeZone, weeks: 1 };
  await setDoc(doc({}, 'sessions/s1'), { ...base, kind: 'class', title: 'Demo class', classId: d.classId, itemId: d.itemId, start: at(18), mins: 90, online: true });
  await setDoc(doc({}, 'sessions/s3'), { ...base, kind: 'meeting', title: 'Team planning', start: at(15), mins: 30, online: true, attendees: [], names: {}, classId: null });
}, s.demo);
const stands = (box) => box.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), foot: Math.round(innerHeight - r.bottom), wide: Math.round(r.width) }; });
const typing = (p) => p.evaluate(() => !!document.activeElement?.matches('input:not([type=checkbox],[type=radio]), textarea, [contenteditable=true]'));

async function choices(s, BASE, axe) {
  const cls = `${BASE}/class/${s.demo.classId}`;
  for (const [w, h, scheme] of [[390, 844], [320, 640, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, p = await phone(s, w, h, scheme), pick = p.locator('.pick'), win = p.locator('.wn'), about = win.getByRole('button', { name: /^About/ });
    await p.goto(cls); await p.getByRole('button', { name: 'Class actions' }).tap(); await p.getByRole('menuitem', { name: 'Class settings' }).tap(); await win.waitFor();
    assert.equal(await typing(p), false, `the keyboard comes up before the window is read ${at}`); await axe(p, `Class settings, its parts ${at}`);
    await about.tap(); await win.getByLabel('Class name', { exact: true }).waitFor(); await p.goBack(); await about.waitFor(); await about.tap();
    const type = win.getByRole('button', { name: 'Course type', exact: true }); await type.scrollIntoViewIfNeeded(); await type.tap(); await pick.waitFor(); await p.waitForTimeout(300);
    assert.equal(await p.locator('.sel-list').count(), 0, `a list floats over the fields ${at}`);
    assert.equal(await pick.getByRole('heading').innerText(), 'Course type'); assert.equal((await stands(pick)).foot, 0, `the choices aren’t on the foot of the screen ${at}`);
    const small = await pick.getByRole('option').evaluateAll((l) => l.filter((x) => x.offsetHeight < 48).length); assert.equal(small, 0, `a choice is too low for a finger ${at}`);
    await axe(p, `Choices in a sheet ${at}`); await pic(p, `pick-${w}`);
    await p.goBack(); await pick.waitFor({ state: 'detached' }); assert.equal(await win.count(), 1, `Back closed the window too ${at}`);
    await type.tap(); await pick.getByRole('option', { name: 'Business English' }).tap(); await pick.waitFor({ state: 'detached' }); assert.match(await type.innerText(), /Business English/);
    // Pulled down, only the choices go.
    await type.tap(); await pick.waitFor(); await p.waitForTimeout(300); assert.equal(await pick.locator('[aria-selected=true]').innerText(), 'Business English');
    const top = (await stands(pick)).top; await drag(p, w / 2, top + 14, Math.min(h - 6, top + 260)); await pick.waitFor({ state: 'detached' }); assert.equal(await win.count(), 1);
    await wide(p, at); await p.context().close();
  }
}

async function windows(s, BASE) {
  await sessions(s);
  const cls = `${BASE}/class/${s.demo.classId}`;
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const at = `at ${w} px`, p = await phone(s, w, h), win = p.locator('.wn'), row = p.locator('[data-menu-row]').filter({ hasText: 'Present perfect: experiences' }).last();
    const open = async (what) => { await row.getByRole('button', { name: /^More for/ }).tap(); await p.getByRole('menuitem', { name: what }).tap(); await win.waitFor(); await p.waitForTimeout(900); };
    await p.goto(cls); await row.waitFor();
    await open('Share…'); const r = await stands(win); assert.equal(r.foot, 0, `the window isn’t on the foot of the screen ${at}`); if (w < 500) assert.ok(r.top > 200, `the window is as tall as the screen for three rows: ${r.top}`);
    assert.ok(await win.locator('.pho-grab').isVisible(), `nothing says the window can be pulled down ${at}`); assert.equal(await typing(p), false, `the keyboard is up ${at}`); await pic(p, `share-${w}`);
    await drag(p, w / 2, r.top + 14, Math.min(h - 6, r.top + 300)); await win.waitFor({ state: 'detached' });
    // A question with one field to fill in is the exception: the cursor is there.
    await p.goto(`${BASE}/timetable`); await calendarView(p, 'Schedule'); await p.locator('.ttb-view button').filter({ hasText: '18:00' }).first().tap(); const card = p.locator('.ttb-pop-sheet'); await card.waitFor(); await p.waitForTimeout(300);
    assert.equal((await stands(card)).foot, 0); assert.equal(await card.getByRole('heading').count(), 1, `the card says its name twice ${at}`); assert.equal(await card.getByRole('button', { name: 'Close', exact: true }).count(), 1); await card.getByRole('button', { name: 'Close', exact: true }).tap(); await card.waitFor({ state: 'detached' });
    // The end of the tap that opens a sheet doesn't close it: an hour of the day.
    await calendarView(p, 'Day'); await p.waitForTimeout(500);
    const free = await freeHour(p);
    assert.ok(free, `no hour is free ${at}`); await p.touchscreen.tap(...free);
    await p.waitForTimeout(700); assert.equal(await p.getByRole('dialog', { name: 'Add to the calendar' }).count(), 1, `a tap on an hour opens nothing ${at}`); assert.equal(await typing(p), false);
    await p.touchscreen.tap(w / 2, 8); await until(p, `a tap on the page behind doesn’t close it ${at}`, async () => !(await p.getByRole('dialog', { name: 'Add to the calendar' }).count()));
    await p.context().close();
  }
}

async function notices(s, BASE) {
  const p = await phone(s, 390, 844), undo = p.locator('.undo-toast'), say = (t) => p.evaluate(async (t) => (await import('/src/components/UndoToast.tsx')).showUndo(t, () => {}), t);
  const clear = async (box, what) => { await p.waitForTimeout(400); const u = await undo.boundingBox(), r = await box.boundingBox(); assert.ok(u.y >= 0 && u.y + u.height <= r.y, `the notice stands over ${what}: ${JSON.stringify([u, r])}`); };
  await p.goto(`${BASE}/class/${s.demo.classId}`); const more = p.getByRole('button', { name: 'Class actions' }); await more.waitFor();
  await say('“Food” is gone.'); await undo.waitFor(); await more.tap(); await p.locator('.ctx-sheet').waitFor(); await until(p, 'the notice stays when a menu opens', async () => !(await p.locator('.undo-toast:not([data-leaving])').count()), 1500);
  await p.getByRole('menuitem', { name: 'Class settings' }).tap(); const win = p.locator('.wn'); await win.waitFor(); await p.waitForTimeout(700);
  await say('A long notice about the lesson “Present perfect: experiences”, which went to another class.'); await undo.waitFor(); await clear(win, 'the window'); await pic(p, 'notice');
  await win.getByRole('button', { name: /^About/ }).tap(); const type = win.getByRole('button', { name: 'Course type', exact: true }); await type.scrollIntoViewIfNeeded(); await type.tap(); await p.locator('.pick').waitFor(); await until(p, 'the notice stays when the choices open', async () => !(await p.locator('.undo-toast:not([data-leaving])').count()), 1500);
  await p.context().close();
}

// Someone ticked in a list: the keyboard comes back only if the name was being typed.
async function people(s, BASE) {
  const p = await phone(s, 390, 844), win = p.locator('.wn');
  await p.goto(`${BASE}/people`); await p.getByRole('button', { name: /^New/ }).first().tap(); await p.getByRole('menuitem', { name: /group/i }).first().tap(); await win.waitFor(); await p.waitForTimeout(500);
  assert.equal(await typing(p), false); const rows = win.getByRole('option'); await rows.first().waitFor(); await rows.first().tap(); await p.waitForTimeout(300); assert.equal(await typing(p), false, 'a tick brings the keyboard up');
  await win.getByRole('combobox').tap(); await rows.nth(1).tap(); await p.waitForTimeout(300); assert.equal(await typing(p), true, 'the cursor leaves the name being typed');
  // Someone who can open the file already is named, not “not found”.
  await p.goto(`${BASE}/class/${s.demo.classId}`); const row = p.locator('[data-menu-row]').filter({ hasText: 'Present perfect: experiences' }).last(); await row.waitFor(); await row.locator('[data-more]').tap(); await p.getByRole('menuitem', { name: /^Share/ }).first().tap(); await win.waitFor();
  await win.getByRole('combobox').fill('arda'); await win.getByText('Arda already has access.').waitFor();
  await p.context().close();
}

// Small things a phone app does: one step back, a name to a sheet, the phone's own way to select words, and one question.
async function manners(s, BASE, axe) {
  await sessions(s); const p = await phone(s, 390, 844), sheet = p.locator('.ctx-sheet'), title = () => sheet.getByRole('heading').innerText();
  const row = p.locator('[data-menu-row]').filter({ hasText: 'Present perfect: experiences' }).last();
  await p.goto(`${BASE}/class/${s.demo.classId}`); await row.waitFor(); await row.getByRole('button', { name: /^More for/ }).tap(); await p.getByRole('menuitem', { name: 'Copy as another type…' }).tap(); await p.getByRole('menuitem', { name: 'Self-practice' }).waitFor();
  await axe(p, 'A second list'); await p.goBack(); await p.getByRole('menuitem', { name: 'Copy as another type…' }).waitFor(); await p.getByRole('menuitem', { name: 'Copy as another type…' }).tap(); await sheet.getByRole('button', { name: 'Back', exact: true }).tap(); await p.getByRole('menuitem', { name: 'Copy as another type…' }).waitFor(); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: /^More for the topic/ }).first().tap(); await sheet.waitFor(); assert.doesNotMatch(await title(), /^the topic/); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  // Words held: the phone selects them. No menu of ours, and nothing stopped.
  const heard = await p.evaluate(() => { const e = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 60, clientY: 300 }); document.querySelector('.cw-head h2').dispatchEvent(e); return e.defaultPrevented; }); assert.equal(heard, false, 'a held word isn’t the phone’s'); await p.waitForTimeout(200); assert.equal(await sheet.count(), 0);
  // Class settings: a part at a time, and unsaved changes ask in a sheet.
  await p.getByRole('button', { name: 'Class actions' }).tap(); await p.getByRole('menuitem', { name: 'Class settings' }).tap(); const win = p.getByRole('dialog', { name: 'Class settings' }); await win.waitFor(); assert.equal(await win.locator('.cs-list button').count(), 10);
  await win.getByRole('button', { name: /^About/ }).tap(); await win.getByLabel('Class name', { exact: true }).fill('Evening class'); await axe(p, 'Class settings, About'); await win.getByRole('button', { name: 'Close', exact: true }).tap();
  await p.getByRole('button', { name: 'Keep editing' }).tap(); assert.equal(await win.getByLabel('Class name', { exact: true }).inputValue(), 'Evening class'); await win.getByRole('button', { name: 'Save changes' }).tap(); await win.waitFor({ state: 'detached' }); await p.locator('.suite-mark b, .suite-title').filter({ hasText: 'Evening class' }).first().waitFor();
  // Search: the cross clears the words, Cancel closes.
  await p.getByRole('button', { name: /^Search/ }).first().tap(); const find = p.getByRole('combobox', { name: 'Search ELT Suite' }); await find.fill('perfect'); await p.locator('.sp-row').first().waitFor(); assert.equal(await p.locator('.sp-row[aria-selected=true]').count(), 0, 'a result looks pressed');
  await p.getByRole('button', { name: 'Clear the search' }).tap(); assert.equal(await find.inputValue(), ''); await p.getByRole('button', { name: 'Cancel', exact: true }).tap(); await find.waitFor({ state: 'detached' });
  // Calendar: a held session is called by its name and hour; a tap on an hour, then another time.
  await p.goto(`${BASE}/timetable`); const held = p.locator('.ttb-srow').filter({ hasText: 'Demo class' }).first(); await held.waitFor(); await held.dispatchEvent('contextmenu', { bubbles: true, cancelable: true }); await sheet.waitFor(); assert.match(await title(), /^Demo class, 18:00$/); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  await calendarView(p, 'Day'); await p.waitForTimeout(500); const free = await freeHour(p); assert.ok(free, 'no hour is free'); await p.touchscreen.tap(...free); const quick = p.getByRole('dialog', { name: 'Add to the calendar' }); await quick.waitFor();
  await quick.getByLabel('Starts').fill('07:35'); await quick.getByRole('button', { name: 'How long' }).tap(); await p.locator('.pick').getByRole('option', { name: '1 h 30' }).or(p.locator('.pick').getByRole('option', { name: /90|1½|1 h 30/ })).first().tap(); await quick.getByRole('button', { name: 'Save' }).tap(); await quick.waitFor({ state: 'detached' });
  const made = await p.evaluate(async () => { const { collection, getDocs } = await import('/test/mock/firestore.ts'); return (await getDocs(collection({}, 'sessions'))).docs.map((d) => d.data()).map((x) => [new Date(x.start).getHours(), new Date(x.start).getMinutes(), x.mins].join(':')); }); assert.ok(made.includes('7:35:90'), made.join());
  // Home: what comes later stays inside its card. Both times are at the end of the day, so this is the same at any hour.
  await p.evaluate(async () => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), at = (m) => new Date().setHours(23, m, 0, 0); await updateDoc(doc({}, 'sessions/s1'), { start: at(58) }); await updateDoc(doc({}, 'sessions/s3'), { start: at(59) }); });
  await p.goto(`${BASE}/`); const later = p.locator('.hm-later a').first(); await later.waitFor(); const card = await p.locator('.hm-said').boundingBox(), l = await later.boundingBox(); assert.ok(l.x + l.width <= card.x + card.width - 16, `${l.x + l.width} of ${card.x + card.width}`);
  await p.context().close();
}

export const phoneSheetsJourneys = {
  'Sheets on a phone: Back goes to the first list, a sheet has its name, held words are the phone’s, and class settings are a list': manners,
  'Sheets on a phone: Undo leaves when something opens, and never stands over what is open': notices,
  'Sheets on a phone: a person ticked in a list doesn’t bring the keyboard up': people,
  'Sheets on a phone: a drop-down’s choices come from the bottom, over the window they are in, and Back closes only them': choices,
  'Sheets on a phone: a window is as tall as what is in it, has a bar to pull, and leaves the keyboard down': windows,
};
