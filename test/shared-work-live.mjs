// What learners do together in a live lesson, with the teacher's and the learners' screens open: it becomes each one's
// own when the way of working changes, and a group's writing is marked once, for all of them. A journey of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 30000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };

async function sharedWork({ ctx, p: T, demo: d }, BASE) {
  const id = 'shared-work', C = `classes/${d.classId}`;
  await T.addInitScript(() => { window.__miniPlain = true; window.__miniQuality = 0; });
  await T.evaluate(async ({ d, id, C }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts');
    const fs = JSON.parse(localStorage.mockfs), L = Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), first: v.displayName.split(' ')[0] }));
    const pair = ['Mia', 'Leo'].map((n) => L.find((l) => l.first === n).id);
    for (const k of Object.keys(fs)) if (k.startsWith(`${C}/items/${d.itemId}/tasks/`) || k.startsWith(`${C}/groupSets/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
    fs[`${C}/groupSets/pairs`] = { name: 'Pairs', createdAt: 1, groups: [{ id: 'p1', name: 'Group 1', members: pair }, { id: 'p2', name: 'Group 2', members: L.map((l) => l.id).filter((x) => !pair.includes(x)) }] };
    localStorage.mockfs = JSON.stringify(fs);
    const gap = { type: 'paragraph', content: [{ type: 'text', text: 'We ' }, { type: 'gap', attrs: { id: 'g1', answers: ['went'] } }] };
    const mini = { game: 'bridge', title: '', items: [['cow', 'It gives milk'], ['hen', 'It lays eggs'], ['goat', 'It has a beard']].map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: false } };
    await addTask(d.classId, d.itemId, 0, 'task', { title: 'Our story', instructions: 'Write it together.', content: { type: 'doc', content: [gap, { type: 'writing', attrs: { id: 'w1', prompt: '', points: 5 } }] } }, { id });
    await addTask(d.classId, d.itemId, 1, 'task', { title: 'The bridge', instructions: 'Play the game.', content: { type: 'doc', content: [gap, { type: 'miniGame', attrs: { id: 'mini1', mini, board: false } }].map((n) => JSON.parse(JSON.stringify(n).replace('"g1"', '"g2"'))) } }, { id: id + '-2' });
    for (const [t, way] of [[id, 'groups'], [id + '-2', 'class']]) await setTaskFlags(d.classId, d.itemId, t, { interaction: way, grouping: 'pairs' });
  }, { d, id, C });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}-2`);
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); await T.locator('.live-panel').waitFor();
  const learner = async (name, task) => {
    const p = await ctx.newPage(); await p.addInitScript(() => { window.__miniPlain = true; window.__miniQuality = 0; });
    await p.goto(`${BASE}/dev.html?as=${name}`); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`); await p.locator('.task-frame .gap-input').first().waitFor(); return p;
  };
  const M = await learner('Mia', id + '-2'), L = await learner('Leo', id + '-2'), gapOf = (p) => p.locator('.task-frame .gap-input').first();

  // The whole class writes in one copy and plays one game; then each goes on alone, with that work.
  await until(L, 'Leo is not in the class’s copy', async () => { await gapOf(M).fill('walked'); return (await gapOf(L).inputValue()) === 'walked'; });
  await M.locator('.mini-go').click(); await M.locator('.mini-choices').waitFor(); await L.locator('.mini-choices').waitFor();
  await T.locator('.cp-way').first().click(); await T.getByRole('option', { name: /^On their own/ }).first().click();
  for (const [p, name] of [[M, 'Mia'], [L, 'Leo']]) {
    await until(p, `${name} lost what the class wrote`, async () => (await T.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x, v]) => x.startsWith(k) && v.responses?.g2 === 'walked').length, `${C}/answers/${id}-2_`)) >= 2 && (await gapOf(p).inputValue()) === 'walked');
    assert.ok(await p.locator('.mini-go, .mini-choices').first().isVisible(), `${name}’s game has nothing to press`);
  }
  // In pairs the game starts again: a new copy, so its card with the button to press.
  await T.locator('.cp-way').first().click(); await T.getByRole('radio', { name: /^In (groups|pairs)/ }).first().click();
  await L.locator('.mini-go').waitFor();

  // A pair writes and checks together. Leo closes his page; then the lesson ends.
  await T.locator('.task-list .task-row').filter({ hasText: 'Our story' }).first().click();
  for (const p of [M, L]) { await p.goto(`${BASE}/learn/${d.itemId}?task=${id}`); await gapOf(p).waitFor(); }
  await until(L, 'the pair has no copy together', async () => { await gapOf(M).fill('went'); return (await gapOf(L).inputValue()) === 'went'; });
  const box = M.locator('.task-frame textarea, .task-frame [contenteditable=true]').first(); await box.click(); await M.keyboard.type('We went to the sea.');
  await until(L, 'the pair’s writing is not shared', async () => (await L.locator('.task-frame').innerText()).includes('We went to the sea') || (await L.locator('.task-frame textarea').first().inputValue()).includes('We went to the sea'));
  await M.getByRole('button', { name: 'Check answers' }).click(); await M.getByText(/your teacher has your writing/i).waitFor();
  await L.close();
  await T.getByRole('button', { name: 'End the lesson' }).first().click(); await T.getByRole('dialog').last().getByRole('button', { name: 'End the lesson' }).click();
  await T.locator('.live-panel').waitFor({ state: 'detached' });

  // Reports: one piece of work, the pair's; the mark goes to both.
  await T.goto(`${BASE}/class/${d.classId}?tab=reports`);
  await T.getByRole('tab', { name: /^To mark/ }).or(T.getByRole('button', { name: /^To mark/ })).first().click();
  const row = T.locator('.rp-marks li').filter({ hasText: 'We went to the sea' }); await row.first().waitFor();
  assert.equal(await row.count(), 1, 'the pair’s work is listed more than once'); assert.match(await row.innerText(), /Group 1[\s\S]*Leo, Mia/);
  await row.getByRole('button').click();
  const w = T.getByRole('dialog').last(); await w.getByLabel(/^Mark, out of 5/).fill('4'); await w.getByLabel('A comment for the learner').fill('A lovely story.');
  await w.getByRole('button', { name: 'Done' }).click();
  await until(T, 'the mark did not go to both', async () => (await T.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x, v]) => x.startsWith(k) && !x.includes('-2_') && v.marks?.w1?.score === 4 && v.marks.w1.comment === 'A lovely story.' && v.checked && v.score === 1 && !v.waiting).length, `${C}/answers/${id}_`)) === 2);
  await T.getByText('Nothing to mark.').waitFor();
}

export const sharedWorkJourneys = { 'Work done together live becomes each learner’s own, and a group’s writing is marked once for all of them': sharedWork };
