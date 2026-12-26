// How people speak in a listening: the choice, Make it again as…, turning the overlaps down, and hearing Fast and
// messy before it goes into a lesson. Against stand-ins for Firebase and for the voices (a plain tone).
// node test/listening-ways.mjs (port 6420)
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { tab } from './recording-editor.mjs';

const BASE = process.env.BASE_URL ?? 'http://localhost:6420', SHOTS = process.env.SHOTS_DIR, axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const up = () => fetch(BASE).then((r) => r.ok, () => false);
let server;
if (!await up()) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port, '--strictPort'], { stdio: 'ignore' });
  for (let n = 0; n < 240 && !await up(); n++) await new Promise((r) => setTimeout(r, 500));
  if (!await up()) { server.kill(); throw Error('The test server did not start.'); }
}
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  ctx.setDefaultTimeout(60000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const pass = (label) => { assert.deepEqual(errors, []); console.log('PASS', label); };
  const axe = async (where, what) => { await p.addScriptTag({ content: readFileSync(axePath, 'utf8') }); const bad = await p.evaluate(async (sel) => (await window.axe.run(sel)).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id + ': ' + v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')), where); assert.deepEqual(bad, [], what); };
  const stored = (key) => p.evaluate((k) => localStorage.getItem(k), key);
  const media = () => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /\/media\/[^/]+$/.test(k) && v.kind === 'audio').map(([k, v]) => ({ id: k.split('/').pop(), ...v })));
  await p.goto(`${BASE}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  const button = (name) => p.getByRole('button', { name, exact: true }), radio = (name) => p.getByRole('radio', { name, exact: true });

  // ---------------------------------------------------- Make speech
  await p.goto(`${BASE}/media/recording/new?class=${encodeURIComponent(demo.classId)}`);
  await button('Make speech').click();
  const speech = p.getByRole('dialog', { name: 'Make speech' }), ways = speech.getByRole('radiogroup', { name: 'How people speak' });
  await ways.waitFor();
  assert.deepEqual(await ways.getByRole('radio').allInnerTexts(), ['Careful', 'Natural', 'Fast and messy']); assert.equal(await ways.getByRole('radio', { name: 'Natural' }).getAttribute('aria-checked'), 'true');
  assert.match(await ways.innerText(), /For most listening tasks\./); assert.equal(await ways.locator('.way-seg').evaluate((e) => e.offsetHeight), 36);
  const LINES = ['I was going to call you about the train.', 'It leaves at half past nine on Friday.', 'We can meet at the station before that.', 'Good idea.'];
  for (const [i, line] of LINES.entries()) { const box = speech.getByLabel(`Dialogue line ${i + 1}`, { exact: true }); await box.fill(line); if (i < 3) { await box.press('End'); await box.press('Enter'); } }
  await shot('1-the-choice');
  await axe('.speech-dialog', 'the choice in Make speech');
  await button('Make the audio').click(); await p.waitForFunction(() => /4 of 4 lines ready/.test(document.querySelector('.speech-feedback')?.textContent ?? ''));
  assert.equal(JSON.parse(await stored('mockSpeechRequest')).way, 'natural');
  // Another way: the lines are made again, and Fast and messy is heard before it goes in.
  await ways.getByRole('radio', { name: 'Natural' }).press('ArrowRight'); assert.equal(await ways.getByRole('radio', { name: 'Fast and messy' }).getAttribute('aria-checked'), 'true');
  await p.waitForFunction(() => /0 of 4 lines ready/.test(document.querySelector('.speech-feedback')?.textContent ?? ''));
  await button('Make the audio').click(); await p.waitForFunction(() => /4 of 4 lines ready/.test(document.querySelector('.speech-feedback')?.textContent ?? ''));
  assert.equal(JSON.parse(await stored('mockSpeechRequest')).way, 'messy');
  assert(await button('Add to timeline').isDisabled(), 'Fast and messy is heard first'); assert.match(await p.locator('.speech-feedback').innerText(), /Listen to it before you add it/);
  await shot('2-listen-first');
  await button('Listen to dialogue').click(); await p.waitForFunction(() => ![...document.querySelectorAll('.speech-dialog button')].find((b) => b.textContent === 'Add to timeline').disabled);
  await button('Add to timeline').click(); await speech.waitFor({ state: 'hidden' });
  pass('the choice in Make speech, sent to the voices, and Fast and messy is heard first');

  // ---------------------------------------------------- the recording's settings
  await tab(p, 'Sound').click();
  assert.match(await p.locator('.way-now').innerText(), /How people speak\s*Fast and messy/);
  const lineAt = () => p.evaluate(() => [...document.querySelectorAll('.daw-lcd')].map((x) => x.textContent)[0]);
  const long = await lineAt();
  const over = p.getByRole('radiogroup', { name: 'Talking over each other' }).or(p.getByRole('group', { name: 'Talking over each other' })), room = p.getByRole('radiogroup', { name: 'Room sound' }).or(p.getByRole('group', { name: 'Room sound' }));
  await shot('3-overlaps-and-room');
  await over.getByText('Off', { exact: true }).click(); await p.waitForFunction((was) => document.querySelector('.daw-lcd').textContent !== was, long);
  await room.getByText('Off', { exact: true }).click(); await room.getByText('Quieter', { exact: true }).click();
  await over.getByText('Full', { exact: true }).click(); await p.waitForFunction((was) => document.querySelector('.daw-lcd').textContent === was, long);
  await p.keyboard.press('Escape');
  await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('Control+s');
  await p.locator('.ask-input').fill('At the station'); await button('Save').last().click();
  await p.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('mockfs'))).some((v) => v.kind === 'audio' && v.title === 'At the station'));
  const first = (await media()).find((m) => m.title === 'At the station'); assert.equal(first.way, 'messy');
  const project = JSON.parse(first.project).project; assert.equal(project.lines.length, 4); assert(project.tracks.some((t) => t.room)); assert(!(JSON.parse(first.project).sources.some((s) => s.id === 'room')), 'the room is made, not stored');
  pass('overlaps and room sound can be turned down, and the way is kept with the recording');

  // ---------------------------------------------------- Make it again as…
  const openId = await p.evaluate((m) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([, v]) => v?.home?.mediaId === m)[0].split('/').pop(), first.id);
  await p.goto(`${BASE}/media/recording/${openId}`); await p.locator('.daw-lcd').waitFor(); await tab(p, 'Sound').click();
  await p.locator('.lt .el-fold-top', { hasText: 'Another way of speaking' }).click();
  const calls = Number(await stored('mockVoiceCallCount'));
  await button('Make it again as…').click();
  const win = p.getByRole('dialog', { name: 'Make it again as…' }); await win.waitFor();
  await win.getByRole('radio', { name: 'Careful' }).click(); assert.match(await win.innerText(), /The words stay the same\..*“At the station \(Careful\)”/s); assert.match(await win.innerText(), /Uses 4 AI credits|4/);
  await shot('4-make-it-again'); await axe('[role=dialog]', 'Make it again as…');
  await win.getByRole('button', { name: /^Make it again/ }).click(); await win.waitFor({ state: 'hidden' });
  await p.getByText('Made “At the station (Careful)”.', { exact: false }).first().waitFor(); await shot('5-made-beside-it');
  const careful = (await media()).find((m) => m.title === 'At the station (Careful)'); assert.equal(careful.way, 'careful'); assert.equal(Number(await stored('mockVoiceCallCount')), calls + 4);
  const again = JSON.parse(careful.project).project; assert.deepEqual(again.lines.map((l) => l.text), LINES); assert(!again.tracks.some((t) => t.room)); again.lines.slice(1).forEach((l, i) => assert(Math.abs(l.a - again.lines[i].b - 0.7) < 0.02));
  assert.deepEqual((await media()).find((m) => m.id === first.id), first, 'the first recording isn’t touched');
  // One line.
  await p.getByRole('button', { name: /line, .*It leaves at half past nine on Friday/ }).click();
  await button('Make it again as…').click(); await win.waitFor(); await win.getByRole('radio', { name: 'Natural' }).click(); await shot('6-one-line');
  await win.getByRole('button', { name: /^Make the line again/ }).click(); await win.waitFor({ state: 'hidden' });
  const one = (await media()).find((m) => m.title === 'At the station, line 2 (Natural)'); assert.equal(one.way, 'natural'); assert.deepEqual(JSON.parse(one.project).project.lines.map((l) => l.text), [LINES[1]]);
  pass('the whole recording and one line, made again beside the first');

  // ---------------------------------------------------- a task with AI
  await p.evaluate(async () => { const { db } = await import('/src/lib/firebase.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc(db, 'aiPilot', 'teacher1'), { enabled: true }); });
  // The recording a lesson was made with is kept in its class.
  await p.evaluate(({ m, c }) => { const all = JSON.parse(localStorage.getItem('mockfs')); for (const [k, v] of Object.entries(all)) { const id = k.split('/').pop(); if (/\/media\/[^/]+$/.test(k) && (id === m || id.startsWith(m + '_p'))) all[`classes/${c}/media/${id}`] = v; } localStorage.setItem('mockfs', JSON.stringify(all)); }, { m: first.id, c: demo.classId });
  await p.evaluate((m) => localStorage.setItem('mockLessonToolMedia', JSON.stringify([{ id: 't0_m0', title: 'At the station', status: 'ready', mediaId: m, round: 0 }])), first.id);
  await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click();
  await p.getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  const task = p.getByRole('dialog', { name: 'Make a task with AI' }); await task.getByRole('radio', { name: 'Fast and messy' }).click();
  await task.locator('textarea').first().fill('A listening at a station'); await shot('7-task-with-ai');
  await task.getByRole('button', { name: /^Make the task/ }).click();
  const check = task.getByRole('group', { name: 'Listen to At the station' }); await check.waitFor(); assert.equal(await stored('mockLessonToolWay'), 'messy');
  const add = task.getByRole('button', { name: 'Add it to the lesson' }); assert(await add.isDisabled(), 'heard before it goes in'); await check.scrollIntoViewIfNeeded(); await shot('8-heard-before-it-goes-in');
  await check.getByRole('button', { name: /^Play/ }).first().click(); await p.waitForFunction(() => ![...document.querySelectorAll('button')].find((b) => b.textContent === 'Add it to the lesson').disabled);
  await check.getByRole('button', { name: /^Make it Natural/ }).click(); await check.waitFor({ state: 'detached' }); assert.equal(JSON.parse(await stored('mockListeningAgain')).listeningWay, 'natural');
  await p.waitForFunction(() => ![...document.querySelectorAll('button')].find((b) => b.textContent === 'Add it to the lesson')?.disabled);
  pass('a task’s Fast and messy listening is heard, or made again, before it goes in');

  // ---------------------------------------------------- when it doesn't work out
  await p.evaluate((m) => { const jobs = JSON.parse(localStorage.getItem('mockLessonToolJobs')); for (const job of Object.values(jobs)) job.media = [{ id: 't0_m0', title: 'At the station', status: 'ready', mediaId: m, round: 0, way: 'messy', plain: true, againFailed: { way: 'messy', error: 'We couldn’t make it again just now.', paid: true } }]; localStorage.setItem('mockLessonToolJobs', JSON.stringify(jobs)); }, first.id);
  await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click(); await p.getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  await task.getByRole('button', { name: 'Check progress' }).click(); await check.waitFor(); // the draft is still there
  assert.match(await check.innerText(), /We couldn’t put the voices over each other, so people take turns and there is no room sound\./); assert.match(await check.getByRole('alert').innerText(), /^We couldn’t make it again just now\. This one is still here\. If you try again, it won’t use another credit\.$/);
  await check.scrollIntoViewIfNeeded(); await shot('10-no-overlaps-in-a-task'); await axe('[role=dialog]', 'a listening that didn’t work out');
  // The same in Media Editor: there is no memory for the room sound, so the voices take turns.
  await p.goto(`${BASE}/media/recording/new?class=${encodeURIComponent(demo.classId)}`); await button('Make speech').click(); await ways.getByRole('radio', { name: 'Fast and messy' }).click();
  for (const [i, line] of LINES.entries()) { const box = speech.getByLabel(`Dialogue line ${i + 1}`, { exact: true }); await box.fill(line); if (i < 3) { await box.press('End'); await box.press('Enter'); } }
  await button('Make the audio').click(); await p.waitForFunction(() => /4 of 4 lines ready/.test(document.querySelector('.speech-feedback')?.textContent ?? ''));
  await p.evaluate(() => { const Real = window.Float32Array; window.Float32Array = new Proxy(Real, { construct(target, args) { if (new Error().stack.includes('roomSound')) { window.stopped = (window.stopped ?? 0) + 1; throw RangeError('Array buffer allocation failed'); } return Reflect.construct(target, args); } }); });
  await button('Listen to dialogue').click(); await p.waitForFunction(() => ![...document.querySelectorAll('.speech-dialog button')].find((b) => b.textContent === 'Add to timeline').disabled);
  await button('Add to timeline').click(); await speech.waitFor({ state: 'hidden' });
  await p.getByText('The speech is in your recording. We couldn’t put the voices over each other, so people take turns and there is no room sound.').first().waitFor(); assert(await p.evaluate(() => window.stopped) > 0); assert.equal(await over.count(), 0, 'nothing overlaps, so there is nothing to turn down');
  await shot('11-no-overlaps-in-media-editor');
  pass('no overlaps possible, or a new one that failed: the recording is there and the screen says so');

  // ---------------------------------------------------- the details
  await p.goto(`${BASE}/my-files?show=files`); await p.getByText('At the station (Careful)', { exact: true }).first().waitFor();
  { await p.getByText('At the station (Careful)', { exact: true }).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: /Details/ }).click(); }
  assert.match(await p.locator('.ma-facts').innerText(), /How people speak\s*Careful/); await shot('9-details');
  pass('the way shows in a recording’s details');
} catch (e) { const p = browser.contexts()[0]?.pages()[0]; if (SHOTS && p) await p.screenshot({ path: `${SHOTS}/failed.png` }).catch(() => {}); throw e; }
finally { await browser.close(); server?.kill(); }
