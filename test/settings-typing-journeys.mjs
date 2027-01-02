// Writing in a lesson's settings: no letter is lost, and the first press after writing does what it says.
const need = (ok, what) => { if (!ok) throw new Error(what); };
const shot = async (p, name) => { if (process.env.PICTURES) { await p.mouse.move(640, 560); await p.waitForTimeout(700); await p.screenshot({ path: process.env.PICTURES + name + '.png' }); } };
const pane = (p) => p.locator('#el-tabpanel-el');
const newTask = async (p, title) => {
  await p.locator('.task-insert').last().locator('summary').click(); await p.getByRole('dialog', { name: 'Add a task' }).getByRole('button', { name: 'New task', exact: true }).click(); await p.locator('.task-row.on').filter({ hasText: 'New task' }).waitFor();
  const name = p.getByRole('textbox', { name: 'Task title', exact: true }); await name.click(); await name.press('Control+A'); await p.keyboard.type(title, { delay: 15 });
};
const addItem = async (p, words) => { const w = p.getByRole('dialog'); await p.getByRole('button', { name: 'Add to task' }).first().click(); await w.waitFor(); await p.keyboard.type(words, { delay: 30 }); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await w.waitFor({ state: 'detached' }); await pane(p).locator('*').first().waitFor(); };
/** A press as somebody makes it: the mouse goes there, down, a moment, and up in the same place. */
const press = async (p, what) => { await what.scrollIntoViewIfNeeded(); const b = await what.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); };
const open = async (s, BASE) => { const { p, demo } = s; await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await p.getByRole('textbox', { name: 'Task title', exact: true }).waitFor({ timeout: 60000 }); return p; };

export const settingsTypingJourneys = ({ session, BASE }) => ({
  'Lesson settings: everything typed in a box of an item stays, letter for letter, and is what the lesson has': async (b) => {
    const s = await session(b), p = await open(s, BASE);
    const write = async (box, words) => { await box.click(); await box.press('Control+A'); await p.keyboard.type(words, { delay: 25 }); need(await box.inputValue() === words, `“${words}” became “${await box.inputValue()}”`); };
    await newTask(p, 'Saying the past'); await addItem(p, 'pronunciation');
    const said = 'I’ve been to Lisbon twice, but I’ve never tried the famous cakes.';
    await write(pane(p).getByLabel('What learners record'), said); await write(pane(p).getByLabel('Title'), 'Holiday sounds and words to say'); await write(pane(p).getByLabel('Topic to discuss next'), 'Tell your partner about a trip');
    // Typed again over the old words: they are replaced, not added to.
    await write(pane(p).getByLabel('What learners record'), 'She’s been there three times.'); await write(pane(p).getByLabel('What learners record'), said);
    await pane(p).getByRole('button', { name: 'Add two words' }).click(); await write(pane(p).getByLabel('Pair 1, the first word'), 'live'); await write(pane(p).getByLabel('Pair 1, the second word'), 'leave'); await shot(p, 'pronunciation-settings');
    await p.waitForFunction((words) => localStorage.mockfs.includes(JSON.stringify(words).slice(1, -1)), said, { timeout: 20000 });
    await newTask(p, 'A day in pictures'); await addItem(p, 'picture panels'); await write(pane(p).getByLabel('Time on a clock'), 'half past seven'); await write(pane(p).getByLabel('Speech bubble'), 'Good morning, everyone');
    return s;
  },
  'Lesson settings: the first press after writing works, for Add to task, a tick box and Delete': async (b) => {
    const s = await session(b), p = await open(s, BASE);
    // Straight from the instruction.
    await newTask(p, 'A trip I remember'); await p.keyboard.press('Enter'); await p.keyboard.type('Talk for one minute about a trip. Use your notes.', { delay: 25 }); await press(p, p.getByRole('button', { name: 'Add to task' }).first());
    await p.getByRole('dialog').waitFor({ timeout: 3000 }).catch(() => { throw new Error('Add to task didn’t open at the first press'); }); await shot(p, 'add-from-instruction');
    await p.keyboard.type('speaking prompt', { delay: 30 }); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.getByRole('dialog').waitFor({ state: 'detached' });
    // The topic has its text tools over it while it is written. They go when it is left, and what is under it stays where it was until the press is over.
    const pairs = pane(p).getByLabel('In pairs, one after the other'); await pairs.waitFor(); need(await pairs.isChecked(), 'It isn’t ticked at the start');
    await pane(p).getByRole('textbox', { name: /Topic/ }).or(pane(p).locator('[contenteditable=true]')).first().click(); await p.keyboard.type('Talk about a time you travelled somewhere new. Say who you went with, what you ate, and why you would or would not go back.', { delay: 12 });
    await shot(p, 'topic-writing'); await press(p, pairs); await p.waitForTimeout(400); need(!await pairs.isChecked(), 'The press on the tick box went somewhere else'); need(!await p.getByRole('option').count(), 'A list opened'); await p.waitForFunction(() => ![...document.querySelectorAll('.el-tab-host .instr-bar')].some((x) => x.offsetParent), null, { timeout: 3000 });
    // A note in the task, then Delete beside it.
    await newTask(p, 'Hand it in'); await addItem(p, 'file upload'); await p.locator('.task-editor .el-field-box [contenteditable=true]').first().click(); await p.keyboard.type('Record your talk here.', { delay: 25 });
    need(await p.locator('.task-editor .el-field-box').count(), 'There is no File upload'); await press(p, pane(p).getByRole('button', { name: /^Delete/ })); await p.waitForTimeout(500); need(!await p.locator('.task-editor .el-field-box').count(), 'The File upload is still there after Delete');
    return s;
  },
});
