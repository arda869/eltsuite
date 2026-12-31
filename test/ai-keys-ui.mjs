// Super Admin → AI keys, as a super admin sees it on a computer and a phone: finding the page, Claude's key, and
// Microsoft Azure Speech with its region: refused, saved, checked, changed and removed, and what the key does now.
// node test/ai-keys-ui.mjs                                 starts its own mock app
// BASE=http://localhost:5621 SHOTS=dir node test/ai-keys-ui.mjs   uses a running one and saves pictures
import { demoReady } from './demo-ready.mjs';
import { chooseSelect } from './select.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const port = 5188, base = process.env.BASE || `http://127.0.0.1:${port}`, shots = process.env.SHOTS || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'), KEY = 'made-up-speech-key';
let browser;
const errors = [];
if (shots) mkdirSync(shots, { recursive: true });

async function open(phone) {
  const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
  const p = await context.newPage(); p.setDefaultTimeout(45000); p.on('pageerror', (e) => errors.push(e.message));
  await demoReady(p, `${base}/dev.html?seed&as=teacher`);
  await p.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'superAdmins', 'teacher@example.com'), { name: 'Super', by: 'x', byName: 'The owner', at: Date.now() });
  });
  return p;
}
const inView = (p) => p.waitForFunction(() => { const r = document.getElementById('routing-connections-title')?.getBoundingClientRect(); return r && r.top >= 0 && r.top < innerHeight / 2; });
async function fits(p, what) {
  const [wide, has] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(wide <= has + 1, `${what} is wider than the window`);
  await p.evaluate(axeSource);
  const bad = await p.evaluate(() => window.axe.run('.routing-connections', { runOnly: ['wcag2a', 'wcag2aa'] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)));
  assert.deepEqual(bad, [], what);
}

async function journey(phone) {
  const p = await open(phone), name = phone ? 'phone' : 'computer';
  const shot = async (what, at) => { if (!shots) return; if (at) { await at.screenshot({ path: `${shots}/${name}-${what}.png` }); await at.evaluate((n) => n.scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${shots}/${name}-${what}-page.png` }); } else await p.screenshot({ path: `${shots}/${name}-${what}.png` }); };
  // Found from the menu by the name of the company, and by everyone's words for it.
  await p.goto(`${base}/admin`);
  const find = p.getByRole('textbox', { name: 'Jump to a page in Super Admin' });
  for (const words of ['claude api key', 'azure speech', 'microsoft']) { await find.fill(words); await p.locator('.hq-nav-i', { hasText: 'AI keys' }).waitFor(); assert.equal(await p.locator('.hq-nav-i').count(), 1, words); }
  await find.press('Enter'); await inView(p);
  await p.locator('.routing-key-card').first().waitFor(); if (shots) await p.waitForTimeout(600); await shot('1-ai-keys');
  const card = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name: 'Microsoft Azure Speech', exact: true }) }), claude = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name: 'Claude / Anthropic', exact: true }) });
  assert.equal(await claude.count(), 1); assert.equal(await claude.locator('input[type=password]').count(), 1);
  // Before a key: nothing can be saved without both parts.
  await card.getByText('Until you add a key', { exact: false }).waitFor(); await card.scrollIntoViewIfNeeded(); await shot('2-speech-before', card); await fits(p, name + ' before');
  const save = card.getByRole('button', { name: 'Save key', exact: true }), region = card.locator('#routing-region-azureSpeech');
  await card.locator('#routing-key-azureSpeech').fill(KEY); assert.ok(await save.isDisabled(), 'A key was saved without its region');
  await chooseSelect(p, region, 'other'); await card.getByLabel('Region name from the Azure portal').fill('Wrong Region'); await save.click();
  await card.getByRole('alert').filter({ hasText: 'didn’t accept this key for this region' }).first().waitFor(); assert.equal(await card.getByText('No key', { exact: true }).count(), 1);
  await chooseSelect(p, region, 'uksouth'); await save.click();
  await card.getByText('Key saved', { exact: true }).waitFor(); await card.getByText('UK South', { exact: false }).waitFor();
  assert.equal(await card.locator('input').count(), 0);
  // What it does now, with the switch off and then on, and what is still held back.
  await card.getByText('Suggested feedback is switched off.').waitFor(); await card.getByText('No pronunciation area has passed our accuracy test yet', { exact: false }).waitFor();
  await card.scrollIntoViewIfNeeded(); await shot('3-speech-after', card); await fits(p, name + ' after');
  await card.getByRole('button', { name: 'Check connection' }).click(); await card.getByText('Check passed').waitFor();
  await card.getByRole('link', { name: 'Open Apps' }).click();
  const on = p.getByRole('switch', { name: 'Suggest feedback on recordings' }); assert.equal(await on.getAttribute('aria-checked'), 'false', 'Saving a key switched suggestions on'); await on.click();
  await p.getByRole('link', { name: 'AI keys' }).click(); await inView(p);
  await card.getByText('Suggested feedback is switched on.').waitFor(); await shot('4-speech-on', card);
  // Changing it keeps the region, never shows the key, and Cancel leaves everything.
  await card.getByRole('button', { name: 'Edit', exact: true }).click(); assert.equal(await card.locator('#routing-key-azureSpeech').inputValue(), ''); assert.match(await region.innerText(), /UK South/);
  await card.getByRole('button', { name: 'Cancel', exact: true }).click();
  await card.getByRole('button', { name: 'Delete', exact: true }).click(); await card.getByText('Teachers won’t get suggested feedback', { exact: false }).waitFor();
  await card.getByRole('button', { name: 'Remove key', exact: true }).click(); await card.getByText('No key', { exact: true }).waitFor();
  // Claude: its key, then a check of one of its models.
  await claude.locator('#routing-key-anthropic').fill('made-up-claude-key'); await claude.getByRole('button', { name: 'Save key', exact: true }).click(); await claude.getByText('Key saved', { exact: true }).waitFor();
  await claude.locator('.routing-provider-models summary').click(); await claude.getByRole('button', { name: 'Check Claude Sonnet 5.5', exact: true }).click(); await claude.getByText('Claude Sonnet 5.5 passed its check', { exact: false }).first().waitFor();
  await claude.scrollIntoViewIfNeeded(); await shot('5-claude', claude);
  assert.ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('made-up'), 'A key was kept in the browser');
  // From AI models to the keys, with an unsaved choice still there; from Keys; and from Search everything.
  await p.goto(`${base}/admin?tab=ai-routing`); await p.locator('.routing-connections').waitFor(); assert.ok(await p.evaluate(() => scrollY) < 50);
  if (!phone) {
    await chooseSelect(p, p.locator('#routing-model-plan'), 'gpt-6.1-terra'); await p.locator('.hq-head').getByRole('link', { name: 'AI keys' }).click(); await inView(p); await p.locator('.routing-savebar', { hasText: '1 job changed' }).waitFor();
    assert.equal(await p.getByRole('dialog').count(), 0);
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    await p.goto(`${base}/admin?tab=keys`); await p.locator('.hq-stock-elsewhere a').click(); await inView(p);
    await p.keyboard.press('Control+k'); await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill('claude api key'); await p.locator('.sp-row', { hasText: 'AI keys' }).first().waitFor(); await shot('6-search');
  }
  await p.context().close();
}

try {
  if (server) for (let i = 0; i < 240 && !(await fetch(base).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  for (const phone of [false, true]) { await journey(phone); console.log('ok', phone ? 'phone' : 'computer'); }
  assert.deepEqual(errors, []);
} finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* It has stopped. */ } }
