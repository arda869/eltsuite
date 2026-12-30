// Flashcards and AI Language Feedback beside the lessons in a class, and maps and charts made in a lesson. Joined into test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedFeedback } from './language-feedback.mjs';

const fsOf = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const itemsOf = async (p, c) => Object.entries(await fsOf(p)).filter(([k]) => new RegExp(`^classes/${c}/items/[^/]+$`).test(k)).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
const found = async (p, c, test) => { for (let i = 0; i < 60; i++) { const x = (await itemsOf(p, c)).find(test); if (x) return x; await p.waitForTimeout(100); } throw Error('It isn’t in the class'); };
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const pic = async (p, name) => { if (process.env.ALONE_SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${process.env.ALONE_SHOTS}/${name}.png` }); } };

async function besideTheLessons({ p, ctx, demo, errors }, BASE, axe) {
  const ids = await seedFeedback(p, demo), c = demo.classId, home = `${BASE}/class/${c}`;
  const row = (id) => p.locator(`#item-${id}`), add = async (what) => { await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); };

  // From the class: a conversation made before, with a due date.
  await p.goto(home); await add('AI Language Feedback');
  const w = p.getByRole('dialog', { name: 'AI Language Feedback' }); await w.getByRole('radio', { name: 'Conversation', exact: true }).click(); await w.getByRole('radio', { name: /Lost luggage/ }).click();
  await w.getByLabel(/^Due.*day$/).fill('2031-05-06'); await axe(p, 'Add AI Language Feedback to a class'); await pic(p, 'feedback');
  await w.getByRole('button', { name: /^Add/ }).last().click(); await w.waitFor({ state: 'detached' });
  const talk = await found(p, c, (x) => x.tool === 'talk'), tasks = Object.keys(await fsOf(p)).filter((k) => new RegExp(`^classes/${c}/items/${talk.id}/tasks/[^/]+$`).test(k));
  assert.equal(talk.type, 'practice'); assert.ok(talk.due); assert.ok(!talk.hidden, 'learners have it at once'); assert.equal(tasks.length, 1, 'one task');
  await row(talk.id).getByText('AI conversation').waitFor(); await row(talk.id).getByText(/6 May/).waitFor();

  // As a learner: on a device, with a word that AI doesn’t run there.
  await row(talk.id).locator('.title').click(); await p.waitForURL(/\/lesson\//); await p.getByRole('button', { name: 'As a learner', exact: true }).first().click();
  const seen = p.frameLocator('.dv-device >> nth=0 >> iframe'); await seen.getByText('AI doesn’t run in this preview.').waitFor({ timeout: 90000 }); assert.ok(await seen.locator('.speak-start').isDisabled()); await axe(p, 'A conversation on a device');

  // From its own page: a writing task, beside the lessons or in one of them.
  await p.goto(`${BASE}/doc/${ids.writeSpare}`); await p.locator('.dp-add').click();
  const win = p.getByRole('dialog', { name: 'Add to a class' }); await win.getByRole('checkbox').first().waitFor(); await axe(p, 'Add to a class'); await pic(p, 'window');
  // Measured once it has opened: on a busy machine it can still be growing into place.
  const still = () => win.evaluate((e) => Promise.all(e.getAnimations().filter((a) => a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0)))); await still(); const size = await win.boundingBox();
  await win.getByRole('radio', { name: 'In a lesson' }).click(); await win.getByRole('radio', { name: /New lesson/ }).waitFor(); await still(); assert.deepEqual(await win.boundingBox(), size, 'the window keeps its size');
  await win.getByRole('radio', { name: 'On its own in the class' }).click();
  for (const x of await win.getByRole('checkbox').all()) if ((await x.getAttribute('aria-checked') === 'true') !== /^Demo class/.test(await x.innerText())) await x.click();
  await win.getByRole('button', { name: 'Add to Demo class', exact: true }).click(); await p.getByText('Added to Demo class.').waitFor();
  const write = await found(p, c, (x) => x.tool === 'write');

  // It has no lesson type to change. A copy is the same thing, and Delete can be undone.
  await p.goto(home); await row(write.id).getByText('Writing task').waitFor(); await axe(p, 'A class with activities on their own'); await pic(p, 'class');
  const menu = async () => { await row(write.id).hover(); await row(write.id).locator('[aria-haspopup="menu"]').last().click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).waitFor(); };
  await menu(); assert.equal(await p.getByRole('menuitem', { name: 'Change type…' }).count(), 0); await p.getByRole('menuitem', { name: 'Copy…', exact: true }).click(); await p.getByRole('menuitem', { name: 'In this class', exact: true }).click();
  const copy = await found(p, c, (x) => x.tool === 'write' && x.id !== write.id); assert.equal(copy.type, 'practice'); await row(copy.id).getByText('Writing task').waitFor();

  // A learner opens the activity itself: no list of tasks, nothing above, ready to start.
  const l = await ctx.newPage(); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await l.goto(`${BASE}/learn/${talk.id}`); const start = l.locator('.speak-start'); await start.waitFor({ timeout: 60000 }); await l.waitForFunction(() => !document.querySelector('.speak-start').disabled);
  assert.equal(await l.getByRole('navigation', { name: /tasks/i }).count(), 0); assert.equal(await l.getByRole('button', { name: /^Finish/ }).count(), 0, 'a conversation ends itself'); await axe(l, 'A conversation on its own, as a learner'); await pic(l, 'learner-talk');
  await l.setViewportSize({ width: 390, height: 844 }); await l.waitForTimeout(500); assert.ok(await wide(l) <= 1, 'wider than a phone'); await pic(l, 'learner-talk-phone');
  await l.goto(`${BASE}/learn/${write.id}`); await l.locator('.task-frame').getByRole('textbox').first().waitFor({ timeout: 60000 }); assert.ok(await wide(l) <= 1);

  await l.setViewportSize({ width: 1300, height: 900 }); await l.getByRole('link', { name: 'Home', exact: true }).first().click(); await l.waitForURL((u) => !u.pathname.startsWith('/learn/')); await l.waitForFunction(({ c, w }) => !Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith(`classes/${c}/presence/`) && v.itemId === w), { c, w: write.id }); await l.close(); // so she isn’t “in it now”

  // What waits is in the class’s list, and checking is one press away in the task.
  await p.evaluate(async ({ c, w }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), fs = JSON.parse(localStorage.mockfs), at = Object.keys(fs).find((k) => k.startsWith(`classes/${c}/items/${w}/tasks/`)), taskId = at.split('/').pop();
    const q = fs[at].content.content.find((n) => n.attrs?.id).attrs.id, [k, v] = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${c}/learners/`) && v.authUid);
    await setDoc(doc({}, 'classes', c, 'answers', `${taskId}_${v.authUid}`), { itemId: w, taskId, learnerId: k.split('/').pop(), learnerUid: v.authUid, checked: true, waiting: true, toMark: [q], responses: { [q]: 'My brother go there every day.' } });
  }, { c, w: write.id });
  await p.goto(home); await row(write.id).getByText('1 to check').waitFor({ timeout: 20000 }).catch(async () => { throw Error('The row says: ' + await row(write.id).innerText()); }); await row(write.id).locator('.title').click(); await p.waitForURL(/\/lesson\//);
  await p.getByRole('button', { name: '1 to check' }).or(p.getByRole('link', { name: '1 to check' })).first().waitFor({ timeout: 60000 }); await axe(p, 'A writing task on its own, as its teacher'); await pic(p, 'teacher-write');
  assert.equal(errors.length, 0, errors.join('; '));
}

async function newOne({ p, demo, errors }, BASE, axe) {
  const c = demo.classId, phone = { width: 390, height: 844 };
  // A new one: made in the app, then its button puts it in the class it was asked from.
  await p.goto(`${BASE}/class/${c}`); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'AI Language Feedback', exact: true }).click();
  const w = p.getByRole('dialog', { name: 'AI Language Feedback' }); await w.getByRole('radio', { name: 'Pronunciation', exact: true }).click(); await w.getByRole('radio', { name: /^New / }).click(); await w.getByRole('button', { name: /^Make/ }).click();
  await p.waitForURL((u) => /\/doc\//.test(u.pathname) && u.searchParams.get('for') === c); await p.getByLabel('What learners record').fill('They live here now'); await p.waitForTimeout(1500);
  await p.locator('.dp-add').click(); const win = p.getByRole('dialog', { name: 'Add to a class' }); await win.getByRole('button', { name: 'Add to Demo class', exact: true }).click();
  await p.waitForURL(new RegExp(`/class/${c}$`)); const say = await found(p, c, (x) => x.tool === 'say'); await p.locator(`#item-${say.id}`).getByText('Pronunciation practice').waitFor();
  // On a phone: the same two rows.
  await p.setViewportSize(phone); await p.goto(`${BASE}/class/${c}`); await p.getByRole('button', { name: /^Add$/ }).first().click();
  for (const n of ['Flashcards', 'AI Language Feedback']) await p.getByRole('menuitem', { name: n, exact: true }).waitFor(); assert.ok(await wide(p) <= 1); await axe(p, 'Add to a class on a phone'); await pic(p, 'phone-add');
  assert.equal(errors.length, 0, errors.join('; '));
}

async function mapsAndCharts({ p, demo, errors }, BASE, axe) {
  // The apps have gone, and their addresses say where maps and charts are made.
  for (const [at, what] of [['/map-maker', 'maps'], ['/chart-maker', 'charts']]) { await p.goto(BASE + at); await p.waitForURL(/\/my-files/); await p.getByText(`You make ${what} in a lesson now.`).waitFor(); }
  await p.getByRole('button', { name: /^Apps|All apps/ }).first().click(); await p.locator('.is-tools').first().waitFor(); assert.doesNotMatch(await p.locator('.is-tools').first().innerText(), /maker/i); await p.keyboard.press('Escape');
  // What was made before is in My Files, opens, changes, and goes in a lesson with questions.
  const id = await p.evaluate(async () => { const { MAP_PRESETS } = await import('/src/figures/figureTemplates.ts'); return (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'map', 'My old map', '', { tool: { figure: structuredClone(MAP_PRESETS[0].figure) } }); });
  await p.goto(`${BASE}/my-files`); await p.getByText('My old map').first().waitFor(); await p.goto(`${BASE}/doc/${id}`); await p.locator('.dp-add').waitFor(); await axe(p, 'A map made before');
  await p.locator('.dp-add').click(); const win = p.getByRole('dialog', { name: 'Add to a lesson' }); await win.getByRole('radio', { name: /New lesson/ }).click(); await win.getByRole('radio', { name: /With writing/ }).click(); await win.getByRole('button', { name: 'Add to lesson', exact: true }).click(); await p.getByText('Added to “My old map”.').waitFor();
  // In a lesson: Search finds a chart by its app’s old name, and its settings make the questions and the writing.
  await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await p.getByRole('button', { name: 'Add to task' }).first().click();
  const all = p.getByRole('dialog', { name: 'Add to task', exact: true }); await all.getByRole('searchbox').first().fill('chart maker'); await all.getByText('1 match').first().waitFor(); await p.keyboard.press('Enter');
  const edit = p.getByRole('dialog', { name: 'Edit chart' }); await edit.getByRole('button', { name: 'Done', exact: true }).click(); await edit.waitFor({ state: 'detached' });
  const questions = p.getByRole('button', { name: 'Add questions', exact: true }); await questions.waitFor(); await p.mouse.move(0, 0); await p.waitForTimeout(400);
  await axe(p, 'A chart’s settings in a lesson'); await pic(p, 'chart-settings');
  await questions.click(); await p.waitForTimeout(500); await pic(p, 'chart-questions');
  await p.waitForFunction(() => [document.body.innerText, ...[...document.querySelectorAll('input, textarea')].map((x) => x.value)].some((t) => t.includes('Which has the highest')));
  await p.getByRole('button', { name: 'Add a writing task' }).waitFor(); await p.getByRole('button', { name: 'Download a picture' }).waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

export const aloneInClassJourneys = {
  'Flashcards and AI Language Feedback stand beside the lessons in a class: added, copied, opened by a learner, checked': besideTheLessons,
  'A new activity from the class’s Add goes back into that class, and the phone has the same rows': newOne,
  'Maps and charts are made in a lesson: old addresses, old files, and what a chart’s settings add': mapsAndCharts,
};
