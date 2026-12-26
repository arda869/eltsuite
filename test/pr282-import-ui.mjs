// Run against the isolated test server on port 5186. This exercises the browser
// source-picker and saved-task journey; AI and Firebase are mocked by dev.html.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.PR282_BASE || 'http://localhost:5186';
mkdirSync('outputs/pr282', { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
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
      }, null, { timeout: 120000 });
      await page.waitForLoadState('networkidle');
      demo = await page.evaluate(() => JSON.parse(localStorage.getItem('mockdemo') || 'null'));
    } catch (error) {
      // The seed page can navigate while it signs in the simulated teacher.
      if (attempt === 2) throw error;
    }
  }
  assert.ok(demo?.classId && demo?.itemId, 'the simulated lesson must finish seeding before import');
  await page.evaluate(async () => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true });
  });
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.waitForLoadState('networkidle');
  await page.locator('.task-editor').waitFor();
  const insert = page.locator('.task-insert').last();
  await insert.locator('summary').click();
  await page.getByRole('tab', { name: 'Import a task' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import a task' });
  await dialog.waitFor();

  // Paste two screenshots in one clipboard event.
  await dialog.evaluate(async (el) => {
    const bytes = await (await fetch('/test/fixtures/import-shapes.jpg')).arrayBuffer();
    const data = new DataTransfer();
    for (let i = 1; i <= 2; i++) data.items.add(new File([bytes], `Screenshot ${i}.jpg`, { type: 'image/jpeg' }));
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: data }));
  });
  await dialog.locator('.mi-shot').nth(1).waitFor({ timeout: 30000 });
  assert.equal(await dialog.locator('.mi-shot').count(), 2);
  await dialog.getByRole('button', { name: 'Remove screenshot or picture 1' }).click();
  assert.equal(await dialog.locator('.mi-shot').count(), 1);

  // Drop one more picture into the same import.
  await dialog.locator('.mi-drop').evaluate(async (el) => {
    const bytes = await (await fetch('/test/fixtures/import-shapes.jpg')).arrayBuffer();
    const data = new DataTransfer();
    data.items.add(new File([bytes], 'Dropped.jpg', { type: 'image/jpeg' }));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await dialog.locator('.mi-shot').nth(1).waitFor({ timeout: 30000 });

  // Exercise countdown and crop. The display stream is a fixture because a
  // headless browser cannot approve Chrome's real share-window picker.
  await page.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = 'red'; ctx.fillRect(50, 50, 150, 150);
      ctx.fillStyle = 'blue'; ctx.fillRect(300, 50, 150, 150);
      window.__pr282Capture = canvas;
      return canvas.captureStream(10);
    };
  });
  await dialog.getByRole('button', { name: 'Take a screenshot' }).click();
  await dialog.getByRole('status').filter({ hasText: 'Bring the material into view' }).waitFor();
  const crop = page.getByRole('dialog', { name: 'Choose the part to import' });
  await crop.waitFor({ timeout: 30000 });
  const image = await crop.getByRole('img', { name: 'The screenshot you took' }).boundingBox();
  assert.ok(image);
  await page.mouse.move(image.x + 20, image.y + 20);
  await page.mouse.down();
  await page.mouse.move(image.x + 180, image.y + 180, { steps: 8 });
  await page.mouse.up();
  await crop.getByRole('button', { name: 'Use this part' }).click();
  await dialog.locator('.mi-shot').nth(2).waitFor({ timeout: 30000 });
  await dialog.screenshot({ path: 'outputs/pr282/import-screenshots.png' });

  // A worksheet PDF and a separate key PDF travel through one reviewed task.
  const pdfPage = await context.newPage();
  await pdfPage.setContent('<html><body><h1>Invitation</h1><p>Read the email. Which day does Alex suggest?</p></body></html>');
  const pdf = await pdfPage.pdf();
  await pdfPage.setContent('<html><body><h1>Answer key</h1><p>Which day? Saturday.</p></body></html>');
  const keyPdf = await pdfPage.pdf();
  await pdfPage.close();
  await dialog.getByLabel('Upload existing materials').setInputFiles({ name: 'Invitation.pdf', mimeType: 'application/pdf', buffer: pdf });
  await dialog.getByRole('region', { name: 'Selected source' }).getByText('Invitation.pdf').waitFor({ timeout: 30000 });
  await dialog.getByRole('button', { name: 'Next: mark the part' }).click();
  await dialog.getByLabel('Choose answer key file').setInputFiles({ name: 'Invitation key.pdf', mimeType: 'application/pdf', buffer: keyPdf });
  await dialog.getByRole('region', { name: 'Answer key (optional)' }).getByText('Invitation key.pdf').waitFor({ timeout: 30000 });
  await dialog.getByLabel('I have permission to use and adapt these materials.').check();
  assert.ok(await dialog.getByRole('button', { name: 'Make the task' }).isEnabled());
  await dialog.getByRole('button', { name: 'Make the task' }).click();
  await dialog.getByText('Review your rebuilt task and private key').waitFor({ timeout: 30000 });
  await dialog.screenshot({ path: 'outputs/pr282/import-review.png' });
  await dialog.getByLabel('I’ve checked the content, answer keys and import notes.').check();
  await dialog.getByRole('button', { name: 'Add reviewed task' }).click();
  await dialog.waitFor({ state: 'detached', timeout: 30000 });
  const request = await page.evaluate(() => JSON.parse(localStorage.getItem('mockMaterialRequest')));
  assert.equal(request.scope, 'task');
  assert.equal(request.source.name, 'Invitation.pdf');
  assert.match(request.source.text, /\[Answer key: Invitation key.pdf\][\s\S]*Saturday/);
  assert.deepEqual(request.source.imageLabels, ['PDF page 1', 'Answer key · Invitation key.pdf · PDF page 1']);
  assert.equal(request.source.images.length, 2);
  assert.equal(request.source.answerKeyImageStart, 1);
  const fs = await page.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
  const taskPath = Object.keys(fs).find(key => key.startsWith(`classes/${demo.classId}/items/${demo.itemId}/tasks/`) && fs[key].title === 'Read the invitation');
  assert.ok(taskPath, 'reviewed task is saved in the lesson');
  // The window says the new task is hidden from learners: it is, and its row says so.
  assert.equal(fs[taskPath].hidden, true, 'an imported task waits, hidden, until the teacher shows it');
  await page.locator('.task-list .task-row').filter({ hasText: 'Read the invitation' }).locator('.state-mark[title="Hidden from learners"]').waitFor();
  assert.ok(Object.values(fs[`${taskPath}/private/key`] ?? {}).some(entry => JSON.stringify(entry).includes('Saturday')), 'mocked private key is saved separately');
  const walk = node => [node, ...(node.content ?? []).flatMap(walk)];
  const publicGap = walk(fs[taskPath].content).find(node => node.type === 'gap');
  assert.deepEqual(publicGap?.attrs?.answers, [], 'the saved learner task has no accepted answers in its public content');
  // The answer-key upload is optional. A listening source without one still
  // becomes an editable task, and its blank key cannot mark a guess wrong.
  await page.locator('.task-insert').last().locator('summary').click();
  await page.getByRole('tab', { name: 'Import a task' }).click();
  const noKeyDialog = page.getByRole('dialog', { name: 'Import a task' });
  await noKeyDialog.getByLabel('Upload existing materials').setInputFiles({ name: 'Listening.txt', mimeType: 'text/plain', buffer: Buffer.from('NOKEY_IMPORT_VERIFICATION\nListen and complete the missing word.') });
  await noKeyDialog.getByRole('region', { name: 'Selected source' }).getByText('Listening.txt').waitFor();
  await noKeyDialog.getByRole('button', { name: 'Next: mark the part' }).click();
  await noKeyDialog.getByLabel('I have permission to use and adapt these materials.').check();
  await noKeyDialog.getByRole('button', { name: 'Make the task' }).click();
  await noKeyDialog.getByText('Review your rebuilt task and private key').waitFor({ timeout: 30000 });
  await noKeyDialog.getByLabel('I’ve checked the content, answer keys and import notes.').check();
  await noKeyDialog.getByRole('button', { name: 'Add reviewed task' }).click();
  await noKeyDialog.waitFor({ state: 'detached', timeout: 30000 });
  const noKeyRequest = await page.evaluate(() => JSON.parse(localStorage.getItem('mockMaterialRequest')));
  assert.equal(noKeyRequest.source.name, 'Listening.txt');
  assert.equal(noKeyRequest.source.answerKeyImageStart, undefined);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
  const noKeyTask = Object.keys(saved).find(path => path.startsWith(`classes/${demo.classId}/items/${demo.itemId}/tasks/`) && saved[path].title === 'Listening without a key');
  assert.ok(noKeyTask, 'a source without a separate key still becomes an editable task');
  assert.deepEqual(Object.values(saved[`${noKeyTask}/private/key`] ?? {})[0].answers, [], 'unknown answers stay empty in the private key');
  writeFileSync('outputs/pr282/import-ui-results.json', JSON.stringify({ source: request.source.name, answerKey: 'Invitation key.pdf', scope: request.scope, taskAdded: true, privateKeySaved: true, verification: 'simulated model and Firebase' }, null, 2));
  console.log('Isolated import UI journey passed with separate key PDF; AI and Firebase simulated.');
  await context.close();
} finally {
  await browser.close();
}
