// A task's Interaction, from an empty new task to a lesson: chosen for the teacher, changed, questioned and kept; and in a
// lesson nobody is stopped by it, or left with nobody to work with. Journeys of test/smoke.mjs.
//   BASE_URL=http://localhost:5197 node test/interaction-live.mjs [part of a name…]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { runJourneys, until } from './minigame-play.mjs';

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
  assert.deepEqual(await cards(T).getByRole('radio').allInnerTexts(), ['On their own', 'In groups', 'Whole class']);
  await T.locator('.task-pane').getByText('Choose one, or leave it and ELT Suite will choose for you.').waitFor();
  await axe?.(T, 'Task pane: Interaction with nothing chosen');
  // The instruction says pairs: chosen at once, with nothing sent anywhere.
  await T.evaluate(() => { delete localStorage.mockInteractionWait; delete localStorage.mockInteraction; });
  await T.locator('.instr-edit .ProseMirror, .task-instr .ProseMirror').first().click(); await T.keyboard.type('Work in pairs. Tell your partner.');
  await until(T, 'nothing is chosen for the teacher', async () => shows(T, 'In pairs'));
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
  await cards(T).getByRole('radio', { name: 'Whole class' }).click(); await line.waitFor({ timeout: 20000 }); await line.getByRole('button', { name: /^Change to (groups|pairs)$/ }).click();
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
  ], [['Mia', 'Ken'], ['Leo', 'Sara']]);
  await open(T, d, BASE, 'write'); await teach(T);
  const M = await learner(ctx, BASE, d, 'Mia', 'write'), L = await learner(ctx, BASE, d, 'Leo', 'write');
  // A task the group writes in: one line says who is alone, and one button puts them together, in groups for this lesson.
  const line = T.locator('.ix-alone'); await until(T, 'nobody says that both are alone', async () => /(Mia and Leo|Leo and Mia) have nobody here to work with\./.test(await line.innerText()));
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
}

export const interactionJourneys = {
  'Interaction: empty in a new task, chosen for you, changed, questioned once and kept': chosenForYou,
  'Interaction: a lesson never waits for it, and pairs are made from who is here': neverWaits,
  'Interaction: nobody is left alone when partners aren’t here': nobodyAlone,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(interactionJourneys);
