// Things teachers got stuck on when they tried ELT Suite by themselves: three underscores, a pasted line of
// words, a learner just added, a lesson from the Hub with a date.   node test/teacher-ease.mjs [port]
import { demoReady } from './demo-ready.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const PORT = process.argv[2] ?? '6170', B = `http://127.0.0.1:${PORT}`, SHOTS = process.env.SHOT_DIR;
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', PORT, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
const browser = await chromium.launch();
let failed = 0;
const only = process.env.ONLY;
const step = async (name, run) => { if (only && !name.includes(only)) return; try { await run(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n  ', String(e.message).slice(0, 700)); } };
try {
  for (let i = 0; i < 120; i++) { if (await fetch(B + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  await demoReady(p, `${B}/dev.html?seed&as=teacher`);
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
  await step('An information gap in one go: two different cards, A and B, from the slash menu', async () => {
    await p.goto(`${B}/class/${classId}/lesson/${itemId}`);
    await p.locator('.lesson-task-surface').first().waitFor();
    if (await p.locator('.lesson-task-surface:not(.is-editing)').count()) await p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await p.locator('.lesson-task-surface.is-editing .ProseMirror').first().waitFor();
    await p.evaluate(() => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); });
    await p.waitForFunction(() => !!document.activeElement?.closest('.frame-body .ProseMirror'));
    await p.keyboard.type('/information gap', { delay: 20 });
    await p.waitForTimeout(900); await shot('gap-search'); await p.locator('.slash').getByText(/Information gap/i).first().waitFor({ timeout: 5000 }).catch(async (e) => {
      // What was there instead, to tell a slow computer from a lost cursor.
      throw Error(`${e.message}\n   ${await p.evaluate(() => { const x = document.activeElement, d = document.querySelector('.frame-body .ProseMirror'); return `cursor in ${x?.tagName}.${x?.className}; the task ends “${d?.innerText.slice(-80)}”`; })}`);
    });
    await p.keyboard.press('Enter');
    const text = () => p.locator('.frame-body .ProseMirror').first().innerText();
    const card = p.locator('.frame-body .ProseMirror').getByText('The film', { exact: true }).first(); await card.waitFor();
    assert.equal((await text()).split('The film\n').length, 2, 'a card says its title once');
    await p.waitForFunction(() => { const f = document.querySelector('.frame-body'); const t = [...f.querySelectorAll('*')].find((x) => !x.children.length && x.textContent === 'The film'); const r = t?.getBoundingClientRect(); return !!r && r.top > 0 && document.elementFromPoint(r.left + 4, r.top + 4)?.closest('.frame-body'); }, null, { timeout: 5000 });
    await shot('gap-cards');
    const cards = await p.evaluate(() => { const out = []; document.querySelector('.frame-body .ProseMirror').editor.state.doc.descendants((n) => { if (n.type.name === 'pickCard') out.push([n.attrs.title, n.attrs.cardType]); }); return out; });
    assert.deepEqual(cards.filter(([, t]) => t === 'information').map(([t]) => t), ['The film', 'The cinema'], 'two cards, each with its own facts');
    await p.evaluate(() => document.querySelector('.frame-body .ProseMirror').editor.commands.undo());
    await p.waitForFunction(() => !/The film/.test(document.querySelector('.frame-body .ProseMirror')?.innerText ?? ''));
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
    // The offer to make Version B is gone. With B open, the same place offers to make it easier.
    await p.locator('.tp-another').getByRole('button', { name: 'Make Version B' }).waitFor({ state: 'detached' });
    await p.locator('.tp-another').getByRole('button', { name: 'Fewer questions' }).waitFor();
    await p.waitForTimeout(600); await shot('version-b');
  });
  await step('A learner just added: how they sign in is there to copy', async () => {
    await p.goto(`${B}/class/${classId}?tab=learners&add=1`);
    await p.locator('#lr-add textarea').first().fill('Paula Reyes');
    await p.getByRole('button', { name: 'Add 1 learner' }).click();
    const box = p.locator('.lr-added'); await box.waitFor();
    assert.match(await box.innerText(), /Paula Reyes is in the class/); assert.match(await box.locator('.lr-pins').innerText(), /Paula Reyes\s+\d{4}/);
    assert.ok(await box.getByRole('button', { name: /^Copy/ }).count(), 'how they sign in can’t be copied');
    await shot('learner');
    await p.keyboard.press('Escape'); await box.waitFor({ state: 'detached' });
  });
  await step('A lesson from the Hub: the day it will be taught is set as it is copied', async () => {
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    await p.goto(`${B}/resource-hub`);
    await p.getByText('When can we meet?', { exact: false }).first().click();
    await p.getByRole('button', { name: /^(Copy|Add) to (a )?class/ }).first().click();
    const w = p.locator('.rh-copy'); await w.waitFor();
    if (await w.locator('.cls-row').count()) await w.locator('.cls-row').first().click();
    await w.getByLabel(/^Teaching date and time.*: day$/).fill('2099-05-04'); // the day is enough
    await shot('hub');
    await w.locator('.btn.primary').click();
    const done = p.locator('.fj li[data-state="done"]'); await done.getByText('The activity is in ').waitFor();
    assert.match(await done.innerText(), /for Mon,? 4 May/);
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
  await step('Give a colleague a copy: they make their own from the message, and mine stays the same', async () => {
    await p.goto(`${B}/dev.html?colleagues&as=teacher`); await p.waitForFunction(() => window.__mockDone && localStorage.mockcolleagues === '1', null, { timeout: 120000 });
    const mate = await p.evaluate(async () => {
      const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'sharedDocs/easelesson'), { kind: 'lesson', standaloneLesson: true, owner: 'teacher1', ownerName: 'Arda', title: 'Ordering food', path: '', docKey: 'keaselesson', members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await setDoc(doc({}, 'sharedDocs/easelesson/tasks/t1'), { title: 'Order', instructions: 'Read it.', order: 1, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Can I have a coffee?' }] }] } });
      const [k, u] = Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'teacher' && k !== 'users/teacher1');
      return { uid: k.split('/')[1], name: u.displayName };
    });
    await p.goto(`${B}/doc/easelesson`);
    await p.locator('.dp-share').click();
    const w = p.locator('.s2'); await w.waitFor();
    await w.getByPlaceholder(/Add colleagues/).fill(mate.name.split(' ')[0]);
    await p.getByRole('option', { name: new RegExp(mate.name) }).first().click();
    await w.getByText(/They work in the same file as you/).waitFor();
    await w.getByRole('button', { name: 'What they can do' }).click();
    await p.getByRole('option', { name: 'Get a copy' }).click();
    await w.getByText('They each get their own copy to change. Yours stays the same.').waitFor();
    await shot('send-copy');
    await w.getByRole('button', { name: 'Send a copy' }).click();
    await w.getByText(/Sent to .* Yours stays the same/).waitFor();
    const sent = await p.evaluate(() => { const all = JSON.parse(localStorage.mockfs); return { role: Object.values(all['sharedDocs/easelesson'].members)[0], card: Object.values(all).find((d) => d?.file?.id === 'easelesson')?.file }; });
    assert.equal(sent.role.role, 'view'); assert.equal(sent.card?.copy, true, 'the message carries the lesson, to take a copy of');
    await p.evaluate((m) => { const a = JSON.parse(localStorage.mockauth); a[m.uid] ??= { uid: m.uid, email: `${m.uid}@example.com`, displayName: m.name, password: 'x' }; localStorage.mockauth = JSON.stringify(a); sessionStorage.setItem('mockuid', m.uid); }, mate);
    await p.goto(`${B}/doc/easelesson?copy`);
    const ask = p.getByRole('dialog', { name: 'Make a copy' }); await ask.waitFor();
    await shot('take-copy');
    await ask.getByRole('button', { name: 'Make my copy' }).click();
    await p.waitForFunction(() => /\/doc\/(?!easelesson)/.test(location.pathname));
    await p.locator('.dp-share').waitFor();
    const mine = await p.evaluate((uid) => { const all = JSON.parse(localStorage.mockfs), id = location.pathname.split('/').pop(); return { owner: all['sharedDocs/' + id].owner === uid, title: all['sharedDocs/' + id].title, tasks: Object.keys(all).filter((k) => k.startsWith(`sharedDocs/${id}/tasks/`)).length, original: all['sharedDocs/easelesson'].owner }; }, mate.uid);
    assert.deepEqual(mine, { owner: true, title: 'Ordering food', tasks: 1, original: 'teacher1' });
    await p.evaluate(() => sessionStorage.setItem('mockuid', 'teacher1'));
  });
} finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
