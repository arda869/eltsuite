// A Resource Hub worksheet whose tasks come in versions: Learner A and Learner B each have a whole sheet, with the letter
// in its heading and never beside a task. The same on the page, in the PDF, in the print window, as a learner, in a class
// it was added to and taught live. In the mock app.
//   node test/hub-learner-sheets.mjs            starts its own mock app
//   BASE=http://127.0.0.1:5305 SHOTS=dir node …  uses a running one and saves pictures
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = Number(process.env.HUB_SHEETS_PORT || 5297), base = process.env.BASE || `http://127.0.0.1:${port}`, shots = process.env.SHOTS || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
const errors = []; let browser, checks = 0;
const pass = (name) => { checks++; console.log('PASS', name); };
const para = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const pair = (n, a, b) => [['A', a], ['B', b]].map(([v, text]) => ({ title: `Step ${n}`, instructions: `Step ${n} for ${v}.`, versionGroup: `step${n}`, version: v, content: para(text) }));
const lesson = { tasks: [
  { ...pair(1, 'Only A reads the oak tree.', 'x')[0], notes: para('Give out the sheets in pairs.') }, pair(1, 'x', 'Only B reads the elm tree.')[1],
  ...pair(2, 'Only A reads the red door.', 'Only B reads the blue door.'),
  { title: 'Together', instructions: 'Now compare.', content: { type: 'doc', content: [{ type: 'textBox', attrs: { style: 'speech', side: 'left' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'What did you read?' }] }] }, ...para('Everyone reads the last line.').content] } }] };
/** The colour of a speech bubble, and the tint its page's accent should give it. */
const tints = (accent) => { const b = [...document.querySelectorAll('.tbox.s-speech .bubble')].find((el) => el.offsetParent), probe = document.createElement('i'); probe.style.background = `color-mix(in srgb, ${accent || getComputedStyle(b).getPropertyValue('--accent')} 14%, var(--paper, #fff))`; b.append(probe); const want = getComputedStyle(probe).backgroundColor; probe.remove(); return { is: getComputedStyle(b).backgroundColor, want, accent: getComputedStyle(b).getPropertyValue('--accent').trim() }; };
/** The words of each printed page, in the page: { band, foot, body, marks beside tasks }. */
const pagesOf = (page, html) => page.evaluate(async (html) => {
  const f = Object.assign(document.createElement('iframe'), { srcdoc: html }); f.style.cssText = 'width:900px;height:1200px;position:fixed;left:-2000px'; document.body.append(f);
  await new Promise((ok) => { f.onload = ok; }); for (let i = 0; i < 100 && !f.contentWindow.__laidOut; i++) await new Promise((ok) => setTimeout(ok, 100));
  const all = [...f.contentDocument.querySelectorAll('.page')].map((p) => ({ heading: p.querySelector('.band h1')?.textContent.trim() ?? '', letter: p.querySelector('.band h1 .vsign')?.textContent ?? '', foot: p.querySelector('.foot')?.textContent ?? '', body: p.textContent.replace(/\s+/g, ' '), beside: p.querySelectorAll('.ex-head .vsign').length })); f.remove(); return all;
}, html);

try {
  if (server) for (let i = 0; i < 120; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((ok) => setTimeout(ok, 500)); }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
  const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 120000 });
  await page.waitForLoadState('networkidle');
  const made = await page.evaluate(async (lesson) => {
    const [{ parsePreparedLesson, loadPreparedLesson }, { publishFromLesson }, { publishedResourceToActivity }, P, { collectionFor }, { openPdf }, seed] = await Promise.all([import('/src/resourceHub/preparedLesson.ts'), import('/src/resourceHub/hubLessonLink.ts'), import('/src/resourceHub/usePublishedHubResources.ts'), import('/src/resourceHub/ResourceLessonPdf.ts'), import('/src/resourceHub/catalog.ts'), import('/src/pdf/pdfData.ts'), import('/test/public-hub-seed.ts')]);
    await seed.seedPublicHub();
    const text = await (await fetch('/resource-hub/prepared/uncontrolled-practice-003-when-can-we-meet.json?raw')).text(), file = JSON.parse(text.startsWith('{') ? text : (await import(/* @vite-ignore */ '/resource-hub/prepared/uncontrolled-practice-003-when-can-we-meet.json?raw')).default);
    file.hub.title = file.lesson.title = 'Two trees'; file.lesson.tasks = lesson.tasks;
    const draft = await loadPreparedLesson(parsePreparedLesson(JSON.stringify(file)), { uid: 'teacher1', name: 'Teacher' });
    await publishFromLesson(draft, draft.revision, 'teacher1');
    const edition = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => /^resourceHubPublished\/[^/]+$/.test(k)).map(([, v]) => v).find((v) => v.title === 'Two trees');
    const activity = publishedResourceToActivity(edition), collection = collectionFor(edition.collectionId), ids = edition.sections.filter((s) => s.audience === 'learner').map((s) => s.id);
    const words = async (learnerIds, teacherIds = []) => { const pdf = await openPdf(await P.makeResourceLessonPdf({ activity, collection, learnerIds, teacherIds, copies: 1, paper: 'a4', colour: 'colour' })); const out = []; for (let n = 1; n <= pdf.numPages; n++) out.push((await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' ')); return out; };
    const only = (v) => edition.sections.filter((s) => s.audience === 'learner' && s.versionLabel !== v).map((s) => s.id);
    return { number: activity.id, html: await P.learnerSheetHtml(activity, collection), notes: await P.teacherSheetHtml(activity, collection), whole: await words(ids, edition.sections.filter((s) => s.audience === 'teacher').map((s) => s.id)), onlyB: await words(only('Learner A')) };
  }, lesson);

  const sheets = await pagesOf(page, made.html);
  assert.equal(sheets.length, 2, 'a page for each learner');
  for (const [i, own, other] of [[0, 'A', 'B'], [1, 'B', 'A']]) {
    const s = sheets[i];
    assert.deepEqual([s.letter, s.beside], [own, 0], `${own}: the letter is in the heading, and not beside the tasks`);
    assert.match(s.heading, /^Two trees/); assert.match(s.foot, new RegExp(`Two trees ${own}`));
    assert.equal(s.body.match(new RegExp(`Only ${own} reads`, 'g'))?.length, 2); assert.doesNotMatch(s.body, new RegExp(`Only ${other} reads`)); assert.match(s.body, /Everyone reads the last line/);
  }
  pass('each learner has a whole sheet with their letter in its heading, and none of the other learner’s');

  assert.equal(made.whole.filter((w) => /Only A reads/.test(w)).length, 1); assert.equal(made.whole.filter((w) => /Only B reads/.test(w)).length, 1);
  assert.equal(made.whole.filter((w) => /Give out the sheets in pairs/.test(w)).length, 1, 'the notes print once'); assert.ok(made.whole.findIndex((w) => /Give out/.test(w)) > 1, 'the notes come after both sheets');
  assert.match(made.onlyB.join(' '), /Only B reads.*Everyone reads/); assert.doesNotMatch(made.onlyB.join(' '), /Only A reads/); assert.equal(made.onlyB.length, 1);
  pass('the PDF has both sheets, then the teacher’s notes once, or one learner’s sheet');

  await page.goto(`${base}/resource-hub?activity=${made.number}`);
  await page.locator('img.hb-pv-page').nth(1).waitFor({ timeout: 60000 }); await shot('1-paper');
  await page.getByRole('radio', { name: 'As a learner', exact: true }).click();
  const learner = page.locator('.hb-pv-left.is-learner');
  await learner.getByText('Only A reads the oak tree.').waitFor(); assert.equal(await learner.getByText(/Only B reads/).count(), 0);
  await shot('2-as-learner-a');
  await learner.getByRole('radio', { name: 'Learner B', exact: true }).click();
  await learner.getByText('Only B reads the blue door.').waitFor(); assert.equal(await learner.getByText(/Only A reads/).count(), 0); await learner.getByText('Everyone reads the last line.').waitFor();
  pass('as a learner, one learner’s tasks show at a time');
  const onScreen = await learner.page().evaluate(tints, '#d77869'); assert.equal(onScreen.is, onScreen.want, 'as a learner, a bubble takes the colour of the worksheet’s level');

  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const print = page.getByRole('dialog').last(); await print.getByRole('checkbox', { name: 'Learner A', exact: true }).waitFor();
  assert.equal(await print.getByRole('checkbox', { name: /^Learner/ }).count(), 2, 'one tick for each learner'); await shot('3-print');
  await page.goto(`${base}/resource-hub?activity=${made.number}`);
  await page.locator('.hb-pv').getByRole('button', { name: 'Add to a class', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add to Demo class' }); await add.waitFor({ timeout: 20000 });
  await add.getByRole('button', { name: 'Add to Demo class', exact: true }).click(); await add.getByRole('heading', { name: 'It’s in Demo class' }).waitFor({ timeout: 20000 });
  const lessonAt = () => page.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), [path] = Object.entries(fs).filter(([k, v]) => /^classes\/[^/]+\/items\/[^/]+$/.test(k) && /^Two trees/.test(v.title ?? '')).sort((a, b) => (b[1].createdAt ?? 0) - (a[1].createdAt ?? 0))[0], [, c, , i] = path.split('/'); return { c, i, tasks: Object.entries(fs).filter(([k]) => k.startsWith(path + '/tasks/') && k.split('/').length === 6).map(([k, v]) => ({ id: k.split('/')[5], family: v.family ?? '', variant: v.variant ?? '', dist: v.dist ?? null })) }; });
  const placed = await lessonAt(), sets = Map.groupBy(placed.tasks.filter((t) => t.family), (t) => t.family);
  assert.deepEqual([placed.tasks.length, sets.size, [...sets.values()].map((s) => s.map((t) => t.variant).sort().join()).join('|')], [5, 2, 'Learner A,Learner B|Learner A,Learner B'], JSON.stringify(placed.tasks));
  await page.goto(`${base}/class/${placed.c}/lesson/${placed.i}`);
  await page.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click();
  await page.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Worksheet' }); await sheet.locator('.prv-desk[aria-busy="false"]').waitFor({ timeout: 40000 }); await shot('4-class-print');
  const inClass = await page.evaluate(() => [...document.querySelector('.prv-frame:not(.getting-ready)').contentDocument.querySelectorAll('.page')].map((p) => ({ letter: p.querySelector('.band h1 .vsign')?.textContent ?? '', beside: p.querySelectorAll('.ex-head .vsign').length, a: /Only A reads/.test(p.textContent), b: /Only B reads/.test(p.textContent) })).filter((p) => p.a || p.b));
  assert.deepEqual(inClass, [{ letter: 'A', beside: 0, a: true, b: false }, { letter: 'B', beside: 0, a: false, b: true }]);
  pass('a class it was added to prints the same two sheets');
  await page.goto(`${base}/class/${placed.c}/lesson/${placed.i}`); await page.locator('.task-list :is(.task-pick, button)', { hasText: 'Together' }).first().click(); await page.locator('.tbox.s-speech .bubble').first().waitFor();
  const mine = await page.evaluate(tints), ofClass = await page.evaluate(async (c) => (await import('/src/lib/themes.ts')).theme(JSON.parse(localStorage.mockfs)[`classes/${c}`].themeColor).accent, placed.c);
  assert.deepEqual([mine.is, mine.accent], [mine.want, ofClass], 'in a class, a bubble takes the class’s colour');
  pass('a speech bubble takes the colour of its worksheet or its class');

  // A worksheet that is only cards to cut out: nothing but the cards, unless a task says something or only some of it is printed.
  const cut = await page.evaluate(async () => {
    const [{ flattenTask }, { allVersionsHtml, worksheetHtml, worksheetsOf }] = await Promise.all([import('/src/lib/worksheet.ts'), import('/src/lib/worksheetHtml.ts')]);
    const card = (id) => ({ type: 'pickCard', attrs: { activityItemId: id, title: `Card ${id}`, cardType: 'information' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stay or go?' }] }] });
    const task = (v, instructions = '') => ({ kind: 'task', task: { ...flattenTask({ title: `Story ${v}`, instructions, print: { place: 'sheet' }, content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: `cut${v}`, kind: 'cue', settings: {} }, content: [card(`${v}1`), card(`${v}2`)] }] } }), id: `t${v}` } });
    const opts = { header: true, key: false, paper: 'A4', columns: 1, accent: '#5b8881' };
    return { both: allVersionsHtml('What now', [{ letter: 'A', items: [task('A')] }, { letter: 'B', items: [task('B')] }], opts), said: worksheetHtml('What now', [task('A', 'Take a card.')], opts), page: worksheetHtml('What now', [task('A')], { ...opts, sheets: [] }), two: worksheetHtml('What now', [task('A'), task('B')], opts), keys: worksheetsOf([task('A')]).length };
  });
  assert.equal(cut.keys, 1);
  const only = await pagesOf(page, cut.both);
  assert.deepEqual(only.map((p) => [/^Story A/.test(p.heading) || /^Story B/.test(p.heading), p.letter, /Stay or go\?/.test(p.body), /Worksheet \d|One set for your group/.test(p.body)]), [[true, 'A', true, false], [true, 'B', true, false]], JSON.stringify(only));
  assert.equal((await pagesOf(page, cut.said)).length, 2, 'a task with an instruction keeps its page'); assert.equal((await pagesOf(page, cut.page)).length, 1, 'the page alone still prints when it is chosen');
  assert.match((await pagesOf(page, cut.two)).map((p) => p.body).join(), /Worksheet 1.*Worksheet 2/, 'two sets of cards keep their numbers');
  pass('a worksheet that is only cards prints the cards and no page about them');

  // One accent colour on a sheet: its numbers, speech bubbles and page number take the colour of its level, as its header does.
  const colours = await page.evaluate(async () => {
    const [{ sheetAccent, collectionLevelColour }, { hubSheetLook }] = await Promise.all([import('/src/lib/collectionHeader.ts'), import('/src/resourceHub/ResourceLessonPdf.ts')]);
    const pack = { title: 'Uncontrolled Practice', accent: '#529c9b', paperAccent: '#529c9b' };
    return { levels: ['A1', 'A2', 'B2'].map((level) => [hubSheetLook({ level, editorSections: [] }, pack).accent, collectionLevelColour(level)]), other: sheetAccent({ title: 'Quick starts', accent: '#111111', paperAccent: '#222222' }, 'A1') };
  });
  for (const [used, level] of colours.levels) assert.equal(used, level);
  assert.equal(new Set(colours.levels.map(([c]) => c)).size, 3); assert.equal(colours.other, '#222222', 'a collection without levels keeps its own colour');
  pass('a pack’s worksheet has one accent colour, its level’s');

  // Taught live: the teacher only says "In groups", and partners get different sheets, the same letter in every task.
  await page.goto(`${base}/class/${placed.c}/lesson/${placed.i}`);
  await page.locator('.mode-btn').click(); await page.getByRole('menuitemradio', { name: /Teaching/ }).click(); await page.locator('.live-panel').waitFor({ timeout: 20000 });
  for (const title of ['Step 1', 'Step 2']) {
    await page.locator('.task-list :is(.task-pick, button)', { hasText: title }).first().click(); await page.locator('.task-frame .task-title', { hasText: title }).waitFor();
    await page.locator('.cp-way').first().click(); await page.getByRole('option', { name: /^In groups/ }).first().click();
    await page.waitForFunction(({ c, i, title }) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith(`classes/${c}/items/${i}/tasks/`) && k.split('/').length === 6 && v.title === title).every(([, v]) => v.interaction === 'groups' && v.allowed?.length), { ...placed, tasks: undefined, title }, { timeout: 15000 });
  }
  await shot('5-live');
  const who = await page.evaluate(({ c, i }) => {
    const fs = JSON.parse(localStorage.mockfs), tasks = Object.entries(fs).filter(([k, v]) => k.startsWith(`classes/${c}/items/${i}/tasks/`) && k.split('/').length === 6 && /^Step/.test(v.title)).map(([k, v]) => ({ id: k.split('/')[5], ...v }));
    const main = tasks.find((t) => t.dist), groups = fs[`classes/${c}/groupSets/${main.dist.groupSetId}`].groups;
    return { groups: groups.map((g) => g.members), sheets: ['Step 1', 'Step 2'].map((s) => ['Learner A', 'Learner B'].map((v) => [...tasks.find((t) => t.title === s && t.variant === v).allowed].sort())) };
  }, placed);
  assert.deepEqual(who.sheets[0], who.sheets[1], 'a learner keeps one letter all through the lesson');
  for (const g of who.groups) assert.ok(who.sheets[0].every((of) => g.some((id) => of.includes(id))), 'each pair has both sheets between them');
  assert.equal(who.sheets[0][0].filter((id) => who.sheets[0][1].includes(id)).length, 0);
  pass('taught live in groups, partners get different sheets and keep their letter');
  assert.deepEqual(errors, []);
  console.log(`${checks} checks passed.`);
} finally { await browser?.close(); server?.kill(); }
