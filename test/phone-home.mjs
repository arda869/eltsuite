// A teacher's phone: the class's notebook, learners, reports and settings do what they do on a computer, by hand. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { phone, pic, until, wide } from './phone-files.mjs';
import { learner } from './phone-learner.mjs';
import { sessions } from './phone-sheets.mjs';

/** Two lessons were taught live: Ana was in both, Ken in one. */
const live = (s) => s.p.evaluate(async (d) => {
  const { doc, getDocs, collection, setDoc } = await import('/test/mock/firestore.ts'), people = (await getDocs(collection({}, `classes/${d.classId}/learners`))).docs.map((x) => ({ id: x.id, ...x.data() }));
  await setDoc(doc({}, `classes/${d.classId}/items/taught1`), { type: 'lesson', title: 'Food words', order: 900, hidden: false, locked: false, mode: 'online', taskCount: 1, createdAt: Date.now() });
  for (const [name, mins] of [['Ana', 50], ['Ken', 20]]) { const l = people.find((x) => x.displayName.startsWith(name)); await setDoc(doc({}, `classes/${d.classId}/attendance/taught1_${l.authUid}`), { itemId: 'taught1', learnerId: l.id, uid: l.authUid, day: '2026-12-01', firstAt: Date.now() - 9e8, lastAt: Date.now() - 8.9e8, minutes: mins }); }
}, s.demo);
const roomy = async (p, css, where) => { const small = await p.locator(css).evaluateAll((l) => l.map((e) => [e.getAttribute('aria-label') || e.innerText, e.getBoundingClientRect(), parseFloat(getComputedStyle(e, '::before').height) || 0]).filter(([, r, room]) => r.width && r.bottom > 0 && r.top < innerHeight && (Math.max(r.height, room) < 43.5 || r.width < 43.5)).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`)); assert.deepEqual(small, [], `too small for a finger: ${where}`); };
const typing = (p) => p.evaluate(() => !!document.activeElement?.closest('.cnb-text'));

async function notebook(s, BASE, axe) {
  const p = await phone(s, 390, 844), cls = `${BASE}/class/${s.demo.classId}`, sheet = p.locator('.pho-sheet');
  await p.goto(`${cls}?tab=notebook`); await p.locator('.cnb-page').first().waitFor(); assert.ok(await p.locator('.pho-bar').isVisible(), 'the lists are part of the class');
  await roomy(p, '.cnb-page, .cnb-back, .cnb-more, .cnb-add', 'the pages'); await axe(p, 'The notebook’s pages'); await pic(p, 'nb-pages'); await wide(p, 'the notebook’s pages');
  await p.locator('.cnb-back').tap(); await p.locator('.cnb-section').first().waitFor(); await axe(p, 'The notebook’s sections'); await pic(p, 'nb-sections'); await p.getByRole('button', { name: 'Add a section' }).scrollIntoViewIfNeeded(); await p.locator('.cnb-section').first().tap();
  // A page has the screen. It is read until Write.
  await p.locator('.cnb-page').first().tap(); await p.locator('.cnb-sheet').waitFor(); await p.waitForTimeout(800); assert.equal(await p.locator('.pho-bar').isVisible(), false); assert.equal(await p.locator('.cnb-bar').count(), 0, 'the computer’s ribbon is there'); await axe(p, 'A page of the notebook'); await pic(p, 'nb-page');
  await p.getByRole('button', { name: 'Write', exact: true }).tap(); await until(p, 'the cursor is in a note', () => typing(p)); await p.keyboard.type('look forward to'); await pic(p, 'nb-write');
  await p.getByRole('button', { name: 'Add', exact: true }).tap(); await sheet.getByRole('button', { name: /^Sound or video/ }).tap(); await sheet.getByRole('button', { name: 'My Files' }).waitFor(); await axe(p, 'Sound or video for a page'); await sheet.getByRole('button', { name: 'Back', exact: true }).tap(); await sheet.getByRole('button', { name: /^File/ }).waitFor();
  // Pronunciation and Grammar open over Add, and Back is Add again.
  for (const n of ['Pronunciation', 'Grammar']) { await sheet.getByRole('button', { name: n, exact: true }).tap(); await p.locator('.tool-sheet').waitFor(); await p.waitForTimeout(400); await axe(p, `${n} for a page`); await p.goBack(); await p.locator('.tool-sheet').waitFor({ state: 'detached' }); await sheet.getByRole('button', { name: /^File/ }).waitFor(); }
  await p.goBack(); await sheet.waitFor({ state: 'detached' });
  await p.goBack(); await p.locator('.wbar').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'More for this page' }).tap(); for (const n of ['Rename', 'Learners can only read', 'Hide from learners', 'Version history…', 'Page settings', 'Pointer', 'Delete page']) await sheet.getByRole('button', { name: new RegExp(`^${n}`) }).waitFor(); await axe(p, 'More for a page');
  await sheet.getByRole('button', { name: /^Pointer/ }).tap(); await p.getByRole('button', { name: 'Stop pointing' }).tap();
  await p.goBack(); await p.locator('.cnb-page').first().waitFor(); await p.locator('.pho-bar').waitFor(); await p.context().close();
}

async function lessonNotebook(s, BASE, axe) {
  const x = await learner(s, BASE), { f } = x;
  await f.goto(`${BASE}/learn/phone-lesson`); const open = f.getByRole('button', { name: /^Notebook/ }).first(); await open.waitFor(); await open.tap(); await f.locator('.cnb-sheet').waitFor(); await f.waitForTimeout(700);
  assert.equal(await f.locator('.cnb-bar').count(), 0, 'the computer’s ribbon is in a learner’s lesson'); await axe(f, 'The notebook in a lesson'); await pic(f, 'nb-lesson');
  await f.getByRole('button', { name: 'Write', exact: true }).tap(); await until(f, 'the cursor is in a note', () => typing(f)); await f.keyboard.type('harbour'); await f.goBack(); await f.locator('.wbar').waitFor({ state: 'detached' });
  await f.getByRole('button', { name: 'More for this page' }).tap(); await f.getByRole('button', { name: 'All pages' }).tap(); await f.locator('.cnb-page').first().tap(); await f.getByRole('button', { name: 'Back to the list of pages' }).tap(); await f.locator('.cnb-page').first().waitFor();
  await f.goBack(); await f.locator('.cnb-lesson').waitFor({ state: 'detached' }); assert.match(f.url(), /phone-lesson/, 'Back leaves the lesson'); await x.ctx.close();
}

async function people(s, BASE, axe) {
  await live(s);
  const p = await phone(s, 390, 844), cls = `${BASE}/class/${s.demo.classId}`, sheet = p.locator('.pho-sheet'), menu = async (n, what) => { await p.locator('.lr-row').filter({ hasText: n }).getByRole('button', { name: /^More/ }).tap(); await p.getByRole('menuitem', { name: what }).tap(); };
  await p.goto(`${cls}?tab=learners`); await p.locator('.lr-row').first().waitFor(); await roomy(p, '.lr-row button', 'the learners'); await axe(p, 'Learners');
  await menu('Ana', 'Show PIN'); assert.match(await sheet.locator('.lr-pin-big').innerText(), /^\d{4}$/); await axe(p, 'A learner’s PIN'); await pic(p, 'pin'); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  await menu('Ana', 'Languages…'); await sheet.getByRole('option', { name: 'Danish' }).tap(); await sheet.getByRole('searchbox').fill('welsh'); await sheet.getByRole('button', { name: 'Add “welsh”' }).tap(); await axe(p, 'A learner’s languages'); await sheet.getByRole('button', { name: 'Close', exact: true }).tap();
  await until(p, 'the languages are in the row', async () => /Danish, Welsh/.test(await p.locator('.lr-row').filter({ hasText: 'Ana' }).innerText()));
  // Reports: lessons as well as learners, and who came.
  await p.goto(`${cls}?tab=reports`); await p.getByRole('radio', { name: 'Lessons', exact: true }).tap(); const lesson = p.locator('.pc-row').filter({ hasText: 'Present perfect: experiences' }); await lesson.waitFor(); await axe(p, 'Results by lesson'); await lesson.tap(); await p.locator('.pc-row').filter({ hasText: 'Ana' }).first().waitFor(); assert.equal(await p.locator('.rp-table').count(), 0, 'a wide table'); await axe(p, 'Results of a lesson'); await wide(p, 'the results of a lesson');
  await p.goto(`${cls}?tab=reports`); await p.getByRole('tab', { name: 'Attendance' }).or(p.getByRole('button', { name: 'Attendance', exact: true })).first().tap(); await p.locator('.pc-row').filter({ hasText: 'Food words' }).tap(); await sheet.waitFor(); await axe(p, 'Who came'); await pic(p, 'came');
  const row = (n) => sheet.locator('.pho-row').filter({ hasText: n }); assert.match(await row('Ken').innerText(), /20 min/); await row('Ken').tap(); await sheet.getByLabel('Minutes in the lesson').fill('45'); await sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await until(p, 'the minutes are saved', async () => /45 min/.test(await row('Ken').innerText()));
  await row('Ken').tap(); await sheet.getByRole('button', { name: 'Back to 20 min' }).tap(); await until(p, 'the counted minutes are back', async () => /20 min/.test(await row('Ken').innerText()));
  await row('Leo').tap(); await sheet.getByRole('button', { name: /^All of it/ }).tap(); await until(p, 'Leo was there', async () => /50 min/.test(await row('Leo').innerText())); await row('Leo').tap(); await p.goBack(); await row('Leo').waitFor(); await p.goBack(); await sheet.waitFor({ state: 'detached' });
  // Settings: where a tool is, from a sheet.
  await p.goto(`${BASE}/settings`); await p.getByText('Writing lessons').first().tap(); const bold = p.getByRole('button', { name: 'Where Bold is' }); await bold.scrollIntoViewIfNeeded(); await bold.tap(); await p.locator('.pick').getByRole('option', { name: 'Not shown' }).tap(); await until(p, 'Bold is put away', async () => /Not shown/.test(await bold.innerText())); await wide(p, 'the text toolbar'); await axe(p, 'The text toolbar');
  await p.context().close();
}

// One finger: it rests, goes, and is lifted.
async function carried(p, from, to, { rest = 520, shot } = {}) {
  const cdp = await p.context().newCDPSession(p), send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send('touchStart', from); await p.waitForTimeout(rest); for (let i = 1; i <= 10; i++) { await send('touchMove', from.map((v, k) => v + ((to[k] - v) * i) / 10)); await p.waitForTimeout(30); }
  if (shot) await pic(p, shot); await send('touchEnd'); await p.waitForTimeout(500);
}
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const store = (p, path) => p.evaluate(async (path) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'); return (await getDoc(doc({}, path))).data(); }, path);

async function calendar(s, BASE, axe) {
  await sessions(s); const day = new Date().setHours(0, 0, 0, 0), at = new Date(day).setHours(15);
  for (const [w, h] of [[390, 844], [320, 640], [844, 390]]) {
    const p = await phone(s, w, h), where = `at ${w} px`; await p.goto(`${BASE}/timetable`);
    // The month: a dot for each session, and the chosen day's sessions under the days.
    await p.getByRole('radio', { name: 'Month', exact: true }).tap(); const today = p.locator('.ttb-pm-days:not([inert]) [aria-current=date]'), row = p.locator('.ttb-pm-list .ttb-srow').filter({ hasText: 'Team planning' }); await row.waitFor(); assert.match(await today.getAttribute('aria-label'), /2 sessions/); assert.equal(await today.getAttribute('aria-pressed'), 'true');
    await roomy(p, '.ttb-views button, .ttb-pm-list button, .ttb-arrow', `the month ${where}`); const low = await p.locator('.ttb-pm-days button').evaluateAll((l) => l.filter((e) => e.offsetHeight < 44).length); assert.equal(low, 0); await axe(p, `The month ${where}`); await pic(p, `month-${w}`); await wide(p, `the month ${where}`);
    if (w === 390) {
      const next = p.locator('.ttb-pm-days:not([inert]) button').filter({ hasNotText: 'x' }), i = await next.evaluateAll((l) => l.findIndex((e) => e.getAttribute('aria-current'))), other = next.nth(i > 6 ? i - 7 : i + 7), to = Number(await other.getAttribute('data-day'));
      await carried(p, await middle(row), await middle(other), { shot: 'month-carry' }); await until(p, 'the session is on the other day', async () => (await store(p, 'sessions/s3')).start === new Date(to).setHours(15)); await p.locator('.ttb-toast').getByRole('button', { name: 'Undo' }).tap(); await until(p, 'Undo', async () => (await store(p, 'sessions/s3')).start === at);
      await other.tap(); await p.getByText('Nothing on this day').waitFor(); await p.getByRole('button', { name: 'Today' }).tap(); await row.waitFor();
      // How long it is, from its own menu.
      await row.dispatchEvent('contextmenu', { bubbles: true, cancelable: true }); await p.getByRole('menuitem', { name: 'How long…' }).tap(); await p.locator('.pick').getByRole('option', { name: /^1 h/ }).first().tap(); await until(p, 'it is an hour', async () => (await store(p, 'sessions/s3')).mins === 60); await p.locator('.ttb-toast').getByRole('button', { name: 'Undo' }).tap(); await until(p, 'Undo', async () => (await store(p, 'sessions/s3')).mins === 30);
    }
    await p.getByRole('radio', { name: 'Week', exact: true }).tap(); await p.locator('.ttb-grid[data-cols="7"]').waitFor(); assert.equal(await p.locator('.ttb-col:not([inert])').count(), 7); await axe(p, `The week ${where}`); await pic(p, `week-${w}`); await wide(p, `the week ${where}`);
    const ev = p.locator('.ttb-col:not([inert]) .ttb-ev').filter({ hasText: 'Demo class' }).first(); await ev.evaluate((e) => e.scrollIntoView({ block: 'center' })); await ev.tap(); await p.locator('.ttb-pop-sheet').waitFor(); await p.context().close();
  }
}

async function order(s, BASE) {
  const cls = `classes/${s.demo.classId}`; await s.p.evaluate(async (cls) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); for (const [i, t] of ['First', 'Second', 'Third'].entries()) await setDoc(doc({}, `${cls}/items/o${i}`), { type: 'lesson', title: t, order: 900 + (i > 1 ? 1 : i), hidden: false, locked: false, mode: 'online', topicId: null, taskCount: 1, createdAt: Date.now() }); await setDoc(doc({}, `${cls}/topics/later`), { name: 'Later', order: 99, hidden: false, locked: false }); }, cls);
  const p = await phone(s, 390, 844), row = (t) => p.locator('.cw-row').filter({ hasText: t }), names = async () => (await p.locator('.cw-row .title').allInnerTexts()).filter((t) => ['First', 'Second', 'Third'].includes(t)).join();
  await p.goto(`${BASE}/class/${s.demo.classId}`); await row('Third').waitFor(); await row('Second').evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); assert.equal(await names(), 'First,Second,Third');
  const [x, y] = await middle(row('Third')), first = await row('First').boundingBox(); await carried(p, [x, y], [x, first.y + 8], { shot: 'carry-lesson' }); await until(p, 'Third is first', async () => (await names()) === 'Third,First,Second'); await p.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(p, 'Undo', async () => (await names()) === 'First,Second,Third');
  // Into a topic, by its name; and a topic past another.
  const head = p.locator('.cw-topic-head').filter({ hasText: 'Later' }); await head.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await carried(p, await middle(row('First')), await middle(head)); await until(p, 'First is in Later', async () => (await store(p, `${cls}/items/o0`)).topicId === 'later');
  const top = p.locator('.cw-topic[data-of]').first(); const heads = () => p.locator('.cw-topic[data-of]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))); const was = await heads(); await top.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); const b = await top.boundingBox(); await carried(p, await middle(head), [195, Math.max(80, b.y + 6)]); await until(p, 'Later is the first topic', async () => (await heads())[0] === 'Later'); assert.notEqual(was[0], 'Later');
  // Held still, the same menu as its •••.
  await carried(p, await middle(row('Second')), await middle(row('Second')), { rest: 1100 }); await p.locator('.ctx-sheet').getByRole('menuitem', { name: 'Move down' }).waitFor(); await p.context().close();
}

export const phoneHomeJourneys = {
  'A teacher’s phone: the calendar has the week and the month, a session is carried to another day, and its length is a choice': calendar,
  'A teacher’s phone: a lesson or a topic is held, carried and put down between two others, with Undo': order,
  'A teacher’s phone: the notebook’s page has the screen, is read until Write, and has everything it has on a computer': notebook,
  'A learner’s phone: the notebook in a lesson has the page and one row of tools, and Back is the task again': lessonNotebook,
  'A teacher’s phone: PINs, languages, results by lesson, who came and the text toolbar are done from the bottom of the screen': people,
};
