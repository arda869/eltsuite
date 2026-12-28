// A flashcard set in a lesson, in the two places away from Classes: the downloaded offline lesson (the
// real player, network off) and an activity published in the Resource Hub. Firebase is simulated.
// Build the player first: node scripts/build-offline.mjs
// node test/flash-elsewhere-ui.mjs            starts its own mock app
// BASE=http://127.0.0.1:5305 SHOTS=dir node test/flash-elsewhere-ui.mjs   uses a running one, saves pictures
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const port = Number(process.env.FLASH_ELSEWHERE_PORT || 5346), base = process.env.BASE || `http://127.0.0.1:${port}`, shots = process.env.SHOTS || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const WORDS = [['boarding pass', 'the card you show to get on a plane'], ['customs', 'where bags are checked at a border'], ['delay', 'when something is late'], ['luggage', 'the bags you travel with']];
let browser;
const watch = (p, errors) => { p.setDefaultTimeout(20000); p.on('pageerror', (e) => { errors.push(e.message); if (process.env.DEBUG) console.log(e.stack.slice(0, 900)); }); return p; };
const shot = async (p, name) => { if (shots) { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${name}.png` }); } };
// The set shows its words; a card shows its picture and turns over.
const plays = async (p, where, name) => {
  const deck = p.locator('.deck-play:visible').first();
  await deck.waitFor().catch(async (e) => { await shot(p, 'x-' + name); throw e; });
  await shot(p, name);
  await deck.getByRole('button', { name: /^Flashcards/ }).first().click();
  const card = p.locator('.fc:visible').first();
  await card.getByText('boarding pass').first().waitFor();
  const pic = card.locator('img').first();
  await pic.waitFor();
  assert.ok(await pic.evaluate((i) => i.decode().then(() => i.naturalWidth > 0, () => false)), `${where}: the card's picture shows`);
  await card.click();
  await card.getByText('the card you show to get on a plane').first().waitFor();
  await shot(p, `${name}-card`);
};
try {
  for (let i = 0; i < 120; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch();
  const errors = [], p = watch(await browser.newPage({ viewport: { width: 1280, height: 900 } }), errors);
  await p.goto(`${base}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
  await p.waitForLoadState('networkidle');
  await p.evaluate(async (words) => {
    const { configOf } = await import('/src/lib/flash.ts');
    const fs = JSON.parse(localStorage.getItem('mockfs')), now = Date.now();
    const c = document.createElement('canvas'); c.width = 60; c.height = 42; const g = c.getContext('2d'); g.fillStyle = '#7aa7c7'; g.fillRect(0, 0, 60, 42);
    const cfg = configOf({ fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'pic', name: 'Picture', type: 'image' }, { id: 'meaning', name: 'Meaning', type: 'text' }], front: ['word', 'pic'], back: ['meaning'] });
    const cards = words.map(([word, meaning], i) => ({ id: 'c' + i, order: i, f: { word, meaning, pic: i === 0 ? location.origin + '/og-image.png' : i === 1 ? location.origin + '/missing/picture.png' : c.toDataURL() } }));
    fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: now };
    fs['sharedDocs/trip'] = { owner: 'teacher1', ownerName: 'Arda', title: 'Travel words', kind: 'lesson', standaloneLesson: true, docKey: 'trip-key', members: {}, memberIds: [], createdAt: now, updatedAt: now };
    fs['sharedDocs/trip/tasks/t1'] = { order: 0, kind: 'task', title: 'Words for the trip', instructions: 'Learn these words.', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'flashDeck', attrs: { id: 'trip1', deck: { setId: 'x', title: 'Travel words', cfg, cards, copiedAt: now }, use: null } }, { type: 'paragraph' }] } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, WORDS);

  // The Resource Hub: publish the lesson, then open it as a teacher.
  await p.goto(`${base}/resource-hub/admin`);
  await p.getByRole('button', { name: 'Link a lesson', exact: true }).click();
  await p.getByText('Travel words').click();
  await p.getByRole('button', { name: 'Link lesson', exact: true }).click();
  await p.getByLabel('Short summary').fill('Learners learn travel words.');
  await p.getByLabel('Language focus').fill('Travel');
  await p.getByLabel('Activity description').fill('A short vocabulary lesson.');
  await p.getByLabel('Lead in').fill('Ask about the last trip.');
  await p.getByRole('button', { name: 'Publish', exact: true }).click();
  await p.getByText(/Published\. Teachers now see this copy/).waitFor({ timeout: 30000 });
  const id = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).find((k) => /^resourceHubPublished\/[^/]+$/.test(k)).split('/')[1]);
  await p.goto(`${base}/resource-hub?activity=lesson-${id}`);
  // The pages are pictures: the lesson's page, then its sheet of cards to cut out.
  await p.locator('img.hb-pv-page').nth(1).waitFor();
  await shot(p, 'hub-paper');
  await p.getByText('As a learner', { exact: true }).click();
  await plays(p, 'Resource Hub', 'hub');
  assert.deepEqual(errors, [], 'Resource Hub: no errors');
  console.log('PASS a flashcard set published in the Resource Hub shows, with its pictures, and turns over.');

  // The downloaded lesson, with the network off.
  await p.goto(`${base}/test/friday-fixture.html`);
  await p.waitForLoadState('networkidle');
  const file = await p.evaluate(async () => {
    const { makeOfflineFile } = await import('/src/offline/export.ts');
    return makeOfflineFile({ doc: { ...JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/trip'], id: 'trip' } });
  });
  assert.equal(file.warnings.length, 1, 'Offline: only the missing picture is mentioned');
  assert.match(file.warnings[0], /flashcard/i, 'Offline: the missing picture is mentioned');
  assert.ok(!/og-image\.png|missing\/picture/.test(file.html.slice(file.html.indexOf('Travel words'))) , 'Offline: a picture from the web is inside the file');
  const path = join(mkdtempSync(join(tmpdir(), 'flash-offline-')), 'lesson.html');
  writeFileSync(path, file.html);
  const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 900 } }), off = [], remote = [], o = watch(await context.newPage(), off);
  o.on('request', (r) => { if (/^https?:/.test(r.url())) remote.push(r.url()); });
  await o.goto(pathToFileURL(path).href, { waitUntil: 'commit' });
  await o.locator('#offline-loading').waitFor({ state: 'detached', timeout: 60000 });
  await plays(o, 'Offline', 'offline');
  assert.deepEqual(off, [], 'Offline: no errors');
  assert.deepEqual(remote, [], 'Offline: nothing is asked for from the web');
  console.log('PASS a flashcard set in a downloaded lesson shows, with its pictures, and turns over with the network off.');
} finally { await browser?.close(); if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch {} }
