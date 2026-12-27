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
  await p.getByText('We couldn’t open that just now.').first().waitFor(); assert.ok(await text.isVisible());
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/ShareDialog|<Part>|Failed to fetch dynamically|ERR_FAILED/.test(e)));
}
