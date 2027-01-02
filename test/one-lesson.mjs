// A lesson made simple: hidden until its teacher shows it, one lesson to carry on with, one menu and one main button.
// Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); };
const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const read = async (p, path) => (await store(p))[path];
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const itemsOf = async (p, classId) => Object.entries(await store(p)).filter(([k]) => k.startsWith(`classes/${classId}/items/`) && k.split('/').length === 4).map(([k, v]) => ({ id: k.split('/')[3], ...v }));
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const onPhone = async (s, url) => { const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...PHONE }), p = await ctx.newPage(); await p.goto(`${s.base}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone); await p.goto(url); return p; };
const asMia = async (s, BASE) => {
  const p = await s.ctx.newPage(); await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1')); return p;
};
/** A lesson file of the teacher's with one task, and a second class beside Demo class. */
const files = (p, demo) => p.evaluate(async (demo) => {
  const me = { uid: 'teacher1', name: 'Arda' }, { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts');
  const full = await newSharedDoc(me, 'lesson', 'Market day', '', { standaloneLesson: true }), empty = await newSharedDoc(me, 'lesson', 'Nothing yet', '', { standaloneLesson: true });
  const task = (t, words) => ({ kind: 'task', title: t, instructions: words ? 'Read it.' : '', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', ...(words ? { content: [{ type: 'text', text: words }] } : {}) }] } });
  const own = JSON.parse(localStorage.mockfs)[`classes/${demo.classId}`]; await setDoc(doc({}, 'classes/evening'), { ...own, name: 'B1 Evening', createdAt: 1 });
  await setDoc(doc({}, `sharedDocs/${full}/tasks/t1`), task('At the market', 'Every Saturday there is a market.')); await setDoc(doc({}, `sharedDocs/${empty}/tasks/t1`), task('New task', ''));
  return { full, empty };
}, demo);
const names = (p) => p.locator('[role=menu]').last().locator('[role^="menuitem"]').evaluateAll((l) => l.map((e) => (e.querySelector('.ctx-l') ?? e).textContent.trim()));

// Hidden until shown: the bar says it and has the switch, and a learner sees neither the lesson nor its name in the calendar.
async function hidden(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`;
  const id = await p.evaluate(async (c) => (await import('/src/lib/classes.ts')).addItem(c, null, 'Ghost stories', 500), d.classId);
  assert.equal((await read(p, `${C}/items/${id}`)).hidden, true, 'a new lesson is not hidden');
  const at = Date.now() + 3 * 3600e3; await change(p, `${C}/items/${id}`, { schedule: { at } });
  await p.goto(`${BASE}/class/${d.classId}/lesson/${id}`); const shut = p.getByRole('button', { name: /^Hidden from learners/ }), open = p.getByRole('button', { name: /^Learners can see this/ });
  await shut.waitFor({ timeout: 30000 }); await axe(p, 'A hidden lesson'); await pic(p, 'one-hidden'); assert.equal(await p.getByText('Only you see this').count(), 0);
  // A session planned with a hidden lesson has the class's name, in a place learners read.
  const title = () => store(p).then((fs) => Object.entries(fs).filter(([k, v]) => k.startsWith('sessions/') && v.itemId === id).map(([, v]) => v.title));
  await p.evaluate(async ([c, itemId, start]) => { const { addSession } = await import('/src/lib/sessions.ts'); await addSession({ kind: 'class', classId: c, itemId, title: 'Ghost stories', start, mins: 60, online: false, repeat: null, people: [], teacherIds: ['teacher1'], ownerId: 'teacher1' }); }, [d.classId, id, at]);
  assert.deepEqual(await title(), ['Demo class']);
  const M = await asMia(s, BASE); await M.goto(`${BASE}/`); await M.locator('main').first().waitFor(); await M.waitForTimeout(1500); assert.equal(await M.getByText('Ghost stories').count(), 0, 'the learner reads the name of a hidden lesson');
  await M.goto(`${BASE}/timetable`); await M.waitForTimeout(1500); assert.equal(await M.getByText('Ghost stories').count(), 0, 'the learner’s calendar names a hidden lesson');
  await shut.click(); await open.waitFor(); assert.equal((await read(p, `${C}/items/${id}`)).hidden, false); await p.locator('.undo-toast').getByText('“Ghost stories” is shown to learners.').waitFor();
  await open.click(); await shut.waitFor(); assert.equal((await read(p, `${C}/items/${id}`)).hidden, true);
  // On a phone the line under the bar has the same switch, large enough for a finger.
  const t = await onPhone({ ...s, base: BASE }, `${BASE}/class/${d.classId}/lesson/${id}`), line = t.locator('.lesson-seen-line'); await line.waitFor({ timeout: 30000 }); await axe(t, 'A hidden lesson on a phone'); await pic(t, 'one-hidden-phone');
  const show = line.getByRole('button'); assert.ok((await show.boundingBox()).height >= 44); await show.tap(); await line.waitFor({ state: 'detached' }); await t.context().close(); await M.close();
}

// One class: its own lesson opens. Several: each is listed. The file and Home lead to the class's lesson.
async function oneLesson(s, BASE, axe) {
  const { p, demo: d } = s, f = await files(p, d), bar = p.locator('.suite-topbar');
  await p.goto(`${BASE}/doc/${f.full}`); const add = bar.getByRole('button', { name: 'Add to a class' }); await add.waitFor({ timeout: 30000 });
  // Your own file's main button is Add to a class, last; Share stands beside it.
  const main = await bar.locator('.lf-topbar-actions .btn').evaluateAll((l) => l.map((b) => ({ n: b.textContent.trim(), x: b.getBoundingClientRect().x, primary: b.classList.contains('primary') })).sort((a, b) => a.x - b.x).slice(-2));
  assert.deepEqual(main.map((b) => [b.n, b.primary]), [['Share', false], ['Add to a class', true]]);
  await add.click(); const w = p.getByRole('dialog', { name: 'Add to a class' }); await w.getByText('Learners get a copy. Changes you make to the original later don’t reach the copy.').waitFor(); await axe(p, 'Add a lesson to a class'); await pic(p, 'one-add');
  const pick = async (...want) => { const all = w.locator('.lf-classes').getByRole('checkbox'); await all.first().waitFor(); for (const b of await all.all()) { const on = (await b.getAttribute('aria-checked')) === 'true', text = await b.innerText(); if (on !== want.some((n) => text.startsWith(n))) await b.click(); } };
  await pick('Demo class'); await w.getByRole('button', { name: 'Add to Demo class' }).click();
  await p.waitForURL(new RegExp(`/class/${d.classId}/lesson/`), { timeout: 30000 }); await p.getByText('You’re now in Demo class’s lesson. It’s hidden from learners until you show it or teach it live.').waitFor(); await pic(p, 'one-added');
  const made = (await itemsOf(p, d.classId)).filter((i) => i.fromFile === f.full); assert.equal(made.length, 1); assert.equal(made[0].hidden, true); assert.ok(p.url().endsWith(made[0].id));
  await p.getByRole('button', { name: 'Teach live' }).first().waitFor(); assert.ok(await read(p, `sharedDocs/${f.full}`), 'the original is gone');
  // The file says where it is, and so does My Files.
  await p.goto(`${BASE}/doc/${f.full}`); const where = bar.getByRole('link', { name: 'In Demo class. Open the class’s lesson' }); await where.waitFor({ timeout: 30000 }); await axe(p, 'A lesson file that is in a class'); await pic(p, 'one-file');
  await add.click(); await w.getByText('Has a lesson from this file already').waitFor(); assert.equal(await w.locator('.lf-classes').getByRole('checkbox', { name: /^Demo class/ }).getAttribute('aria-checked'), 'false', 'a class that has the lesson isn’t ticked for a second one'); await pick('Demo class', 'B1 Evening'); await w.getByRole('button', { name: 'Add to 2 classes' }).click();
  const list = p.getByRole('dialog', { name: '“Market day” is in 2 classes' }); await list.waitFor({ timeout: 30000 }); await axe(p, 'Where the lesson went'); await pic(p, 'one-several'); assert.ok(p.url().includes(f.full), 'the page left the file');
  await list.getByRole('link', { name: 'Open the lesson in B1 Evening' }).click(); await p.waitForURL(/\/class\/evening\/lesson\//);
  await p.goto(`${BASE}/`); const on = p.locator('.hm-sheet', { hasText: 'Carry on with' }); await on.getByText('Market day').first().waitFor({ timeout: 30000 });
  await until(p, 'Home offers the file and the class’s lesson', async () => (await on.getByText('Market day').count()) === 1 && /^\/class\//.test(await on.locator('li', { hasText: 'Market day' }).locator('a').getAttribute('href'))); await pic(p, 'one-home');
  // An empty lesson says why it isn't added.
  await p.goto(`${BASE}/doc/${f.empty}`); await add.click(); const no = p.getByRole('dialog', { name: 'There’s nothing to add yet' }); await no.waitFor(); await axe(p, 'An empty lesson isn’t added'); await pic(p, 'one-empty'); await no.getByRole('button', { name: 'Close' }).last().click();
  assert.equal((await itemsOf(p, d.classId)).filter((i) => i.fromFile === f.empty).length, 0);
  // On a phone the bar has the one button, and Share is under •••.
  const t = await onPhone({ ...s, base: BASE }, `${BASE}/doc/${f.full}`), top = t.locator('.suite-topbar'); await top.getByRole('button', { name: 'Add to a class' }).waitFor({ timeout: 30000 }); await pic(t, 'one-file-phone'); await axe(t, 'A lesson file on a phone');
  const press = await top.getByRole('button', { name: 'Add to a class' }).boundingBox(); assert.ok(press.width >= 44 && press.height >= 44); assert.equal(await top.getByRole('button', { name: 'Share' }).count(), 0); assert.ok((await t.evaluate(() => document.documentElement.scrollWidth)) <= 390); await t.context().close();
}

// What an exam's file becomes in a class starts hidden as a lesson does, with the same words and switch. So does a copied test. Self-practice doesn't.
async function hiddenExam(s, BASE, axe) {
  const { p, demo: d } = s, f = await files(p, d), C = `classes/${d.classId}`, due = Date.now() + 2 * 864e5;
  const mine = async (title) => (await itemsOf(p, d.classId)).filter((i) => i.title.startsWith(title));
  const add = async (title, ltype) => {
    await change(p, `sharedDocs/${f.full}`, { title, ltype });
    await p.goto(`${BASE}/doc/${f.full}`); await p.locator('.suite-topbar').getByRole('button', { name: 'Add to a class' }).click({ timeout: 30000 });
    const w = p.getByRole('dialog', { name: 'Add to a class' }); await w.locator('.lf-classes').getByRole('checkbox').first().waitFor();
    for (const b of await w.locator('.lf-classes').getByRole('checkbox').all()) if (((await b.getAttribute('aria-checked')) === 'true') !== (await b.innerText()).startsWith('Demo class')) await b.click();
    assert.equal(await w.getByText('hidden from learners until you show the lesson').count(), 1);
    await w.getByRole('button', { name: 'Add to Demo class' }).click(); await p.waitForURL(new RegExp(`/class/${d.classId}/lesson/`), { timeout: 30000 });
  };
  await add('Secret mock exam', 'exam'); await p.getByText('It’s hidden from learners until you show it or teach it live.').waitFor();
  const [exam] = await mine('Secret mock exam'); assert.equal(exam.hidden, true, 'an exam’s file is shown at once');
  await p.getByRole('button', { name: /^Hidden from learners/ }).waitFor({ timeout: 30000 });
  await add('Word practice', 'practice'); assert.equal((await mine('Word practice'))[0].hidden, true, 'new self-practice is shown before the teacher has looked through it');
  // A test that is there stays as it is; its copy is a test nobody sees yet.
  await change(p, `${C}/items/${(await mine('Word practice'))[0].id}`, { title: 'Unit test', hidden: false, type: 'exam', exam: { minutes: 20, test: true }, examReleased: false });
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'More for Unit test', exact: true }).click({ timeout: 30000 }); await p.getByRole('menuitem', { name: 'Make a copy' }).click();
  await until(p, 'the test isn’t copied', async () => (await mine('Unit test')).length === 2); const copy = (await mine('Unit test (copy)'))[0];
  assert.deepEqual([copy.type, copy.exam.test, copy.hidden, (await mine('Unit test')).find((i) => i.id !== copy.id).hidden], ['exam', true, true, false]);
  // A due date shows neither, and the learner reads no name: not on Home, in the calendar or by its address.
  for (const i of [exam, copy]) await change(p, `${C}/items/${i.id}`, { due });
  assert.equal((await read(p, `${C}/items/${copy.id}`)).hidden, true);
  await p.evaluate(async ([c, itemId, start]) => { const { addSession } = await import('/src/lib/sessions.ts'); await addSession({ kind: 'class', classId: c, itemId, title: 'Unit test (copy)', start, mins: 60, online: false, repeat: null }); }, [d.classId, copy.id, due]);
  assert.deepEqual(Object.entries(await store(p)).filter(([k, v]) => k.startsWith('sessions/') && v.itemId === copy.id).map(([, v]) => v.title), ['Demo class']);
  await p.goto(`${BASE}/class/${d.classId}`); const row = p.locator(`#item-${copy.id}`); await row.waitFor({ timeout: 30000 }); await row.scrollIntoViewIfNeeded(); await axe(p, 'A hidden test in the class list'); await p.waitForTimeout(600); await pic(p, 'exam-hidden-list');
  const M = await asMia(s, BASE), names = /Secret mock exam|Unit test \(copy\)/;
  for (const at of ['/', '/timetable', `/class/${d.classId}/lesson/${copy.id}`]) { await M.goto(BASE + at); await M.waitForTimeout(2000); assert.ok(!names.test(await M.locator('body').innerText()), `the learner reads a hidden exam’s name at ${at}`); }
  // Shown with the one switch: a test asks first. Then the learner has it.
  await p.goto(`${BASE}/class/${d.classId}/lesson/${copy.id}`); await p.getByRole('button', { name: /^Hidden from learners/ }).click({ timeout: 30000 }); const ok = p.getByRole('button', { name: 'Show it', exact: true }); await ok.waitFor(); await pic(p, 'exam-show'); await ok.click();
  await p.getByRole('button', { name: /^Learners can see this/ }).waitFor(); await M.goto(`${BASE}/`); await M.getByText('Unit test (copy)').first().waitFor({ timeout: 20000 }); await M.close();
}

// The same names in the same order wherever a lesson's menu opens; a place only leaves rows out.
async function oneMenu(s, BASE, axe) {
  const { p, demo: d } = s, f = await files(p, d), order = await p.evaluate(async () => (await import('/src/lib/lessonMenu.ts')).ALL_ROWS);
  const same = async (where) => { await p.locator('[role=menu]').last().waitFor(); const got = (await names(p)).filter((x) => !/^(New task|Recently deleted…|Earlier versions|Open in (Demo|B1))/.test(x)), at = got.map((x) => order.indexOf(x)); assert.ok(at.every((x) => x >= 0), `${where} has a row of its own: ${got.filter((x) => !order.includes(x))}`); assert.deepEqual(at, [...at].sort((a, b) => a - b), `${where} has another order: ${got}`); await pic(p, `one-menu-${where.replace(/\W+/g, '-')}`); for (let i = 0; i < 2; i++) await p.keyboard.press('Escape'); await p.waitForTimeout(150); return got; };
  const title = (await read(p, `classes/${d.classId}/items/${d.itemId}`)).title;
  await p.goto(`${BASE}/class/${d.classId}`); await p.locator(`#item-${d.itemId}`).getByRole('button', { name: /^More for/ }).click(); await axe(p, 'A lesson’s menu'); const list = await same('class');
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: 'Recently deleted…' }).waitFor(); const file = await same('file');
  for (const x of ['Share…', 'Rename', 'Make a copy', 'Copy to another class…', 'Print…', 'Delete']) { assert.ok(list.includes(x), `the class list has no ${x}`); assert.ok(file.includes(x), `File has no ${x}`); }
  await p.goto(`${BASE}/doc/${f.full}`); await p.getByRole('menuitem', { name: 'File', exact: true }).click(); const own = await same('lesson file'); assert.ok(own.includes('Add to a class…') && own.includes('Share…') && !own.includes('Delete'));
  for (const [where, path] of [['my files', '/my-files?show=files'], ['lessons', '/lessons']]) { await p.goto(BASE + path); await p.getByText('Market day').first().waitFor({ timeout: 30000 }); await p.getByText('Market day').first().click({ button: 'right' }); const got = await same(where); for (const x of ['Share…', 'Rename', 'Make a copy', 'Add to a class…', 'Delete']) assert.ok(got.includes(x), `${where} has no ${x}`); }
  // A phone's ••• has the same rows, and PowerPoint's window fits it.
  const t = await onPhone({ ...s, base: BASE }, `${BASE}/class/${d.classId}/lesson/${d.itemId}`), more = t.locator('.menu-anchor [aria-haspopup=menu]').first(); await more.waitFor({ timeout: 30000 }); await more.tap(); const sheet = t.locator('.pho-sheet'); await sheet.getByRole('menuitem', { name: 'Share…' }).waitFor(); await pic(t, 'one-menu-phone');
  for (const x of ['Recently deleted…', ...file.filter((x) => x !== 'Change type…')]) assert.ok(await sheet.getByRole('menuitem', { name: x }).count(), `the phone’s lesson menu has no ${x}`);
  await sheet.getByRole('menuitem', { name: 'PowerPoint…' }).tap(); await t.getByRole('dialog').last().waitFor(); await t.waitForTimeout(800); await axe(t, 'PowerPoint on a phone'); await pic(t, 'one-slides-phone'); assert.ok((await t.evaluate(() => document.documentElement.scrollWidth)) <= 390); await t.context().close();
  await p.goto(`${BASE}/lessons`); await p.getByText(title).first().click({ button: 'right' }); assert.ok((await same('lessons, in a class')).includes('Go to the class'));
}

export const oneLessonJourneys = {
  'One lesson: a new lesson is hidden until you show it, and its bar says so': hidden,
  'One lesson: added to a class, you carry on in the class’s lesson': oneLesson,
  'One lesson: an exam’s file and a copied test start hidden, and no learner reads their names': hiddenExam,
  'One lesson: its menu is the same everywhere': oneMenu,
};
