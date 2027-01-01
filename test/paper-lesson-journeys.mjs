// A lesson taught on paper, from making it to printing it: bingo for the class, pages for learners and for the teacher, page
// breaks with Undo and Redo, slides that keep a partner's card secret, and a page imported with its key. Journeys of
// test/smoke.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { world } from './next-lesson-journeys.mjs';

const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  const { width, height } = p.viewportSize(), cdp = await p.context().newCDPSession(p), sharp = (deviceScaleFactor) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await sharp(2); await p.waitForTimeout(700); const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64')); await sharp(1);
};
const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const tasksOf = (p, lesson) => p.evaluate((lesson) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.includes(`/items/${lesson}/tasks/`) && k.split('/').length === 6).map(([k, v]) => ({ id: k.split('/')[5], ...v })), lesson);

/** “At the café”, a lesson on paper for a class of fourteen: two cards, a bingo and a text. */
async function cafe(s) {
  const d = await world(s, `
    Object.assign(fs[C], { learnerCount: 14 });
    Object.assign(fs[C + '/items/old'], { title: 'At the café', mode: 'printouts', schedule: null, taskCount: 3 });
    const P = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }), doc = (...content) => ({ type: 'doc', content });
    const item = (id, title, text) => ({ type: 'activityItem', attrs: { id, title }, content: [P(text)] });
    const task = (id, order, title, instructions, content) => { fs[C + '/items/old/tasks/' + id] = { kind: 'task', title, instructions, content, order, hidden: false, locked: false }; };
    task('talk', 0, 'Two cafés', 'Work in pairs. Ask and answer, then choose a café.', doc({ type: 'communicativeActivity', attrs: { id: 'cards', kind: 'cue', instruction: '', settings: { useful: 'How much is…?\\nDoes it have…?' } }, content: [item('a', 'Card A', 'The Blue Door: soup is four pounds, and it closes at six.'), item('b', 'Card B', 'Green Street: cake is three pounds, and it has a garden.')] }));
    task('read', 1, 'Read the menu', 'Read the menu and choose your lunch.', doc(P('Soup of the day, a cheese sandwich or a green salad.'), P('Coffee, tea or orange juice.'), { type: 'paragraph', content: [{ type: 'text', text: 'The soup costs ' }, { type: 'gap', attrs: { id: 'price', answers: ['four'] } }, { type: 'text', text: ' pounds.' }] }));
    task('end', 2, 'Write about a café', 'Write about a café you like.', doc(P('My favourite café is near my house.')));`);
  await s.p.setViewportSize({ width: 1440, height: 900 });
  await s.p.evaluate(() => localStorage.setItem('ll.sheetView', '1'));
  return d;
}
const openLesson = async (s, BASE, d) => { await s.p.goto(`${BASE}/class/${d.classId}/lesson/old`); await s.p.locator('.task-row').filter({ hasText: 'Read the menu' }).waitFor(); };

async function bingo(s, BASE, axe) {
  const { p } = s, d = await cafe(s); await openLesson(s, BASE, d);
  await p.locator('.task-row').filter({ hasText: 'Write about a café' }).first().click();
  const field = p.locator('.task-editor .ProseMirror').last(); await field.getByText('My favourite café').click(); await p.keyboard.press('End'); await p.keyboard.press('Enter');
  await p.keyboard.type('/bingo'); await p.locator('.slash-menu, [role=listbox]').getByText('Bingo', { exact: false }).first().waitFor(); await p.keyboard.press('Enter');
  const card = p.locator('.ca-typing-look .ca-bingo').first(); await card.waitFor();
  const wide = () => card.evaluate((e) => e.getBoundingClientRect().width); await until(p, 'the card is squashed', async () => { const w = await wide(); return w > 220 || w; }); assert.equal(await card.getByText('park', { exact: true }).isVisible(), true); assert.equal(await p.locator('.ca-typing-look .fb-pager').count(), 0, 'all of the card at once');
  // The number of cards is at the top, and starts with the class.
  const many = p.getByLabel('Number of printed cards'); await many.waitFor(); assert.equal(await many.inputValue(), '14');
  assert.equal(await p.getByRole('button', { name: /^More settings/ }).getAttribute('aria-expanded'), 'false'); await p.waitForTimeout(500);
  await pic(p, 'bingo-on-paper-computer');
  await axe(p, 'Bingo in a lesson on paper');
  // A word is typed on the card itself, as the pane says.
  await p.getByText('Click any word on the activity to type on it.').waitFor(); await p.locator('.ca-part[aria-label*="ord"]').first().click(); await p.locator('.ca-part-edit').waitFor(); await p.keyboard.press('Escape');
  // Ctrl+P opens Print from the pane too.
  await many.fill('16'); await p.keyboard.press('ControlOrMeta+p');
  const w = p.getByRole('dialog', { name: 'Worksheet' }); await w.waitFor();
  const size = () => w.evaluate((e) => [e.offsetWidth, e.offsetHeight]), was = await size(), which = w.getByRole('radiogroup', { name: 'Which pages to print' });
  const count = (sel) => w.locator('.prv-frame:not(.getting-ready)').evaluate((f, sel) => f.contentDocument.querySelectorAll(sel).length, sel), teachers = () => count('.page.key-page, .page:has(.key)'), all = () => count('.page');
  await until(p, 'no pages', async () => ((await all()) > 1 && (await teachers()) > 0) || [await all(), await teachers()]);
  const every = await all(), mine = await teachers();
  await which.getByRole('radio', { name: 'Learners’', exact: true }).click(); await until(p, 'the learners’ pages', async () => (await teachers()) === 0 && (await all()) === every - mine || [await teachers(), await all(), every, mine]);
  await which.getByRole('radio', { name: 'Yours', exact: true }).click(); await until(p, 'the teacher’s pages', async () => (await all()) === mine && (await teachers()) === mine || [await teachers(), await all(), every, mine]);
  assert.deepEqual(await size(), was, 'the window keeps its size'); await axe(p, 'Print: only the teacher’s pages'); await pic(p, 'print-pages-computer');
}

async function breaks(s, BASE) {
  const { p } = s, d = await cafe(s), menu = p.locator('.ctx-menu'), row = (name) => p.locator('.task-list .task-row').filter({ hasText: name }).first(); await openLesson(s, BASE, d);
  const has = async () => (await tasksOf(p, 'old')).find((t) => t.id === 'read')?.print?.breakBefore ?? null;
  await row('Read the menu').click(); await row('Read the menu').click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Start on a new page', exact: true }).click();
  await until(p, 'no page break', async () => (await has()) === 'page');
  const undo = p.locator('.row-undo button').first(), redo = p.locator('.row-undo').getByRole('button', { name: 'Redo', exact: true });
  await undo.click(); await until(p, 'Undo left the break', async () => (await has()) === null);
  await redo.click(); await until(p, 'Redo did not bring it back', async () => (await has()) === 'page');
  await undo.click(); await until(p, 'Undo after Redo', async () => (await has()) === null);
  const versions = async () => (await tasksOf(p, 'old')).filter((t) => t.variant === 'B').length;
  await row('Read the menu').click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Make Version B' }).click(); await until(p, 'no Version B', async () => (await versions()) === 1);
  await undo.click(); await until(p, 'Undo left Version B', async () => (await versions()) === 0);
  await redo.click(); await until(p, 'Redo did not bring Version B back', async () => (await versions()) === 1);
}

async function slides(s, BASE, axe) {
  const { p } = s, d = await cafe(s); await openLesson(s, BASE, d);
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: /^PowerPoint/ }).click();
  const w = p.getByRole('dialog', { name: 'PowerPoint' }); await w.locator('.sld-list li').nth(2).waitFor({ timeout: 30000 });
  const said = (await w.locator('.sld-list svg text, .sld-list svg foreignObject').allTextContents()).join(' '); assert.ok(!/soup is four pounds|cake is three pounds/.test(said), 'a partner’s card is on a slide'); assert.match(said.replace(/\s+/g, ' '), /Look at your card\. Don’t show it to anyone\./);
  await w.getByText('Partners have different parts, so they aren’t on the slides.', { exact: false }).waitFor();
  await w.getByRole('button', { name: 'Next slide' }).click(); await p.waitForTimeout(600); await pic(p, 'powerpoint-cards-computer'); await axe(p, 'PowerPoint: cards stay on paper');
  // The plan for an observer calls two cards pair work.
  const way = await p.evaluate(async (k) => { const { patternsOf } = await import('/src/lib/lessonPlan.ts'); return patternsOf(JSON.parse(localStorage.mockfs)[k]); }, `classes/${d.classId}/items/old/tasks/talk`); assert.deepEqual(way, ['L–L']);
}

async function importing(s, BASE, axe) {
  const { p } = s, d = await cafe(s);
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  await openLesson(s, BASE, d); await p.locator('.task-insert').last().locator('summary').click(); await p.getByRole('tab', { name: 'Import a task' }).last().click();
  const w = p.getByRole('dialog', { name: 'Import a task' });
  await w.getByLabel('Upload existing materials').setInputFiles({ name: 'Invitation.txt', mimeType: 'text/plain', buffer: Buffer.from('Read the invitation. The party is on Saturday.') });
  await w.getByRole('button', { name: 'Next: mark the part' }).click(); await w.getByLabel('I have permission to use and adapt these materials.').check(); await w.getByRole('button', { name: 'Make the task' }).click();
  const key = w.getByRole('region', { name: 'Answer key', exact: true }); await key.getByText('Saturday').waitFor({ timeout: 30000 });
  const rest = w.locator('.mi-rest').first(); assert.equal(await rest.evaluate((e) => e.open), false, 'everything else is folded');
  assert.ok(!/inline|Source check|recreation/i.test(await w.innerText())); await pic(p, 'import-check-computer'); await axe(p, 'Import a task: the task and its key');
  // One press: nothing needs another look, and its minutes are in the lesson's plan.
  await w.getByRole('button', { name: 'Add to the lesson' }).click(); await w.waitFor({ state: 'detached', timeout: 30000 });
  await until(p, 'no minutes in the plan', async () => { const plan = await p.evaluate((C) => JSON.parse(localStorage.mockfs)[`classes/${C}/items/old/private/plan`], d.classId); const all = Object.values(plan?.stages ?? {}); return (all.length === 1 && all[0].minutes > 0) || JSON.stringify(plan ?? null); });
}

export const paperLessonJourneys = {
  'On paper: bingo has room, a card for each learner, and Print has the learners’ pages and the teacher’s apart': bingo,
  'On paper: a new page from the task list, and Redo after Undo for a page break and Version B': breaks,
  'On paper: a partner’s card is never on a slide, and two cards are pair work in the plan': slides,
  'On paper: an imported task is shown with its key and added with one press': importing,
};
