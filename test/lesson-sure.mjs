import assert from 'node:assert/strict';

// The lesson editor does what you did at once: tasks added, copied, moved, hidden and deleted, and going from one to
// another, whatever the connection. What can't be kept goes back and says so, and nothing written is lost.
const PM = '.ProseMirror[aria-label=Task]';
export async function lessonSure(s, base) {
  const p = s.p, { classId } = s.demo; await p.setViewportSize({ width: 1440, height: 900 });
  const itemId = await p.evaluate(async (classId) => {
    const { importLesson } = await import('/src/lib/textformat.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts');
    return createLessonFromImport(classId, null, 'Sure lesson', importLesson('# Sure lesson\n\n' + [1, 2, 3, 4].map((i) => `## Task ${i}: Activity ${i}\nRead number ${i}.\n\nShe {{went}} to town.\n`).join('\n')).tasks);
  }, classId);
  const root = `classes/${classId}/items/${itemId}/tasks/`;
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`); await p.locator(PM).first().waitFor(); await p.waitForTimeout(1500);
  const faults = (list) => p.evaluate((l) => sessionStorage.setItem('mockfs-faults', JSON.stringify(l)), list);
  const writes = (more) => faults(['set', 'update', 'batch', 'transaction', 'delete'].map((op) => ({ op, path: '', count: 999, ...more })));
  const row = (n) => p.locator('.task-row').nth(n), names = async () => (await p.locator('.task-row .task-pick').allInnerTexts()).map((t) => t.replace(/^\s*\d+\s*/, '').trim());
  const shows = (t, timeout = 1500) => p.waitForFunction((t) => document.querySelector('input.task-title')?.value === t, t, { timeout }).catch(async () => { throw Error(`“${await p.evaluate(() => document.querySelector('input.task-title')?.value)}” is open, not “${t}”`); });
  const list = (want, timeout = 1500) => p.waitForFunction((w) => JSON.stringify([...document.querySelectorAll('.task-row .task-pick')].map((e) => e.innerText.replace(/^\s*\d+\s*/, '').trim())) === w, JSON.stringify(want), { timeout }).catch(async () => { throw Error(`The list is ${JSON.stringify(await names())}, not ${JSON.stringify(want)}`); });
  const stored = (title) => p.evaluate(([root, title]) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith(root) && !k.slice(root.length).includes('/') && (!title || v.title === title)).map(([k, v]) => ({ ...v, id: k.slice(root.length) })).sort((a, b) => a.order - b.order), [root, title]);
  const menu = async (n, item) => { await row(n).click({ button: 'right' }); await p.getByRole('menuitem', { name: item }).first().click(); };
  // N with the keyboard in the list, then T: a task straight after the one that is open.
  const newTask = async () => { await p.locator('.task-row.on .task-pick').first().focus(); await p.keyboard.press('n'); await p.getByRole('menuitem', { name: /^Task\b(?! with)/ }).waitFor(); await p.keyboard.press('t'); };
  const said = (text) => p.getByText(text).first().waitFor({ timeout: 8000 });
  const A = ['Activity 1', 'Activity 2', 'Activity 3', 'Activity 4'];

  // A slow connection: every write takes three seconds, and none of it is waited for.
  await writes({ delay: 3000 });
  await p.locator(PM + ' p').first().click(); await p.keyboard.press('End'); await p.keyboard.type(' First words.');
  await row(1).locator('.task-pick').click(); await shows('Activity 2');
  await row(0).locator('.task-pick').click(); await shows('Activity 1'); assert.match(await p.locator(PM).innerText(), /First words\./, 'opened again before it was kept, it has what was written');
  await row(1).locator('.task-pick').click(); await shows('Activity 2');
  await newTask(); await list(['Activity 1', 'Activity 2', 'New task', 'Activity 3', 'Activity 4']);
  await p.keyboard.type('Warm up'); await shows('Warm up'); await list(['Activity 1', 'Activity 2', 'Warm up', 'Activity 3', 'Activity 4']);
  await menu(0, /^Duplicate/); await list(['Activity 1', 'Activity 1 (copy)', 'Activity 2', 'Warm up', 'Activity 3', 'Activity 4']); await shows('Activity 1 (copy)');
  assert.match(await p.locator(PM).innerText(), /First words\./, 'the copy has the words as they were on the screen');
  await menu(5, /^Delete/); await list(['Activity 1', 'Activity 1 (copy)', 'Activity 2', 'Warm up', 'Activity 3']);
  await menu(4, /^Move up/); await list(['Activity 1', 'Activity 1 (copy)', 'Activity 2', 'Activity 3', 'Warm up']);
  await menu(0, /^Hide/); await row(0).locator('.task-pick').waitFor();
  // … and all of it is kept in the end, just as it showed.
  await p.waitForFunction((root) => { const l = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(root) && !k.slice(root.length).includes('/')).map(([, v]) => v).sort((a, b) => a.order - b.order); return l.map((t) => t.title).join() === 'Activity 1,Activity 1 (copy),Activity 2,Activity 3,Warm up' && l[0].hidden && l.slice(0, 2).every((t) => JSON.stringify(t.content).includes('First words.')); }, root, { timeout: 60000 }).catch(async () => { throw Error('Kept: ' + (await stored()).map((t) => `${t.order} ${t.title}${t.hidden ? ' (hidden)' : ''} ${JSON.stringify(t.content).includes('First words.')}`).join('; ')); });
  await faults([]); await list(['Activity 1', 'Activity 1 (copy)', 'Activity 2', 'Activity 3', 'Warm up']);

  // Refused: the list is as it was, and it says so.
  await menu(0, /^Show|^Unhide/); await row(1).locator('.task-pick').click(); await shows('Activity 1 (copy)');
  const now = await names();
  await writes({ code: 'unavailable', delay: 200 });
  for (const [what, item, text] of [['move', /^Move down/, /We couldn’t move/], ['hide', /^Hide/, /We couldn’t hide/], ['copy', /^Duplicate/, /We couldn’t make the copy/]]) {
    await menu(1, item); await said(text); assert.deepEqual(await names(), now, `after a ${what} that wasn’t kept`); await p.getByRole('button', { name: 'Got it' }).click();
  }
  // An added task that couldn't be kept comes back with its words. It is refused once they are written.
  await writes({ code: 'unavailable', delay: 1500 });
  // N, T and a name in one go are a word, not a choice (ContextMenu.tsx): the name is typed once its box is there.
  await newTask(); await shows('New task'); await p.waitForFunction(() => document.activeElement?.matches('input.task-title')); await p.keyboard.type('Kept name'); await said(/We couldn’t add the task/); await list(now); await shows('Activity 1 (copy)'); await faults([]);
  await p.getByRole('button', { name: 'Try again' }).click(); await shows('Kept name'); await p.waitForFunction((root) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith(root) && v.title === 'Kept name'), root, { timeout: 15000 });
  // Deleting the open task goes to the one that takes its place, not to the start; Undo brings it back.
  const at = (await names()).indexOf('Kept name'), after = (await names())[at + 1];
  await menu(at, /^Delete/); await shows(after);
  await p.getByRole('button', { name: 'Undo', exact: true }).first().click(); await shows('Kept name', 6000);

  // The page loaded again opens the same task. Words not kept when it was closed go in, in every task they were written in.
  await writes({ code: 'unavailable' });
  await p.locator(PM + ' p').first().click(); await p.keyboard.type('Left behind. '); await p.waitForTimeout(300); p.once('dialog', (d) => void d.accept()); await p.reload(); await faults([]);
  await shows('Kept name', 20000); await p.waitForFunction(() => localStorage.mockfs.includes('Left behind. '), null, { timeout: 20000 });
  assert.equal((await stored('Kept name')).length, 1);
  s.errors.length = 0; // the refusals above
  assert.ok(A.length);
}

// Several tasks at once, with the clicks and keys of My Files; nothing asks before deleting, and Undo is one step.
export async function lessonSeveral(s, base) {
  const p = s.p, { classId } = s.demo; await p.setViewportSize({ width: 1440, height: 900 });
  // What each Undo puts back is compared whole, so nothing is chosen for these tasks meanwhile.
  await p.evaluate(() => { localStorage.mockInteractionOff = '1'; });
  // Task 3 has a Version B, and a heading comes before Activity 5. A learner has answered task 2, and has a mark and a comment.
  const { itemId, ids } = await p.evaluate(async (classId) => {
    const { importLesson } = await import('/src/lib/textformat.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts'), f = await import('/test/mock/firestore.ts');
    const itemId = await createLessonFromImport(classId, null, 'Several', importLesson('# Several\n\n' + [1, 2, 3, 4, 5, 6].map((i) => `## Task ${i}: Activity ${i}\nRead number ${i}.\n\nShe {{went}} to town.\n`).join('\n')).tasks);
    const col = f.collection({}, 'classes', classId, 'items', itemId, 'tasks'), all = (await f.getDocs(f.query(col, f.orderBy('order')))).docs, ids = all.map((d) => d.id), at = (id) => f.doc({}, 'classes', classId, 'items', itemId, 'tasks', id);
    for (const [i, d] of all.entries()) await f.updateDoc(at(d.id), { order: i * 2 });
    await f.updateDoc(at(ids[2]), { family: ids[2], variant: 'A', variants: ['vb'] });
    await f.setDoc(at('vb'), { ...all[2].data(), order: 4, family: ids[2], variant: 'B' }); await f.setDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'vb', 'private', 'key'), { b: { kind: 'text' } });
    await f.setDoc(at('head'), { kind: 'section', title: 'After reading', order: 7, hidden: false, locked: false, instructions: '', content: null });
    await f.setDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', ids[1], 'private', 'notes'), { text: 'Ask first' });
    // As Check leaves it, with its score: the key is marked with again when Undo brings the task back, and the same key gives the same score.
    const gaps = []; (function find(n) { if (n?.attrs?.id && /gap|blank/i.test(n.type)) gaps.push(n.attrs.id); n?.content?.forEach(find); })(all[1].data().content); if (gaps.length !== 1) throw Error(`Task 2 has one gap, not ${gaps.length}`); const q = gaps[0];
    await f.setDoc(f.doc({}, 'classes', classId, 'answers', ids[1] + '_u9'), { learnerUid: 'u9', learnerId: 'l9', itemId, taskId: ids[1], responses: { [q]: 'went' }, checked: true, score: 1, total: 1, ungradedIds: [], toMark: [], waiting: false, bothForms: true, attempts: 1, marks: { [q]: 2 }, corrections: { [q]: 'Well done' } });
    return { itemId, ids };
  }, classId);
  const root = `classes/${classId}/items/${itemId}/tasks/`, U = 'button.task-pick';
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`); await p.locator(PM).first().waitFor(); await p.waitForTimeout(1500);
  const row = (id) => p.locator(`.task-row[data-task="${id}"]`), at = { position: { x: 60, y: 10 } }, bar = p.locator('.task-picks .ma-selbar');
  const list = () => p.evaluate(() => [...document.querySelectorAll('.task-row')].map((r) => (r.classList.contains('chosen') ? '*' : '') + (r.querySelector('input')?.value ?? (r.querySelector('.variant-label')?.innerText.replace(/\s+/g, ' ') || [...r.querySelectorAll('.task-pick > span')].find((x) => /^\D.*Activity|^Activity/.test(x.innerText)).innerText)).replace('Activity ', '')).join(' '));
  const is = async (want, why) => { let now; for (let i = 0; i < 30; i++) { now = await list(); if (now === want) return; await p.waitForTimeout(100); } assert.equal(now, want, why); };
  const kept = () => p.evaluate(([root, classId]) => JSON.stringify(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(root) || k.startsWith(`classes/${classId}/answers/`)).sort(([a], [b]) => (a < b ? -1 : 1))), [root, classId]);
  const settled = () => p.waitForTimeout(400), shown = () => p.evaluate(() => document.querySelector('input.task-title')?.value), undo = () => p.keyboard.press('Control+z');
  const inTask = async () => { const b = await p.locator('.frame-body').first().boundingBox(); await p.mouse.click(b.x + 90, b.y + 30); await p.waitForFunction((pm) => document.querySelector(pm).contains(document.activeElement), PM); };
  /** Everything saved is as it was at the start: the tasks, their answer keys, notes and versions, and the learner's answer. */
  const same = async (why) => {
    const differs = async () => { const was = new Map(JSON.parse(first)), now = new Map(JSON.parse(await kept())); return [...new Set([...was.keys(), ...now.keys()])].filter((k) => JSON.stringify(was.get(k)) !== JSON.stringify(now.get(k))).map((k) => `${k}: ${JSON.stringify(now.get(k))}, not ${JSON.stringify(was.get(k))}`); };
    for (let n = 0; n < 40 && (await differs()).length; n++) await p.waitForTimeout(100);
    assert.deepEqual(await differs(), [], why);
  };
  const all = '1 2 3 Version B 4 After reading 5 6';
  await is(all); await settled(); const first = await kept();

  // A click opens and chooses nothing. Shift chooses as far as there from the task that is open; Ctrl adds one or takes it out.
  await row(ids[1]).locator(U).click(at); await p.waitForFunction(() => document.querySelector('input.task-title')?.value === 'Activity 2'); await is(all); assert.equal(await bar.count(), 0);
  await row(ids[3]).locator(U).click({ ...at, modifiers: ['Shift'] }); await is('1 *2 *3 *Version B *4 After reading 5 6', 'a task takes its versions with it'); await bar.getByText('3 selected').waitFor(); assert.equal(await shown(), 'Activity 2', 'choosing opens nothing');
  await row(ids[2]).locator(U).click({ ...at, modifiers: ['ControlOrMeta'] }); await is('1 *2 3 Version B *4 After reading 5 6');
  await row('vb').locator(U).click({ ...at, modifiers: ['ControlOrMeta'] }); await is('1 *2 *3 *Version B *4 After reading 5 6', 'a version chooses its task');
  await p.keyboard.press('Escape'); await is(all); await row('head').locator('.section-input').click({ modifiers: ['ControlOrMeta'] }); await is('1 2 3 Version B 4 *After reading 5 6'); await row(ids[4]).locator('.ma-pick').click(); await is('1 2 3 Version B 4 *After reading *5 6');
  await inTask(); await is(all, 'a click in the task lets go of them'); await row('head').locator('.section-input').click(); assert.ok(await p.evaluate(() => document.activeElement.matches('.section-input')), 'a click in a heading’s name still writes there'); await is(all);
  // The keys: the arrows move, Space and Shift choose, Ctrl+A takes all of them, Enter opens.
  await row(ids[0]).locator(U).focus(); await p.keyboard.press('ArrowDown'); await is(all); await p.keyboard.press('Space'); await is('1 *2 3 Version B 4 After reading 5 6'); await p.keyboard.press('Shift+ArrowDown'); await is('1 *2 *3 *Version B 4 After reading 5 6');
  await p.keyboard.press('Control+a'); await is('*1 *2 *3 *Version B *4 *After reading *5 *6'); await p.keyboard.press('Enter'); await is(all); await p.waitForFunction(() => document.querySelector('input.task-title')?.value === 'Activity 3');
  await inTask(); await p.keyboard.press('Control+a'); await is(all, 'in the task, the keys are the task’s');

  // Dragged together, hidden together, copied together: one write each, and one Undo.
  const oneWrite = async (what, run) => {
    await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: '', count: 9, delay: 1 }]))); await run(); await settled();
    assert.equal(await p.evaluate(() => JSON.parse(sessionStorage.getItem('mockfs-faults'))[0].count), 8, what + ' is one write'); await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
  };
  await row(ids[0]).locator(U).focus(); await p.keyboard.press('Space'); await row(ids[2]).locator(U).click({ ...at, modifiers: ['ControlOrMeta'] });
  await oneWrite('a move', () => row(ids[2]).locator(U).dragTo(row(ids[5]), { sourcePosition: at.position, targetPosition: { x: 60, y: 28 } })); await is('2 4 After reading 5 6 *1 *3 *Version B'); await settled(); await undo(); await is('*1 2 *3 *Version B 4 After reading 5 6');
  await row(ids[2]).locator(U).click({ ...at, button: 'right' }); assert.deepEqual((await p.getByRole('menuitem').allInnerTexts()).filter((x) => /Hide|Move|Duplicate|Delete/.test(x)).map((x) => x.trim()), ['Hide from learners', 'Move up', 'Move down', 'Duplicate', 'Delete']);
  await p.getByRole('menuitem', { name: 'Move down' }).click(); await is('2 4 *1 *3 *Version B After reading 5 6'); await undo(); await is('*1 2 *3 *Version B 4 After reading 5 6'); await same('moved back, everything is as it was');
  await oneWrite('hiding', () => bar.getByRole('button', { name: 'Hide from learners' }).click()); await p.getByText('2 tasks hidden from learners.').waitFor(); await bar.getByRole('button', { name: 'Show to learners' }).waitFor(); await settled();
  assert.deepEqual(await p.evaluate(([root, l]) => l.map((id) => JSON.parse(localStorage.mockfs)[root + id].hidden), [root, [ids[0], ids[1], ids[2], 'vb']]), [true, false, true, true]); await undo(); await same('one Undo puts all of it back');
  await oneWrite('a copy', () => bar.getByRole('button', { name: 'Duplicate' }).click()); await is('1 2 3 Version B *1 (copy) *3 (copy) *Version B 4 After reading 5 6'); await settled(); await undo(); await is(all); await same('one Undo puts all of it back');

  // Deleted: no question, and Undo brings all of it back, with the learner's answer, mark and comment.
  await row(ids[1]).locator(U).click(at); await row('head').locator('.section-input').click({ modifiers: ['Shift'] }); await is('1 *2 *3 *Version B *4 *After reading 5 6'); await oneWrite('deleting', () => p.keyboard.press('Delete')); await is('1 5 6'); assert.equal(await p.locator('[role=dialog], [role=alertdialog]').count(), 0);
  await p.getByText('Deleted 3 tasks and 1 section heading.').waitFor(); await p.waitForFunction(([root, id]) => !JSON.parse(localStorage.mockfs)[root + id], [root, ids[1]]); assert.ok((await kept()).includes('Well done'), 'the answer isn’t deleted with its task');
  // Its answer key is back too, so our server marks the answer again: when that is done, the learner has what they had.
  const marking = (on) => p.waitForFunction(([path, id, on]) => !!JSON.parse(localStorage.mockfs)[path].remarking?.[id] === on, [root.slice(0, -'/tasks/'.length), ids[1], on]), begun = marking(true);
  await undo(); await begun; await marking(false); await is(all); await same('the tasks, their answer keys, notes and versions, and the learner’s answer, are exactly as they were');
  // Refused: they come back, and it says so.
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: '', count: 1, delay: 300, code: 'unavailable' }]))); await row(ids[0]).locator('.ma-pick').click(); await row(ids[5]).locator('.ma-pick').click(); await bar.getByRole('button', { name: 'Delete' }).click(); await is('2 3 Version B 4 After reading 5'); await p.getByText('We couldn’t delete 2 tasks.').waitFor(); await is(all); await p.getByRole('button', { name: 'Got it' }).click(); await same('refused, nothing changed');
  // Nor does a refused delete have a learner's work marked again: an answer without its score yet still has none when the marking would be over.
  await p.evaluate(async ([classId, id]) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'classes', classId, 'answers', id + '_u9'), { score: f.deleteField(), total: f.deleteField() }); }, [classId, ids[1]]); const unscored = await kept();
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: '', count: 1, delay: 300, code: 'unavailable' }]))); await row(ids[1]).locator('.ma-pick').click(); await row(ids[5]).locator('.ma-pick').click(); await bar.getByRole('button', { name: 'Delete' }).click(); await p.getByText('We couldn’t delete 2 tasks.').waitFor(); await is(all); await p.getByRole('button', { name: 'Got it' }).click();
  await p.waitForTimeout(3000); assert.equal(await kept(), unscored, 'a refused delete changes nothing in a learner’s answer');
  await p.evaluate(async ([classId, id]) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'classes', classId, 'answers', id + '_u9'), { score: 1, total: 1 }); }, [classId, ids[1]]);

  // Only while the lesson is being built.
  await row(ids[0]).locator('.ma-pick').click(); await p.getByRole('button', { name: 'As a learner' }).first().click(); await p.locator('.task-picks, .task-row .ma-pick').first().waitFor({ state: 'detached' });
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`); await p.locator(PM).first().waitFor();
  // An exam a learner is writing now is the one thing that asks first: Undo can't give them their time back.
  await p.evaluate(async ([classId, itemId, id]) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', id), { exam: { minutes: 30 } }); await f.setDoc(f.doc({}, 'classes', classId, 'examRuns', `t_${id}_u9`), { uid: 'u9', name: 'Leo Wong', scope: 't_' + id, startMs: Date.now(), submittedMs: null }); }, [classId, itemId, ids[4]]);
  await p.waitForTimeout(500); await row(ids[4]).locator(U).focus(); await p.keyboard.press('Delete'); const asks = p.getByRole('dialog').filter({ hasText: 'Leo Wong is writing the exam “Activity 5” now.' }); await asks.waitFor(); await asks.getByRole('button', { name: 'Cancel' }).click(); await is(all);
  await row(ids[4]).locator('.ma-pick').click({ force: true }); await row(ids[5]).locator('.ma-pick').click({ force: true }); await p.keyboard.press('Delete'); await asks.getByRole('button', { name: 'Delete it' }).click(); await is('1 2 3 Version B 4 After reading'); await undo(); await is(all);
  s.errors.length = 0;
}

// Copying and pasting inside a task, and pictures on their way in.
export async function lessonPaste(s, base) {
  const p = s.p, { classId, itemId } = s.demo; await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.goto(`${base}/class/${classId}/lesson/${itemId}`); await p.locator(PM).first().waitFor(); await p.waitForTimeout(1500);
  const words = () => p.evaluate((pm) => { const w = (n) => (n.type === 'text' ? n.text : `${n.type}(${(n.content ?? []).map(w).join('|')})`); return document.querySelector(pm).editor.getJSON().content.map(w).filter((x) => x !== 'paragraph()').join(' '); }, PM);
  const put = (content) => p.evaluate(([pm, content]) => void document.querySelector(pm).editor.commands.setContent({ type: 'doc', content }), [PM, content]);
  // Chooses the words `a` (or puts the cursor after them), as a drag of the mouse does.
  const at = async (a, choose) => { await p.evaluate(([pm, a, choose]) => { const e = document.querySelector(pm).editor; let from = 0; e.state.doc.descendants((n, x) => { if (n.isText && n.text.includes(a)) from = x + n.text.indexOf(a); }); e.commands.focus(); e.commands.setTextSelection(choose ? { from, to: from + a.length } : from + a.length); }, [PM, a, choose]); await p.waitForFunction((pm) => document.querySelector(pm).contains(document.activeElement), PM); }; // The editor takes the keyboard a frame later: a key pressed before that goes nowhere.
  const line = (...content) => ({ type: 'paragraph', content: content.map((x) => (typeof x === 'string' ? { type: 'text', text: x } : x)) });
  const src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', gap = { type: 'gap', attrs: { id: 'g1', answers: ['went'] } };
  const from = { sentence: [line('The big cat')], table: [{ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [line('big')] }, { type: 'tableCell', content: [line('x')] }] }] }], 'a box': [{ type: 'textBox', content: [{ type: 'textBoxPart', content: [line('big')] }] }], list: [{ type: 'bulletList', content: [{ type: 'listItem', content: [line('big')] }] }], 'a picture’s description': [line({ type: 'picture', attrs: { src }, content: [{ type: 'text', text: 'big' }] })] };
  for (const [name, content] of Object.entries(from)) {
    await put([...content, line('A dog here')]); await at('big', true); await p.keyboard.press('Control+c'); await at('A ', false); await p.keyboard.press('Control+v');
    await p.waitForFunction((pm) => document.querySelector(pm).innerText.includes('A bigdog here'), PM, { timeout: 3000 }).catch(async () => { throw Error(`A word from ${name}: ${await words()}`); });
    assert.ok((await words()).endsWith('paragraph(A bigdog here)'), `a word from ${name} goes into the sentence`);
  }
  await put([line('She ', gap, ' home'), line('A dog here')]); await p.evaluate((pm) => document.querySelector(pm).editor.chain().focus().setTextSelection({ from: 5, to: 6 }).run(), PM); await p.keyboard.press('Control+c'); await at('A ', false); await p.keyboard.press('Control+v'); await p.waitForTimeout(200);
  assert.ok((await words()).endsWith('paragraph(A |gap()|dog here)'), 'a gap goes into the sentence too');
  // Typing with a whole question chosen goes after it: one key never takes it away.
  await put([line('One'), { type: 'mcq', attrs: { id: 'q1', options: ['a', 'b'], correct: [0] } }, line('Two')]); await p.evaluate((pm) => document.querySelector(pm).editor.chain().focus().setNodeSelection(5).run(), PM); await p.keyboard.type('new');
  assert.equal(await words(), 'paragraph(One) mcq() paragraph(new) paragraph(Two)');
  // A picture that is cut and pasted is the same picture, with nothing beside it.
  await put([line('One'), line({ type: 'picture', attrs: { src, w: 180, h: 100, mark: 'num', align: 'center' }, content: [{ type: 'text', text: 'Boats' }] }), line('Two')]);
  await p.locator(PM + ' .pic').first().click(); await p.keyboard.press('Control+x'); await at('Two', false); await p.keyboard.press('Control+v'); await p.waitForTimeout(300);
  assert.equal(await words(), 'paragraph(One) paragraph(Two|picture(Boats))');
  assert.deepEqual(await p.evaluate((pm) => { let a; document.querySelector(pm).editor.state.doc.descendants((n) => { if (n.type.name === 'picture') a = n.attrs; }); return [a.w, a.h, a.mark, a.align]; }, PM), [180, 100, 'num', 'center']);

  // A picture pasted on a slow connection: the panel shows it, writing goes on, and it goes in where it was pasted.
  await put([line('One here'), line('Two')]); await at('One', false);
  const paste = () => p.evaluate(async (pm) => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 200, 90); const b = await new Promise((r) => c.toBlob(r)), d = new DataTransfer(); d.items.add(new File([b], 'Street.png', { type: 'image/png' })); document.querySelector(pm).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, PM);
  const faults = (l) => p.evaluate((l) => sessionStorage.setItem('mockfs-faults', JSON.stringify(l)), l), panel = p.getByRole('region', { name: 'Uploads and downloads' });
  await faults([{ op: 'add', path: '', count: 1, delay: 1500 }]); await paste(); await panel.getByText('Uploading 1 file').waitFor(); await at('Two', false); await p.keyboard.type(' and more');
  await p.locator(PM + ' .pic').waitFor(); assert.equal(await words(), 'paragraph(One|picture()| here) paragraph(Two and more)'); await p.keyboard.type('!'); assert.ok((await words()).endsWith('(Two and more!)'), 'the cursor stayed where the teacher was writing');
  // Refused: it says so in the panel, and Try again puts it in.
  await faults(['add'].map((op) => ({ op, path: '', count: 1, code: 'unavailable' }))); await paste(); await panel.getByRole('button', { name: 'Try Street.png again' }).waitFor(); assert.equal(await p.locator(PM + ' .pic').count(), 1);
  await faults([]); await panel.getByRole('button', { name: 'Try Street.png again' }).click(); await p.waitForFunction((pm) => document.querySelectorAll(pm + ' .pic').length === 2, PM);
  s.errors.length = 0;
}
