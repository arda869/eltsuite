// The map editor's pens, layers and folding tools, against the app with stand-ins for Firebase: each pen
// shows its real line before you draw, the next piece of line follows the pointer in that look, Enter
// finishes and Esc stops, layers are grouped by type, and the tools (to the window's rail) and side panel
// fold to give the map more room. MAP_SHOTS=<folder> also saves screenshots. MAP_PORT changes the port (5306).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);

const port = Number(process.env.MAP_PORT || 5306), base = `http://127.0.0.1:${port}`;
const shots = process.env.MAP_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let browser, step = 'setup';
const errors = [];
const shot = async (page, name, options = {}) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, ...options }); };
// The same accessibility rules as `npm run a11y`, on the map editor only.
const axe = async (page, where) => {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await page.evaluate(async () => (await window.axe.run('.dz-map-editor', { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`));
  assert.deepEqual(found, [], `no accessibility problems ${where}`);
};

const PENS = ['Road', 'Main road', 'Grey road', 'Narrow track', 'River', 'River with waves', 'Stream', 'Footpath', 'Path with two lines', 'Wall', 'Thin wall', 'Fence', 'Bridge', 'Area or field'];

try {
  let ready = false;
  for (let attempt = 0; attempt < 240; attempt++) { if (await fetch(base).then(r => r.ok, () => false)) { ready = true; break; } await new Promise(r => setTimeout(r, 250)); }
  assert(ready, 'the test server must start');
  browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));

  step = 'seed';
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await page.waitForLoadState('networkidle');
  const demo = await page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts');
    const { addTask } = await import('/src/lib/tasks.ts'), { MAP_PRESETS, cloneFigure } = await import('/src/figures/figureTemplates.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const figure = cloneFigure(MAP_PRESETS.find(p => p.id === 'recreation').figure);
    await addTask(d.classId, d.itemId, 0, 'task', { title: 'Directions on the map', instructions: 'Look at the map. Answer the questions.', content: { type: 'doc', content: [{ type: 'map', attrs: { id: 'town', figure, caption: 'Our recreation ground' } }, { type: 'paragraph' }] } });
    return d;
  });

  step = 'open the map editor';
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
  await page.getByRole('button', { name: /Directions on the map(?:$|\s)/ }).first().click();
  await page.locator('.lesson-task-surface__preview').click();
  // Clicking the map opens it; its bar (the element bar) also holds Edit the map.
  await page.locator('.fig-node').first().click({ position: { x: 40, y: 40 } });
  const map = page.getByRole('dialog', { name: 'Edit map' });
  await map.waitFor({ timeout: 3000 }).catch(() => page.locator('.el-bar').getByRole('button', { name: 'Edit the map', exact: true }).click());
  await map.waitFor();
  const canvas = map.getByLabel('Editable map canvas');
  const canvasWidth = async () => (await canvas.boundingBox()).width;

  step = 'each pen shows its real line';
  const pens = map.getByRole('group', { name: 'Pens' }).locator('.dz-map-pen');
  // A layer can have the same name as a pen (a road called “Road”), so pens are found among the pens.
  const penButton = name => map.getByRole('group', { name: 'Pens' }).getByRole('button', { name, exact: true });
  assert.deepEqual(await pens.allTextContents(), PENS, 'every pen, named; the first pen of each kind keeps the old tool name');
  for (const name of ['Road', 'River', 'Footpath', 'Wall', 'Fence', 'Bridge', 'Area or field']) assert.equal(await penButton(name).count(), 1, `${name} is still one button`);
  const samples = await pens.locator('canvas').evaluateAll(list => list.map(c => {
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let ink = 0, sum = 0;
    for (let i = 0; i < data.length; i += 4) { const v = data[i] + data[i + 1] + data[i + 2]; if (v < 600) ink++; sum = (sum * 31 + v) % 1000003; }
    return { ink, sum };
  }));
  for (const [n, sample] of samples.entries()) assert.ok(sample.ink > 40, `${PENS[n]} draws its line before you use it`);
  assert.equal(new Set(samples.map(s => s.sum)).size, PENS.length, 'every pen draws a different line');
  await pens.filter({ hasText: 'River with waves' }).hover();
  const peek = map.locator('.dz-pen-peek');
  await peek.getByText('Small waves along both banks.').waitFor();
  assert.equal(await peek.locator('b').textContent(), 'River with waves');
  await shot(page, '4.06-map-pens');

  step = 'draw with a pen: a ghost in its look, Enter finishes';
  await penButton('Main road').click();
  assert.equal(await penButton('Main road').getAttribute('aria-pressed'), 'true');
  await map.locator('.dz-map-pen-now').getByText('Main road').waitFor();
  await map.getByText('Click the starting point').waitFor();
  await page.waitForTimeout(300); // the map makes room for the bar with the pen in hand
  const box = await canvas.boundingBox();
  const at = (x, y) => ({ x: box.width * x, y: box.height * y });
  const darkness = () => canvas.evaluate(c => {
    // Along the line from 20% to 45% across, 82% down, a little off its middle.
    const g = c.getContext('2d'); let dark = 0;
    for (let x = 230; x < 430; x += 4) { const [r, gr, b] = g.getImageData(x, Math.round(720 * .82) + 8, 1, 1).data; dark += 765 - r - gr - b; }
    return dark;
  });
  const before = await darkness();
  await canvas.click({ position: at(.2, .82) });
  await page.mouse.move(box.x + box.width * .45, box.y + box.height * .82, { steps: 4 });
  await map.getByText('1 point placed').waitFor();
  const ghost = await darkness();
  assert.ok(ghost > before + 4000, `the next piece of road follows the pointer in the pen's look (${before} → ${ghost})`);
  await canvas.click({ position: at(.45, .82) });
  await page.mouse.move(box.x + box.width * .62, box.y + box.height * .74, { steps: 4 });
  await shot(page, '4.06-drawing-with-pen');
  const roads = map.getByRole('group', { name: 'Roads and paths' }).locator('.dz-layer-row');
  const roadCount = await roads.count();
  await page.keyboard.press('Enter');
  await map.getByText('Click the starting point').waitFor({ state: 'detached' });
  assert.equal(await roads.count(), roadCount + 1, 'Enter finishes the line, and it goes with the roads');
  const pen = map.getByRole('radiogroup', { name: 'Pen' });
  assert.equal(await pen.getByRole('radio', { name: 'Main road' }).getAttribute('aria-checked'), 'true', 'the new line keeps the pen it was drawn with');
  await axe(page, 'with pens in the tools and in the side panel');
  await pen.getByRole('radio', { name: 'Grey road' }).click();
  assert.equal(await pen.getByRole('radio', { name: 'Grey road' }).getAttribute('aria-checked'), 'true', 'a line can change pen later');

  step = 'Esc stops a line, then puts the pen down';
  await penButton('River with waves').click();
  await canvas.click({ position: at(.7, .2) });
  await canvas.click({ position: at(.8, .3) });
  await map.getByText('2 points placed').waitFor();
  await page.keyboard.press('Escape');
  await map.getByText('Click the starting point').waitFor();
  assert.equal(await page.getByRole('dialog', { name: 'Edit map' }).count(), 1, 'Esc does not close the map editor');
  await page.keyboard.press('Escape');
  await map.locator('.dz-map-pen-now').waitFor({ state: 'detached' });
  assert.equal(await map.getByRole('group', { name: 'Pens' }).locator('.dz-map-pen[aria-pressed="true"]').count(), 0, 'Esc again puts the pen down (back to Select and move)');
  assert.equal(await page.getByRole('dialog', { name: 'Edit map' }).count(), 1, 'and still does not close the map editor');

  step = 'layers grouped by type';
  const groups = map.locator('.dz-layer-group-head');
  const names = (await groups.locator('span').allTextContents());
  const order = ['Letters and labels', 'Map symbols', 'Buildings and rooms', 'Walls, fences and doors', 'Roads and paths', 'Water and green spaces'];
  assert.deepEqual(names, order.filter(n => names.includes(n)), 'groups in the order the map draws them, top first');
  assert.ok(names.includes('Roads and paths') && names.includes('Letters and labels'), 'roads and letters have their own groups');
  for (const n of await groups.all()) {
    const shown = await n.locator('small').textContent(), rows = await n.locator('xpath=..').locator('.dz-layer-row').count();
    assert.equal(Number(shown), rows, 'each group shows how many layers it has');
  }
  const letters = map.getByRole('button', { name: /^Letters and labels/ });
  await letters.click();
  assert.equal(await letters.getAttribute('aria-expanded'), 'false');
  assert.equal(await map.getByRole('group', { name: 'Letters and labels' }).locator('.dz-layer-row').count(), 0, 'a group folds away');
  await map.locator('.dz-map-inspector').evaluate(e => { e.scrollTop = e.scrollHeight; });
  await shot(page, '4.06-layers-grouped');
  await letters.click();
  assert.equal(await letters.getAttribute('aria-expanded'), 'true');

  step = 'fold the tools and the side panel';
  // The tools fold to the window's rail of tools (board 08); the side panel folds to a slim rail too.
  const open = await canvasWidth();
  const rail = map.getByRole('tablist', { name: 'Map tools' });
  await map.getByRole('button', { name: 'Hide the tools' }).click();
  await map.locator('.dz-figure-work.is-tools-folded').waitFor();
  assert.equal(await rail.getByRole('tab', { name: 'Select', exact: true }).count(), 1, 'Select and move stays on the rail');
  await map.getByRole('button', { name: 'Hide the side panel' }).click();
  await page.waitForFunction(width => document.querySelector('.dz-map-canvas-wrap canvas').getBoundingClientRect().width > width * 1.05, open);
  const folded = await canvasWidth();
  console.log(`map width with the tools open ${Math.round(open)} px, folded ${Math.round(folded)} px`);
  await rail.getByRole('tab', { name: 'Lines', exact: true }).click();
  const set = map.getByRole('tabpanel', { name: 'Lines' });
  await set.waitFor();
  assert.equal(await set.locator('.dz-map-pen').count(), PENS.length, 'the pens open beside the rail');
  await shot(page, '4.06-tools-folded');
  await axe(page, 'with the tools folded and the pens open');
  await set.getByRole('button', { name: 'Footpath', exact: true }).click();
  await set.waitFor({ state: 'hidden' });
  await map.locator('.dz-map-pen-now').getByText('Footpath').waitFor();
  await rail.getByRole('tab', { name: 'Places', exact: true }).click();
  await map.getByRole('tabpanel', { name: 'Places' }).waitFor();
  await page.keyboard.press('Escape');
  await map.getByRole('tabpanel', { name: 'Places' }).waitFor({ state: 'hidden' });
  assert.equal(await page.getByRole('dialog', { name: 'Edit map' }).count(), 1, 'Esc closes the tools opened from the rail, not the map editor');
  await map.getByRole('button', { name: 'Show the tools' }).click();
  await map.getByRole('button', { name: 'Show the side panel' }).click();
  await map.getByRole('button', { name: 'Hide the tools' }).waitFor();
  assert.ok(Math.abs(await canvasWidth() - open) < 4, 'the tools and the panel come back as they were');

  step = 'a small laptop';
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  const small = await canvasWidth();
  await map.getByRole('button', { name: 'Hide the tools' }).click();
  await map.getByRole('button', { name: 'Hide the side panel' }).click();
  await page.waitForTimeout(300);
  const smallFolded = await canvasWidth();
  console.log(`on a 1024 × 768 screen: ${Math.round(small)} px, folded ${Math.round(smallFolded)} px`);
  assert.ok(smallFolded > small * 1.3, 'on a small screen, folding the tools makes the map much bigger');
  await map.getByRole('button', { name: 'Show the tools' }).click();
  await map.getByRole('button', { name: 'Show the side panel' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });

  // Lines were drawn, so Cancel asks first.
  await map.getByRole('button', { name: 'Cancel', exact: true }).click();
  await map.getByRole('alertdialog', { name: 'Close without saving' }).getByRole('button', { name: 'Close without saving' }).click();
  await map.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log('PASS map pens with real lines, ghost line, Enter and Esc, layers grouped by type, folding tools and panel');
} catch (e) {
  console.error(`Failed at: ${step}`, errors);
  if (shots) for (const [n, p] of browser?.contexts()[0]?.pages().entries() ?? []) await p.screenshot({ path: `${shots}/map-failure-${n}.png` }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  server.kill();
}
