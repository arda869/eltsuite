// Pronunciation, from the teacher's page to the learner's second try. The microphone is a sound file; Firebase and the speech
// service are stand-ins (test/mock). Run with: node test/pronunciation-ui.mjs (SHOTS_DIR keeps pictures, A11Y=1 checks them).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wavOf } from '../functions/pronunciation/measure.js';

const port = process.env.SAY_UI_PORT || '6412', shots = process.env.SHOTS_DIR || '', base = `http://127.0.0.1:${port}`;
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
const dir = mkdtempSync(join(tmpdir(), 'say-ui-'));
// A quiet room, something like nine words, and quiet again.
const rate = 16000, voice = new Float32Array(rate * 30);
for (let i = 0; i < voice.length; i++) { const t = i / rate; voice[i] = (Math.random() - 0.5) * 0.002; for (let k = 0; k < 9; k++) { const s = 0.9 + k * 0.33 + (k > 4 ? 0.3 : 0), x = t % 4.9 - s; if (x > 0 && x < 0.26) voice[i] += Math.sin(2 * Math.PI * (130 + k * 7) * t) * 0.3 * Math.sin(Math.PI * x / 0.26) * (1 + 0.4 * Math.sin(2 * Math.PI * 700 * t)); } }
writeFileSync(join(dir, 'voice.wav'), Buffer.from(wavOf(voice, rate)));
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const ready = async (p) => { const done = () => p.waitForFunction(() => window.__mockDone, null, { timeout: 180000 }); await done(); await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}); await done(); };
let browser, n = 0; const errors = [];
const shot = async (p, name, more = {}) => {
  if (process.env.A11Y && name !== 'on paper') {
    await p.addScriptTag({ content: readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') });
    const found = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id} ${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join(' | ')}`));
    for (const v of found) errors.push(`${name}: ${v}`);
  }
  if (shots) await p.screenshot({ path: join(shots, `${String(++n).padStart(2, '0')} ${name}.png`), ...more });
};
const go = (p, to) => p.evaluate((x) => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate')); }, to);
const record = async (scope, name = 'Record', secs = 5) => { await scope.getByRole('button', { name, exact: true }).click(); await scope.getByRole('button', { name: /^Stop/ }).first().waitFor(); await new Promise((r) => setTimeout(r, secs * 1000)); await scope.getByRole('button', { name: /^Stop/ }).first().click(); };
try {
  for (let i = 0; i < 240 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${join(dir, 'voice.wav')}`, '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1, permissions: ['microphone'] });
  const watch = (p) => { p.on('pageerror', (e) => errors.push('page: ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|Download the React|Error: (We weren’t sure|Say which words)/.test(m.text()) && errors.push('console: ' + m.text().slice(0, 400))); };
  const teacher = await ctx.newPage(); watch(teacher); teacher.setDefaultTimeout(30000);
  await teacher.goto(base + '/dev.html?seed'); await ready(teacher);
  await teacher.waitForFunction(() => !!localStorage.getItem('mockdemo'));

  // Start page, and a practice from a card.
  await go(teacher, '/language-feedback?show=speaking');
  await teacher.getByRole('heading', { name: 'Ready-made tasks' }).waitFor();
  await teacher.getByText('Long and short vowels', { exact: true }).first().waitFor(); await teacher.waitForTimeout(800);
  await shot(teacher, 'start page');
  await teacher.getByRole('button', { name: /Long and short vowels/ }).first().click();
  const form = teacher.locator('.xt-form'); await form.waitFor();
  assert.equal(await form.getByLabel('What learners record').inputValue(), 'They live near the station, but they leave early.');
  // Feedback for learners: three choices, general first.
  const kinds = form.getByRole('radiogroup', { name: 'Feedback for learners' }).getByRole('radio');
  assert.equal(await kinds.count(), 3); assert.equal(await kinds.nth(0).getAttribute('aria-checked'), 'true');
  await kinds.nth(1).click(); await form.getByRole('button', { name: 'Long and short vowels', exact: true }).last().click();
  await kinds.nth(2).click(); assert.match(await kinds.nth(2).innerText(), /never the learner’s accent/); await shot(teacher, 'practice, a mark');
  await kinds.nth(0).click();
  // The teacher's own voice as the examples.
  for (const w of ['live', 'leave', 'The sentence']) {
    await form.getByRole('button', { name: `Record ${w} yourself` }).click(); await form.getByRole('button', { name: 'Stop recording' }).waitFor(); await teacher.waitForTimeout(4700); await form.getByRole('button', { name: 'Stop recording' }).click();
    await form.getByRole('button', { name: `Remove the example of ${w}` }).waitFor();
  }
  await teacher.getByRole('radio', { name: 'Task', exact: true }).click(); await shot(teacher, 'practice');
  await teacher.waitForTimeout(1500);
  await teacher.getByRole('button', { name: 'Add to a class' }).click();
  const add = teacher.getByRole('dialog', { name: 'Add to a class' }); await add.getByRole('radio', { name: 'In a lesson' }).click(); await add.getByRole('radio', { name: /New lesson/ }).waitFor(); await add.getByRole('radio', { name: /New lesson/ }).click();
  await add.getByRole('button', { name: 'Add to lesson' }).click(); await add.waitFor({ state: 'detached' });
  const at = await teacher.evaluate(async () => {
    const { updateDoc, doc } = await import('/test/mock/firestore.ts');
    const fs = JSON.parse(localStorage.getItem('mockfs')), use = Object.values(Object.entries(fs).find(([k, v]) => k.startsWith('sharedDocs/') && v.kind === 'say' && v.used)[1].used)[0];
    await updateDoc(doc({}, 'classes', use.classId, 'items', use.itemId), { hidden: false, order: 90 });
    const task = fs[`classes/${use.classId}/items/${use.itemId}/tasks/${use.taskId}`], node = JSON.stringify(task.content);
    return { ...use, sounds: (node.match(/"media":/g) ?? []).length, there: [...node.matchAll(/"media":"([^"]+)"/g)].every(([, m]) => !!fs[`classes/${use.classId}/media/${m}`]) };
  });
  assert.equal(at.sounds, 3); assert.ok(at.there, 'the examples went to the class');

  // The learner: listens, tries with a partner, records twice and sends one.
  const learner = await ctx.newPage(); watch(learner); learner.setDefaultTimeout(30000);
  await learner.goto(base + '/dev.html?as=Mia'); await ready(learner);
  const picker = learner.getByRole('dialog', { name: 'Choose a profile picture' });
  if (await picker.isVisible().catch(() => false)) { await picker.getByRole('radio', { name: 'Fox' }).click(); await picker.waitFor({ state: 'detached' }); }
  await go(learner, `/learn/${at.itemId}`);
  const say = learner.locator('.sy'); await say.waitFor();
  await say.getByRole('button', { name: 'Play: word 1' }).waitFor(); await shot(learner, 'learner, listen');
  await say.getByRole('button', { name: 'With a partner', exact: true }).click();
  await say.getByText(/they heard “live”\?/).waitFor(); await say.getByText(/they heard “leave”\?/).waitFor(); await shot(learner, 'learner, partner');
  await say.getByRole('button', { name: 'Record', exact: true }).first().click();
  const main = say.locator('.sy-rec');
  await record(main); await say.getByRole('button', { name: 'Send try 1' }).waitFor(); await record(main); await say.getByRole('button', { name: 'Send try 2' }).waitFor();
  assert.equal(await say.locator('.sy-poor').count(), 0, 'the recording could be heard'); await shot(learner, 'learner, record', { fullPage: true });
  await say.getByRole('button', { name: 'Send try 2' }).click();
  // Straight on: no waiting, and nothing says whether it was right.
  const again = say.getByRole('button', { name: 'Listen and record again' }); await again.waitFor();
  const handed = () => learner.evaluate(({ classId, taskId, nodeId }) => { const a = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => k.startsWith(`classes/${classId}/answers/${taskId}_`))?.[1]; return a && { files: a.responses?.[nodeId]?.files?.length ?? 0, checked: !!a.checked, all: JSON.stringify(a), uid: a.learnerUid }; }, at);
  await learner.waitForTimeout(1500); let got = await handed(); assert.equal(got?.files, 1); 
  await again.click(); await say.getByText('Listen and compare').waitFor(); assert.doesNotMatch(await say.innerText(), /Clear|Not yet|Work on this/); await shot(learner, 'learner, compare', { fullPage: true });
  await say.getByRole('button', { name: 'Record again', exact: true }).last().click(); await record(main); await say.getByRole('button', { name: 'Send try 1' }).click();
  for (let i = 0; i < 40 && (await handed()).files < 2; i++) await learner.waitForTimeout(250);
  got = await handed(); assert.deepEqual([got.files, got.checked], [2, true], 'handed in, with both');

  // The teacher, with no speech service: listens, types what they heard, writes and sends.
  await go(teacher, `/language-feedback/recordings/${at.classId}/${at.itemId}/${at.taskId}/${at.nodeId}`);
  const page = teacher.locator('.k-check'), list = page.locator('.chq-list'), openMia = () => list.getByRole('button', { name: /Mia Chan/ }).click(), toList = page.getByRole('button', { name: 'All recordings', exact: true });
  await page.getByRole('region', { name: 'Not heard yet' }).getByText('A recording', { exact: false }).waitFor(); await list.getByText(/Not recorded yet: Ana Silva/).waitFor(); await shot(teacher, 'the list, no suggestions', { fullPage: true });
  await openMia(); await page.getByRole('heading', { name: 'What we heard' }).waitFor();
  await page.getByText('/ðeɪ ˈlɪv ˈnɪə ðə ˈsteɪʃən/').waitFor(); assert.match(await page.locator('.sy-ipa').innerText(), /bət ðeɪ ˈliːv‿ˈɜːli/); assert.doesNotMatch(await page.locator('.sy-ipa').innerText(), /Sounded like/);
  await page.getByRole('button', { name: 'Type what you hear' }).click(); await page.getByLabel('What you hear').fill('deɪ ˈlɪv ˈnɪə ðə ˈsteɪʃən | bət ðeɪ ˈlɪv');
  await page.locator('.ipa-key', { hasText: '‿' }).click(); assert.match(await page.getByLabel('What you hear').inputValue(), /‿$/); await page.getByLabel('What you hear').press('End'); await page.getByLabel('What you hear').pressSequentially('ˈɜːli');
  await shot(teacher, 'check, typing symbols', { fullPage: true });
  await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByText('You wrote these symbols.', { exact: false }).waitFor();
  assert.deepEqual(await page.locator('.sy-ipa .sy-diff').allInnerTexts(), ['ð', 'd', 'iː', 'ɪ']);
  await page.getByRole('textbox', { name: 'This was clear' }).click(); await teacher.keyboard.type('“Station” was easy to understand.', { delay: 15 }); assert.equal(await page.getByRole('textbox', { name: 'This was clear' }).inputValue(), '“Station” was easy to understand.', 'the cursor stays in the box');
  await page.getByRole('textbox', { name: 'Work on this' }).click(); await teacher.keyboard.type('Hold the sound in “leave” for longer.', { delay: 15 }); assert.equal(await page.getByRole('textbox', { name: 'Work on this' }).inputValue(), 'Hold the sound in “leave” for longer.', 'the cursor stays in the box');
  await shot(teacher, 'check, no suggestions', { fullPage: true });
  await page.getByRole('button', { name: 'Send to Mia' }).click(); await page.getByRole('region', { name: 'Sent' }).waitFor(); await page.getByText('Your own comments').waitFor();
  got = await handed(); assert.doesNotMatch(got.all, /[ˈ‿ɪð]/, 'no symbols on what the learner can read');
  await say.getByText('Hold the sound in “leave” for longer.').first().waitFor(); assert.doesNotMatch(await say.innerText(), /[ˈ‿ɪð]|\d of \d/); await shot(learner, 'learner, feedback', { fullPage: true });

  // Asked to record again, they do. Then with suggestions on: they wait for the teacher, and “not sure” is kept or left out first.
  await say.getByRole('button', { name: 'Record again', exact: true }).last().click(); await record(main); await say.getByRole('button', { name: 'Send try 1' }).click();
  for (let i = 0; i < 40 && (await handed()).files < 3; i++) await learner.waitForTimeout(250);
  assert.equal((await handed()).files, 3); await shot(learner, 'learner, second try', { fullPage: true });
  await teacher.evaluate(async () => { const { setDoc, doc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'admin', 'pronunciation'), { on: true }); sessionStorage.setItem('mockSay', 'short'); });
  await teacher.reload(); await ready(teacher); await page.getByText('A new recording', { exact: false }).waitFor(); await page.getByRole('button', { name: 'Suggest feedback' }).click();
  await list.getByText('Not sure. Please listen').waitFor(); assert.equal(await list.getByRole('checkbox').count(), 0, 'one we aren’t sure of can’t go from the list'); await shot(teacher, 'the list, with suggestions', { fullPage: true }); await openMia();
  await page.getByText('Not sure. Please listen.').waitFor(); await page.getByRole('button', { name: 'Send to Mia' }).click(); await page.getByRole('alert').getByText('We weren’t sure about one point.', { exact: false }).waitFor(); assert.equal(await say.getByText(/leeeave/).count(), 0, 'the teacher decides first');
  assert.match(await page.locator('.sy-ipa').innerText(), /Sounded like\s*\/bət deɪ ˈlɪv‿ˈɜːli\//); assert.match(await page.locator('.sy-only').innerText(), /Sounded like \/deɪ/);
  await page.getByRole('button', { name: 'near', exact: true }).click(); assert.equal(await page.locator('.sy-ipa-line .on').first().innerText(), 'ˈnɪə'); await page.getByRole('button', { name: 'near', exact: true }).click();
  await shot(teacher, 'check, with suggestions'); await shot(teacher, 'check, with suggestions, all of it', { fullPage: true });
  if (shots) await page.locator('.sy-ipa').screenshot({ path: join(shots, 'the symbols close up.png') });
  await learner.waitForTimeout(500); assert.doesNotMatch((await handed()).all, /leeeave|hold the sound for longer/); assert.doesNotMatch(await say.innerText(), /leeeave/, 'nothing reaches the learner before it is sent');
  // What the teacher decides is kept beside the suggestion, and then it can go from the list.
  await page.getByRole('button', { name: 'Keep it' }).click(); await toList.click(); await page.getByRole('region', { name: 'Ready to send' }).getByText(/Pull your lips wide/).waitFor();
  await teacher.reload(); await ready(teacher); await list.getByRole('checkbox', { name: 'Send Mia Chan’s feedback' }).check(); await shot(teacher, 'the list, ready to send', { fullPage: true });
  await page.getByRole('button', { name: 'Send this one' }).click(); await page.getByRole('region', { name: 'Sent' }).waitFor();
  await say.getByText(/leeeave/).first().waitFor();

  // What the class needs, from feedback that was sent.
  const next = page.getByRole('region', { name: 'For your next lesson' }); await next.getByText('Long and short vowels').waitFor(); assert.match(await next.innerText(), /1 of 1 learner/); await shot(teacher, 'the list, sent, and the class summary', { fullPage: true });
  // A mark: the teacher decides each word, one that wasn't said isn't counted, and the learner sees it when it is sent.
  await teacher.evaluate(async ({ classId, itemId, taskId }) => { const { getDoc, updateDoc, doc } = await import('/test/mock/firestore.ts'); const ref = doc({}, 'classes', classId, 'items', itemId, 'tasks', taskId), content = JSON.parse(JSON.stringify((await getDoc(ref)).data().content)); const walk = (x) => { if (x.type === 'pronunciation') x.attrs.feedback = { kind: 'mark', areas: [], guide: null }; x.content?.forEach(walk); }; walk(content); await updateDoc(ref, { content }); }, at);
  await openMia(); const words = page.getByRole('list', { name: 'Which words were clear?' }); await words.waitFor();
  await page.getByRole('button', { name: 'Send again' }).click(); await page.getByRole('alert').getByText('Say which words were clear.').waitFor();
  await words.getByRole('group', { name: 'live', exact: true }).getByRole('button', { name: 'Clear' }).click(); await words.getByRole('group', { name: 'leave', exact: true }).getByRole('button', { name: 'Not yet' }).click();
  await shot(teacher, 'check, a mark', { fullPage: true }); assert.doesNotMatch(await say.innerText(), /\d of \d/);
  await page.getByRole('button', { name: 'Send again' }).click(); await say.getByText('1 of 2').waitFor(); await shot(learner, 'learner, a mark', { fullPage: true });
  await list.getByText('1 of 2').waitFor(); await openMia(); await words.getByRole('group', { name: 'leave', exact: true }).getByRole('button', { name: 'Not said' }).click(); await page.getByRole('button', { name: 'Send again' }).click(); await say.getByText('1 of 1').waitFor(); await openMia();
  // In the lesson's own answers, on the start page and on paper.
  const file = await ctx.newPage(); watch(file); file.setDefaultTimeout(30000); await file.goto(base + '/dev.html?as=teacher'); await ready(file); await go(file, '/language-feedback?show=speaking');
  await file.getByText(/, all sent back/).waitFor(); await shot(file, 'my practices', { fullPage: true });
  await file.getByText('Live or leave?', { exact: true }).last().dblclick(); await file.locator('.xt-form').waitFor();
  const [paper] = await Promise.all([ctx.waitForEvent('page'), file.getByRole('button', { name: 'Print', exact: true }).click()]); await paper.waitForFunction(() => /near the station/.test(document.body?.innerText ?? '')); await paper.waitForTimeout(1500);
  const printed = await paper.evaluate(() => document.body.innerText); assert.match(printed, /live/); assert.doesNotMatch(printed, /[ˈ‿ɪ]/); await shot(paper, 'on paper', { fullPage: true }); await paper.close(); await file.close();

  // On a phone, with the keyboard.
  await learner.setViewportSize({ width: 390, height: 844 }); await learner.waitForTimeout(400); await shot(learner, 'learner, phone', { fullPage: true });
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing runs off a phone');
  await say.getByRole('button', { name: 'Talk', exact: true }).focus(); await learner.keyboard.press('Enter'); await say.getByText('Tell your partner about your week').waitFor(); await shot(learner, 'learner, talk on a phone');
  await teacher.setViewportSize({ width: 390, height: 844 }); await teacher.waitForTimeout(400); await shot(teacher, 'check, phone', { fullPage: true });
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
  console.log('Pronunciation: teacher and learner journeys passed');
} catch (e) {
  if (shots && browser) for (const [i, p] of browser.contexts()[0].pages().entries()) await p.screenshot({ path: join(shots, `failed-${i}.png`) }).catch(() => {});
  console.error(errors.join('\n'), await browser?.contexts()[0].pages()[0].locator('[role=alert]').allInnerTexts().catch(() => '')); throw e;
} finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* gone */ } rmSync(dir, { recursive: true, force: true }); }
