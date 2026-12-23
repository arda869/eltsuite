// The class notebook, in a real browser against stand-ins for Firebase. SMOKE_BASE_URL says where the app is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:5980';
// One process for every tab: the stand-in database is one localStorage entry, and two processes writing it at the
// same moment lose one of the writes, which the real one never does.
const browser = await chromium.launch({ args: ['--process-per-site'] });
const errors = [];
async function open(context, path) {
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(String(e.stack || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|collab Error: PERMISSION_DENIED/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + path);
  await p.waitForFunction(() => window.__mockDone, null, { timeout: 60000 });
  return p;
}
const axeJs = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const axe = async (p, name) => {
  await p.addScriptTag({ content: axeJs });
  await p.waitForTimeout(400);
  const bad = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(', ')}`));
  assert.deepEqual(bad, [], name);
};
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  context.setDefaultTimeout(30000);
  const t = await open(context, '/?seed');
  const { classId } = await t.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await t.goto(`${BASE}/class/${classId}`);
  await t.getByRole('button', { name: 'Class notebook' }).click();
  // The first lesson's section opens with a page to write on.
  await t.locator('.cnb-sheet').waitFor({ timeout: 60000 });
  assert.equal(await t.locator('.cnb-page').count(), 1);
  assert.match(t.url(), /tab=notebook.*section=l-/);

  // A click puts a note there; a click that writes nothing leaves nothing.
  const sheet = t.locator('.cnb-sheet');
  const box = await sheet.boundingBox();
  await t.mouse.click(box.x + 80, box.y + 160);
  await t.keyboard.type('Used to is for things that were true before');
  await t.locator('.cnb-note', { hasText: 'Used to is for' }).waitFor();
  await t.mouse.click(box.x + 500, box.y + 400);
  await t.waitForTimeout(200);
  await t.mouse.click(box.x + 520, box.y + 160);
  await t.keyboard.type('New words');
  await t.waitForTimeout(300);
  assert.equal(await t.locator('.cnb-note').count(), 2, 'the empty note went');

  // Two people at once, in the same note.
  const m = await open(context, `/notebook?as=Mia`);
  await m.goto(`${BASE}/notebook`);
  await m.locator('.cnb-note', { hasText: 'Used to is for' }).waitFor({ timeout: 60000 });
  assert.equal(await m.getByRole('button', { name: 'Add a section' }).count(), 0);
  const mNote = m.locator('.cnb-note', { hasText: 'Used to is for' }).locator('.ProseMirror');
  await mNote.click(); await m.keyboard.press('Control+End');
  const tNote = t.locator('.cnb-note', { hasText: 'Used to is for' }).locator('.ProseMirror');
  await tNote.click(); await t.keyboard.press('Control+Home');
  await Promise.all([m.keyboard.type(' and are not now.', { delay: 25 }), t.keyboard.type('Grammar: ', { delay: 40 })]);
  const said = 'Grammar: Used to is for things that were true before and are not now.';
  const words = (p) => p.locator('.cnb-note').first().locator('.ProseMirror').evaluate((el) => { const c = el.cloneNode(true); c.querySelectorAll('[class*=collaboration-cursor]').forEach((x) => x.remove()); return c.textContent.replace(/\u2060/g, ''); });
  for (const p of [t, m]) await p.waitForFunction(() => /not now\./.test(document.querySelector('.cnb-note')?.textContent ?? '') && /Grammar:/.test(document.querySelector('.cnb-note')?.textContent ?? ''));
  await t.waitForTimeout(500);
  assert.equal(await words(t), said); assert.equal(await words(m), said);
  assert.equal(await t.locator('.cnb-people > span').count(), 1);
  assert.ok(await t.locator('[class*=collaboration-cursor]').count(), 'the learner’s cursor shows');

  // Undo takes back my own writing, not theirs.
  await t.bringToFront(); await tNote.click();
  await t.keyboard.press('Control+z');
  await t.waitForTimeout(400);
  assert.match(await words(t), /are not now\./);
  assert.doesNotMatch(await words(t), /^Grammar: Used/);
  await t.keyboard.press('Control+y'); await t.waitForTimeout(300);
  assert.equal(await words(t), said);

  // Move by the top edge.
  const second = t.locator('.cnb-note', { hasText: 'New words' });
  await second.hover();
  const g = await second.locator('.cnb-grip').boundingBox(), was = await second.boundingBox();
  await t.mouse.move(g.x + 20, g.y + 6); await t.mouse.down(); await t.mouse.move(g.x + 60, g.y + 66, { steps: 5 }); await t.mouse.up();
  await t.waitForTimeout(200);
  const now = await second.boundingBox();
  assert.ok(Math.abs(now.x - was.x - 40) < 2 && Math.abs(now.y - was.y - 60) < 2, 'the note moved with the pointer');

  // Draw; the learner sees it; the eraser takes it away.
  await t.getByRole('tab', { name: 'Draw' }).click();
  await t.getByRole('button', { name: 'Pen', exact: true }).click();
  await t.mouse.move(box.x + 100, box.y + 400); await t.mouse.down(); await t.mouse.move(box.x + 300, box.y + 430, { steps: 12 }); await t.mouse.up();
  await m.locator('.cnb-ink path').first().waitFor({ state: 'attached' });
  assert.equal(await t.locator('.cnb-ink path').count(), 1);
  await t.getByRole('button', { name: 'Eraser' }).click();
  await t.mouse.move(box.x + 200, box.y + 380); await t.mouse.down(); await t.mouse.move(box.x + 200, box.y + 450, { steps: 10 }); await t.mouse.up();
  await t.waitForTimeout(300);
  assert.equal(await m.locator('.cnb-ink path').count(), 0);
  await t.keyboard.press('Control+z'); await t.waitForTimeout(300);
  assert.equal(await m.locator('.cnb-ink path').count(), 1, 'undo brings the stroke back');
  await t.getByRole('tab', { name: 'Home' }).click();

  // Reload: everything is still there, on the same page.
  await t.reload();
  await t.locator('.cnb-note', { hasText: said }).waitFor({ timeout: 60000 });
  await t.locator('.cnb-ink path').first().waitFor({ state: 'attached' });

  // The connection drops while the teacher writes, and the page is closed: the words are kept, and reach everyone later.
  await t.evaluate(() => sessionStorage.setItem('mockrtdb-faults', JSON.stringify([{ path: 'notebookPages', count: 9999, code: 'PERMISSION_DENIED' }])));
  await t.locator('.cnb-note', { hasText: 'New words' }).locator('.ProseMirror').click();
  await t.waitForTimeout(200); await t.keyboard.press('Control+End'); await t.keyboard.type(' to keep');
  await t.locator('.cnb-problem').waitFor();
  assert.equal(await m.getByText('New words to keep').count(), 0);
  t.on('dialog', (d) => d.accept());
  await t.evaluate(() => sessionStorage.removeItem('mockrtdb-faults'));
  await t.reload();
  await t.locator('.cnb-note', { hasText: 'New words to keep' }).waitFor({ timeout: 60000 });
  await m.locator('.cnb-note', { hasText: 'New words to keep' }).waitFor();

  // A picture dropped on the page is seen by everyone.
  await t.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#3d6fb6'; g.fillRect(0, 0, 900, 500);
    const f = new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'sea.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f);
    const el = document.querySelector('.cnb-sheet'), r = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 500, clientY: r.y + 400 };
    el.dispatchEvent(new DragEvent('dragover', at)); el.dispatchEvent(new DragEvent('drop', at));
  });
  await m.waitForFunction(() => document.querySelector('.cnb-pic img')?.naturalWidth > 0);

  // Another page.
  await t.locator('.cnb-pages .cnb-add').click();
  await t.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);

  // Read only, then hidden.
  const menuOf = async (name) => { const row = t.locator('.cnb-pages li').first(); await row.hover(); await row.getByRole('button', { name: /more$/ }).click(); await t.getByRole('menuitem', { name }).click(); };
  await menuOf('Learners can only read');
  await m.locator('.cnb-note-line').waitFor();
  assert.equal(await m.locator('.cnb-note .ProseMirror').first().getAttribute('contenteditable'), 'false');
  await menuOf('Let learners write');
  await m.locator('.cnb-note-line').waitFor({ state: 'detached' });
  await menuOf('Hide from learners');
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 1);
  await menuOf('Show to learners');
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);

  // By keyboard alone: a note is written, moved, made wider and taken away.
  await t.locator('.cnb-page').first().click();
  await t.locator('.cnb-note', { hasText: 'New words' }).waitFor();
  const notes = await t.locator('.cnb-note').count();
  await t.locator('.cnb-sheet').focus(); await t.keyboard.press('Enter'); await t.keyboard.type('By keyboard');
  const typed = t.locator('.cnb-note', { hasText: 'By keyboard' });
  await t.keyboard.press('Escape');
  const from = await typed.boundingBox();
  await t.keyboard.press('ArrowRight'); await t.keyboard.press('Shift+ArrowDown'); await t.keyboard.press('Alt+ArrowLeft');
  const to = await typed.boundingBox();
  assert.deepEqual([to.x - from.x, to.y - from.y, to.width - from.width].map(Math.round), [10, 40, -10]);
  await t.keyboard.press('Delete');
  assert.equal(await t.locator('.cnb-note').count(), notes);
  // The Tab key goes down the page as it is seen.
  await t.keyboard.press('Escape');
  const tops = await t.locator('.cnb-sheet > :is(.cnb-note, .cnb-pic)').evaluateAll((l) => l.map((e) => e.offsetTop));
  assert.ok(tops.every((y, i) => !i || y >= tops[i - 1] - 24), `in order: ${tops}`);

  // The page's settings are the same pane as in a lesson.
  await t.getByRole('tab', { name: 'View' }).click();
  await t.getByRole('button', { name: 'Page settings' }).click();
  await t.getByRole('complementary', { name: 'Page settings' }).getByRole('button', { name: 'Squares' }).click();
  await m.locator('.cnb-page').first().click();
  await m.locator('.cnb-sheet.is-squared').waitFor();
  if (process.env.SHOTS) { await t.waitForTimeout(400); await t.screenshot({ path: `${process.env.SHOTS}/class-settings.png` }); }
  await axe(t, 'The notebook with its settings');
  await t.getByRole('button', { name: 'Page settings' }).click();

  // Delete, and put back.
  await menuOf('Delete page');
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 1);
  await t.getByRole('button', { name: 'Put back' }).click();
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);
  // The bin: put back later from there, or gone for good.
  await menuOf('Delete page');
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 1);
  await t.getByRole('button', { name: 'Bin', exact: true }).click();
  const bin = t.getByRole('region', { name: 'Notebook bin' });
  await bin.getByText('30 days left').waitFor();
  await axe(t, 'The bin');
  if (process.env.SHOTS) await t.screenshot({ path: `${process.env.SHOTS}/bin.png` });
  await bin.getByRole('button', { name: /^Put back/ }).click();
  await t.locator('.cnb-note', { hasText: 'New words' }).waitFor();
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);
  assert.equal(await m.getByRole('button', { name: 'Bin', exact: true }).count(), 0);
  await menuOf('Delete page');
  await t.getByRole('button', { name: 'Bin', exact: true }).click();
  await bin.getByRole('button', { name: /for good$/ }).click();
  await t.getByRole('dialog').getByRole('button', { name: 'Delete for good' }).click();
  await bin.getByText(/^Nothing in the bin/).waitFor();
  assert.deepEqual(errors, []);
  console.log('Class notebook: passed');
} catch (e) {
  console.error(e); console.error(errors.slice(0, 6).join('\n').slice(0, 3000));
  let i = 0;
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${process.env.SHOTS || '.'}/fail-${i++}.png` }).catch(() => {});
  process.exitCode = 1;
} finally { await browser.close(); }
