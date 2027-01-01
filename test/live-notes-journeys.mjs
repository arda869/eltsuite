// Writing in Teacher's notes while a lesson is taught: the words go in, no letter of them works the live screen, and
// learners never have them.
const need = (ok, what) => { if (!ok) throw new Error(what); };

export const liveNotesJourneys = ({ session, BASE }) => ({
  'Teach live: words written in Teacher’s notes are kept, no letter works the live screen, and learners never see them': async (b) => {
    const s = await session(b), { p, demo: d } = s, NOTE = 'Ask for five reasons, then f for finish.';
    await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.locator('.tb-sync').waitFor({ timeout: 30000 });
    const open = async (task) => { await p.locator('.task-list').getByText(task).first().click(); await p.locator('.task-title').filter({ hasText: task }).first().waitFor(); };
    const show = async () => { await p.locator('.pn, .pn-closed').first().waitFor(); if (await p.locator('.pn-closed').count()) await p.locator('.pn-closed').click(); await p.locator('.pn-read').waitFor(); };
    await open('Practice'); await show(); await p.getByText('Add notes').click();
    // As a person does it: one click, and the keys at once.
    await p.keyboard.type(NOTE, { delay: 15 });
    need(!(await p.evaluate(() => !!document.fullscreenElement)) && !(await p.locator('.presenting').count()), 'The letter f opened the full screen');
    need((await p.locator('.pn .ProseMirror').innerText()).trim() === NOTE, 'The note has: ' + await p.locator('.pn .ProseMirror').innerText().catch(() => 'nothing'));
    if (process.env.PICTURES) { await p.mouse.move(4, 700); await p.waitForTimeout(500); await p.screenshot({ path: process.env.PICTURES + 'notes-while-live.png' }); }
    // The next task and back, and after a reload.
    await p.locator('.task-frame .nav-arrow').last().click(); await p.locator('.task-title').filter({ hasText: 'Complete the email' }).first().waitFor();
    await open('Practice'); await show(); await p.locator('.pn-read').getByText(NOTE).waitFor();
    await p.reload(); await p.locator('.tb-sync').waitFor({ timeout: 30000 }); await open('Practice'); await show(); await p.locator('.pn-read').getByText(NOTE).waitFor();
    // While a note is open and the cursor is nowhere, a letter still works nothing.
    await p.locator('.pn-read').click(); await p.locator('.pn .ProseMirror').waitFor(); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('f'); await p.waitForTimeout(400);
    need(!(await p.evaluate(() => !!document.fullscreenElement)) && await p.locator('.pn .ProseMirror').count() === 1, 'A letter worked the live screen while the note was open');
    await p.locator('.pn').getByRole('button', { name: 'Done' }).click(); await p.locator('.pn-read').getByText(NOTE).waitFor();
    const m = await s.ctx.newPage(); await m.goto(`${BASE}/dev.html?as=Mia`); await m.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await m.goto(`${BASE}/learn/${d.itemId}`); await m.locator('.task-title').filter({ hasText: 'Practice' }).waitFor({ timeout: 30000 }); need(!(await m.locator('body').innerText()).includes('five reasons'), 'The learner can read the teacher’s note');
    await m.close(); return s;
  },
});
