// Browser journeys use local Firebase/model stand-ins, not live AI or production accounts.
// Keep the source-reader checks alongside the task-level import journey used in production.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { zipSync, strToU8 } from 'fflate';

const base = process.env.MATERIAL_TEST_URL || 'http://localhost:5193';
let server = null;
if (!await fetch(base).then(r => r.ok, () => false)) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(base).port], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 500)); }
}
let browser;
try {
  process.env.PR282_BASE = base;
  await import('./pr282-import-ui.mjs');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  let demo;
  for (let attempt = 0; attempt < 3 && !demo; attempt++) {
    await page.goto(`${base}/dev.html?seed&as=teacher`);
    try {
      await page.waitForFunction(() => {
        if (!window.__mockDone) return false;
        const saved = JSON.parse(localStorage.getItem('mockdemo') || 'null');
        return !!saved?.classId && !!saved?.itemId;
      }, null, { timeout: 30000 });
      await page.waitForLoadState('networkidle');
      demo = await page.evaluate(() => JSON.parse(localStorage.getItem('mockdemo') || 'null'));
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  assert.ok(demo?.classId && demo?.itemId, 'the simulated lesson must finish seeding before import');
  await page.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.locator('.task-editor').waitFor();
  await page.locator('.task-insert').last().locator('summary').click();
  await page.getByRole('tab', { name: 'Import a task' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import a task' });
  await dialog.waitFor();

  const files = [
    { name: 'sample.docx', entries: { 'word/document.xml': '<w:document xmlns:w="word"><w:body><w:p><w:r><w:t>DOCX Invitation Saturday</w:t></w:r></w:p></w:body></w:document>' }, expected: 'DOCX Invitation Saturday' },
    { name: 'sample.pptx', entries: { 'ppt/slides/slide1.xml': '<p:sld xmlns:p="presentation" xmlns:a="drawing"><a:p><a:r><a:t>PPTX Invitation Saturday</a:t></a:r></a:p></p:sld>' }, expected: 'PPTX Invitation Saturday' },
    { name: 'sample.xlsx', entries: { 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>XLSX Invitation Saturday</t></is></c></row></sheetData></worksheet>' }, expected: 'XLSX Invitation Saturday' },
  ];
  for (const f of files) {
    const buffer = Buffer.from(zipSync(Object.fromEntries(Object.entries(f.entries).map(([name, value]) => [name, strToU8(value)]))));
    await dialog.getByLabel('Upload existing materials').setInputFiles({ name: f.name, mimeType: 'application/octet-stream', buffer });
    await dialog.getByRole('region', { name: 'Selected source' }).getByText(f.name).waitFor();
    await dialog.getByText('Check the text and page previews').click();
    assert.match(await dialog.locator('.mi-source').innerText(), new RegExp(f.expected));
    await dialog.getByRole('button', { name: 'Remove source' }).click();
  }

  let remoteRequests = 0;
  await page.route('https://import-tracker.invalid/**', route => { remoteRequests++; return route.abort(); });
  await dialog.getByLabel('Upload existing materials').setInputFiles({ name: 'source.html', mimeType: 'text/html', buffer: Buffer.from('<p>HTML Invitation Saturday</p><img src="https://import-tracker.invalid/pixel"><script>window.badImport=true</script>') });
  await dialog.getByRole('region', { name: 'Selected source' }).getByText('source.html').waitFor();
  assert.match(await dialog.locator('.mi-source').textContent() || '', /HTML Invitation Saturday/);
  assert.equal(await page.evaluate(() => window.badImport), undefined);
  assert.equal(remoteRequests, 0);
  await dialog.getByRole('button', { name: 'Remove source' }).click();

  await dialog.getByLabel('Upload existing materials').setInputFiles('test/fixtures/import-shapes.jpg');
  await dialog.locator('.mi-shot').first().waitFor();
  await dialog.getByRole('button', { name: 'Remove screenshot or picture 1' }).click();
  assert.equal(await dialog.locator('.mi-shot').count(), 0);
  await page.goto(`${base}/class/${demo.classId}/assistant`);
  assert.equal(await page.getByRole('button', { name: 'Import existing materials' }).count(), 0, 'lesson assistant must not offer lesson-level import');
  await page.goto(`${base}/class/${demo.classId}`);
  assert.equal(await page.getByRole('button', { name: 'Import existing materials' }).count(), 0, 'lessons tab must not offer lesson-level import');
  // A page with three exercises comes in as three tasks. The teacher starts a new task at a step, joins two, and one Undo takes everything out.
  await page.evaluate(async () => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc({}, 'sharedDocs', 'import-several'), { owner: 'teacher1', ownerName: 'Arda', title: 'Page 24', kind: 'lesson', standaloneLesson: true, docKey: 'several-key', members: {}, memberIds: [] });
    await setDoc(doc({}, 'sharedDocs', 'import-several', 'tasks', 'first'), { order: 0, kind: 'task', title: 'First task', instructions: 'Talk.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello.' }] }] } });
  });
  await page.goto(`${base}/doc/import-several`);
  await page.locator('.task-insert').last().locator('summary').click();
  await page.getByRole('tab', { name: 'Import a task' }).click();
  await dialog.getByLabel('Upload existing materials').setInputFiles({ name: 'page-24.txt', mimeType: 'text/plain', buffer: Buffer.from('SEVERAL_IMPORT_VERIFICATION\n1 The night market\n2 Choose the correct word\n3 Complete the sentences') });
  await dialog.getByRole('button', { name: 'Next: mark the part' }).click();
  await dialog.getByLabel('I have permission to use and adapt these materials.').check();
  await dialog.getByRole('button', { name: 'Make the task', exact: true }).click();
  const tasks = dialog.locator('.mi-task'), named = async () => (await tasks.locator(':scope > summary').allInnerTexts()).map(t => t.trim());
  await tasks.nth(2).waitFor({ timeout: 30000 });
  assert.deepEqual(await named(), ['1. The night market', '2. Choose the correct word', '3. Complete the sentences'], 'the numbers of the page are kept');
  if (process.env.SHOTS_DIR) await page.screenshot({ path: process.env.SHOTS_DIR + '/new-import-1-three-tasks.png' });
  await tasks.first().locator(':scope > summary').click();
  assert.deepEqual(await tasks.first().getByRole('list', { name: 'Parts of this task' }).getByRole('button').allInnerTexts(), ['Start a new task here', 'Make this a task of its own']);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: process.env.SHOTS_DIR + '/new-import-2-parts.png' });
  await tasks.first().getByRole('button', { name: 'Make this a task of its own' }).click();
  await tasks.nth(3).waitFor();
  assert.equal((await named())[1], '2. Complete the sentences with the past simple');
  await dialog.getByRole('button', { name: 'Join with task 3', exact: true }).click();
  await tasks.nth(3).waitFor({ state: 'detached' });
  assert.equal(await tasks.count(), 3);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: process.env.SHOTS_DIR + '/new-import-3-joined.png' });
  await dialog.getByLabel('I’ve checked the content, answer keys and notes.').check();
  await dialog.getByRole('button', { name: 'Add to the lesson', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('mockMaterialMoves'))), [{ split: [0, 2] }, { join: 3 }], 'the server does the same again to the tasks it checked');
  const rows = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => /^sharedDocs\/import-several\/tasks\/[^/]+$/.test(k)).sort((a, b) => a[1].order - b[1].order).map(([, v]) => v.title));
  assert.deepEqual(await rows(), ['First task', 'The night market', 'Complete the sentences with the past simple', 'Choose the correct word']);
  await page.getByText('The 3 tasks are in your lesson.').waitFor();
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k => /^sharedDocs\/import-several\/tasks\/[^/]+$/.test(k)).length === 1);
  console.log('PASS: task import journey, several tasks split, joined and undone in one step, DOCX/PPTX/XLSX/HTML/image/PDF readers and removed lesson-level entry points. AI/Firebase simulated.');
  await context.close();
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
