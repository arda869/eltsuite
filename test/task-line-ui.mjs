// AI at the foot of a task: the line that changes with the task, work written live in the task itself, then kept or put
// back; and what an empty task could be. Journeys of test/smoke.mjs.
//   BASE_URL=http://localhost:7131 node test/task-line-ui.mjs [part of a name…]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { lesson } from './interaction-live.mjs';
import { runJourneys, until } from './minigame-play.mjs';
import { device } from './phone-teacher.mjs';

const t = (text) => ({ type: 'text', text }), p = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? t(x) : x)) });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } }), numbered = (...rows) => ({ type: 'orderedList', content: rows.map((r) => ({ type: 'listItem', content: [r] })) });
export const half = { id: 'half', title: 'A weekend by the lake', instructions: 'Complete each sentence with one verb in the past simple.', content: [numbered(p('Last weekend we ', gap('g1', 'drove', 'went'), ' to a quiet lake in the hills.'), p('We ', gap('g2', 'left'), ' home early on Saturday morning.'), p())] };
export const before = { id: 'read', title: 'Two weekends away', instructions: 'Read the text. Which weekend sounds better to you?', content: [p('Mina and her brother drove to a lake and put up a small tent. It rained all night, but in the morning the sun came out and they caught two fish.')] };
export const after = { id: 'tell', title: 'My best weekend', instructions: 'Tell your partner about a weekend you remember.', content: [p('Say where you went, who you were with and what you did.')] };
export const empty = { id: 'empty', title: 'New task', instructions: '', content: [{ type: 'paragraph' }] };
export const whole = { id: 'whole', title: 'Rain on the tent', instructions: 'Complte the sentences with the past simple.', content: [numbered(p('It ', gap('w1', 'rained'), ' all night, so we stayed inside the tent.'), p('My brother ', gap('w2', 'caught'), ' two fishes in the morning.'), p('We ', gap('w3', 'cooked', 'ate'), ' them for breakfast.'), p('Everybody ', gap('w4', 'was'), ' happy becuase the sun came out.'), p('On Sunday we ', gap('w5', 'drove'), ' home.'))] };
const word = (item, part) => `content/content/0/content/${item}/content/0/content/${part}/text`;
export const checkReply = { check: { fixes: [{ path: 'instructions', find: 'Complte', put: 'Complete', why: 'Spelling' }, { path: word(1, 2), find: 'fishes', put: 'fish', why: 'Plural of “fish”' }, { path: word(3, 2), find: 'becuase', put: 'because', why: 'Spelling' }], remarks: [{ note: 'Question 3 has several right answers: “had” and “fried” also work here.', change: 'Change question 3 so that only one verb fits.' }] } };
export async function open(T, d, BASE, id) { await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}`); if (T.viewportSize().width < 640) await T.getByRole('button', { name: 'Edit', exact: true }).tap({ timeout: 60000 }); await T.locator('.frame-body .ProseMirror').first().waitFor({ timeout: 60000 }); }
/** Agreed to AI, with these stand-ins for what the model sends. */
export const agree = (T, set = {}) => T.evaluate((set) => { const fs = JSON.parse(localStorage.mockfs); fs['aiAgreements/teacher1'] = { answer: 'yes', v: 1 }; fs['aiPilot/teacher1'] = { enabled: true }; localStorage.mockfs = JSON.stringify(fs); for (const k of Object.keys(localStorage)) if (/^mock(Help|Suggest|Live)/.test(k)) delete localStorage[k]; for (const [k, v] of Object.entries(set)) localStorage[k] = typeof v === 'string' ? v : JSON.stringify(v); }, set);

const line = (T) => T.locator('.task-line'), names = (T) => line(T).locator('[data-do]').evaluateAll((l) => l.map((b) => b.dataset.do));
const button = (T, name) => T.getByRole('button', { name, exact: true }), place = (T) => T.locator('.in-place');
const task = (T, d, id) => T.evaluate(async ({ d, id }) => { const { readTaskWhole } = await import('/test/task-whole.ts'); return readTaskWhole(d.classId, d.itemId, id); }, { d, id });
const words = (n) => (n?.text ?? '') + (n?.content ?? []).map(words).join(' ');
const asked = (T) => T.evaluate(() => JSON.parse(localStorage.mockHelpAsked ?? '[]')), suggested = (T) => T.evaluate(() => JSON.parse(localStorage.mockSuggestions ?? '[]'));
const ready = (T, name = 'Keep the changes') => button(T, name).waitFor({ timeout: 60000 });

async function finish({ p: T, demo: d }, BASE) {
  await lesson(T, d, [before, half, after]); await agree(T, { mockLive: 'auto', mockLiveSpeed: '4' }); await open(T, d, BASE, 'half');
  await button(T, 'Finish this task').waitFor(); assert.deepEqual(await names(T), ['finish']);
  const box = await line(T).boundingBox();
  // It is read, then written where the task is. Nothing is in the lesson yet, and its tools wait.
  await button(T, 'Finish this task').click(); await place(T).waitFor(); await T.getByText('Reading how you started…').waitFor(); await T.getByText('Writing the rest…').waitFor();
  assert.ok(await T.locator('.lesson-tools-row').first().evaluate((x) => x.hasAttribute('inert')), 'the tools of the hidden task still work');
  await ready(T); const page = await place(T).innerText(); for (const w of ['our tent next to a small lake', 'home tired and happy']) assert.ok(page.includes(w), w);
  assert.ok(await place(T).locator('ins.ai-live-fresh').count() > 3, 'what is new is not marked'); assert.equal(await place(T).locator('.ai-live-body li').count(), 6, 'the empty question was left standing');
  assert.ok(!words((await task(T, d, 'half')).content).includes('tent'), 'it was saved before it was kept');
  // Another task and back: the work is still there. Then a further change in the small box, by keyboard.
  await T.locator('.task-list .task-row').filter({ hasText: 'My best weekend' }).click(); await place(T).waitFor({ state: 'detached' }); await T.locator('.task-list .task-row').filter({ hasText: 'A weekend by the lake' }).click(); await ready(T);
  await T.getByLabel('What should change?').fill('Only two more questions'); await T.keyboard.press('Enter'); await T.getByText('Reading how you started…').or(T.getByText('Writing the rest…')).first().waitFor(); await ready(T);
  const [one, two] = await asked(T); assert.equal(two.basedOn, one.requestId); assert.equal(two.direction, 'Only two more questions');
  // The old task back, whole; then again, kept, and undone in one step.
  await button(T, 'Put the old task back').click(); await place(T).waitFor({ state: 'detached' }); assert.equal(await T.locator('.frame-body .gap, .frame-body [data-type=gap], .frame-body .ProseMirror li').count() > 0, true); assert.ok(!(await T.locator('.frame-body').innerText()).includes('tent'));
  assert.ok(Math.abs((await line(T).boundingBox()).y - box.y) < 1, 'the line moved');
  await button(T, 'Finish this task').press('Enter'); await ready(T); await button(T, 'Keep the changes').press('Enter'); await place(T).waitFor({ state: 'detached' });
  await until(T, 'it is not saved', async () => words((await task(T, d, 'half')).content).includes('tent next to a small lake'));
  const kept = await task(T, d, 'half'); assert.ok(words(kept.content).includes('Last weekend we'), 'the teacher’s own words went'); assert.ok(Object.values(kept.key).some((k) => k.answers?.includes('pitched')), 'the answers did not come with it');
  await T.keyboard.press('Escape'); await T.locator('.frame-body .ProseMirror').last().click(); await T.keyboard.press('Control+z');
  await until(T, 'one Undo does not take it back', async () => !words((await task(T, d, 'half')).content).includes('tent'));
}

async function keyThenCheck({ p: T, demo: d }, BASE) {
  const bare = { ...whole, id: 'bare', content: [numbered(...whole.content[0].content.map((li) => ({ type: 'paragraph', content: li.content[0].content.map((x) => (x.type === 'gap' ? { ...x, attrs: { ...x.attrs, answers: x.attrs.id === 'w1' ? ['rained'] : [] } } : x)) })))] };
  await lesson(T, d, [before, bare, whole]); await agree(T, { mockLive: 'auto', mockLiveSpeed: '20', mockHelp: checkReply }); await open(T, d, BASE, 'bare');
  await button(T, 'Make the answer key').waitFor(); assert.ok((await names(T)).length <= 3); assert.ok(!(await names(T)).includes('finish'));
  await button(T, 'Make the answer key').click(); await ready(T); assert.equal(await place(T).locator('.ai-live-fresh').count(), 4, 'the four new answers are not marked');
  await button(T, 'Keep the changes').click(); await until(T, 'the answers are not saved', async () => Object.values((await task(T, d, 'bare')).key).filter((k) => k.answers?.length).length === 5);
  assert.deepEqual((await task(T, d, 'bare')).key.w1.answers, ['rained'], 'the teacher’s own answer changed'); await until(T, 'the key is offered again', async () => !(await names(T)).includes('key'));
  // Read through: each correction is kept or left out, and a note can be put right.
  await open(T, d, BASE, 'whole'); await button(T, 'Check this task').click(); await ready(T); await T.getByText('3 corrections and 1 note.').waitFor();
  await T.getByRole('checkbox', { name: /fishes/ }).press('Space'); await T.getByText('2 corrections and 1 note.').waitFor(); assert.ok((await place(T).locator('.ai-live-body').innerText()).includes('fishes')); assert.equal(await place(T).locator('.ai-live-body del').filter({ hasText: 'fishes' }).count(), 0);
  await button(T, 'Keep the changes').click(); await until(T, 'the corrections are not saved', async () => { const x = await task(T, d, 'whole'); return x.instructions.startsWith('Complete ') && words(x.content).includes('because the sun') && words(x.content).includes('two fishes'); });
  await T.waitForTimeout(1800); assert.ok(!(await names(T)).includes('check'), 'it is offered again for the same words');
  await T.locator('.frame-body .ProseMirror li').last().click(); await T.keyboard.press('End'); await T.keyboard.type(' We were very tired.'); assert.ok(!(await names(T)).includes('check'), 'the line changes while the teacher writes'); await until(T, 'a changed task can’t be checked', async () => (await names(T)).includes('check'));
  // Nothing to correct is said plainly, with one way on.
  await T.evaluate(() => { localStorage.mockHelp = JSON.stringify({ check: { fixes: [], remarks: [] } }); }); await button(T, 'Check this task').click(); await T.getByText('We read this task through and found nothing to change.').waitFor(); assert.equal(await button(T, 'Keep the changes').count(), 0); await button(T, 'Back to the task').click(); await place(T).waitFor({ state: 'detached' });
  // It can't be finished: the task is as it was, and can be tried again.
  await T.locator('.frame-body .ProseMirror li').last().click(); await T.keyboard.press('End'); await T.keyboard.type(' Very.'); await until(T, 'not offered', async () => (await names(T)).includes('check'));
  await T.evaluate(() => { localStorage.mockHelpFail = '1'; }); await button(T, 'Check this task').click(); await place(T).getByRole('alert').waitFor(); await button(T, 'Back to the task').click(); await place(T).waitFor({ state: 'detached' });
}

async function whileOthersWrite({ p: T, ctx, demo: d }, BASE) {
  await lesson(T, d, [before, half]); await agree(T, { mockLive: 'auto', mockLiveSpeed: '20' }); await open(T, d, BASE, 'half'); await button(T, 'Finish this task').click(); await ready(T);
  // A colleague changes the first sentence while the teacher is deciding: both stay.
  const other = (find, put) => T.evaluate(async ({ d, find, put }) => { const { doc, getDoc, updateDoc } = await import('/test/mock/firestore.ts'), ref = doc({}, `classes/${d.classId}/items/${d.itemId}/tasks/half`), was = (await getDoc(ref)).data(); await updateDoc(ref, { content: JSON.parse(JSON.stringify(was.content).replace(find, put)), instructions: was.instructions }); }, { d, find, put });
  await other('to a quiet lake', 'to a small quiet lake'); await T.waitForTimeout(500); await button(T, 'Keep the changes').click(); await place(T).waitFor({ state: 'detached' });
  await until(T, 'one of the two was lost', async () => { const w = words((await task(T, d, 'half')).content); return w.includes('small quiet lake') && w.includes('our tent next'); });
  // Closed half way: the old task.
  await lesson(T, d, [before, half]); await agree(T, { mockLive: 'auto' }); await open(T, d, BASE, 'half'); await button(T, 'Finish this task').click(); await T.getByText('Writing the rest…').waitFor(); await T.reload(); await button(T, 'Finish this task').waitFor({ timeout: 60000 }); assert.ok(!words((await task(T, d, 'half')).content).includes('tent'));
  // Stop: the old task too.
  await button(T, 'Finish this task').click(); await T.getByText('Writing the rest…').waitFor(); await T.keyboard.press('Escape'); await button(T, 'Stop').click({ timeout: 500 }).catch(() => {}); await place(T).waitFor({ state: 'detached' }); assert.ok(!words((await task(T, d, 'half')).content).includes('tent'));
}

async function version({ p: T, demo: d }, BASE) {
  await lesson(T, d, [before, whole, after]); await agree(T, { mockLive: 'auto', mockLiveSpeed: '20' }); await open(T, d, BASE, 'whole');
  // The interaction is chosen for the teacher a moment after the task opens: the task is compared from then on.
  await until(T, 'no interaction was chosen', async () => (await task(T, d, 'whole')).interactionBy === 'auto'); const was = await task(T, d, 'whole');
  await button(T, 'Make an easier or harder version').click(); await button(T, 'Make an easier version').waitFor(); await T.keyboard.press('Escape'); await button(T, 'Make an easier or harder version').waitFor();
  await button(T, 'Make an easier or harder version').click(); await button(T, 'Make an easier version').click(); await ready(T, 'Keep this version'); await place(T).getByText('Easier version').waitFor();
  await button(T, 'Leave this version out').click(); await place(T).waitFor({ state: 'detached' }); assert.deepEqual(await task(T, d, 'whole'), was);
  await button(T, 'Make an easier or harder version').click(); await button(T, 'Make a harder version').click(); await ready(T, 'Keep this version'); await button(T, 'Keep this version').click(); await place(T).waitFor({ state: 'detached', timeout: 30000 });
  await until(T, 'the version is not beside the task', async () => (await task(T, d, 'whole')).variants?.length === 1); assert.deepEqual((({ title, instructions, content, key }) => ({ title, instructions, content, key }))(await task(T, d, 'whole')), (({ title, instructions, content, key }) => ({ title, instructions, content, key }))(was), 'the task itself changed');
  await open(T, d, BASE, 'whole'); await T.waitForTimeout(800); assert.ok(!(await names(T)).includes('version'), 'offered again with a version there');
}

async function suggestions({ p: T, demo: d }, BASE) {
  await lesson(T, d, [before, half, empty, after]); await agree(T, { mockLive: 'auto', mockLiveSpeed: '20' }); await open(T, d, BASE, 'empty');
  const cards = T.locator('button.task-ideas__card'); await cards.first().waitFor(); assert.equal(await cards.count(), 3); assert.equal(await T.locator('.lesson-start__card').count() > 2, true, 'the usual ways to start went'); assert.equal(await line(T).count(), 0);
  const [sent] = await suggested(T); assert.deepEqual(sent.before.map((x) => x.title), ['Two weekends away', 'A weekend by the lake']); assert.deepEqual(sent.after.map((x) => x.title), ['My best weekend']);
  for (const name of await T.evaluate((c) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${c}/learners/`)).map(([, v]) => v.displayName), d.classId)) assert.ok(!JSON.stringify(sent).includes(name), 'a learner’s name was sent');
  // Back and forth: never asked again. A neighbour that changed: once more.
  const row = (name) => T.locator('.task-list .task-row').filter({ hasText: name }).click();
  await row('My best weekend'); await row('New task'); await cards.first().waitFor(); assert.equal((await suggested(T)).length, 1, 'asked again');
  // The window that makes a task has its own ideas: these are out of sight while it is open, and the page doesn't move.
  const start = T.locator('.lesson-start__card').filter({ hasText: 'Make a task with AI' }), from = async () => (await start.boundingBox()).y - (await cards.first().boundingBox()).y, one = await from(), dialog = T.getByRole('dialog', { name: 'Make a task with AI', exact: true });
  await start.click(); await dialog.getByText('Ideas for this lesson').waitFor(); assert.equal(await cards.first().isVisible(), false, 'two sets of ideas at once'); assert.ok(Math.abs(await from() - one) < 1, 'the page moved');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click(); await dialog.waitFor({ state: 'detached' }); await cards.first().waitFor();
  await T.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click(); await T.getByRole('menuitem', { name: /^Make a task with AI/ }).first().click(); await dialog.getByText('Ideas for this lesson').waitFor(); assert.equal(await cards.first().isVisible(), false); await dialog.getByRole('button', { name: 'Close', exact: true }).click(); await dialog.waitFor({ state: 'detached' });
  assert.match(await cards.first().evaluate((el) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? ''), /^Uses /, 'a press uses AI, and nothing says how much');
  // Pressing one writes the task there; it can be left empty, or kept.
  await cards.first().click(); await ready(T, 'Keep this task'); await button(T, 'Leave it empty').click(); await cards.first().waitFor(); assert.equal(words((await task(T, d, 'empty')).content).trim(), '');
  await cards.nth(1).click(); await ready(T, 'Keep this task'); const [, job] = await asked(T); assert.equal(job.mode, 'next'); assert.equal(job.inPlace, true); assert.equal(job.howMany, 1); assert.equal(job.minutes, undefined, 'the length is decided from what was asked'); assert.match(job.direction, /one mistake/);
  await button(T, 'Keep this task').click(); await until(T, 'the task is not there', async () => { const x = await task(T, d, 'empty'); return x.title === 'What do they mean?' && words(x.content).includes('twelve lamps') && Object.values(x.key).filter((k) => k.answers?.length).length >= 3; });
  await until(T, 'the cards stay on a full task', async () => await cards.count() === 0);
  // Hidden: nothing is asked. Failing or slow: they simply don't come.
  await lesson(T, d, [before, { ...empty, id: 'empty2' }]); await agree(T); await open(T, d, BASE, 'empty2'); await cards.first().waitFor(); await button(T, 'Hide these').click(); await cards.first().waitFor({ state: 'detached' }); await agree(T); await T.reload(); await T.locator('.frame-body .ProseMirror').first().waitFor(); await T.waitForTimeout(1500); assert.equal((await suggested(T)).length, 0, 'asked although they are hidden');
  await T.evaluate(() => { for (const k of Object.keys(localStorage)) if (/start.*hid|hid.*start/i.test(k)) delete localStorage[k]; });
}

async function notHere({ p: T, ctx, demo: d }, BASE) {
  await lesson(T, d, [before, half, empty]); await agree(T);
  // “Not now”, or no answer yet: nothing at all is sent, by the suggestions or by a press.
  await T.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); delete fs['aiAgreements/teacher1']; localStorage.mockAiAsk = 'on'; localStorage.mockfs = JSON.stringify(fs); });
  await open(T, d, BASE, 'empty'); await T.waitForTimeout(2000); assert.equal((await suggested(T)).length, 0); assert.equal(await T.locator('.task-ideas').count(), 0);
  await open(T, d, BASE, 'half'); await button(T, 'Finish this task').click(); await button(T, 'Not now').click(); await place(T).waitFor({ state: 'detached' }); assert.equal((await asked(T)).length, 0, 'something was sent');
  // AI off for this teacher: no line.
  await T.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['aiPilot/teacher1'] = { enabled: false }; localStorage.mockfs = JSON.stringify(fs); }); await open(T, d, BASE, 'half'); await T.waitForTimeout(1200); assert.equal(await line(T).count(), 0); await agree(T);
  // As a learner, on paper and while teaching there is none; and never for a learner.
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=half&teach=1`); await T.locator('.lesson-layout.teaching').waitFor({ timeout: 60000 }); await T.waitForTimeout(800); assert.equal(await T.locator('.task-line, .task-ideas').count(), 0);
}

async function inAFile({ p: T }, BASE) {
  await agree(T, { mockLive: 'auto', mockLiveSpeed: '20' });
  await T.evaluate(async ({ half, whole, empty }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'sharedDocs/line-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Weekends', kind: 'lesson', standaloneLesson: true, docKey: 'k', members: {}, memberIds: [] }); for (const [i, t] of [half, whole, empty].entries()) await setDoc(doc({}, 'sharedDocs/line-file/tasks/' + t.id), { order: i, kind: 'task', title: t.title, instructions: t.instructions, content: { type: 'doc', content: t.content } }); }, { half, whole, empty });
  const rows = T.locator('.task-list .task-row'), go = async (name) => rows.filter({ hasText: name }).first().click(), has = (w) => until(T, w + ' is not saved', () => T.evaluate((w) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith('sharedDocs/line-file/tasks/') && JSON.stringify(v).includes(w)), w));
  await T.goto(`${BASE}/doc/line-file`); await go('A weekend by the lake'); await button(T, 'Finish this task').click(); await ready(T); await button(T, 'Keep the changes').click(); await has('our tent next to a small lake');
  await go('Rain on the tent'); await button(T, 'Make an easier or harder version').click(); await button(T, 'Make an easier version').click(); await ready(T, 'Keep this version'); await button(T, 'Keep this version').click(); await rows.filter({ hasText: 'Supported · Rain on the tent' }).waitFor();
  await go('New task'); await T.locator('button.task-ideas__card').first().click(); await ready(T, 'Keep this task'); await button(T, 'Keep this task').click(); await has('twelve lamps');
}

async function onPhone(s, BASE, axe) {
  const { p: T0, demo: d } = s; await lesson(T0, d, [before, half, whole, empty]); await agree(T0, { mockLive: 'auto', mockLiveSpeed: '20', mockHelp: checkReply }); const T = await device({ errors: [], ...s }, 390, 844);
  await open(T, d, BASE, 'whole'); await button(T, 'Check this task').waitFor(); for (const b of await line(T).locator('button').all()) { const x = await b.boundingBox(); assert.ok(x.height >= 44 && x.width >= 44 && x.x + x.width <= 390, 'too small for a thumb, or off the screen'); }
  // Pressed while the cursor is in the task: the first press works.
  await T.locator('.frame-body .ProseMirror li').first().tap(); await button(T, 'Check this task').tap(); await ready(T); const small = await place(T).locator('.in-place__bar button, .in-place__fixes label').evaluateAll((l) => l.map((x) => x.getBoundingClientRect()).filter((r) => r.height && (r.height < 38 || r.right > innerWidth)).length); assert.equal(small, 0); assert.equal(await T.locator('.wbar:visible').count(), 0, 'the writing bar stands over it');
  if (typeof axe === 'function') await axe(T, 'task checked on a phone'); await button(T, 'Keep the changes').tap(); await until(T, 'not saved', async () => (await task(T, d, 'whole')).instructions.startsWith('Complete ')); await T.locator('.wbar').waitFor();
  await T.context().close();
}

export const taskLineJourneys = {
  'AI in a task: finished live in its place, changed again, put back, kept and undone': finish,
  'AI in a task: the answer key, and a check whose corrections are kept one by one': keyThenCheck,
  'AI in a task: what a colleague writes meanwhile stays, and a closed page leaves the old task': whileOthersWrite,
  'AI in a task: an easier or harder version beside the task, which never changes': version,
  'AI in a task: suggestions for an empty task, asked once and made with one press': suggestions,
  'AI in a task: nothing is sent before a teacher agrees, and the line stays out of a lesson being taught': notHere,
  'AI in a task: the same in a lesson of My Files': inAFile,
  'AI in a task: on a phone, one press works while writing': onPhone,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(taskLineJourneys);
