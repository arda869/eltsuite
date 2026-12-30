// What a computer can do, a phone can do, or says why not. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { phone, pic, until, wide } from './phone-files.mjs';
import { seedPeople } from './people-seed.mjs';

/** Every button of `box` is on the screen, with nothing over it. */
async function inReach(p, box, what) {
  const bad = await p.locator(box).first().evaluate((el) => [...el.querySelectorAll('button, a')].filter((b) => b.offsetWidth && !b.disabled).flatMap((b) => {
    const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.left < 0 || r.right > innerWidth || !b.contains(top) ? [`${b.getAttribute('aria-label') || b.textContent}: ${Math.round(r.left)} to ${Math.round(r.right)} of ${innerWidth}`] : [];
  }));
  assert.deepEqual(bad, [], what);
}

// A lesson file’s bar had its ••• past the right edge at 360 px, with a name of any length.
async function lessonBar(s, BASE) {
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'Speaking about the places we have lived in', '', { standaloneLesson: true }));
  for (const [w, h] of [[360, 740], [390, 844], [740, 360]]) {
    const at = `at ${w} px`, d = await phone(s, w, h), more = d.locator('.lf-lesson-menu');
    await d.goto(`${BASE}/doc/${id}`); await more.waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
    await inReach(d, '.suite-topbar', `the lesson’s bar ${at}`); await wide(d, `the lesson ${at}`); await pic(d, `lesson-bar-${w}`);
    await more.tap(); await d.getByRole('menuitem', { name: 'Add to a class…' }).waitFor(); await d.context().close();
  }
}

/** The rows of the open menu, or of the sheet it is on a phone, without Cancel. */
const rows = async (p) => { const menu = p.locator('.ctx-menu').last(); await menu.waitFor(); await p.waitForTimeout(300); return (await menu.locator('.ctx-l').allInnerTexts()).map((x) => x.trim()).filter((x) => x !== 'Cancel'); };
const shutMenu = async (p) => { for (let i = 0; i < 4 && (await p.locator('[role=menu]:visible').count()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };

/** Everything the computer has is on the phone too, but for what is named: that is on a computer on purpose. */
function same(what, wide, narrow, onlyWide = []) {
  assert.ok(wide.length, `${what}: the computer’s menu is empty`);
  assert.deepEqual(wide.filter((x) => !narrow.includes(x) && !onlyWide.includes(x)), [], `${what}: a computer has these and a phone doesn’t. Add them, or name them here with a reason. The phone has: ${narrow.join(', ')}`);
  assert.deepEqual(onlyWide.filter((x) => narrow.includes(x)), [], `${what}: named as only on a computer, and the phone has them`);
}

// A phone has no keyboard shortcuts, and its page fills the screen already. Editing is its Edit button, and its list of tasks is “2 of 6”. Starting to
// teach is for a computer or a tablet: the phone has the row, and it says so (test/rooms-journeys.mjs).
const WIDE_ONLY = ['Editing', 'Task list', 'Full screen', 'Keyboard shortcuts'];
// Rename, type and delete are in the lesson’s menu in its class. The rest has another name on a phone, or another place.
const NAMED = { 'Teacher’s notes': 'Your notes',  'Groups…': 'Groups', 'Move up': 'Move up', 'Duplicate task': 'Duplicate', 'Delete task': 'Delete', Download: 'Worksheet…', Print: 'Worksheet…', 'As a learner': 'As a learner' };

async function menus(s, BASE) {
  const { p, demo: { classId, itemId } } = s, me = { uid: 'teacher1', name: 'Arda' };
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(async (me) => { const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'); for (const [kind, title] of [['doc', 'A document'], ['flash', 'A set of cards'], ['lesson', 'A lesson of mine']]) await newSharedDoc(me, kind, title, '', kind === 'lesson' ? { standaloneLesson: true } : undefined); }, me);
  const d = await phone(s, 390, 844), cls = `/class/${classId}`;
  const both = async (what, path, button, onlyWide) => {
    const read = async (x, press) => { await x.goto(BASE + path); const b = button(x); await b.waitFor({ timeout: 60000 }); await x.waitForTimeout(500); await b[press](); const got = await rows(x); await shutMenu(x); return got; };
    const wide = await read(p, 'click'), narrow = await read(d, 'tap'); same(what, wide, narrow, onlyWide); return narrow;
  };
  const more = (name) => (x) => x.getByRole('button', { name: `More for ${name}`, exact: true }).first();
  // Files, in their own app and in My Files. A computer has the address bar for the link.
  for (const [what, path, name] of [['A document', '/collab', 'A document'], ['Flashcards', '/flashcards', 'A set of cards'], ['A lesson file', '/lessons', 'A lesson of mine']]) {
    const got = await both(what, path, more(name), ['Open in a new tab']); // a phone opens one page at a time, and Back returns assert.ok(got.includes('Copy link') && got.includes('Share…'), `${what}: no link to copy beside Share on a phone: ${got}`);
  }
  // The class, its lessons and its learners.
  assert.ok((await both('Class actions', cls, (x) => x.getByRole('button', { name: 'Class actions' }))).includes('Copy link'), 'the class has no link to copy on a phone');
  const lesson = (x) => x.locator('.cw-row [data-more]').first();
  assert.ok((await both('A lesson in a class', cls, lesson)).includes('Copy link for learners')); await both('A learner', `${cls}?tab=learners`, lesson);
  // An open class lesson: the computer’s menus and the menu of a task, against the phone’s two ••• menus.
  const open = `${cls}/lesson/${itemId}`; await p.goto(BASE + open); await p.getByRole('menubar').first().waitFor({ timeout: 60000 }); await p.locator('.task-frame').waitFor();
  const wide = new Set();
  for (const menu of ['File', 'Edit', 'View', 'Teach', 'Tools']) {
    await p.getByRole('menuitem', { name: menu, exact: true }).first().click(); const pop = p.locator('.document-menu-popup'); await pop.waitFor();
    for (const x of await pop.locator('.ctx-l').allInnerTexts()) wide.add(x.trim()); await shutMenu(p);
  }
  await p.locator('.task-row .task-pick').first().click({ button: 'right' }); for (const x of await rows(p)) wide.add(x); await shutMenu(p);
  await d.goto(BASE + open); const task = d.locator('.task-more button'); await task.waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
  await task.tap(); const narrow = await rows(d); await shutMenu(d); await d.locator('.menu-anchor [aria-haspopup=menu]').first().tap();
  await d.locator('.pho-sheet [role=menuitem]').first().waitFor(); assert.ok(await d.locator('.pho-sheet [role=menuitem]').evaluateAll((all) => all.every((b) => !b.offsetWidth || b.offsetHeight >= 48)), 'the lesson’s ••• has rows too small for a finger');
  narrow.push(...await d.locator('.pho-sheet [role=menuitem]').evaluateAll((all) => all.filter((b) => b.offsetWidth).map((b) => [...b.childNodes].map((n) => n.textContent.trim()).find(Boolean)))); narrow.push('As a learner');
  await shutMenu(d); await d.goto(BASE + open);
  // Edit has every menu of a computer in one button, one sheet for each.
  await d.getByRole('button', { name: 'Edit', exact: true }).tap(); const all = d.getByRole('button', { name: 'Menu', exact: true });
  await all.tap(); narrow.push(...await rows(d)); await shutMenu(d);
  for (const menu of ['File', 'Edit', 'View', 'Teach', 'Tools']) { await all.tap(); await d.getByRole('menuitem', { name: menu, exact: true }).tap(); narrow.push(...await rows(d)); await shutMenu(d); }
  same('An open lesson', [...wide].filter((x) => !(NAMED[x] && narrow.includes(NAMED[x]))).filter((x) => !/^Video room|^Slides/.test(x)), narrow, WIDE_ONLY);
  await d.context().close();
}

// Links: copied from the menus, said so, and given to the phone’s own share sheet by one button.
async function links(s, BASE) {
  const { demo: { classId, itemId } } = s, d = await phone(s, 360, 740), cls = `/class/${classId}`;
  await d.context().addInitScript(() => { navigator.share = async (what) => { window.shared = what; }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } }); });
  const copied = () => d.evaluate(() => window.copied), said = (words) => d.getByText(words).first().waitFor();
  await d.goto(BASE + cls); await d.getByRole('button', { name: 'Class actions' }).tap(); await d.getByRole('menuitem', { name: 'Copy link' }).tap(); await said('Link copied'); assert.equal(await copied(), BASE + cls);
  await d.getByRole('button', { name: 'Class actions' }).tap(); await d.getByRole('menuitem', { name: 'Invite learners' }).tap();
  await d.getByRole('button', { name: 'Share in another app…' }).tap(); assert.match((await d.evaluate(() => window.shared)).url, /\/join\?code=/); await d.goBack();
  // A call's link: before joining, and in the call's More.
  const call = await d.evaluate(async () => (await import('/src/lib/calls.ts')).makeCallLink({ url: 'mock:/guest', title: 'Speaking club', kind: 'video', byName: 'Arda' })), sent = async (where) => { await d.evaluate(() => { window.shared = null; }); await d.getByText('Share in another app…', { exact: true }).tap(); assert.ok((await d.evaluate(() => window.shared))?.url.endsWith('/call/' + call), where); };
  await d.goto(`${BASE}/call/${call}`); await d.getByRole('button', { name: 'Join', exact: true }).waitFor(); await sent('The join screen'); await d.getByRole('button', { name: 'Join', exact: true }).tap(); await d.locator('.ks').waitFor(); await d.getByRole('button', { name: 'More', exact: true }).last().tap(); await sent('The call’s More');
  await d.goto(`${BASE}/people?invite`); await d.getByRole('button', { name: 'Make an invitation link' }).tap(); await d.getByRole('button', { name: 'Share the link' }).waitFor(); await d.goto(BASE + cls);
  // The lesson’s link for learners, only while they can open the lesson.
  const row = d.locator('.cw-row').filter({ has: d.locator(`a[href$="${itemId}"]`) }).first().locator('[data-more]'), link = d.getByRole('menuitem', { name: 'Copy link for learners' });
  await row.tap(); await link.tap(); await said(/^Link copied\. Learners/); assert.equal(await copied(), `${BASE}/learn/${itemId}`);
  await row.tap(); await d.getByRole('menuitem', { name: 'Hide from learners' }).tap(); await d.waitForTimeout(500); await row.tap(); assert.ok(await link.isDisabled(), 'a hidden lesson offers its link'); await d.locator('.ctx-sheet').getByText('Hidden from learners').waitFor(); await pic(d, 'link-hidden');
  await d.getByRole('menuitem', { name: 'Show to learners' }).tap();
  // A computer has no sheet to share with.
  assert.equal(await s.p.getByRole('button', { name: 'Share in another app…' }).count(), 0); await d.context().close();
}

// “Share in another app…” with a call's link and on the class's join screen: closing the phone's sheet says nothing, and a
// sheet that fails copies the link and says so. Copy link is beside it, and is all there is where the browser has no sheet.
async function shareOut(s, BASE) {
  const { demo: { classId } } = s, FAILED = 'We couldn’t share the link, so we copied it. You can paste it in a message.';
  const call = await s.p.evaluate(async () => (await import('/src/lib/calls.ts')).makeCallLink({ url: 'mock:/guest', title: 'Speaking club', kind: 'video', byName: 'Arda' }));
  for (const [width, height, sheet] of [[390, 844, true], [320, 568, true], [320, 568, false]]) {
    const d = await phone(s, width, height), out = d.getByRole('button', { name: 'Share in another app…' });
    await d.context().addInitScript((sheet) => {
      if (sheet) navigator.share = async (what) => { window.shared = what; if (window.fails) throw new DOMException('', window.fails); }; else Object.defineProperty(navigator, 'share', { value: undefined });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } });
    }, sheet);
    const has = (k) => d.evaluate((k) => window[k] ?? null, k), when = (fails) => d.evaluate((x) => { window.fails = x; window.shared = window.copied = null; }, fails);
    const ways = async (what, link, copy, title) => {
      await copy.waitFor(); if (!sheet) return assert.equal(await out.count(), 0, `${what}: a button for a sheet the phone hasn’t got`);
      const box = await Promise.all([copy, out].map((b) => b.boundingBox())); assert.ok(box.every((r) => r.x >= 0 && r.x + r.width <= width && r.height >= 36) && Math.abs(box[0].y - box[1].y) < 80, `${what}: Copy link isn’t beside it`);
      await when(''); await out.tap(); await until(d, `${what}: nothing is shared`, async () => !!(await has('shared'))); const got = await has('shared'); assert.match(got.url, link); assert.equal(got.title, title);
      await when('AbortError'); await out.tap(); await until(d, `${what}: the sheet`, async () => !!(await has('shared'))); await d.waitForTimeout(500);
      assert.equal(await has('copied'), null, `${what}: closing the sheet copies the link`); assert.equal(await d.getByText(/We couldn’t|copied/).count(), 0, `${what}: closing the sheet says something`); assert.ok(await out.isEnabled());
      for (const why of ['DataError', 'NotAllowedError']) {
        await when(why); await out.tap(); const said = d.getByText(FAILED); await said.waitFor(); assert.match(await has('copied'), link);
        assert.ok(await said.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }), `${what}: the words are off the screen`);
        if (why === 'DataError') await pic(d, `share-failed-${what}-${width}`);
      }
    };
    await d.goto(`${BASE}/call/${call}`); await d.getByRole('button', { name: 'Join', exact: true }).waitFor();
    await ways('call', new RegExp(`/call/${call}$`), d.getByRole('button', { name: 'Copy link', exact: true }), 'Speaking club');
    await when(''); await d.getByRole('button', { name: 'Copy link', exact: true }).tap(); await d.getByText('Link copied', { exact: true }).waitFor(); assert.match(await has('copied'), new RegExp(`/call/${call}$`));
    await d.goto(`${BASE}/class/${classId}`); await d.getByRole('button', { name: 'Class actions' }).tap(); await d.getByRole('menuitem', { name: 'Invite learners' }).tap(); await d.getByRole('button', { name: 'Show the QR code' }).tap();
    const join = d.locator('.join-projector'); await join.locator('img').waitFor(); await d.waitForTimeout(500); await wide(d, 'the class’s join screen'); assert.ok(await join.evaluate((e) => e.querySelector('header').getBoundingClientRect().bottom <= e.querySelector('.join-projector-qr').getBoundingClientRect().top), 'the QR code covers the class’s name'); await pic(d, `join-screen-${width}${sheet ? '' : '-no-sheet'}`);
    await ways('join-screen', /\/join\?code=/, join.getByRole('button', { name: 'Copy join link' }), (await s.p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].name, `classes/${classId}`)));
    await d.context().close();
  }
  // A computer keeps its join page and join screen as they were.
  await s.p.goto(`${BASE}/call/${call}`); await s.p.getByRole('button', { name: 'Join', exact: true }).waitFor();
  assert.equal(await s.p.getByRole('button', { name: /^(Copy link|Share in another app…)$/ }).count(), 0);
}

// A task on a phone: hide, lock, move, delete and Undo, with the words of a computer.
async function tasks(s, BASE) {
  const { demo: { classId, itemId } } = s, d = await phone(s, 360, 740), more = d.locator('.task-more button'), title = () => d.locator('.task-frame .task-title').first().innerText();
  const list = () => d.evaluate(([c, i]) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(`^classes/${c}/items/${i}/tasks/[^/]+$`).test(k)).map(([k, t]) => ({ id: k.split('/').at(-1), ...t })).filter((t) => !t.deletedAt).sort((a, b) => a.order - b.order), [classId, itemId]);
  const act = async (name) => { await more.tap(); await d.getByRole('menuitem', { name, exact: true }).tap(); };
  await d.goto(`${BASE}/class/${classId}/lesson/${itemId}`); await more.waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
  const first = await d.locator('[data-open-task-id]').first().getAttribute('data-open-task-id'), name = await title(), one = async () => (await list()).find((t) => t.id === first), place = async () => (await list()).findIndex((t) => t.id === first), was = await place();
  await act('Hide from learners'); await until(d, 'the task isn’t hidden', async () => (await one()).hidden); await d.locator('.task-more').getByText('Hidden').waitFor(); await inReach(d, '.task-more', 'the task’s ••• at 360 px'); await pic(d, 'task-hidden');
  await act('Show to learners'); await until(d, 'the task stays hidden', async () => !(await one()).hidden); await act('Lock'); await until(d, 'the task isn’t locked', async () => (await one()).locked); await act('Unlock');
  await act('Move down'); await until(d, 'the task didn’t move', async () => (await place()) === was + 1); await d.getByText(/^“.*” is now task \d+ of \d+/).waitFor(); await d.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(d, 'Undo doesn’t put the task back', async () => (await place()) === was);
  await act('Move down'); await until(d, 'the task didn’t move again', async () => (await place()) === was + 1); await act('Move up'); await until(d, 'the task didn’t move back', async () => (await place()) === was);
  await act('Delete'); await until(d, 'the task is still open', async () => (await title()) !== name); await d.getByRole('button', { name: 'Undo' }).tap(); await until(d, 'Undo doesn’t bring the task back', async () => (await list()).some((t) => t.id === first) && (await title()) === name);
  await d.context().close();
}

// The ••• of a message has the rows of a computer’s, for the teacher’s own messages and for the others’.
async function messages(s, BASE) {
  const { lenaChat } = await seedPeople(s.p, BASE), d = await phone(s, 390, 844), words = 'Can you look at the second task', own = 'The question loop worked';
  const read = async (x, text, how) => {
    const b = x.locator('.bub', { hasText: text }).last(); await b.waitFor({ timeout: 60000 });
    // A tap on a message opens a sheet from below with all of it; a computer has Reply and React beside the message, and the rest under More.
    if (how === 'tap') { await b.locator('.bub-box').tap(); const sheet = x.locator('.bub-sheet'); await sheet.waitFor(); await x.waitForTimeout(300); const got = (await sheet.locator('.pho-row').allInnerTexts()).map((t) => t.trim()); assert.ok(got.includes('Reply') && await sheet.getByRole('group', { name: 'React' }).count(), `${text}: Reply or React is missing: ${got}`); await x.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); return got; }
    await b.hover(); await b.getByRole('button', { name: 'More', exact: true })[how](); const got = await rows(x); await shutMenu(x); return got;
  };
  await s.p.goto(`${BASE}/people?c=${lenaChat}`); await d.goto(`${BASE}/people?c=${lenaChat}`);
  for (const text of [words, own]) same(`A message (${text})`, await read(s.p, text, 'click'), await read(d, text, 'tap'));
  await d.context().close();
}

// What is drawn too small for a phone opens larger, by a press; a lesson started on a computer can hide a task from the phone.
async function larger(s, BASE) {
  const { demo: { classId, itemId } } = s, id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'chart', 'Sales chart'));
  const d = await phone(s, 360, 740); await d.goto(`${BASE}/doc/${id}`); const open = d.getByRole('button', { name: /^View larger/ }).first(); await open.waitFor({ timeout: 60000 });
  await inReach(d, '.dp-bar', 'the chart’s bar at 360 px'); await wide(d, 'the chart'); await open.tap();
  const view = d.locator('.picture-viewer'), size = () => view.locator('.picture-viewer-art').evaluate((e) => e.offsetWidth); await view.waitFor(); const was = await size(); assert.ok(was > 360, `the chart opens no larger than the page: ${was}`);
  await view.getByRole('button', { name: 'Zoom in' }).tap(); await until(d, 'Zoom in does nothing', async () => (await size()) > was); await view.getByRole('button', { name: 'Fit' }).tap(); await until(d, 'Fit does nothing', async () => (await size()) <= 360); await pic(d, 'chart-larger');
  await d.goBack(); await view.waitFor({ state: 'detached' }); assert.ok(d.url().endsWith(id), 'Back left the chart'); await d.getByRole('button', { name: 'More', exact: true }).tap(); await d.getByRole('menuitem', { name: 'Download' }).waitFor(); await shutMenu(d);
  // The lesson is on: the teacher started it on a computer.
  const task = await d.evaluate(async ([c, i]) => { const [k] = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(`^classes/${c}/items/${i}/tasks/[^/]+$`).test(k)).sort((a, b) => a[1].order - b[1].order)[0]; const taskId = k.split('/').at(-1);
    await (await import('/src/lib/live.ts')).setLive(c, { teaching: true, itemId: i, taskId, teacherUid: 'teacher1', teacherName: 'Arda' }); return k; }, [classId, itemId]);
  let on = '';
  const hidden = () => d.evaluate((k) => !!JSON.parse(localStorage.mockfs)[k].hidden, task.replace(/[^/]+$/, on)), more = async (row) => { await d.getByRole('button', { name: 'Tools', exact: true }).tap(); await d.locator('.pho-sheet').getByRole('button', { name: /^More/ }).tap(); await d.locator('.pho-sheet').getByRole('button', { name: row }).tap(); };
  await d.goto(`${BASE}/class/${classId}/lesson/${itemId}?teach=1`); const back = d.getByRole('button', { name: 'Back to teaching live' }), tools = d.getByRole('button', { name: 'Tools', exact: true });
  await back.or(tools).first().waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' }); if (await back.count()) await back.tap(); await tools.waitFor();
  on = await d.locator('[data-open-task-id]').first().getAttribute('data-open-task-id');
  await more(/^Hide from learners/); await until(d, 'the task isn’t hidden during the lesson', hidden); await more(/^Show to learners/); await until(d, 'the task stays hidden', async () => !(await hidden()));
  await d.context().close();
}

export const phoneParityJourneys = () => ({
  'Phone parity: every button of a lesson’s bar is on the screen, whatever its name': (s, BASE) => lessonBar(s, BASE),
  'Phone parity: the menus of files, a class, its lessons and its learners have what a computer’s have': (s, BASE) => menus(s, BASE),
  'Phone parity: links are copied, said and shared, and learners get one only for a lesson they can open': (s, BASE) => links(s, BASE),
  'Phone parity: a call’s link and the class’s join screen go to the phone’s own share sheet, or are copied': (s, BASE) => shareOut(s, BASE),
  'Phone parity: a task is hidden, locked, moved and deleted from its own menu, with Undo': (s, BASE) => tasks(s, BASE),
  'Phone parity: a message’s menu has what a computer’s has': (s, BASE) => messages(s, BASE),
  'Phone parity: a chart opens larger, and a task is hidden during a lesson started on a computer': (s, BASE) => larger(s, BASE),
});
