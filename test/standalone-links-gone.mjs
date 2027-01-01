// Old standalone tasks are being deleted (scripts/remove-standalone-tasks.mjs). A lesson task that
// was linked to one keeps its own content. This journey opens such a task everywhere a lesson
// opens, with its standalone task gone and its `lib` field in each state the clean-up can leave:
// still there (before the clean-up, or a link put back by an old copy), cleared (after it), and a
// `lib` value that is not a link (which the clean-up leaves alone). Used by test/smoke.mjs.
const GONE = { uid: 'teacher1', id: 'standalone-task-that-is-gone' };
const body = (sentence) => ({ type: 'doc', content: [
  { type: 'paragraph', content: [{ type: 'text', text: sentence }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers: [] } }, { type: 'text', text: ' every day.' }] },
] });
const TASKS = [
  { id: 'link-left', title: 'Heron task', sentence: 'The heron waits by the water.', lib: GONE },
  { id: 'link-cleared', title: 'Otter task', sentence: 'The otter swims under the bridge.' },
  { id: 'link-odd', title: 'Wren task', sentence: 'The wren sings in the hedge.', lib: 'reading list' },
];
const FILE = 'links-gone-file';
const SHARE = 'links-gone-share';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function standaloneLinksGone(s, base) {
  const p = s.p, { classId, itemId } = s.demo;
  const root = `classes/${classId}/items/${itemId}/tasks/`;
  const read = (key) => p.evaluate((key) => JSON.parse(localStorage.getItem('mockfs'))[key] ?? null, key);
  await p.evaluate(({ root, classId, itemId, TASKS, FILE, SHARE, bodies }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    for (const key of Object.keys(fs)) if (key.startsWith(root)) delete fs[key];
    // No users/teacher1/libTasks record is seeded: every standalone task is gone.
    const row = (t, i) => ({ kind: 'task', title: t.title, instructions: 'Read and write.', content: bodies[i], order: i, hidden: false, locked: false, ...(t.lib === undefined ? {} : { lib: t.lib }) });
    TASKS.forEach((t, i) => {
      fs[root + t.id] = row(t, i);
      fs[root + t.id + '/private/key'] = { g1: { kind: 'gap', answers: ['reads'] } };
    });
    const now = Date.now();
    fs['sharedDocs/' + FILE] = { owner: 'teacher1', ownerName: 'Arda', title: 'Riverbank lesson file', kind: 'lesson', standaloneLesson: true, docKey: FILE, members: {}, memberIds: [], createdAt: now, updatedAt: now };
    TASKS.forEach((t, i) => { fs[`sharedDocs/${FILE}/tasks/${t.id}`] = row(t, i); });
    fs['shares/' + SHARE] = { owner: 'teacher1', ownerName: 'Arda', kind: 'lesson', title: 'Riverbank shared copy', mode: 'link', people: [], src: { classId, itemId }, count: TASKS.length, at: now, updated: now };
    TASKS.forEach((t, i) => { fs[`shares/${SHARE}/tasks/${t.id}`] = { data: row(t, i), key: { g1: { kind: 'gap', answers: ['reads'] } }, order: i }; });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { root, classId, itemId, TASKS, FILE, SHARE, bodies: TASKS.map((t) => body(t.sentence)) });
  const shown = async (pg, sentence, where) => {
    try { await pg.getByText(sentence).locator('visible=true').first().waitFor({ timeout: 20000 }); }
    catch { throw Error(`${where}: the task’s content is not shown (“${sentence}”).`); }
  };

  // The lesson editor, on screen.
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`);
  for (const t of TASKS) {
    await p.locator('.task-list .task-row').filter({ hasText: t.title }).first().click();
    await shown(p, t.sentence, `Lesson editor, ${t.title}`);
  }
  if (!await p.locator('.gap-node').count()) throw Error('Lesson editor: the gap in the task is not shown.');

  // A teacher's save keeps the task and does not put a link back or take one away.
  const before = await Promise.all(TASKS.map((t) => read(root + t.id)));
  await p.evaluate(async ({ classId, itemId, TASKS, bodies }) => {
    const { saveTask } = await import('/src/lib/tasks.ts');
    for (const [i, t] of TASKS.entries()) await saveTask(classId, itemId, t.id, { title: t.title + ' saved', content: bodies[i] });
  }, { classId, itemId, TASKS, bodies: TASKS.map((t) => body(t.sentence)) });
  for (const [i, t] of TASKS.entries()) {
    const now = await read(root + t.id);
    if (now?.title !== t.title + ' saved') throw Error(`Saving ${t.title} did not keep its new title.`);
    if (!same(now.lib, before[i].lib) || ('lib' in now) !== ('lib' in before[i])) throw Error(`Saving ${t.title} changed its lib field: ${JSON.stringify(before[i].lib)} became ${JSON.stringify(now.lib)}.`);
    if (!JSON.stringify(now.content).includes(t.sentence)) throw Error(`Saving ${t.title} lost its content.`);
  }

  // Paper: the lesson as printed pages.
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`);
  await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
  for (const t of TASKS) {
    try { await p.waitForFunction((value) => [...document.querySelectorAll('.sh-hit > div')].some((el) => el.shadowRoot?.textContent?.includes(value)), t.sentence, { timeout: 30000 }); }
    catch { throw Error(`Paper: the page does not show ${t.title} (“${t.sentence}”).`); }
  }
  await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));

  // Teaching.
  await p.locator('.mode-btn').click();
  await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
  // Follow me is on at the start. The learner below opens the tasks one by one, so it is turned off.
  await p.getByRole('button', { name: 'Follow me', exact: true, pressed: true }).click();
  for (const t of TASKS) {
    await p.locator('.task-list .task-row').filter({ hasText: t.title }).first().click();
    await shown(p, t.sentence, `Teaching, ${t.title}`);
  }

  // As a learner.
  await p.goto(`${base}/class/${classId}`);
  await p.click('nav.tabs button:has-text("Learners")');
  const [learner] = await Promise.all([s.ctx.waitForEvent('page'), p.getByRole('button', { name: /^More for Mia/ }).click().then(() => p.getByRole('menuitem', { name: /^See ELT Suite as Mia/ }).click())]);
  await learner.getByText('Demo class').first().waitFor({ state: 'visible', timeout: 20000 });
  await learner.goto(`${base}/learn/${itemId}`);
  for (const t of TASKS) {
    await learner.locator('nav[aria-label="Tasks"] .task-pick').filter({ hasText: t.title }).first().click();
    await shown(learner, t.sentence, `As a learner, ${t.title}`);
    await learner.locator('input.gap-input').first().waitFor({ state: 'visible', timeout: 20000 });
  }
  await learner.close();

  // A lesson file in My Files.
  await p.goto(`${base}/doc/${FILE}`);
  await p.locator('.lesson-file-shell .task-list > .task-row').nth(TASKS.length - 1).waitFor();
  for (const t of TASKS) {
    await p.locator('.lesson-file-shell .task-list > .task-row').filter({ hasText: t.title }).first().click();
    await shown(p, t.sentence, `Lesson file, ${t.title}`);
  }

  // The Resource Hub's copy of a lesson file is the same with the link there and with it cleared.
  const hub = () => p.evaluate(async (file) => {
    const { sectionsFromLesson, sectionsHash } = await import('/src/resourceHub/hubLessonLink.ts');
    const built = await sectionsFromLesson(file);
    return { hash: sectionsHash(built.sections), text: JSON.stringify(built.sections), count: built.sections.length };
  }, FILE);
  const withLink = await hub();
  if (withLink.count !== TASKS.length) throw Error(`Resource Hub copy: ${withLink.count} sections for ${TASKS.length} tasks.`);
  for (const t of TASKS) if (!withLink.text.includes(t.sentence)) throw Error(`Resource Hub copy: ${t.title} has lost its content.`);
  if (withLink.text.includes(GONE.id)) throw Error('Resource Hub copy carries the link to a standalone task.');
  await p.evaluate(({ FILE, TASKS }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    for (const t of TASKS) delete fs[`sharedDocs/${FILE}/tasks/${t.id}`].lib;
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { FILE, TASKS });
  const cleared = await hub();
  if (cleared.hash !== withLink.hash) throw Error('Resource Hub: clearing the link would make a published lesson look changed.');

  // A shared copy, read-only.
  await p.goto(`${base}/s/${SHARE}`);
  await p.locator('.suite-topbar').getByText('Riverbank shared copy').first().waitFor({ state: 'visible', timeout: 20000 });
  for (const t of TASKS) {
    const pick = p.getByRole('button', { name: new RegExp(t.title) }).first();
    if (await pick.count()) await pick.click();
    await shown(p, t.sentence, `Shared copy, ${t.title}`);
  }

  // Search still finds the lesson. It is still being taught, so it opens on the task the class is on.
  const lesson = (await read(`classes/${classId}/items/${itemId}`))?.title;
  if (!lesson) throw Error('The demo lesson has no title to search for.');
  await p.goto(`${base}/class/${classId}`);
  await p.getByRole('button', { name: 'Search ELT Suite' }).click();
  await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill(lesson);
  const found = p.locator('.sp-group:is([aria-label="Lessons"], [aria-label="In Classes"]) .sp-row').filter({ hasText: lesson }).first();
  try { await found.waitFor({ timeout: 20000 }); }
  catch { throw Error(`Search: the lesson “${lesson}” is not found.`); }
  await found.click();
  await p.waitForURL(`**/class/${classId}/lesson/${itemId}**`, { timeout: 20000 });
  await shown(p, TASKS.at(-1).sentence, 'Opened from search');
}
