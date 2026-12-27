// Cut, Copy and Paste: one row at the top of every right-click menu. With words at first, only icons after 25 uses.
import assert from 'node:assert/strict';

const SHOTS = process.env.CLIP_SHOTS;
export const clipRowJourneys = ({ session, BASE, axe }) => ({
  'Right-click menus: Cut, Copy and Paste are one row, and only icons after 25 uses': async (b) => {
    const s = await session(b), { p, ctx } = s;
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    const menu = p.locator('.ctx-menu'), row = menu.locator('.clip-row'), cell = (n) => row.getByRole('menuitem', { name: n, exact: true });
    const shot = async (name, pg = p) => { if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${name}.png` }); };
    const on = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent);
    const url = `${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`, field = p.locator('.task-editor .ProseMirror').first();
    const word = async () => {
      const at = await field.evaluate((el) => { const w = document.createTreeWalker(el, 4); let n; while ((n = w.nextNode())) { const m = /slowly/.exec(n.data); if (!m) continue; n.parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const c = r.getBoundingClientRect(); if (c.width) return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; } });
      await p.mouse.dblclick(at.x, at.y); await p.mouse.click(at.x, at.y, { button: 'right' }); await row.waitFor();
    };
    const close = async () => { await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); };
    const look = () => row.evaluate((r) => {
      const m = r.closest('.ctx-menu'), mb = m.getBoundingClientRect(), cells = [...r.children].map((c) => c.getBoundingClientRect());
      return { first: m.firstElementChild === r, width: Math.round(m.offsetWidth), cells: cells.map((c) => Math.round(c.width)), tops: new Set(cells.map((c) => Math.round(c.top))).size, x: cells.map((c) => Math.round(c.left - mb.left)), words: [...r.querySelectorAll('.ctx-l')].map((w) => w.getClientRects().length > 0), line: parseFloat(getComputedStyle(r).borderBottomWidth) > 0 };
    });
    await p.goto(url); await field.waitFor(); await p.waitForTimeout(800);

    // A line of its own, in no box: in one, the first click chooses the box.
    await field.locator(':scope > p').last().click(); await p.keyboard.type('Read these words slowly today.');

    // Words under the icons, in three equal cells, above the colours.
    await word();
    const a = await look();
    assert.ok(a.first && a.line && a.tops === 1, 'one row at the very top with a line under it: ' + JSON.stringify(a));
    assert.ok(a.cells.length === 3 && Math.max(...a.cells) - Math.min(...a.cells) <= 1, 'equal cells: ' + a.cells);
    assert.deepEqual(a.words, [true, true, true]);
    await axe(p, 'Right-click menu with words');
    await cell('Copy').hover(); await p.getByRole('tooltip').filter({ hasText: /^Copy\s(Ctrl\+C|⌘C)$/ }).waitFor(); await shot('lesson-a');

    // The keyboard: along the row, down to the next row, and back to the same cell.
    await close(); await word();
    await p.keyboard.press('ArrowDown'); assert.equal(await on(), 'Cut');
    await p.keyboard.press('ArrowRight'); assert.equal(await on(), 'Copy');
    await p.getByRole('tooltip').filter({ hasText: /^Copy/ }).waitFor();
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); assert.equal(await on(), 'Cut');
    await p.keyboard.press('ArrowLeft'); assert.equal(await on(), 'Paste');
    await p.keyboard.press('ArrowDown'); assert.ok(!['Cut', 'Copy', 'Paste'].includes(await on()), 'Down leaves the row');
    await p.keyboard.press('ArrowUp'); assert.equal(await on(), 'Paste', 'Up comes back to the same cell');
    await p.keyboard.press('Home'); await p.keyboard.press('c'); assert.ok(['Cut', 'Copy'].includes(await on()), 'a letter finds a cell');
    await cell('Copy').focus(); await p.keyboard.press('Enter'); await menu.waitFor({ state: 'detached' });
    await p.getByRole('tooltip').waitFor({ state: 'detached' });
    assert.ok((await p.evaluate(() => navigator.clipboard.readText())).trim().length > 3, 'Enter copies');

    // Nothing chosen: Cut and Copy are grey and Paste has not moved. A text field has the same row.
    const instr = p.locator('.instr-editor').first(); await instr.click(); await p.keyboard.press('End'); await instr.click({ button: 'right', position: { x: 3, y: 8 } }); await row.waitFor();
    assert.deepEqual(await row.locator('button').evaluateAll((l) => l.map((x) => x.disabled)), [true, true, false]);
    const grey = await look(); assert.ok(grey.first && grey.cells.length === 3); await close();

    // 25 uses from the menus, counting the one above. Never while one is open; the shortcut does not count.
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1'].clipUses ?? 0);
    for (let i = 0; i < 3; i++) await p.keyboard.press('ControlOrMeta+c');
    for (let i = 1; i < 25; i++) { await word(); assert.equal((await look()).words[1], true, `words at use ${i}`); await cell('Copy').click(); await menu.waitFor({ state: 'detached' }); }
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1'].clipUses === 25);
    const icons = async (what) => {
      await word(); const c = await look();
      assert.deepEqual(c.words, [false, false, false], what);
      assert.equal(c.width, a.width, 'the menu is as wide as before'); assert.ok([...c.x, ...c.cells].every((n, i) => Math.abs(n - [...a.x, ...a.cells][i]) <= 1), 'nothing moves sideways: ' + JSON.stringify([a, c]));
    };
    await icons('icons only at the next opening');
    for (const n of ['Cut', 'Copy', 'Paste']) assert.equal(await cell(n).count(), 1, n + ' keeps its name');
    await axe(p, 'Right-click menu with icons only');
    await cell('Copy').hover(); await p.getByRole('tooltip').filter({ hasText: /^Copy\s(Ctrl\+C|⌘C)$/ }).waitFor(); await shot('lesson-icons');
    await cell('Copy').click(); await menu.waitFor({ state: 'detached' }); assert.equal(await saved(), 25, 'it stops counting');

    // Kept with the person: after a reload, and on a device that has never counted.
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('elt-clip-uses')).forEach((k) => localStorage.removeItem(k)));
    await p.reload(); await field.waitFor(); await p.waitForTimeout(800); await icons('icons only after a reload'); await close();

    // Larger text keeps the words.
    const size = (t) => p.evaluate(async (t) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'users', 'teacher1'), { textSize: t }); }, t);
    await size('L'); await p.reload(); await field.waitFor(); await p.waitForTimeout(800); await word(); assert.deepEqual((await look()).words, [true, true, true], 'larger text keeps the words'); await close(); await size('M');

    // A phone's sheet always has the words.
    await p.setViewportSize({ width: 390, height: 800 }); await p.goto(`${BASE}/people`); const find = p.locator('main input, .shell input').first(); await find.waitFor(); await find.fill('Mia'); await find.selectText();
    await find.click({ button: 'right' }); await p.locator('.ctx-sheet .clip-row').waitFor();
    const phone = await look(); assert.deepEqual(phone.words, [true, true, true]); assert.ok(phone.first && phone.tops === 1);
    await shot('phone');
    await cell('Cut').waitFor(); await menu.getByRole('menuitem', { name: 'Cancel' }).click();
    return s;
  },
});
