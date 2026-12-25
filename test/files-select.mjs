import assert from 'node:assert/strict';

// My Files: one click chooses, two clicks or Enter open, Ctrl and Shift choose more; on touch a tap opens and
// holding chooses. Every file is plainly there, whatever its age, and a filter doesn't stay on for the next visit.
export async function filesSelect(s, b, base, axe, out) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(async () => {
    const m = await import('/src/lib/sharedDocs.ts'); const { addFolder } = await import('/src/lib/archive.ts');
    const ids = {}; for (const [kind, name] of [['doc', 'Alpha notes'], ['flash', 'Bravo words'], ['doc', 'Charlie plan'], ['doc', 'Delta letter']]) ids[name] = await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, kind, name);
    await addFolder('teacher1', 'Spring term'); await addFolder('teacher1', 'Autumn term');
    // All of them last changed a month ago.
    const fs = JSON.parse(localStorage.getItem('mockfs')), at = { __ts: Date.now() - 30 * 864e5 };
    for (const id of Object.values(ids)) Object.assign(fs['sharedDocs/' + id], { createdAt: at, updatedAt: at });
    localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('ll.maKinds', '["video"]');
  });
  const names = ['Alpha notes', 'Bravo words', 'Charlie plan', 'Delta letter'];
  const item = (n, q = p) => q.locator('[data-sel]').filter({ hasText: n }).first();
  const chosen = async (q = p) => (await q.locator('[data-sel].chosen').allInnerTexts()).map((t) => names.find((n) => t.includes(n)) ?? t).sort();
  const bar = p.getByRole('toolbar', { name: 'What to do with what you chose' });
  const here = () => p.url().includes('/my-files') || p.url().includes('/collab');

  // The first page shows the files, old ones too, and a filter from another day is gone.
  await p.goto(base + '/my-files');
  for (const n of names) await item(n).waitFor();
  assert.ok((await item(names[0]).boundingBox()).y < 800, 'the files show without scrolling');
  // A click chooses; the start page has the same bar.
  await item('Alpha notes').click(); await bar.getByText('1 selected').waitFor(); assert.ok(here(), 'one click doesn’t open');
  await p.keyboard.press('Escape'); await bar.waitFor({ state: 'detached' });
  // A filter lasts while you're here, says when nothing matches and offers the way back.
  // One click on a type shows only that type; another adds one; Any type shows everything again.
  await p.getByRole('button', { name: 'Type', exact: true }).click(); const types = p.getByRole('group', { name: 'Types to show' });
  assert.equal(await types.getByRole('checkbox', { checked: true }).count(), 1, 'only “Any type” is ticked to begin with'); assert.equal(await types.getByText('Games', { exact: true }).count(), 0, 'types with no files are not offered');
  await types.getByRole('checkbox', { name: /^Flashcards/ }).check(); await item('Alpha notes').waitFor({ state: 'detached' }); assert.ok(await item('Bravo words').isVisible(), 'the type clicked is the one that shows');
  await types.getByRole('checkbox', { name: /^Collab documents/ }).check(); await item('Alpha notes').waitFor(); await types.getByRole('checkbox', { name: 'Any type' }).check(); await types.getByRole('checkbox', { name: /^Collab documents/ }).check(); await p.keyboard.press('Escape');
  await item('Bravo words').waitFor({ state: 'detached' }); await p.reload(); await item('Bravo words').waitFor();

  for (const layout of ['Cards', 'A list']) {
    await p.goto(base + '/my-files?show=files'); await p.getByRole('button', { name: layout, exact: true }).click();
    await item('Alpha notes').click(); assert.deepEqual(await chosen(), ['Alpha notes'], layout);
    await bar.getByRole('button', { name: 'Open', exact: true }).waitFor();
    if (layout === 'Cards') await axe(p, 'A file chosen in My Files', out);
    // Ctrl adds and takes away; Shift takes everything between; a plain click starts again.
    await item('Charlie plan').click({ modifiers: ['ControlOrMeta'] }); assert.deepEqual(await chosen(), ['Alpha notes', 'Charlie plan'], layout);
    await item('Alpha notes').click({ modifiers: ['ControlOrMeta'] }); assert.deepEqual(await chosen(), ['Charlie plan'], layout);
    const order = (await p.locator('[data-sel]').allInnerTexts()).map((t) => names.find((n) => t.includes(n))).filter(Boolean);
    await item(order[0]).click(); await item(order[2]).click({ modifiers: ['Shift'] }); assert.deepEqual(await chosen(), order.slice(0, 3).sort(), layout);
    await bar.getByText('3 selected').waitFor();
    assert.equal(await bar.getByRole('button', { name: 'Open', exact: true }).count(), 0, 'Open is for one file');
    // Empty space clears, and so does Escape.
    const f = await p.locator('.ma-files').boundingBox(); await p.mouse.click(f.x + f.width - 30, f.y + f.height - 12); await bar.waitFor({ state: 'detached' });
    await item('Alpha notes').click(); await p.keyboard.press('Escape'); assert.deepEqual(await chosen(), []);
    // Two clicks open, and so does Enter; the arrows move and Space chooses.
    await item('Delta letter').dblclick(); await p.waitForURL('**/doc/*'); await p.locator('.ProseMirror').waitFor(); await p.goBack(); await item(order[0]).waitFor();
    await item(order[0]).click(); await p.keyboard.press(layout === 'A list' ? 'ArrowDown' : 'ArrowRight'); 
    assert.deepEqual(await chosen(), [order[1]], `${layout}: the arrow goes to the next file`);
    await p.keyboard.press('Space'); assert.deepEqual(await chosen(), [], `${layout}: Space lets go`); await p.keyboard.press('Space');
    await p.keyboard.press('Enter'); await p.waitForURL('**/doc/*'); await p.goBack(); await item(order[0]).waitFor();
    // A folder opens the same way, and the way back is at the top.
    await item('Spring term').click(); assert.ok(!p.url().includes('Spring'), 'one click doesn’t open a folder'); await item('Spring term').dblclick();
    await p.locator('.ma-main h1', { hasText: 'Spring term' }).waitFor();
  }
  // Columns sort, and the other way with a second click.
  await p.goto(base + '/my-files?show=files'); const head = p.getByRole('columnheader', { name: /^Name/ }); const inOrder = async () => (await p.locator('.ma-lrow[data-sel]').allInnerTexts()).map((t) => names.find((n) => t.includes(n))).filter(Boolean);
  await head.getByRole('button', { name: 'Name', exact: true }).click(); assert.equal(await head.getAttribute('aria-sort'), 'ascending'); assert.deepEqual(await inOrder(), names);
  await head.getByRole('button', { name: 'Name', exact: true }).click(); assert.equal(await head.getAttribute('aria-sort'), 'descending'); assert.deepEqual(await inOrder(), [...names].reverse());
  // Several dragged into a folder together, and one Undo.
  await p.getByRole('button', { name: 'Cards', exact: true }).click();
  await item('Alpha notes').click(); await item('Charlie plan').click({ modifiers: ['ControlOrMeta'] });
  await item('Alpha notes').dragTo(p.locator('.ma-fcard', { hasText: 'Spring term' })); await item('Alpha notes').waitFor({ state: 'detached' }); assert.equal(await item('Charlie plan').count(), 0, 'both moved');
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await item('Alpha notes').waitFor(); await item('Charlie plan').waitFor();
  // A right click chooses and shows its menu, inside the window.
  await item('Delta letter').click({ button: 'right' }); const menu = p.locator('.ctx-menu'); await menu.getByRole('menuitem', { name: 'Open', exact: true }).waitFor();
  assert.deepEqual(await chosen(), ['Delta letter']); const m = await menu.boundingBox(); assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.width <= 1440 && m.y + m.height <= 900, 'the menu is inside the window'); await p.keyboard.press('Escape');
  // Files and a folder chosen together: the same menu on each of them, and Move takes them all.
  await p.getByRole('button', { name: 'A list', exact: true }).click();
  await item('Alpha notes').click(); await item('Spring term').click({ modifiers: ['ControlOrMeta'] });
  const rows = async (on) => { await item(on).click({ button: 'right' }); await menu.waitFor(); const r = await menu.locator('.ctx-l').allInnerTexts(); return r; };
  const many = ['Star', 'Cut', 'Move 2 items to…', 'Download 2 items', 'Delete 2 items'];
  assert.deepEqual(await rows('Alpha notes'), many); await p.keyboard.press('Escape'); assert.deepEqual(await rows('Spring term'), many); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Clear', exact: true }).first().click().catch(() => {});
  // An app's own files work the same way, as a list and as cards.
  await p.goto(base + '/collab');
  for (const layout of ['A list', 'Cards']) {
    await p.getByRole('button', { name: layout, exact: true }).click(); await item('Alpha notes').locator('[data-main]').click(); await bar.getByText('1 selected').waitFor(); assert.ok(p.url().endsWith('/collab'), 'one click doesn’t open');
    await item('Charlie plan').locator('[data-main]').click({ modifiers: ['ControlOrMeta'] }); await bar.getByText('2 selected').waitFor(); await p.keyboard.press('Escape');
    await item('Alpha notes').locator('[data-main]').dblclick(); await p.waitForURL('**/doc/*'); await p.goBack(); await item('Alpha notes').waitFor();
  }

  // A star given in an app shows in My Files, and so does a video still being made.
  await item('Charlie plan').getByRole('button', { name: /^Star/ }).click();
  await p.evaluate(async () => { const { saveProject } = await import('/src/video/library.ts'); const { blankProject } = await import('/src/video/model.ts'); const v = blankProject(); v.title = 'Echo clip'; await saveProject('teacher1', 'echo', v); });
  await p.goto(base + '/my-files?show=files'); await item('Echo clip').waitFor();
  await p.getByRole('navigation', { name: 'My Files' }).getByRole('button', { name: /^Starred/ }).click(); await item('Charlie plan').waitFor(); assert.equal(await item('Alpha notes').count(), 0);
  await item('Charlie plan').click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Remove star', exact: true }).click(); await item('Charlie plan').waitFor({ state: 'detached' });

  // Touch: a tap opens, holding chooses, then a tap adds; the bar's Clear lets go.
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await s.ctx.storageState() });
  const f = await c.newPage(); f.on('pageerror', (e) => s.errors.push('touch: ' + e.message));
  await f.addInitScript((x) => { for (const k in x) sessionStorage.setItem(k, x[k]); }, await p.evaluate(() => ({ ...sessionStorage })));
  await f.goto(base + '/my-files?show=files'); await item('Alpha notes', f).waitFor();
  const cdp = await c.newCDPSession(f);
  const hold = async (n) => { const r = await item(n, f).boundingBox(); const at = [{ x: r.x + 90, y: r.y + r.height / 2 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); await f.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  await item('Charlie plan', f).scrollIntoViewIfNeeded(); await hold('Charlie plan'); await f.getByText('1 selected').waitFor(); assert.ok(f.url().includes('/my-files'), 'holding doesn’t open');
  assert.equal(await f.locator('.ctx-menu').count(), 0, 'holding chooses, it doesn’t also open a menu');
  await item('Alpha notes', f).tap({ position: { x: 90, y: 20 } }); await f.getByText('2 selected').waitFor(); await axe(f, 'Files chosen on a phone', out);
  await f.getByRole('button', { name: 'Clear', exact: true }).tap(); await f.getByText(/ selected$/).waitFor({ state: 'detached' });
  await item('Alpha notes', f).tap({ position: { x: 90, y: 20 } }); await f.waitForURL('**/doc/*'); await f.locator('.ProseMirror').waitFor();
  await c.close();
}
