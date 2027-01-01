// The trainer's part of a training form: set in the editor, private until Done, kept when the form is handed in again.
// Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p, path) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), path);
const shot = async (p, name, of) => { if (process.env.SMOKE_SHOT) await (of ?? p).screenshot({ path: `${process.env.SMOKE_SHOT}${name}.png` }); };

async function trainerPart(s, BASE) {
  const { p: T, ctx, demo } = s, { classId } = demo, itemId = 'home', SAID = 'Your trainer fills in this part';
  const id = await T.evaluate(async ({ classId, itemId, from }) => {
    const { doc, updateDoc, setDoc, getDoc } = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    await updateDoc(doc({}, 'classes', classId), { kind: 'training', printing: { learners: true, key: false } });
    await setDoc(doc({}, 'classes', classId, 'items', itemId), { ...(await getDoc(doc({}, 'classes', classId, 'items', from))).data(), title: 'At home', type: 'practice', order: 95, hidden: false, locked: false, topicId: null, schedule: null, due: null, taskCount: 1 });
    const fields = [['a', 'Whose lesson was it?', 'short'], ['b', 'What did the learners do well?', 'long'], ['c', 'Clear instructions', 'rating'], ['e', 'Comments', 'long'], ['f', 'Ready to teach alone', 'check']].map(([id, label, kind]) => ({ id, label, kind, hint: '' }));
    const ref = await addTask(classId, itemId, 90, 'task', { title: 'Watch a lesson', instructions: 'Complete your part of the form.', content: { type: 'doc', content: [{ type: 'tt', attrs: { id: 'form1', kind: 'custom', title: '', mode: 'complete', data: {}, def: { id: 'x', name: 'Observation', fields } } }, { type: 'paragraph' }] } });
    return typeof ref === 'string' ? ref : ref.id;
  }, { classId, itemId, from: demo.itemId });
  const answers = `classes/${classId}/answers/${id}_`, work = async () => (await store(T, answers))[0], drafts = () => store(T, `classes/${classId}/examMarks/t_${id}~`);

  // The setting is in the pane: every question is the trainee's until the trainer says so.
  await T.goto(`${BASE}/class/${classId}/lesson/${itemId}?task=${id}`);
  await T.locator('.tt').first().click({ position: { x: 4, y: 4 } });
  const who = (label) => T.getByRole('radiogroup', { name: label, exact: true });
  await who('Comments').waitFor();
  assert.equal(await who('Comments').getByRole('radio', { name: 'Trainee' }).getAttribute('aria-checked'), 'true');
  for (const label of ['Clear instructions', 'Comments', 'Ready to teach alone']) await who(label).getByRole('radio', { name: 'Trainer' }).click();
  await until(T, 'the setting is not saved', async () => JSON.stringify((await store(T, `classes/${classId}/items/${itemId}/tasks/${id}`))[0]).includes('"trainer":["c","e","f"]'));
  await T.getByText('Each trainee completes their part. You fill in yours when you open their work.').waitFor();
  assert.equal(await T.locator('.tt .tt-closed').count(), 1);
  await shot(T, 'editor');

  // The trainee sees the trainer's questions, and can write only in their own.
  const M = await ctx.newPage(); M.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await M.goto(`${BASE}/dev.html?as=Mia`);
  await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await M.goto(`${BASE}/learn/${itemId}?task=${id}`);
  await M.getByLabel('Whose lesson was it?').fill('Ben Carter');
  await M.getByLabel('What did the learners do well?').fill('They asked each other questions and helped each other.');
  const theirs = M.getByLabel('Comments', { exact: true });
  assert.equal(await theirs.isDisabled(), true); assert.equal(await theirs.getAttribute('placeholder'), SAID);
  assert.equal(await M.getByRole('radio', { name: 'Strong' }).isDisabled(), true);
  assert.equal(await M.getByRole('checkbox', { name: /Ready to teach alone/ }).isDisabled(), true);
  assert.ok(!/answered/.test(await M.locator('.frame-foot').last().innerText()));
  await shot(M, 'trainee-before');
  await M.getByRole('button', { name: 'Hand in', exact: true }).click();
  await M.getByText('Your trainer has your answers.').waitFor();
  assert.equal((await work()).waiting, true, 'the form does not wait for the trainer');

  // The trainer writes on the work. It is kept as they write, and only they have it.
  const dialog = T.getByRole('dialog'), done = () => dialog.getByRole('button', { name: 'Done', exact: true }).click();
  const open = async () => {
    await T.goto(`${BASE}/class/${classId}?tab=reports`); await T.getByRole('tab', { name: /^To mark/ }).click({ timeout: 30000 });
    await T.locator('.rp-marks button').filter({ hasText: 'Watch a lesson' }).or(T.locator('.rp-marks button')).first().click(); await dialog.getByLabel('Comments', { exact: true }).waitFor();
  };
  await open();
  await dialog.getByText('Mia sees your comments when you press Done.').waitFor();
  assert.equal(await dialog.getByLabel('Whose lesson was it?').count(), 0, 'the trainer can change the trainee’s answer');
  await dialog.getByText('Ben Carter').waitFor();
  await dialog.getByLabel('Comments', { exact: true }).fill('You noticed how learners helped each other.');
  await dialog.getByRole('radio', { name: 'Strong' }).click();
  await until(T, 'what the trainer writes is not kept', async () => JSON.stringify(await drafts()).includes('You noticed how learners helped each other.'));
  await shot(T, 'trainer');
  assert.ok(!JSON.stringify(await work()).includes('You noticed'), 'the trainee’s record has it before Done');
  assert.equal(await theirs.getAttribute('placeholder'), SAID);
  await dialog.getByRole('button', { name: /^Close/ }).first().click();
  await open();
  assert.equal(await dialog.getByLabel('Comments', { exact: true }).inputValue(), 'You noticed how learners helped each other.');
  await done();
  await until(T, 'Done does not send it', async () => (await work()).marks?.form1?.given === true);
  assert.deepEqual((await work()).marks.form1.fields, { c: 'Strong', e: 'You noticed how learners helped each other.' });
  assert.deepEqual((await work()).responses.form1.fields, { a: 'Ben Carter', b: 'They asked each other questions and helped each other.' });

  // Now the trainee has it, to read.
  await M.getByText('You noticed how learners helped each other.').waitFor();
  await M.getByText('Your trainer has filled in their part.').waitFor();
  assert.equal(await M.getByRole('textbox', { name: 'Comments', exact: true }).count(), 0);
  await shot(M, 'trainee-after');

  // Handed in again: the trainer's answers stay, the earlier version keeps its own, and the form waits again.
  await M.getByRole('button', { name: 'Do it again', exact: true }).click();
  await M.getByLabel('What did the learners do well?').fill('They checked their answers together.');
  await M.getByText('You noticed how learners helped each other.').first().waitFor();
  await until(M, 'the new words are not saved', async () => JSON.stringify((await work()).responses).includes('checked their answers'));
  await M.getByRole('button', { name: 'Hand in', exact: true }).click();
  await until(M, 'it does not wait again', async () => { const w = await work(); return w.checked && w.waiting && w.marks.form1.fields.c === 'Strong' && !w.marks.form1.given; });
  await M.locator('.ver-old-head').click();
  await M.locator('.ver-old').getByText('They asked each other questions and helped each other.').waitFor();
  await M.locator('.ver-old').getByText('You noticed how learners helped each other.').waitFor();
  await shot(M, 'versions');
  await open();
  await dialog.getByText('They checked their answers together.').waitFor();
  await dialog.getByLabel('Comments', { exact: true }).fill('Good. Now say what helped them.');
  await done();
  await M.locator('.tt').first().getByText('Good. Now say what helped them.').waitFor();
  assert.equal((await work()).waiting, false);
  assert.equal((await work()).earlier.form1[0].mark.fields.e, 'You noticed how learners helped each other.');

  // On paper: both parts.
  const words = await M.evaluate(async ({ at }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { paperAnswers } = await import('/src/lib/learnerPrint.ts');
    const fs = JSON.parse(localStorage.mockfs), task = fs[at.task], a = fs[Object.keys(fs).find((k) => k.startsWith(at.answers))];
    const on = (mine) => JSON.stringify(flattenTask({ title: '', content: task.content, mine }).blocks);
    return { all: on(paperAnswers(task.content, a.responses, a.marks)), before: on(paperAnswers(task.content, a.responses)) };
  }, { at: { task: `classes/${classId}/items/${itemId}/tasks/${id}`, answers } });
  assert.match(words.all, /Ben Carter[\s\S]*Strong[\s\S]*Good\. Now say what helped them\./);
  assert.match(words.before, /Ben Carter[\s\S]*Comments[\s\S]*________/); assert.ok(!/Strong|Good\. Now/.test(words.before));

  // Small and dark.
  if (process.env.SMOKE_SHOT) {
    await M.setViewportSize({ width: 390, height: 844 }); await shot(M, 'phone');
    await T.setViewportSize({ width: 390, height: 844 }); await T.goto(`${BASE}/class/${classId}?tab=reports`);
  }
  assert.ok(await M.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the page is wider than the screen');
}

export const trainerJourneys = { 'Teacher training: the trainer’s part of a form': trainerPart };
