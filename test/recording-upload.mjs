// Browser journey with Firebase stand-ins: keep the lesson open, draft a script,
// save the upload, and attach it back to the lesson.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// An element's settings: in the tab on the right, or opened with Settings on its small bar when the pane is closed.
async function elementSettings(p) {
  const win = p.locator('.el-win');
  const button = p.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true });
  for (let i = 0; i < 40; i++) {
    if (await win.count() && await win.first().isVisible()) return;
    if (await button.count()) { await button.click(); await win.first().waitFor(); return; }
    await p.waitForTimeout(250);
  }
}
const base = process.env.TEST_BASE || 'http://127.0.0.1:5184';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const lesson = await context.newPage();
lesson.setDefaultTimeout(90000);
function wav() {
  const rate = 16000, length = rate * 2, data = Buffer.alloc(44 + length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) data.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 220 / rate) * 3000), 44 + i * 2);
  return data;
}
try {
  await lesson.goto(`${base}/dev.html?seed&as=teacher`);
  await lesson.waitForFunction(() => !!window.__mockDone, null, { timeout: 120000 });
  const demo = await lesson.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await lesson.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await lesson.locator('.tb-add:visible').click();
  const add = lesson.getByRole('dialog', { name: 'Add to task' });
  await add.getByRole('searchbox', { name: 'Search what you can add' }).fill('sound or video');
  await add.getByRole('option', { name: 'Add sound or video', exact: true }).first().click();
  const upload = lesson.getByRole('button', { name: 'Upload sound or video' });
  await upload.waitFor();
  const [studio] = await Promise.all([context.waitForEvent('page'), upload.click()]);
  await studio.waitForURL(/\/media\/recording\/new\?/);
  assert.match(lesson.url(), /\/lesson\//);
  assert.equal(await lesson.getByRole('button', { name: 'Upload sound or video' }).count(), 1);
  console.log('PASS Recording upload opens a second tab and leaves the lesson open');

  await studio.locator('input[type="file"]').setInputFiles({ name: 'Test speech.wav', mimeType: 'audio/wav', buffer: wav() });
  await studio.getByText('Could you explain that?').first().waitFor();
  assert(await studio.getByText('Of course.').count());
  await studio.getByRole('textbox', { name: /Script at 0:00/ }).first().fill('Reviewed classroom words.');
  console.log('PASS Uploaded recording gets an editable script from the transcription stand-in');

  await studio.getByRole('button', { name: 'Save', exact: true }).click();
  await studio.getByRole('dialog', { name: 'Save the recording' }).getByRole('button', { name: 'Save', exact: true }).click();
  await studio.getByText('Go back to your lesson to see the recording and its script.').waitFor();
  // The recording's own actions are in its settings, which show when it is clicked (or from Settings on its small bar).
  await lesson.locator('.md-node .mp-bar').first().waitFor();
  await lesson.locator('.md-node').first().click({ position: { x: 8, y: 8 } });
  await elementSettings(lesson);
  await lesson.locator('.el-win').getByRole('button', { name: 'Edit in Media Editor' }).waitFor();
  const scripts = await studio.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs') || '{}')).filter(([key]) => key.includes('/archive/')).map(([, value]) => value.script || []));
  assert(scripts.some(lines => lines.some(line => line.text === 'Reviewed classroom words.')));
  console.log('PASS Saved audio and script return to the open lesson');
} finally {
  await browser.close();
}
