// Dictating into a Collab document, in a real browser with a made-up microphone and the transcription simulated:
// the first time's explanation, the microphone showing, words at the cursor, stopping, suggesting, and a refusal.
// Run: node test/collab-dictation-ui.mjs (DICTATION_PORT, SHOTS=<folder>, REUSE=1).
import assert from 'node:assert/strict';
import { collabDoc, P, until } from './collab-doc-kit.mjs';
await collabDoc(Number(process.env.DICTATION_PORT || 5953), async ({ d, ctx, setDoc, shot, menuPick, editor, json, base }) => {
  const words = () => editor((e) => e.getText({ blockSeparator: '\n' })), bar = d.getByRole('region', { name: 'Dictation' });
  await d.evaluate(() => { const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__mics = []; navigator.mediaDevices.getUserMedia = async (c) => { if (window.__no) throw new DOMException('no', 'NotAllowedError'); const s = await get(c); window.__mics.push(s); return s; }; });
  const micOn = () => d.evaluate(() => window.__mics.some((s) => s.getTracks().some((t) => t.readyState === 'live')));
  await setDoc(P('Before you read')); await editor((e) => { e.commands.focus('end'); });
  await menuPick('Tools', 'Dictate');
  const about = d.getByRole('dialog', { name: 'Dictate' }); await about.waitFor(); await shot('dictation-first'); assert.equal(await micOn(), false, 'nothing listens before it is asked to');
  await about.getByRole('button', { name: 'Turn on the microphone' }).click();
  await bar.getByText('Microphone on').waitFor(); assert.equal(await micOn(), true); assert.match(await d.title(), /^●/); await d.waitForTimeout(3500); await shot('dictation-on');
  await bar.getByRole('button', { name: 'Stop', exact: true }).click();
  await until(async () => (await words()) === 'Before you read could you explain that? Of course.' || (await words()), 'what was said is at the cursor');
  await bar.waitFor({ state: 'detached' }); assert.equal(await micOn(), false, 'the microphone is off'); assert.doesNotMatch(await d.title(), /●/);
  await d.keyboard.press('Control+z'); await until(async () => (await words()) === 'Before you read' || (await words()), 'one undo');
  // Suggesting: a suggestion. The explanation doesn't come back.
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Suggesting/ }).first().click(); await editor((e) => { e.commands.focus('end'); });
  await menuPick('Tools', 'Dictate'); await bar.getByText('Microphone on').waitFor(); await d.waitForTimeout(3000); await bar.getByRole('button', { name: 'Stop', exact: true }).click(); await bar.waitFor({ state: 'detached' });
  assert.ok(JSON.stringify(await json()).includes('suggestIns'), 'dictated as a suggestion');
  // No microphone allowed: says what to do.
  await d.evaluate(() => { window.__no = true; }); await menuPick('Tools', 'Dictate'); await bar.getByText(/Let this site use your microphone/).waitFor(); await shot('dictation-refused');
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(300); const b = await bar.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b));
  await bar.getByRole('button', { name: 'Close' }).click(); await d.setViewportSize({ width: 1440, height: 900 });
  // Leaving the page with it on turns it off.
  await d.evaluate(() => { window.__no = false; }); await menuPick('Tools', 'Dictate'); await bar.getByText('Microphone on').waitFor();
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Viewing/ }).first().click(); await until(async () => !(await micOn()), 'viewing turns it off');
  console.log('PASS dictation: explained once, shown while on, words at the cursor, undo, suggesting, refused, off again');
}, { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
