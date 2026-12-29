// The class notebook: printing it, finding words, earlier versions and what goes on a page besides notes.
// In a real browser against stand-ins for Firebase. SMOKE_BASE_URL says where the app is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';

const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:5980';
const browser = await chromium.launch({ args: ['--process-per-site'] });
const errors = [];
async function open(context, path) {
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(String(e.stack || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|collab Error: PERMISSION_DENIED/.test(m.text())) errors.push(m.text()); });
  if (path.includes('seed')) { await demoReady(p, BASE + path); return p; }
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
const shot = async (p, name) => { if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  context.setDefaultTimeout(30000);
  const t = await open(context, '/?seed');
  const { classId } = await t.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await t.goto(`${BASE}/class/${classId}?tab=notebook`);
  const sheet = t.locator('.cnb-sheet');
  await sheet.waitFor({ timeout: 60000 });
  const click = async (x, y) => { const b = await sheet.boundingBox(); await t.mouse.click(b.x + x, b.y + y); };
  const done = async () => { await t.keyboard.press('Escape'); await t.keyboard.press('Escape'); };
  await click(90, 170);
  for (let i = 1; i < 31; i++) { await t.keyboard.type(`Row ${i}: have you ever been to Rome? I have been there twice.`); await t.keyboard.press('Enter'); }
  await t.keyboard.type('the last row'); await done();
  await t.locator('.cnb-scroll').evaluate((e) => e.scrollTo(0, 0));
  await click(560, 170); await t.keyboard.type('a stopover'); await done();
  await t.getByRole('tab', { name: 'Draw' }).click();
  await t.getByRole('button', { name: 'Pen', exact: true }).click();
  { const b = await sheet.boundingBox(); await t.mouse.move(b.x + 560, b.y + 300); await t.mouse.down(); await t.mouse.move(b.x + 700, b.y + 340, { steps: 8 }); await t.mouse.up(); }
  await t.getByRole('tab', { name: 'Home' }).click();
  await t.locator('.cnb-add', { hasText: 'Add a page' }).click();
  await t.locator('.cnb-head textarea').fill('Travel words');
  await click(90, 170); await t.keyboard.type('jet lag'); await done();

  // ---- printing
  await t.locator('.cnb-page').first().click(); await t.locator('.cnb-note', { hasText: 'the last row' }).waitFor();
  await t.keyboard.press('Control+p');
  const win = t.getByRole('dialog');
  await win.getByText('Page 1 of 2').waitFor({ timeout: 60000 });
  await axe(t, 'The printing window');
  await shot(t, 'print');
  const print = async () => {
    const [w] = await Promise.all([context.waitForEvent('page'), win.getByRole('button', { name: 'Print', exact: true }).click()]);
    await w.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
    const out = await w.evaluate(() => [...document.querySelectorAll('.page')].map((p) => {
      const win = p.querySelector('.nbp-win').getBoundingClientRect(), rows = [];
      for (const el of p.querySelectorAll('.cnb-text p')) { if (getComputedStyle(el).visibility === 'hidden') continue; const r = document.createRange(); r.selectNodeContents(el); for (const b of r.getClientRects()) if (b.height && b.top < win.bottom && b.bottom > win.top) rows.push({ cut: b.top < win.top - 2 || b.bottom > win.bottom + 2 }); }
      return { title: p.querySelector('.band h1')?.textContent ?? '', words: [...p.querySelectorAll('.cnb-text p')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent).join('|'), drawn: p.querySelectorAll('.cnb-ink path').length, cut: rows.filter((r) => r.cut).length, foot: p.querySelector('.pn').textContent };
    }));
    await w.close();
    return out;
  };
  let pages = await print();
  assert.equal(pages.length, 2);
  assert.equal(pages[0].title, 'Class notes'); assert.equal(pages[1].title, '');
  assert.deepEqual(pages.map((p) => p.foot), ['1 / 2', '2 / 2']);
  assert.equal(pages[0].drawn, 1); assert.match(pages[0].words, /a stopover/); assert.match(pages[1].words, /the last row/);
  assert.deepEqual(pages.map((p) => p.cut), [0, 0], 'no row is cut between two sheets');
  await win.getByRole('radio', { name: 'This section' }).click();
  await win.getByText('Page 1 of 3').waitFor({ timeout: 60000 });
  pages = await print();
  assert.deepEqual(pages.map((p) => p.title), ['Class notes', '', 'Travel words']); assert.match(pages[2].words, /jet lag/);
  await t.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });

  // ---- find on this page, and on the others
  await t.keyboard.press('Control+f');
  const find = t.getByRole('search', { name: 'Find in the notebook' });
  await find.getByRole('searchbox').fill('JET');
  await find.getByText('Not on this page').waitFor();
  await find.getByText('On 1 other page').waitFor();
  await shot(t, 'find');
  await axe(t, 'Find in the notebook');
  await find.getByRole('button', { name: /Travel words/ }).click();
  await find.getByText('1 of 1').waitFor();
  await find.getByRole('searchbox').fill('row ');
  await find.getByRole('button', { name: /Class notes/ }).click();
  await find.getByText('1 of 31').waitFor();
  await find.getByRole('searchbox').press('Shift+Enter');
  await find.getByText('31 of 31').waitFor();
  assert.equal(await t.evaluate(() => [...CSS.highlights.get('cnb-find-now')].map(String).join()), 'row');
  assert.ok(await t.locator('.cnb-scroll').evaluate((e) => e.scrollTop > 200), 'it goes there');
  await shot(t, 'find-page');
  await t.keyboard.press('Escape'); await find.waitFor({ state: 'detached' });

  // ---- from Search, while the notebook is open and from Home; and a learner's own
  const palette = async (p, words, name) => { await p.keyboard.press('Control+k'); await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill(words); await p.getByRole('option', { name }).click(); };
  await palette(t, 'jet lag', /Travel words/);
  await t.locator('.cnb-note', { hasText: 'jet lag' }).waitFor();
  await t.goto(`${BASE}/`); await t.getByRole('button', { name: /Search/ }).first().waitFor();
  await palette(t, 'stopover', /Class notes/);
  await t.locator('.cnb-note', { hasText: 'a stopover' }).waitFor({ timeout: 60000 });
  const m = await open(context, '/notebook?as=Mia');
  await m.goto(`${BASE}/notebook`); await m.locator('.cnb-note', { hasText: 'a stopover' }).waitFor({ timeout: 60000 });
  await m.keyboard.press('Control+f'); await m.getByRole('searchbox', { name: 'Find in the notebook' }).fill('jet lag'); await m.getByText('On 1 other page').waitFor();

  assert.equal(await m.getByRole('button', { name: /: more$/ }).first().click().then(() => m.getByRole('menuitem', { name: 'Version history…' }).count()), 0, 'earlier versions are for teachers');
  await m.keyboard.press('Escape');

  // ---- earlier versions: the page before each ten minutes' first change, put back, and undone
  await t.goto(`${BASE}/class/${classId}?tab=notebook&section=${new URL(t.url()).searchParams.get('section')}&page=${new URL(t.url()).searchParams.get('page')}`);
  const note = t.locator('.cnb-note', { hasText: 'a stopover' });
  await note.waitFor({ timeout: 60000 });
  const later = (p) => p.evaluate(() => { const real = Date.now; Date.now = () => real() + 11 * 60000; });
  await later(t);
  await note.locator('.cnb-text').click(); await t.keyboard.press('Control+End'); await t.keyboard.type(', a layover'); await done();
  await t.waitForTimeout(500);
  await later(t);
  await note.locator('.cnb-grip').focus(); await t.keyboard.press('Delete'); await note.waitFor({ state: 'detached' });
  await t.waitForTimeout(500);
  await t.locator('.cnb-pages li').first().hover(); await t.locator('.cnb-pages .cnb-more').first().click(); await t.getByRole('menuitem', { name: 'Version history…' }).click();
  const old = t.getByRole('dialog', { name: 'Version history' });
  await old.locator('.versions-list button').nth(1).waitFor();
  assert.ok(await old.locator('.versions-list button').count() >= 2); // one more when the test runs across the end of a ten minutes
  await old.locator('.cnb-note', { hasText: 'a stopover, a layover' }).waitFor();
  await t.waitForTimeout(400);
  await axe(t, 'Version history');
  await shot(t, 'history');
  if (process.env.SHOTS) { await t.setViewportSize({ width: 390, height: 780 }); await shot(t, 'history-phone'); await t.setViewportSize({ width: 1360, height: 860 }); }
  await old.locator('.versions-list button').nth(1).click();
  await old.locator('.cnb-note').filter({ hasText: /^a stopover$/ }).waitFor();
  await old.locator('.versions-list button').first().click();
  await old.locator('.cnb-note', { hasText: 'a stopover, a layover' }).waitFor();
  await old.getByRole('button', { name: 'Restore this version' }).click();
  await t.getByRole('dialog').last().getByRole('button', { name: 'Restore this version' }).last().click();
  await old.waitFor({ state: 'detached' });
  await t.locator('.cnb-main .cnb-note', { hasText: 'a stopover, a layover' }).waitFor();
  await m.locator('.cnb-page', { hasText: 'Class notes' }).click(); await m.locator('.cnb-note', { hasText: 'a stopover, a layover' }).waitFor();
  // The window of old versions is still fading out, with its own copy of the page.
  await t.locator('.cnb-main .cnb-sheet').focus(); await t.keyboard.press('Control+z');
  await t.locator('.cnb-main .cnb-note', { hasText: 'a stopover' }).waitFor({ state: 'detached' });
  await t.keyboard.press('Control+y'); await t.locator('.cnb-main .cnb-note', { hasText: 'a stopover' }).waitFor();

  // ---- a sound, a video and a file: the teacher adds them, the class plays and downloads them, paper has a code
  await t.locator('.cnb-pages .cnb-page', { hasText: 'Travel words' }).click(); await t.locator('.cnb-note', { hasText: 'jet lag' }).waitFor();
  await t.getByRole('tab', { name: 'Insert' }).click();
  await t.getByRole('button', { name: 'Sound or video' }).click();
  await t.getByRole('menuitem', { name: 'YouTube or link' }).click();
  const add = t.getByRole('dialog');
  // A made-up address, answered here on both pages with a tenth of a second of silence, so the check never
  // depends on what is really there. Set only now: a print window can't open from a page whose requests are answered.
  const wav = Buffer.alloc(44 + 1600);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 1600, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(1600, 40);
  for (const page of [t, m]) await page.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'Access-Control-Allow-Origin': '*' }, body: wav }));
  await add.getByRole('textbox').first().fill('https://example.com/airport.mp3');
  await add.getByRole('button', { name: /^Add/ }).last().click();
  await t.locator('.cnb-note .md-node .mp-row').waitFor();
  await t.locator('.cnb-bar input[type=file], .cnb > input[type=file]').setInputFiles({ name: 'Homework list.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.alloc(620 * 1024, 'words ') });
  await t.locator('.cnb-file', { hasText: 'Homework list.docx' }).waitFor();
  assert.match(await t.locator('.cnb-file').innerText(), /Word document · 620 KB/);
  await t.keyboard.press('ArrowRight');
  await axe(t, 'Sound and files on a page');
  await shot(t, 'sound-files');
  await m.locator('.cnb-page', { hasText: 'Travel words' }).click();
  await m.locator('.cnb-note .mp-row').waitFor();
  const [got] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'Download Homework list.docx' }).click()]);
  assert.equal(got.suggestedFilename(), 'Homework list.docx');
  assert.equal(readFileSync(await got.path()).length, 620 * 1024);
  await m.getByRole('tab', { name: 'Insert' }).click();
  assert.equal(await m.getByRole('button', { name: 'Sound or video' }).count(), 0);
  await shot(m, 'sound-files-learner');
  await t.keyboard.press('Control+p');
  await win.getByText('Page 1 of 1').waitFor({ timeout: 60000 });
  await shot(t, 'print-sound');
  await t.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });

  // ---- drawings by keyboard: one stop for them all, then from one to the next
  await t.getByRole('tab', { name: 'Draw' }).click();
  for (const [name, y] of [['Rectangle', 380], ['Ellipse', 470]]) {
    await t.getByRole('button', { name, exact: true }).click();
    const b = await sheet.boundingBox(); await t.mouse.move(b.x + 600, b.y + y); await t.mouse.down(); await t.mouse.move(b.x + 700, b.y + y + 60, { steps: 6 }); await t.mouse.up();
  }
  await t.getByRole('button', { name: 'Write and move' }).click();
  await t.locator('.cnb-drawn').focus();
  assert.match(await t.locator('.cnb-drawn').getAttribute('aria-label'), /^Rectangle, black\. Drawing 1 of 2$/);
  assert.equal(await t.locator('.cnb-drawn').count(), 1);
  await t.keyboard.press('PageDown');
  assert.match(await t.locator('.cnb-drawn').getAttribute('aria-label'), /^Ellipse, black\. Drawing 2 of 2$/);
  const oval = () => t.locator('.cnb-ink ellipse').evaluate((e) => [+e.getAttribute('cx'), +e.getAttribute('rx')]);
  const was = await oval();
  await t.keyboard.press('ArrowRight'); await t.keyboard.press('Control+Shift+ArrowRight');
  assert.deepEqual(await oval(), [was[0] + 15, was[1] + 5]);
  await t.locator('.cnb-chosen').waitFor();
  await shot(t, 'drawing-keyboard');
  await t.keyboard.press('Delete');
  await t.locator('.cnb-ink ellipse').waitFor({ state: 'detached' });
  assert.equal(await t.locator('.cnb-ink rect').count(), 1);

  assert.deepEqual(errors, []);
  console.log('Class notebook, printing, finding, versions, sound, files and drawings by keyboard: passed');
} finally { await browser.close(); }
