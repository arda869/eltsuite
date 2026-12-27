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
  const many = ['Star', 'Move 2 items to…', 'Download 2 items', 'Delete 2 items'];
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

// What My Files says and offers about each file: added or made, who can open it, what uses space, where a deleted
// one was; and an uploaded sound's editor leaves everything as it found it.
export async function filesTold(s, base, sound) {
  const { p } = s; await p.setViewportSize({ width: 1366, height: 860 });
  const menu = p.getByRole('menu').last(), item = (n) => p.locator('[data-sel]').filter({ hasText: n }).first();
  const rows = async () => { await p.locator('.ctx-l').first().waitFor(); return p.locator('.ctx-l').allInnerTexts(); };
  const change = (patch) => p.evaluate((x) => { const fs = JSON.parse(localStorage.getItem('mockfs')); for (const k in x) fs[k] = { ...fs[k], ...x[k] }; localStorage.setItem('mockfs', JSON.stringify(fs)); }, patch);
  const ids = await p.evaluate(async () => {
    const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { addFolder } = await import('/src/lib/archive.ts'), me = { uid: 'teacher1', name: 'Arda' }, ids = {};
    await addFolder('teacher1', 'Unit 3');
    for (const [kind, name, path] of [['doc', 'Shared notes'], ['pdf', 'Handout'], ['file', 'Marks.xlsx'], ['lesson', 'First lesson'], ['lesson', 'Second lesson'], ['doc', 'Old notes', 'Unit 3'], ['pdf', 'Old handout']]) ids[name] = await newSharedDoc(me, kind, name, path ?? '');
    return ids;
  });
  const KB = 1024, doc = (n) => 'sharedDocs/' + ids[n];
  await change({
    [doc('Shared notes')]: { size: 2 * KB, members: { 't-lena': { role: 'edit', name: 'Lena Park', kind: 'teacher' } }, memberIds: ['t-lena'] },
    [doc('Handout')]: { size: 31 * KB }, [doc('Marks.xlsx')]: { size: 5 * KB, uploadStatus: 'ready' },
    [doc('Old notes')]: { size: 3 * KB, deletedAt: Date.now() }, [doc('Old handout')]: { size: 48 * KB, deletedAt: Date.now() },
    'accounts/teacher1': { org: 'o1', lessonBytes: 9 * KB }, 'orgs/o1': { name: 'Harbour School', adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda' } }, drives: {} },
    'sharedFolders/drive-demo': { owner: 'teacher1', ownerName: 'Harbour School', name: 'Exam practice', org: 'o1', members: {}, memberIds: [] },
  });

  // Uploaded files were added; a document was made.
  await p.goto(base + '/my-files'); await item('Handout').waitFor();
  for (const [n, says] of [['Handout', /You added it/], ['Marks.xlsx', /You added it/], ['First lesson', /You made it/]]) { const t = await item(n).innerText(); assert.match(t, says, n + ': ' + t); }

  // The same + New in My Files and in a school folder, without what can't be kept there. Nothing is cut off, and each row has its picture.
  await p.getByRole('button', { name: '+ New', exact: true }).click(); const mine = await rows(); await p.keyboard.press('Escape');
  await p.goto(base + '/my-files?library=drive-demo'); await p.locator('.ma-main h1', { hasText: 'Exam practice' }).waitFor();
  await p.getByRole('button', { name: '+ New', exact: true }).click();
  // A school's folder also makes self-practice, after the three kinds of lesson.
  const kept = mine.filter((r) => !['New folder', 'Upload files…', 'Recording', 'Video'].includes(r)); kept.splice(kept.indexOf('Face-to-face, with printouts') + 1, 0, 'Self-practice');
  assert.deepEqual(await rows(), kept);
  assert.deepEqual(await menu.getByRole('menuitem').evaluateAll((all) => all.filter((e) => !e.querySelector('svg') || [...e.querySelectorAll('span')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden')).map((e) => e.innerText)), []);
  if (process.env.FILES_SHOTS) await p.screenshot({ path: process.env.FILES_SHOTS + '/school-new.png' });
  await menu.getByRole('menuitem', { name: 'Flashcards', exact: true }).click(); await p.waitForURL('**/doc/*');

  // Shared by me: a document has what a lesson has, and taking the last person away takes it off the list.
  await p.goto(base + '/my-files?show=shared&by=me'); await item('Shared notes').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Who can open it…', exact: true }).click();
  const share = p.getByRole('dialog', { name: /Shared notes/ }); await share.getByText('Lena Park').first().waitFor();
  if (process.env.FILES_SHOTS) await p.screenshot({ path: process.env.FILES_SHOTS + '/who.png' });
  await share.getByRole('button', { name: /What Lena Park can do/ }).click(); await p.getByRole('menuitem', { name: /Remove/ }).or(p.getByRole('option', { name: /Remove/ })).first().click();
  await p.waitForFunction((k) => !JSON.parse(localStorage.getItem('mockfs'))[k].memberIds.length, doc('Shared notes'));
  await p.keyboard.press('Escape'); await item('Shared notes').waitFor({ state: 'detached' });

  // What uses space: every file under what it is, and what is deleted for good no longer counted.
  const legend = async () => { await p.goto(base + '/settings#set-pictures-and-storage'); await p.locator('.st-card .ma-legend').waitFor(); await p.locator('.st-card .ma-legend', { hasText: '31 KB' }).waitFor(); return Object.fromEntries((await p.locator('.st-card .ma-legend > span').allInnerTexts()).map((t) => t.split('\n').map((x) => x.trim()).filter(Boolean))); };
  let l = await legend(); const bin = parseInt(l['Recycle bin']);
  assert.equal(l.PDFs, '31 KB'); assert.equal(l['Collab documents'], '2 KB'); assert.notEqual(l['Other files'], '0'); assert.match(l.Lessons, /KB/);
  if (process.env.FILES_SHOTS) await p.screenshot({ path: process.env.FILES_SHOTS + '/space.png' });
  // The recycle bin says where each file was.
  await p.goto(base + '/my-files?show=bin'); await p.locator('.file-bin-list li', { hasText: 'Old notes' }).getByText(/From My Files › Unit 3 ·/).waitFor();
  if (process.env.FILES_SHOTS) await p.screenshot({ path: process.env.FILES_SHOTS + '/bin.png' });
  await p.getByRole('button', { name: 'Permanently delete Old handout' }).click(); await p.getByRole('button', { name: 'Delete permanently', exact: true }).last().click();
  await p.locator('.file-bin-list li', { hasText: 'Old handout' }).waitFor({ state: 'detached' });
  l = await legend(); assert.equal(bin - parseInt(l['Recycle bin']), 48, 'the file deleted for good is off the recycle bin’s figure');

  // A lesson can't take the name of another in its folder, and says so.
  await p.goto(base + '/doc/' + ids['Second lesson']); const name = p.getByRole('textbox', { name: 'Title', exact: true }); await name.click(); await name.fill('First lesson'); await p.keyboard.press('Enter');
  await p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: 'already called “First lesson”' }).waitFor();
  assert.equal(await p.evaluate((k) => JSON.parse(localStorage.getItem('mockfs'))[k].title, doc('Second lesson')), 'Second lesson');
  await p.keyboard.press('Escape'); await name.click(); await name.fill('Third lesson'); await p.keyboard.press('Enter');
  await p.waitForFunction((k) => JSON.parse(localStorage.getItem('mockfs'))[k].title === 'Third lesson', doc('Second lesson'));

  // An uploaded sound opens its editor. Left either way, My Files is as it was, with nothing over it.
  await p.goto(base + '/my-files?show=files'); await item('Handout').waitFor();
  const look = () => p.evaluate(() => { const r = document.documentElement, b = [...document.querySelectorAll('.ma-add .btn')].at(-1); return [...['--app-c', '--app-deep', '--tools-mix'].map((k) => r.style.getPropertyValue(k)), 'appBar' in r.dataset, getComputedStyle(b).backgroundColor].join(' '); });
  const was = await look();
  for (const leave of ['Discard recording', 'Save and leave']) {
    await p.locator('.ma input[type=file]:not([accept])').first().setInputFiles({ name: 'Station.wav', mimeType: 'audio/wav', buffer: sound });
    const ed = p.getByRole('dialog', { name: 'Recording editor' }); await ed.locator('.sx-tl').waitFor({ timeout: 30000 }); await ed.locator('.sx-name').fill('Station platform');
    await ed.locator('.ed-mark .suite-icon').click(); await p.getByRole('button', { name: leave, exact: true }).click();
    if (leave === 'Save and leave') await p.waitForTimeout(500);
    await ed.waitFor({ state: 'detached', timeout: 30000 }); await p.waitForTimeout(400);
    assert.equal(await p.getByRole('dialog').count(), 0, leave + ' leaves a window open'); assert.equal(await look(), was, leave + ' leaves My Files without its colours');
  }
  await item('Station platform').waitFor(); if (process.env.FILES_SHOTS) await p.screenshot({ path: process.env.FILES_SHOTS + '/left.png' });
}
