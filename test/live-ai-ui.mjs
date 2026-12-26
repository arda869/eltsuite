// Watching the AI work (src/ai/live): the draft written on the page, the check, each real change with its reason,
// Stop, a browser that asks for less movement, a job that can’t be watched, a lost connection, a phone, and every
// other AI feature in the same card. The stand-in plays each job through the server’s own code (test/mock/live.ts).
// node test/live-ai-ui.mjs                              starts its own mock app
// BASE=http://localhost:5971 SHOTS=dir node test/live-ai-ui.mjs   uses a running one and saves pictures
import { demoReady } from './demo-ready.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const port = Number(process.env.LIVE_AI_PORT || 5187), base = process.env.BASE || `http://127.0.0.1:${port}`, shots = process.env.SHOTS || '', only = process.env.ONLY || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
let browser;
const errors = [];

async function open({ mode = 'auto', speed = 4, dark = false, still = false, width = 1280, height = 860 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', reducedMotion: still ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror', error => errors.push(error.message));
  await demoReady(page, `${base}/dev.html?seed&as=teacher`);
  await page.evaluate(async ({ mode, speed, dark }) => {
    const { db } = await import('/src/lib/firebase.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'aiPilot', 'teacher1'), { enabled: true });
    await setDoc(doc(db, 'sharedDocs', 'live-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Markets', kind: 'lesson', standaloneLesson: true, docKey: 'fixture-key', members: {}, memberIds: [] });
    await setDoc(doc(db, 'sharedDocs', 'live-file', 'tasks', 'first'), { order: 0, kind: 'task', title: 'Weekend stories', instructions: 'Complete it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I went out.' }] }] } });
    const fixture = { result: { title: 'The night market', instructions: 'Read it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A finished task.' }] }] }, key: {}, notes: '' } };
    localStorage.setItem('fileAi.fixture', JSON.stringify(fixture));
    localStorage.setItem('mockLive', mode); localStorage.setItem('mockLiveSpeed', String(speed));
    if (dark) localStorage.setItem('theme', 'dark');
  }, { mode, speed, dark });
  return { context, page };
}
async function makeTask(page) {
  await page.goto(`${base}/doc/live-file`);
  await page.locator('.lesson-file-shell').waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('elt:file-lesson-ai-next')));
  const dialog = page.getByRole('dialog', { name: 'Make a task with AI' });
  await dialog.getByRole('textbox').first().fill('A short reading about a night market.');
  await dialog.getByRole('button', { name: 'Make the task' }).click();
  return dialog;
}
const calls = page => page.evaluate(() => window.__liveCalls ?? []);
const drafts = async page => (await calls(page)).filter(call => call.action === 'fileTaskAiDraft');
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const settled = page => page.waitForTimeout(700); // past the first fade, so colours are read as they stand
async function axe(page, what) {
  await page.addScriptTag({ content: axeSource });
  const found = await page.evaluate(async () => (await window.axe.run('.ai-live', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => ({ id: v.id, targets: v.nodes.slice(0, 3).map(n => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`) })));
  assert.deepEqual(found, [], `${what}: accessibility`);
}
const inside = (page, what) => page.evaluate(() => { const box = document.querySelector('.ai-live').getBoundingClientRect(); return { left: box.left, right: innerWidth - box.right, page: document.documentElement.scrollWidth - innerWidth }; }).then(got => { assert.ok(got.left >= 0 && got.right >= 0 && got.page <= 0, `${what}: inside the screen (${JSON.stringify(got)})`); });

const journeys = {
  async 'A task is written, checked and changed in front of the teacher'() {
    const { context, page } = await open({ speed: 2 }), dialog = await makeTask(page), live = page.locator('.ai-live');
    const size = () => dialog.evaluate(el => [el.offsetWidth, el.offsetHeight].join());
    await live.locator('.ai-live-sheet').waitFor();
    const before = await size();
    await page.evaluate(() => { const sheet = document.querySelector('.ai-live-sheet'), look = () => { const n = sheet.querySelector('.ai-live-body')?.textContent.length ?? 0; if (n > (window.__grew.at(-1) ?? 0)) window.__grew.push(n); }; window.__grew = []; new MutationObserver(look).observe(sheet, { childList: true, subtree: true, characterData: true }); });
    assert.equal(await live.locator('.ai-live-tag').innerText().then(t => t.toLowerCase()), 'first draft');
    await live.getByText('Past simple or continuous?', { exact: false }).first().waitFor(); // a fact the server knows, said plainly
    // It grows on the page: a first part of the text, then more of it, and nothing offers to use it.
    await live.getByText('Last Friday, Mina').waitFor();
    await live.getByText('twice as many').waitFor();
    const grew = await page.evaluate(() => window.__grew);
    assert.ok(grew.length > 3 && grew.every((n, i) => !i || n > grew[i - 1]), `it is written bit by bit (${grew.length} times)`);
    assert.equal(await dialog.getByRole('button', { name: /Add it to the lesson/ }).count(), 0, 'a first draft can’t be used');
    assert.equal(await live.locator('.ai-live-body').first().evaluate(el => el.hasAttribute('inert')), true, 'nor typed in');
    // Read through, then changed: what went is crossed out, what came is there, and why.
    await page.locator('.ai-live[data-stage=check]').waitFor();
    await page.locator('.ai-live-scan[data-on]').waitFor({ state: 'attached' });
    await live.locator('del').first().waitFor();
    await live.locator('ins').first().waitFor();
    await live.getByText('Question 3 had two right answers.').first().waitFor();
    assert.doesNotMatch(await live.innerText(), /TEACHER ONLY|SECRET|gemini|gpt|deepseek/i);
    // The teacher can go straight to the result.
    await live.getByRole('button', { name: 'Show me the result' }).click();
    await live.waitFor({ state: 'detached' });
    await dialog.getByText('By eight, people').first().waitFor();
    await dialog.getByRole('button', { name: /Add it to the lesson/ }).waitFor();
    assert.equal(await size(), before, 'the window keeps its size');
    assert.equal((await drafts(page)).length, 1, 'the job is asked for once');
    await context.close();
  },
  async 'With less movement, everything is there and nothing moves'() {
    const { context, page } = await open({ still: true, speed: 4 });
    await makeTask(page);
    const live = page.locator('.ai-live');
    await live.locator('[data-s=past]').first().waitFor();
    assert.ok(await live.locator('del').count() > 1 && await live.locator('ins').count() > 1, 'every change is marked at once');
    const moving = await live.evaluate(el => [el, ...el.querySelectorAll('*')].filter(x => x.getAnimations().length && !x.closest('.ai-steps-dot, .ai-mark')).length);
    assert.equal(moving, 0, 'no animation runs on the page');
    assert.equal(await page.locator('.ai-live-scan').evaluate(el => getComputedStyle(el).display), 'none');
    assert.equal(await page.locator('.ai-live-callout').count(), 0);
    await context.close();
  },
  async 'Stop ends it, and the request is still there'() {
    const { context, page } = await open({ speed: 1 }), dialog = await makeTask(page), live = page.locator('.ai-live');
    await live.getByText('Last Friday').waitFor();
    await live.getByRole('button', { name: 'Stop' }).click();
    await live.waitFor({ state: 'detached' });
    assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'A short reading about a night market.');
    assert.equal(await dialog.getByRole('alert').count(), 0, 'stopping is not a mistake');
    const all = await calls(page), draft = all.find(call => call.action === 'fileTaskAiDraft');
    assert.deepEqual(all.filter(call => call.action === 'stopJob').map(call => call.requestId), [draft.requestId], 'the server is told which job');
    assert.equal(await page.locator('.lesson-file-shell .task-list .task-row').count(), 1, 'nothing was added');
    await dialog.getByRole('button', { name: 'Make the task' }).waitFor();
    await context.close();
  },
  async 'Without a stream it works as it always did'() {
    const { context, page } = await open({ mode: 'off' }), dialog = await makeTask(page);
    await dialog.getByText('A finished task.').waitFor();
    assert.deepEqual((await drafts(page)).map(call => call.streamed), [false], 'one ordinary call');
    await context.close();
  },
  async 'A lost connection never asks for the job twice'() {
    const { context, page } = await open({ mode: 'cut', speed: 12 }), dialog = await makeTask(page);
    await page.locator('.ai-live').waitFor();
    await page.locator('.ai-live').waitFor({ state: 'detached' });
    // The job finished on the server: it is looked up, and there it is.
    await page.evaluate(() => { const { requestId } = window.__liveCalls.find(call => call.action === 'fileTaskAiDraft'); localStorage.setItem('fileAi.job:' + requestId, JSON.stringify({ result: JSON.parse(localStorage.getItem('fileAi.fixture')).result, applied: false })); });
    await dialog.getByText('By eight, people').first().waitFor();
    assert.equal((await drafts(page)).length, 1);
    await context.close();
  },
  async 'A draft that fails says so, with nothing to use'() {
    const { context, page } = await open({ mode: 'fail', speed: 12 }), dialog = await makeTask(page);
    await dialog.getByText('Your lesson is unchanged', { exact: false }).first().waitFor();
    assert.equal(await page.locator('.ai-live').count(), 0);
    assert.equal(await dialog.getByRole('button', { name: /Add it to the lesson/ }).count(), 0);
    await context.close();
  },
  async 'It can be read and used by everyone, in light and dark'() {
    for (const dark of [false, true]) {
      const { context, page } = await open({ still: true, speed: 2, dark });
      await makeTask(page);
      if (dark) await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      const live = page.locator('.ai-live');
      await live.getByText('Last Friday').waitFor(); await settled(page);
      await axe(page, `Writing, ${dark ? 'dark' : 'light'}`);
      assert.equal(await live.locator('[aria-live=polite], [role=status]').count() > 0, true, 'what is happening is said aloud');
      assert.equal(await live.locator('.ai-live-scroll').getAttribute('aria-live'), 'off', 'the text being written is not');
      await live.locator('[data-s=past]').first().waitFor(); await settled(page);
      await axe(page, `Changed, ${dark ? 'dark' : 'light'}`);
      await shot(page, `changed-${dark ? 'dark' : 'light'}`);
      await context.close();
    }
  },
  async 'It fits a phone'() {
    const { context, page } = await open({ speed: 3 });
    await page.goto(`${base}/doc/live-file`);
    const dialog = page.getByRole('dialog', { name: 'Make a task with AI' });
    await page.locator('.lesson-file-shell').waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('elt:file-lesson-ai-next')));
    await dialog.getByRole('textbox').first().fill('A short reading.');
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByRole('button', { name: 'Make the task' }).click();
    const live = page.locator('.ai-live');
    await live.getByText('Last Friday').waitFor(); await inside(page, 'Writing on a phone');
    await live.locator('.ai-live-why').first().waitFor(); await inside(page, 'Changing on a phone');
    await shot(page, 'phone');
    await context.close();
  },
  async 'A learner sees the steps only, never words that are still being written'() {
    const { context, page } = await open({ speed: 1 }), live = page.locator('.ai-live');
    await page.goto(`${base}/test/speech/fixture.html?as=Mia&mode=learner&focus=choice&fakeRtc`);
    await page.getByRole('radio', { name: 'Giving reasons', exact: true }).check();
    await page.getByRole('button', { name: 'Start speaking', exact: true }).click();
    await live.waitFor();
    await inside(page, 'A learner’s feedback');
    assert.ok(await live.evaluate(el => el.offsetWidth) > 280, 'the steps are wide enough to read');
    assert.equal(await live.locator('.ai-live-sheet').count(), 0, 'no page');
    assert.doesNotMatch(await live.innerText(), /first draft|You gave a reason|next step/i, 'no feedback before it is finished');
    await shot(page, 'learner');
    // The teacher checks it first: the learner hears that it is on its way, and reads none of it yet.
    await page.locator('.speak-held').getByText('Your teacher will check your feedback first').waitFor();
    assert.equal(await page.locator('.speak-feedback').count(), 0, 'no feedback before the teacher has checked it');
    assert.doesNotMatch(await page.locator('body').innerText(), /You gave a reason for your choice/, 'and none of its words');
    await context.close();
  },
  async 'Every other AI feature shows its work in the same card'() {
    const { context, page } = await open({ speed: 4 });
    const live = page.locator('.ai-live'), go = async job => { await page.goto(`${base}/test/live-ai.html?job=${job}`); }, click = name => page.getByRole('button', { name }).first().click();
    const jobs = [
      ['cards', 'pack a suitcase', async () => { await page.getByLabel('What should the cards teach?').fill('Travel'); await click('Make the cards'); }],
      ['game', 'She ___ noodles', async () => { await click('Write questions with AI'); await page.getByRole('textbox').first().fill('Past simple'); await click('Write questions'); }],
      ['definition', 'We sat on the river bank.', async () => { await click('Suggest with AI'); }],
      ['song', 'Every morning, here we go!', async () => { await page.getByText('Teenagers', { exact: true }).click(); await click(/^Next/); await page.getByText('Folk', { exact: true }).click(); await click(/^Next/); await page.getByText('Help me write the lyrics').click(); await page.getByLabel('Lyric ideas').fill('School mornings'); await click('Draft lyrics'); }],
      ['dialogue', 'Of course. I meant this Friday', async () => { await click('Draft with AI'); await page.getByLabel('Situation').fill('Two friends meet'); await click('Write dialogue'); }],
      ['import', 'Read the invitation', async () => { await page.getByLabel(/Or paste text/).fill('Would you like to come on Saturday? Which day?'); await click(/^Next/); await page.getByRole('checkbox').first().check(); await click('Make the task'); }],
      ['analysis', 'Alternative interpretations', async () => { await click('Select evidence for AI'); await page.getByRole('checkbox').first().check(); await click(/^Confirm evidence/); }],
      ['video', 'Meet the shopkeeper', async () => { await page.getByLabel('Video brief').fill('A fox buys fruit'); await click('Suggest scenes and script'); }],
      ['lesson', 'What happened, what was happening', async () => { const box = page.locator('.ai-assistant form textarea:visible'); await box.first().waitFor(); for (let i = 0; i < await box.count(); i++) await box.nth(i).fill('Tell a story'); await page.locator('form .ai-button:visible').last().click(); }],
      ['picture', '', async () => { await page.getByRole('textbox').first().fill('A red boat on a calm river'); await page.locator('.ai-button').last().click(); }],
    ];
    for (const [job, text, start] of jobs) {
      if (process.env.JOB && process.env.JOB !== job) continue;
      await go(job); await start();
      await live.waitFor().catch(() => { throw Error(`${job}: no live card`); });
      if (text) await live.locator('.ai-live-sheet').getByText(text, { exact: false }).first().waitFor().catch(() => { throw Error(`${job}: “${text}” was not written on the page`); });
      else assert.equal(await live.locator('.ai-live-sheet').count(), 0, `${job}: no page where there is nothing to read`);
      assert.doesNotMatch(await live.innerText(), /TEACHER ONLY|SECRET|undefined|null|gemini|gpt|deepseek/i, `${job}: only what a teacher should see`);
      await inside(page, job);
      await shot(page, 'job-' + job);
      await live.waitFor({ state: 'detached' }).catch(() => { throw Error(`${job}: the card stayed up`); });
    }
    await context.close();
  },
};
try {
  if (server) { let ready = false; for (let i = 0; i < 160 && !ready; i++) { ready = await fetch(base).then(r => r.ok, () => false); if (!ready) await new Promise(done => setTimeout(done, 250)); } assert(ready, 'The mock app must start'); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  let failed = 0;
  for (const [name, run] of Object.entries(journeys)) {
    if (only && !name.includes(only)) continue;
    const from = Date.now();
    try { await run(); console.log(`PASS ${name} (${((Date.now() - from) / 1000).toFixed(0)} s)`); }
    catch (error) { failed++; console.log(`FAIL ${name}\n     ${String(error.stack ?? error).split('\n').slice(0, 12).join('\n     ')}`); for (const c of browser.contexts()) { if (shots) for (const p of c.pages()) await shot(p, 'fail-' + name.slice(0, 20).replace(/\W+/g, '-')).catch(() => {}); await c.close(); } }
  }
  assert.deepEqual([...new Set(errors)], [], 'no errors on any page');
  assert.equal(failed, 0, `${failed} failed`);
} finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* it has gone */ } }
