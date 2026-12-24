// Things teachers got stuck on when they tried ELT Suite by themselves: three underscores, a pasted line of
// words, a learner just added, a lesson from the Hub with a date.   node test/teacher-ease.mjs [port]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const PORT = process.argv[2] ?? '6170', B = `http://127.0.0.1:${PORT}`, SHOTS = process.env.SHOT_DIR;
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', PORT, '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch();
let failed = 0;
const step = async (name, run) => { try { await run(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n  ', String(e.message).slice(0, 700)); } };
try {
  for (let i = 0; i < 120; i++) { if (await fetch(B + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  await p.goto(`${B}/dev.html?seed&as=teacher`); await p.waitForFunction(() => window.__mockDone && localStorage.mockdemo, null, { timeout: 120000 });
  const { classId, itemId } = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
  p.on('pageerror', (e) => console.log('  page:', String(e).slice(0, 300)));
  const shot = (n) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png` }) : null);

  await step('Three underscores make a gap, more of them join it, and Undo brings them back', async () => {
    await p.goto(`${B}/class/${classId}/lesson/${itemId}`);
    await p.locator('.lesson-task-surface').first().waitFor();
    if (await p.locator('.lesson-task-surface:not(.is-editing)').count()) await p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await p.locator('.lesson-task-surface.is-editing .ProseMirror').first().waitFor();
    const ed = (f, a) => p.evaluate(([f, a]) => new Function('e', 'a', f)(document.querySelector('.frame-body .ProseMirror').editor, a), [f, a]);
    await ed("e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run()");
    await p.waitForFunction(() => !!document.activeElement?.closest('.frame-body .ProseMirror'));
    const last = () => ed("const n = e.state.selection.$from.parent; return n.content.content.map((x) => x.isText ? x.text : '[' + x.type.name + ']').join('')");
    await p.keyboard.type('She __', { delay: 20 }); assert.equal(await last(), 'She __');
    await p.keyboard.type('_', { delay: 20 }); assert.equal(await last(), 'She [gap]');
    await p.keyboard.type('___ to work', { delay: 20 }); assert.equal(await last(), 'She [gap] to work');
    await shot('gap');
    await p.keyboard.press('Enter'); await p.keyboard.type('They ___', { delay: 20 }); assert.equal(await last(), 'They [gap]');
    await p.keyboard.press('Control+z'); assert.match(await last(), /^They __?_?$/);
    await p.keyboard.press('Enter'); await p.keyboard.type('snake_case and a_b', { delay: 20 }); assert.equal(await last(), 'snake_case and a_b');
  });
  await step('The pronunciation panel stays while the next word is chosen, and goes when the teacher writes', async () => {
    const words = p.locator('.frame-body .ProseMirror p', { hasText: 'snake_case and a_b' });
    await words.click();
    await p.locator('.pro-tool .tool').first().click();
    await p.locator('.pro-pop').waitFor();
    await shot('pronunciation');
    // A word the panel does not cover, chosen in the text as a teacher would.
    const at = await p.evaluate(() => {
      const root = document.querySelector('.frame-body .ProseMirror'), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/[A-Za-z]{4,}/g)) {
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const b = r.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        if (n.parentElement.isContentEditable && document.elementFromPoint(x, y) === n.parentElement) return { x, y, word: m[0] };
      }
      return null;
    });
    assert.ok(at, 'the panel leaves some of the text in sight');
    await p.mouse.dblclick(at.x, at.y);
    assert.equal(await p.locator('.pro-pop').count(), 1);
    assert.equal((await p.evaluate(() => String(getSelection()))).trim(), at.word);
    await p.keyboard.type('x');
    await p.waitForFunction(() => !document.querySelector('.pro-pop'));
  });
  await step('A task only for some learners: from the panel at the right, and from a right-click on the task', async () => {
    const row = p.locator('.task-row', { hasText: 'Practice' }).first();
    await row.click({ button: 'right' });
    const menu = p.locator('.ctx-menu'); await menu.waitFor();
    for (const name of ['Make Version B', 'Who sees this…', 'Hide from learners', 'Lock', 'Delete']) assert.equal(await menu.getByRole('menuitem', { name, exact: true }).count(), 1, name);
    await shot('row-menu');
    await menu.getByRole('menuitem', { name: 'Who sees this…' }).click();
    await p.locator('.task-dialog').getByText('Practice').first().waitFor();
    await p.locator('.task-dialog').getByRole('button', { name: 'Done' }).click();
    await shot('some-learners');
    await p.locator('.tp-another').getByRole('button', { name: 'Make Version B' }).click();
    await p.locator('.variant-row').first().waitFor();
    assert.equal(await p.locator('.tp-another').count(), 0);
    await p.waitForTimeout(600); await shot('version-b');
  });
  await step('A learner just added: how they sign in is there to copy', async () => {
    await p.goto(`${B}/class/${classId}?tab=learners&add=1`);
    await p.locator('.side-form textarea').fill('Paula Reyes');
    await p.getByRole('button', { name: 'Add 1 learner' }).click();
    const box = p.locator('.lt-joined'); await box.waitFor();
    assert.match(await box.innerText(), /Paula Reyes is in the class\./); assert.match(await box.innerText(), /PIN \d{4}/);
    await shot('learner');
    await box.getByRole('button', { name: 'Close' }).click(); assert.equal(await box.count(), 0);
  });
  await step('A lesson from the Hub: the day it will be taught is set as it is copied', async () => {
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    await p.goto(`${B}/resource-hub`);
    await p.getByText('When can we meet?', { exact: false }).first().click();
    await p.getByRole('button', { name: /^(Copy|Add) to (a )?class/ }).first().click();
    const w = p.locator('.rh-copy'); await w.waitFor();
    if (await w.locator('.rh-class-card').count()) await w.locator('.rh-class-card').first().click();
    await w.getByLabel(/teach it.*: day$/).fill('2099-05-04'); // the day is enough
    await shot('hub');
    await w.locator('.btn.primary').click();
    await w.getByText('Ready to edit in').waitFor();
    assert.match(await w.innerText(), /for Mon,? 4 May/);
    const at = await p.evaluate(() => Object.values(JSON.parse(localStorage.mockfs)).filter((d) => d?.schedule?.at).map((d) => new Date(d.schedule.at).getFullYear()));
    assert.ok(at.includes(2099), `no lesson is set for that day: ${at}`);
    await shot('hub-done');
  });
  await step('Self-practice due on a day, with no time chosen: the day is kept', async () => {
    await p.goto(`${B}/class/${classId}`);
    await p.getByRole('button', { name: /^(\+ )?(Add|New)\b/ }).first().click();
    await p.getByRole('menuitem', { name: /Self-practice/ }).first().click();
    const w = p.locator('.add-to-class'); await w.waitFor();
    await w.getByLabel('Name', { exact: true }).fill('Friday homework');
    await w.getByLabel(/^Due.*: day$/).fill('2098-12-26');
    await shot('due');
    await w.getByRole('button', { name: 'Add self-practice' }).click();
    await p.waitForFunction(() => Object.values(JSON.parse(localStorage.mockfs)).some((d) => d?.title === 'Friday homework'));
    const due = await p.evaluate(() => { const d = new Date(Object.values(JSON.parse(localStorage.mockfs)).find((x) => x?.title === 'Friday homework').due); return [d.getFullYear(), d.getDate(), d.getHours()]; });
    assert.deepEqual(due, [2098, 26, 23]);
  });
  await step('One line of words with commas: each word is a card, and each card shows where the meaning goes', async () => {
    await p.evaluate(async () => {
      const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'sharedDocs/easeset'), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title: 'Hotels', path: '', docKey: 'keaseset', members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });
    await p.goto(`${B}/doc/easeset`);
    await p.locator('.fl-start-g button', { hasText: 'Paste a list' }).click();
    await p.locator('.fi-text').fill('lobby, key card, check-out, luggage');
    await shot('list');
    await p.getByRole('button', { name: 'Add 4 cards' }).click();
    await p.getByText('key card', { exact: true }).first().waitFor();
    await p.getByText('Add a meaning', { exact: true }).first().waitFor();
    await shot('cards');
  });
} finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
