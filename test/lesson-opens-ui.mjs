import assert from 'node:assert/strict';

// A lesson can be written in before its windows have come. A window asked for early says that it is coming; one that
// can't be fetched closes, says so, and the words are still there.
export async function lessonOpens(s, base) {
  const { p, demo } = s, held = [], url = '**/src/editor/PictureDialog.tsx*', upload = p.getByRole('dialog').getByText(/Upload/).first(), menus = p.getByRole('menubar', { name: 'Lesson menus' });
  await p.route(url, (r) => new Promise((go) => held.push(() => { void r.continue(); go(); })));
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.locator('.task-row').first().click();
  const text = p.locator('.ProseMirror[contenteditable=true]').first(); await text.waitFor();
  await text.locator('p').first().click(); await p.keyboard.press('End'); await p.keyboard.type(' Written at once');
  await text.getByText('Written at once').waitFor();
  const at = () => text.boundingBox(), was = await at();
  await menus.getByRole('menuitem', { name: 'Insert', exact: true }).click(); await p.getByRole('menuitem', { name: /^Picture/ }).first().click(); await p.getByText('One moment').first().waitFor();
  assert.equal(await upload.count(), 0); while (!held.length) await p.waitForTimeout(50);
  held.forEach((go) => go()); await upload.waitFor(); await p.keyboard.press('Escape'); await upload.waitFor({ state: 'detached' });
  assert.deepEqual(await at(), was, 'nothing moved when the window came');
  // It can't be fetched, and the page has just been loaded again for that (AppError.tsx): the window closes and says so.
  await p.unroute(url); const share = '**/src/components/ShareDialog.tsx*'; await p.route(share, (r) => r.abort()); await p.reload(); await text.waitFor(); await p.evaluate(() => sessionStorage.setItem('ll.reloadedAt', String(Date.now())));
  await menus.getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: 'Share…', exact: true }).click();
  await p.getByText('We couldn’t load this part of the page.').first().waitFor(); assert.ok(await text.isVisible());
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/ShareDialog|<Part>|Failed to fetch dynamically|ERR_FAILED/.test(e)));
}

// A task clicked in the list is whole the first time it is on the screen, so nothing in it moves afterwards, and what is
// typed at once goes into it, not into the one before.
export async function taskOpens(s, base) {
  const { p, demo } = s, row = (name) => p.locator('.task-row .task-pick').filter({ hasText: name }).first();
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.locator('main.task-frame input.task-title').waitFor({ timeout: 60000 });
  if (!(await row('Practice').isVisible())) await p.locator('.panel-toggle').first().click();
  await p.waitForTimeout(2500);
  // Each line's place in the first frame with the task in it, and once everything has come.
  const open = (name) => p.evaluate((name) => new Promise((done) => {
    const places = () => { const all = [...document.querySelectorAll('main.task-frame .task-editor .ProseMirror > *')], top = document.querySelector('main.task-frame .frame-inner').getBoundingClientRect().top; return all.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top - top), Math.round(r.height)]; }); };
    const tick = () => { if (document.querySelector('main.task-frame input.task-title')?.value !== name) return requestAnimationFrame(tick); const first = places(); setTimeout(() => done({ first, after: places() }), 900); };
    [...document.querySelectorAll('.task-row .task-pick')].find((b) => b.textContent.includes(name)).click(); requestAnimationFrame(tick);
  }), name);
  for (const name of ['Practice', 'Notice the rule', 'Practice', 'Notice the rule']) { const { first, after } = await open(name); assert.ok(first.length, `“${name}” has text`); assert.deepEqual(first, after, `the lines of “${name}” stay where they first were`); }
  // Typed in the first frame the clicked task is there.
  const typed = (name) => p.evaluate((name) => new Promise((done) => {
    const tick = () => { if (document.querySelector('main.task-frame input.task-title')?.value !== name) return requestAnimationFrame(tick); const text = document.querySelector('main.task-frame .task-editor .ProseMirror'), line = [...text.querySelectorAll(':scope > p')].pop() ?? text; text.focus(); getSelection().selectAllChildren(line); getSelection().collapseToEnd(); done(); };
    [...document.querySelectorAll('.task-row .task-pick')].find((b) => b.textContent.includes(name)).click(); requestAnimationFrame(tick);
  }), name);
  const text = p.locator('main.task-frame .task-editor .ProseMirror').first();
  for (const [name, words, others] of [['Practice', 'quokka', 'wombat'], ['Notice the rule', 'wombat', 'quokka']]) {
    await typed(name); await p.keyboard.type(words);
    await text.getByText(words).waitFor(); assert.equal(await text.getByText(others).count(), 0);
  }
  // Both were kept, each in its own task.
  for (const [name, words, others] of [['Practice', 'quokka', 'wombat'], ['Notice the rule', 'wombat', 'quokka']]) { await open(name); await text.getByText(words).waitFor(); assert.equal(await text.getByText(others).count(), 0); }
}
