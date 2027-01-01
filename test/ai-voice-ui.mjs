// The AI voice in a lesson, in a real browser with the server's answer stood in for: a dictation and minimal pairs that
// are ready, on their way, and can't be had (never marked, no play used up), IPA, a definition, and what the teacher sees.
//   node test/ai-voice-ui.mjs [port] (SHOTS=<folder>)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { HEARD } from './heard.mjs';
const port = Number(process.argv[2]) || 5955, base = `http://localhost:${port}`, SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const server = await createServer({ configFile: 'test/vite.config.ts', logLevel: 'error', server: { port, strictPort: true } }); await server.listen();
const browser = await chromium.launch(), errors = [];
const until = async (f, what, ms = 30000) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw Error('Waited for: ' + what); await new Promise((r) => setTimeout(r, 80)); } };
let failed = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(HEARD);
  const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const page = async (at) => { const p = await ctx.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + at); return p; };
  const t = await page('/dev.html?seed&as=teacher');
  await t.waitForFunction(() => window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 }); await t.waitForLoadState('networkidle');
  const text = (x, marks) => ({ type: 'text', text: x, ...(marks ? { marks } : {}) }), para = (...content) => ({ type: 'paragraph', content });
  const content = { type: 'doc', content: [
    para(text('We '), { type: 'ipa', attrs: { text: 'red', accent: 'RP', listen: 'voice', say: 'read' } }, text(' it yesterday. It was a '), text('minute', [{ type: 'definition', attrs: { data: { pos: 'adj', ipa: 'maɪˈnjuːt', meaning: 'very small' } } }]), text(' mistake.')),
    { type: 'pq', attrs: { id: 'dict', kind: 'dictation', data: { sentence: 'The river had already flooded twice.', replays: 2, accent: 'RP' } } },
    { type: 'pq', attrs: { id: 'pairs', kind: 'pairs', data: { items: [{ say: 'ship', options: ['ship', 'sheep'] }, { say: 'bed', options: ['bad', 'bed'] }], accent: 'GA' } } },
    { type: 'paragraph' }] };
  const make = (title) => t.evaluate(async ({ title, content }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(JSON.parse(localStorage.getItem('mockfs')))) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    await fs.updateDoc(fs.doc({}, `classes/${d.classId}/items/${d.itemId}`), { type: 'practice' });
    const taskId = await addTask(d.classId, d.itemId, 0, 'task', { title, instructions: 'Listen and write.', content });
    return { ...d, taskId };
  }, { title, content });
  const d = await make('Listen closely');
  const said = (p) => p.evaluate(() => window.__spoken), asked = (p) => p.evaluate(() => window.__spokenWords ?? []);

  // A learner: everything is asked for as the task opens, each told which way it is said.
  const a = await page(`/learn/${d.itemId}?as=Mia`), dict = a.locator('[data-qid="dict"]'), pairs = a.locator('[data-qid="pairs"]');
  await dict.waitFor();
  await until(async () => (await asked(a)).some((x) => x.text === 'ship') && (await asked(a)).some((x) => /flooded/.test(x.text)), 'the sounds to be fetched as the task opens');
  const list = await asked(a);
  assert.deepEqual(list.find((x) => x.text === 'ship').against, ['sheep']); assert.equal(list.find((x) => x.text === 'ship').accent, 'en-US');
  assert.ok(Number.isInteger(list.find((x) => x.text === 'read').way), '/red/, not /riːd/');
  await shot(a, 'dictation-ready');
  await a.locator('.ipa-play').first().click(); await until(async () => (await said(a)).at(-1)?.[0] === 'read', 'the IPA to be heard');
  await a.locator('.def-word').first().click(); await a.getByRole('button', { name: 'Hear “minute”' }).click(); await until(async () => (await said(a)).at(-1)?.[0] === 'minute', 'the definition to be heard'); await shot(a, 'definition'); await a.keyboard.press('Escape');
  assert.ok(Number.isInteger((await asked(a)).find((x) => x.text === 'minute').way));
  await dict.getByText('2 plays left', { exact: false }).waitFor();
  await dict.getByRole('button', { name: 'Listen', exact: true }).click(); await until(async () => /flooded/.test((await said(a)).at(-1)?.[0]), 'the sentence to be heard'); await dict.getByText('1 play left', { exact: false }).waitFor();
  await pairs.getByRole('button', { name: 'Listen' }).first().click(); await until(async () => (await said(a)).at(-1)?.[0] === 'ship', 'the pair to be heard');
  await a.close();

  // Slow to come: the button says so and no play is used until it is heard. Then it can't be had at all.
  await t.evaluate(() => localStorage.setItem('mockSpoken', '3500'));
  const b = await page(`/learn/${d.itemId}?as=Mia`), slow = b.locator('[data-qid="dict"]'), two = b.locator('[data-qid="pairs"]');
  await b.evaluate(() => { sessionStorage.clear(); }); await b.reload(); await slow.waitFor();
  await slow.getByRole('button', { name: 'Listen', exact: true }).click(); await slow.getByRole('button', { name: 'One moment…' }).waitFor(); await slow.getByText('2 plays left', { exact: false }).waitFor(); await shot(b, 'dictation-loading');
  await slow.getByText('1 play left', { exact: false }).waitFor();
  await t.evaluate(() => localStorage.setItem('mockSpoken', 'down')); await b.evaluate(() => { sessionStorage.clear(); }); await b.reload(); await slow.waitFor();
  await slow.getByRole('button', { name: 'Listen', exact: true }).click(); await slow.getByText('We couldn’t get the sound. Try again.').waitFor(); await slow.getByText('2 plays left', { exact: false }).waitFor();
  await two.getByRole('button', { name: 'Listen' }).first().click(); await two.getByText('We couldn’t get the sound. Try again.').waitFor(); await shot(b, 'dictation-no-sound');
  await slow.getByRole('button', { name: 'Skip the sentence' }).click(); await slow.getByText('You skipped the sentence.', { exact: false }).waitFor();
  await two.getByRole('button', { name: 'Skip the word' }).click(); await two.getByRole('button', { name: 'bed', exact: true }).click();
  const kept = async () => t.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('mockfs')))); await until(async () => /"noSound":true/.test(await kept()), 'the skip to be kept');
  await b.getByRole('button', { name: 'Check answers', exact: true }).click();
  await slow.getByText('There was no sound, so the sentence isn’t marked.').waitFor(); await two.getByText('There was no sound, so the word isn’t marked.').waitFor(); await shot(b, 'dictation-skipped-checked');
  assert.equal(await b.getByText('will check', { exact: false }).count(), 0, 'nobody is asked to mark it either');
  assert.equal(await b.locator('[data-qid="dict"] .wrong, [data-qid="pairs"] .wrong').count(), 0, 'nothing is wrong for want of a sound');
  await b.close();

  // The teacher: the same words, called what they are.
  await t.evaluate(() => localStorage.removeItem('mockSpoken')); await t.close();
  const w = await page(`/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await w.getByRole('button', { name: /Listen closely/ }).first().click(); await w.getByRole('button', { name: 'Edit task', exact: true }).click();
  await w.locator('.ProseMirror .ipa').first().click({ position: { x: 18, y: 10 } }); /* the middle of the word: its handle stands at the start */ const ai = w.getByText('AI voice', { exact: true }).first(); await ai.waitFor(); await shot(w, 'ipa-setting');
  assert.equal(await w.getByText('Computer voice').count(), 0);
  await w.getByRole('button', { name: 'Try it' }).first().click(); await until(async () => (await said(w)).at(-1)?.[0] === 'read', 'the teacher to hear it');
  assert.deepEqual(errors, []);
  console.log('PASS the AI voice: fetched ahead, said the right way, on its way, missing and never marked, and named in the settings');
} catch (e) { failed = 1; console.log('FAIL', e.stack ?? e, errors.join('\n')); } finally { await browser.close(); await server.close(); }
process.exit(failed);
