// A task's Interaction, from an empty new task to a lesson: chosen for the teacher, changed, questioned and kept; and in a
// lesson nobody is stopped by it, or left with nobody to work with. Journeys of test/smoke.mjs.
//   BASE_URL=http://localhost:5197 node test/interaction-live.mjs [part of a name…]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { runJourneys, until } from './minigame-play.mjs';
import { device, teachOnPhone } from './phone-teacher.mjs';

const sentence = (id) => ({ type: 'paragraph', content: [{ type: 'text', text: 'On Monday we ' }, { type: 'gap', attrs: { id, answers: ['went'] } }, { type: 'text', text: ' to the market.' }] });
const activity = (kind) => ({ activity: kind });
/** The lesson with these tasks only, and these groups of learners by first name. Tasks are made as the app makes them: with nothing chosen. */
export async function lesson(T, d, tasks, groups) {
  await T.evaluate(async ({ d, tasks, groups }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`;
    for (const k of Object.keys(fs)) if (['groupSets', 'answers', 'presence', 'activities', `items/${d.itemId}/tasks`].some((x) => k.startsWith(`${C}/${x}/`))) delete fs[k];
    const id = (first) => Object.entries(fs).find(([k, v]) => k.startsWith(`${C}/learners/`) && v.displayName.split(' ')[0] === first)[0].split('/').pop();
    if (groups) fs[`${C}/groupSets/mine`] = { name: 'My groups', createdAt: 1, groups: groups.map((g, i) => ({ id: 'g' + (i + 1), name: `Group ${i + 1}`, members: g.map(id) })) };
    localStorage.mockfs = JSON.stringify(fs);
    for (const [n, t] of tasks.entries()) {
      const node = t.activity && communicativeFixture(t.activity);
      if (node) node.attrs.id = 'act-' + t.id;
      await addTask(d.classId, d.itemId, n, 'task', { title: t.title, instructions: t.instructions ?? '', content: { type: 'doc', content: node ? [node] : t.content } }, { id: t.id });
      if (t.set) await setTaskFlags(d.classId, d.itemId, t.id, t.set);
    }
  }, { d, tasks, groups });
}
export const open = async (T, d, BASE, id) => { await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}`); await T.locator('.task-list .task-row').first().waitFor(); };
export const teach = async (T) => { await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); await T.locator('.live-panel').waitFor(); };
const saved = (T, d, id) => T.evaluate(({ d, id }) => JSON.parse(localStorage.mockfs)[`classes/${d.classId}/items/${d.itemId}/tasks/${id}`], { d, id });
const sets = (T, d) => T.evaluate((d) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${d.classId}/groupSets/`)).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), d);
export async function learner(ctx, BASE, d, name, task) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dev.html?as=${name}`); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`); await p.locator('.task-frame').first().waitFor();
  return p;
}
const cards = (T) => T.locator('.task-pane').getByRole('radiogroup', { name: 'Interaction', exact: true });
const shows = async (T, name) => (await cards(T).getByRole('radio', { checked: true }).allInnerTexts()).join() === name;

async function chosenForYou({ p: T, demo: d }, BASE, check) {
  const axe = typeof check === 'function' ? check : undefined;
  await T.setViewportSize({ width: 1440, height: 900 });
  await lesson(T, d, [
    { id: 'new', title: 'Your weekend', content: [sentence('n1'), sentence('n2')] },
    { id: 'talk', title: 'Lost property', instructions: 'Role play: one of you has lost a bag.', content: [sentence('t1')] },
    { id: 'old', title: 'An older task', content: [sentence('o1')] },
  ]);
  await T.evaluate((d) => { const fs = JSON.parse(localStorage.mockfs), t = fs[`classes/${d.classId}/items/${d.itemId}/tasks/old`]; delete t.interactionBy; localStorage.mockfs = JSON.stringify(fs); localStorage.mockInteractionWait = '1000000'; }, d);
  await open(T, d, BASE, 'new');
  // Nothing is chosen in a new task, and one quiet line says what happens if it stays that way.
  await cards(T).getByRole('radio').first().waitFor();
  assert.equal(await cards(T).getByRole('radio', { checked: true }).count(), 0, 'a new task starts with a way chosen');
  assert.deepEqual(await cards(T).getByRole('radio').allInnerTexts(), ['On their own', 'Pairs or groups', 'Whole class']);
  await T.locator('.task-pane').getByText('Choose one, or leave it and ELT Suite will choose for you.').waitFor();
  await axe?.(T, 'Task pane: Interaction with nothing chosen');
  // The instruction says pairs: chosen at once, with nothing sent anywhere.
  await T.evaluate(() => { delete localStorage.mockInteractionWait; delete localStorage.mockInteraction; });
  await T.locator('.instr-edit .ProseMirror, .task-instr .ProseMirror').first().click(); await T.keyboard.type('Work in pairs. Tell your partner.');
  await until(T, 'nothing is chosen for the teacher', async () => shows(T, 'Pairs or groups'));
  await T.locator('.task-pane').getByText('The instruction asks learners to work in pairs.').waitFor();
  await T.locator('.task-pane').getByText('Chosen for you.').waitFor();
  assert.equal((await saved(T, d, 'new')).interactionBy, 'auto'); assert.equal((await sets(T, d)).length, 0, 'choosing for the teacher made groups in the class');
  assert.equal(await T.evaluate(() => localStorage.mockInteraction ?? null), null, 'words were sent although the instruction says pairs');
  // The teacher's own choice: it stays, one line says another may be better, and keeping it ends the matter.
  await cards(T).getByRole('radio', { name: 'On their own' }).click();
  const line = T.locator('.task-pane .ix-suggest'); await line.waitFor();
  assert.match(await line.innerText(), /Working in pairs may be better here\. The instruction asks learners to work in pairs\./);
  assert.equal(await T.locator('.task-pane').getByText('Chosen for you.').count(), 0); assert.equal((await saved(T, d, 'new')).interaction, 'own');
  await axe?.(T, 'Task pane: another Interaction suggested');
  await line.getByRole('button', { name: 'Keep on their own' }).click(); await line.waitFor({ state: 'detached' });
  await T.reload(); await cards(T).getByRole('radio', { name: 'On their own', checked: true }).waitFor(); await T.waitForTimeout(1500); assert.equal(await line.count(), 0, 'a choice the teacher kept is questioned again');
  // The words don't say: they are sent, and nothing else is.
  await open(T, d, BASE, 'talk'); await until(T, 'the answer is not chosen', async () => (await saved(T, d, 'talk')).interaction === 'groups');
  const sent = JSON.parse(await T.evaluate(() => localStorage.mockInteraction)); assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0]).sort(), ['instruction', 'kinds', 'text', 'title', 'ways']);
  await until(T, 'the reason is not shown', async () => (await T.locator('.task-pane .ix-auto').innerText()).length > 20);
  // Another way than the one that is clearly right: said once, and changed with one press.
  await cards(T).getByRole('radio', { name: 'Whole class' }).click(); await line.waitFor({ timeout: 20000 }); await line.getByRole('button', { name: 'Change to pairs or groups' }).click();
  await until(T, 'the change is not saved', async () => { const t = await saved(T, d, 'talk'); return t.interaction === 'groups' && t.interactionBy === 'teacher'; });
  // An older task shows the way it has always had, and is not written to.
  const before = JSON.stringify(await saved(T, d, 'old'));
  await open(T, d, BASE, 'old'); await cards(T).getByRole('radio', { name: 'On their own', checked: true }).waitFor(); await T.waitForTimeout(5500);
  assert.equal(JSON.stringify(await saved(T, d, 'old')), before, 'an older task was changed by opening it');
}

async function neverWaits({ ctx, p: T, demo: d }, BASE) {
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.evaluate(() => { localStorage.mockInteractionWait = '6000'; });
  await lesson(T, d, [
    { id: 'first', title: 'Discuss this', instructions: 'Discuss the question.', content: [sentence('f1')] },
    { id: 'pairs', title: 'In pairs', instructions: 'Work in pairs.', content: [sentence('p1')] },
  ]);
  await open(T, d, BASE, 'first'); await teach(T);
  // At once, before any answer: the way its kind starts with. The answer that comes later moves nobody.
  await until(T, 'the lesson waits for an answer', async () => (await saved(T, d, 'first')).interaction === 'own', 4000);
  await T.waitForTimeout(9000); assert.equal((await saved(T, d, 'first')).interaction, 'own', 'a late answer changed a task that is being taught');
  // Groups, and the class has none: pairs from the learners who are here, and the third makes a three.
  const M = await learner(ctx, BASE, d, 'Mia', 'first'), L = await learner(ctx, BASE, d, 'Leo', 'first');
  await T.locator('.task-list .task-row').filter({ hasText: 'In pairs' }).first().click();
  await until(T, 'no pairs are made', async () => (await sets(T, d)).some((s) => s.auto && s.groups.some((g) => g.members.length === 2)));
  for (const p of [M, L]) await p.goto(`${BASE}/learn/${d.itemId}?task=pairs`);
  const gap = (p) => p.locator('.task-frame .gap-input').first(); await gap(M).waitFor(); await gap(L).waitFor();
  await until(L, 'the pair has no copy together', async () => { await gap(M).fill('ran'); return (await gap(L).inputValue()) === 'ran'; });
  const A = await learner(ctx, BASE, d, 'Ana', 'pairs');
  await until(T, 'a learner who comes late has nobody', async () => (await sets(T, d)).some((s) => s.auto && s.groups.some((g) => g.members.length === 3)));
  await until(A, 'the late learner is not in the copy', async () => (await gap(A).inputValue()) === 'ran');
}

async function nobodyAlone({ ctx, p: T, demo: d }, BASE, check) {
  const axe = typeof check === 'function' ? check : undefined;
  await T.setViewportSize({ width: 1440, height: 900 });
  // The teacher's own groups: Mia with somebody who isn't here, Leo with another, and Ana in none.
  await lesson(T, d, [
    { id: 'write', title: 'Write it', instructions: 'Write together.', content: [sentence('w1')], set: { interaction: 'groups', interactionBy: 'teacher', grouping: 'mine' } },
    { id: 'spot', title: 'Find the differences', ...activity('spot'), set: { interaction: 'groups', interactionBy: 'teacher', grouping: 'mine' } },
    { id: 'board', title: 'The board', ...activity('board'), set: { interaction: 'groups', interactionBy: 'teacher', grouping: 'mine' } },
  ], [['Mia', 'Ken'], ['Leo', 'Sara']]);
  await open(T, d, BASE, 'write'); await teach(T);
  const M = await learner(ctx, BASE, d, 'Mia', 'write'), L = await learner(ctx, BASE, d, 'Leo', 'write');
  // A task the group writes in: one line says who is alone, and one button puts them together, in groups for this lesson.
  // Not at once: learners may still be coming in, or be back in a moment. When it comes, the task's words stay where they are.
  const words = () => T.locator('.frame-body .gap-input, .frame-body .gap').first().evaluate((e) => Math.round(e.getBoundingClientRect().top));
  await T.waitForTimeout(8000); assert.equal(await T.locator('.ix-alone').count(), 0, 'the line is there while learners are still coming in'); const stood = await words();
  const line = T.locator('.ix-alone'); await until(T, 'nobody says that both are alone', async () => /(Mia and Leo|Leo and Mia) have nobody here to work with\./.test(await line.innerText()));
  assert.equal(await words(), stood, 'the line moved the task’s words');
  await axe?.(T, 'Teaching: learners with nobody to work with');
  await line.getByRole('button', { name: 'Put them together' }).click(); await line.waitFor({ state: 'detached' });
  const gap = (p) => p.locator('.task-frame .gap-input').first();
  await until(L, 'they do not work together', async () => { await gap(M).fill('ran'); return (await gap(L).inputValue()) === 'ran'; });
  const mine = (await sets(T, d)).find((s) => s.id === 'mine'); assert.deepEqual(mine.groups.map((g) => g.members.length), [2, 2], 'the teacher’s own groups were changed');
  // An activity needs nothing from the teacher: whoever is here plays with somebody who is here.
  await T.locator('.task-list .task-row').filter({ hasText: 'Find the differences' }).first().click();
  for (const p of [M, L]) await p.goto(`${BASE}/learn/${d.itemId}?task=spot`);
  const rooms = () => T.evaluate((d) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${d.classId}/activities/spot_`) && /\/rooms\/[^/]+$/.test(k)).map(([, v]) => v.state.people.map((p) => p.name.split(' ')[0]).sort().join()), d);
  await until(T, 'the two who are here do not play together', async () => (await rooms()).includes('Leo,Mia'));
  const A = await learner(ctx, BASE, d, 'Ana', 'spot');
  await until(T, 'a learner in no group waits', async () => (await rooms()).some((r) => /Ana/.test(r) && r.split(',').length > 1));
  for (const p of [M, L, A]) await until(p, 'a learner is told to wait', async () => !/Waiting for your teacher|will choose a group|put you in a group/.test(await p.locator('.task-frame').innerText()));
  // A kind done more than one way, with a move made in it: the pop-up says what changing does to a game that is on.
  await T.locator('.task-list .task-row').filter({ hasText: 'The board' }).first().click(); await M.goto(`${BASE}/learn/${d.itemId}?task=board`);
  const played = () => T.evaluate((d) => { const fs = JSON.parse(localStorage.mockfs), k = Object.keys(fs).filter((k) => k.startsWith(`classes/${d.classId}/activities/board_`) && /\/rooms\/[^/]+$/.test(k)); for (const x of k) fs[x].state.seq += 1; localStorage.mockfs = JSON.stringify(fs); return k.length; }, d);
  await until(T, 'the board game does not start', async () => (await played()) > 0);
  // Learners may still be given their places just then, which starts a room again: a move counts once it stays.
  const begun = () => T.evaluate((d) => { const all = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${d.classId}/activities/board_`)), run = all.find(([, v]) => v.startSeqs)?.[1]; return !!run && all.some(([k, v]) => /\/rooms\/[^/]+$/.test(k) && v.state.seq !== run.startSeqs[k.split('/').pop()]); }, d);
  await until(T, 'the move made is not kept', async () => { await T.waitForTimeout(1500); if (await begun()) return true; await played(); return false; });
  await T.locator('.cp-way').getByRole('button', { name: /^Interaction: / }).click();
  await T.getByText('Learners have started. This activity goes on as it is until you restart it, and then their answers so far are deleted.').waitFor();
}

async function changedLive(session, BASE, check) {
  const { ctx, p: T, demo: d } = session, axe = typeof check === 'function' ? check : undefined;
  await T.setViewportSize({ width: 1440, height: 900 });
  await lesson(T, d, [{ id: 'live', title: 'The market', instructions: 'Complete the sentence.', content: [sentence('l1')], set: { interaction: 'own', interactionBy: 'teacher' } }]);
  await open(T, d, BASE, 'live'); await teach(T);
  const button = T.locator('.cp-way').getByRole('button', { name: /^Interaction: / }), pop = T.getByRole('dialog', { name: 'Interaction', exact: true });
  const M = await learner(ctx, BASE, d, 'Mia', 'live'), L = await learner(ctx, BASE, d, 'Leo', 'live'), A = await learner(ctx, BASE, d, 'Ana', 'live'), all = [M, L, A];
  const gap = (p) => p.locator('.task-frame .gap-input').first(), has = (p, v, why) => until(p, why, async () => (await gap(p).inputValue()) === v);
  for (const p of all) { await gap(p).waitFor(); await p.evaluate(() => { window.stillHere = true; }); }
  // Nobody has written: the pictures, and nothing about answers.
  await button.click(); await pop.waitFor(); await T.waitForTimeout(1200); assert.equal(await pop.locator('.ix-started').count(), 0, 'it speaks of answers when there are none');
  const inside = await pop.evaluate((e) => { const b = e.getBoundingClientRect(), k = [...e.querySelectorAll('.ix-card')].map((x) => x.getBoundingClientRect()); return { left: k[0].left - b.left, top: k[0].top - b.top, right: b.right - k[2].right, wide: k.map((x) => Math.round(x.width)) }; });
  assert.ok(Math.min(inside.left, inside.top, inside.right) >= 12 && new Set(inside.wide).size === 1, 'too tight, or uneven: ' + JSON.stringify(inside));
  assert.ok(await pop.locator('.ix-card').last().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left + 4, r.right - 4].every((x) => e.contains(document.elementFromPoint(x, r.top + 30))); }), 'the last picture is cut off');
  await T.keyboard.press('Escape'); await pop.waitFor({ state: 'detached' });
  await gap(M).fill('ran'); await gap(L).fill('walked'); await until(T, 'the answers are not kept', async () => T.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.includes('/answers/live_') && v.responses?.l1).length === 2));
  // By keyboard: open, one arrow, Enter. It says what happens to the answers, closes, and the focus is on the button again.
  await button.focus(); await T.keyboard.press('Enter'); await pop.waitFor();
  await pop.getByText('Learners have started. Their answers so far are kept, and are there again if you change back.').waitFor(); await axe?.(T, 'Teaching: the Interaction opened');
  await T.keyboard.press('ArrowRight'); await T.keyboard.press('Enter'); await pop.waitFor({ state: 'detached' });
  assert.equal(await T.getByRole('dialog').count(), 0, 'a window asks a question'); assert.ok(await button.evaluate((e) => e === document.activeElement), 'the focus is lost');
  // Everyone here has somebody, at once.
  await until(T, 'somebody is left alone', async () => { const s = (await sets(T, d)).find((x) => x.auto); return s && s.groups.flatMap((g) => g.members).length === 3 && s.groups.every((g) => g.members.length > 1); }, 4000);
  await has(M, '', 'the group’s copy doesn’t start empty'); await gap(M).fill('drove'); await has(L, 'drove', 'they don’t share a copy'); await has(A, 'drove', 'the third has no part in it');
  const change = async (name) => { await button.click(); await pop.getByRole('radio', { name, exact: true }).click(); await pop.waitFor({ state: 'detached' }); };
  await change('On their own'); await has(M, 'ran', 'Mia’s own answer is lost'); await has(L, 'walked', 'Leo’s own answer is lost');
  await change('Pairs or groups'); await has(M, 'drove', 'the group’s answer is lost'); await has(L, 'drove', 'the group’s answer is lost for Leo');
  await change('Whole class'); await has(L, '', 'the class’s copy doesn’t start empty'); await gap(L).fill('flew'); await has(M, 'flew', 'the class doesn’t share a copy');
  await change('On their own'); await has(M, 'ran', 'Mia’s own answer is lost after the class’s'); await has(L, 'walked', 'Leo’s own answer is lost after the class’s');
  for (const p of all) { assert.equal(await p.evaluate(() => window.stillHere), true, 'the page was loaded again'); assert.match(await p.locator('.task-frame').innerText(), /The market/, 'a learner was taken off the task'); await p.close(); }
  // On a phone, in a lesson that is already on: the same button and pictures, with room for a finger.
  const f = await device(session.errors ? session : { ...session, ctx, errors: [] }, 390, 844); await teachOnPhone(f, `${BASE}/class/${d.classId}/lesson/${d.itemId}?task=live`);
  const way = f.getByRole('button', { name: /^Interaction: / }).filter({ visible: true }).first(), sheet = f.getByRole('dialog', { name: 'Interaction', exact: true });
  await way.waitFor(); await f.waitForTimeout(600); await way.tap(); await sheet.waitFor(); await f.waitForTimeout(400);
  if (process.env.IX_SHOTS) await f.screenshot({ path: `${process.env.IX_SHOTS}/l5-phone-live.png` });
  const fit = await sheet.evaluate((e) => { const b = e.getBoundingClientRect(); return { in: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, cards: [...e.querySelectorAll('.ix-card')].every((x) => { const r = x.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }) }; });
  assert.deepEqual(fit, { in: true, cards: true }); await sheet.getByRole('radio', { name: 'Whole class', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
  await until(f, 'the change on a phone is not saved', async () => (await saved(f, d, 'live')).interaction === 'class'); await f.context().close();
}

async function sameOrDifferent({ ctx, p: T, demo: d }, BASE, check) {
  const axe = typeof check === 'function' ? check : undefined, pane = T.locator('.task-pane'), each = pane.getByRole('radiogroup', { name: 'In each group', exact: true });
  await T.setViewportSize({ width: 1440, height: 900 });
  await lesson(T, d, [
    { id: 'gapped', title: 'Two halves', instructions: 'Complete the sentence.', content: [sentence('h1')], set: { interaction: 'own', interactionBy: 'teacher' } },
    { id: 'spot', title: 'Two pictures', ...activity('spot'), set: { interaction: 'groups', interactionBy: 'teacher' } },
  ], [['Mia', 'Leo'], ['Ana', 'Ken']]);
  // An activity that splits itself: said, not asked.
  await open(T, d, BASE, 'spot'); await pane.getByText('Everyone has something different.').waitFor(); await pane.getByText('Each partner sees a different picture, and').waitFor(); assert.equal(await each.count(), 0, 'it asks what the activity decides');
  // Asked only under Pairs or groups. The same, until the teacher says otherwise.
  await open(T, d, BASE, 'gapped'); await cards(T).getByRole('radio').first().waitFor(); assert.equal(await pane.getByText('In each group').count(), 0, 'it asks about groups when there are none');
  await cards(T).getByRole('radio', { name: 'Pairs or groups' }).click(); await each.getByRole('radio', { name: 'Everyone has the same', checked: true }).waitFor(); await axe?.(T, 'Task pane: what each person in a group has');
  // By keyboard: the two versions are made, copies of one another, and given to partners.
  await each.getByRole('radio', { name: 'Everyone has the same' }).focus(); await T.keyboard.press('ArrowRight'); await T.keyboard.press('Enter');
  await each.getByRole('radio', { name: 'Everyone has something different', checked: true }).waitFor(); await pane.getByText('Change what each one sees. They’ll need to talk to finish.').waitFor();
  const main = () => saved(T, d, 'gapped'); await until(T, 'the versions are not made', async () => { const t = await main(); return t.variants?.length === 1 && t.dist?.mode === 'role' && t.dist.roleMap.length === 2 && t.dist.groupSetId === 'mine'; });
  const b = (await main()).variants[0]; assert.equal(JSON.stringify((await saved(T, d, b)).variant), '"B"');
  for (const name of ['Version A', 'Version B']) { await pane.getByRole('group', { name: 'Open a version' }).getByRole('button', { name }).click(); await pane.getByRole('button', { name, pressed: true }).waitFor(); }
  await axe?.(T, 'Task pane: partners have different versions');
  // The same again: asked first, naming what goes, and one Undo brings it back.
  await each.getByRole('radio', { name: 'Everyone has the same' }).click(); const box = T.getByRole('alertdialog').or(T.getByRole('dialog')).filter({ hasText: 'Delete version B of “Two halves”?' });
  await box.getByRole('button', { name: /Cancel|Keep/ }).click(); assert.equal((await main()).variants.length, 1);
  await each.getByRole('radio', { name: 'Everyone has the same' }).click(); await box.getByRole('button', { name: 'Delete version B' }).click();
  await until(T, 'the version is still there', async () => !(await main()).variants?.length && !(await saved(T, d, b))); await each.getByRole('radio', { name: 'Everyone has the same', checked: true }).waitFor();
  await T.getByRole('button', { name: 'Undo', exact: true }).filter({ hasText: 'Undo' }).first().click(); await until(T, 'Undo does not bring it back', async () => (await main()).variants?.length === 1 && !!(await saved(T, d, b)));
  // In a lesson it is only said. Mia has A and Leo has B; Ana’s partner is away, so she joins them.
  await open(T, d, BASE, 'gapped'); await teach(T); const M = await learner(ctx, BASE, d, 'Mia', 'gapped');
  const line = T.locator('.ix-alone'); await line.filter({ hasText: 'Only Mia is here, so nobody has Version B.' }).waitFor({ timeout: 30000 });
  await T.locator('.cp-way').getByRole('button', { name: /^Interaction: / }).click(); const pop = T.getByRole('dialog', { name: 'Interaction', exact: true });
  await pop.getByText('Everyone in a group has something different, so they have to talk to finish.').waitFor(); assert.equal(await pop.getByText('In each group').count(), 0, 'the lesson asks it again'); await T.keyboard.press('Escape');
  await line.getByRole('button', { name: 'Show Mia both versions' }).click(); const both = M.getByRole('region', { name: 'Compare task versions' }); await both.waitFor(); await line.waitFor({ state: 'detached' });
  const L = await learner(ctx, BASE, d, 'Leo', b); await both.waitFor({ state: 'detached' });
  await until(T, 'partners do not get different versions', async () => { const x = await main(), y = await saved(T, d, b); return x.allowed?.length && y.allowed?.length && !x.allowed.some((i) => y.allowed.includes(i)); });
  await L.close(); await M.close();
}

export const interactionJourneys = {
  'Interaction: empty in a new task, chosen for you, changed, questioned once and kept': chosenForYou,
  'Interaction: changed while teaching with two presses, by keyboard and on a phone, and no answer is lost': changedLive,
  'Interaction: in each group, everyone has the same or something different, and no part is left with nobody': sameOrDifferent,
  'Interaction: a lesson never waits for it, and pairs are made from who is here': neverWaits,
  'Interaction: nobody is left alone when partners aren’t here': nobodyAlone,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(interactionJourneys);
