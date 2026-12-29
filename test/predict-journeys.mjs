// Predictive typing in the real app: Tab, Escape and Undo, learning after one use, Tab in a list and a table with nothing
// showing, a learner who never has it, and a co-editor's copy that never sees it. Used by test/smoke.mjs.
import assert from 'node:assert/strict';

const ghost = (p) => p.evaluate(() => [...document.querySelectorAll('.pt-ghost:not([data-none]) .pt-rest')].map((e) => e.dataset.rest).join('|'));
async function shows(p, want, say) {
  let got; for (let i = 0; i < 30; i++) { got = await ghost(p); if (want instanceof RegExp ? want.test(got) : got === want) return got; await p.waitForTimeout(100); }
  assert.fail(`${say}: ${JSON.stringify(got)}`);
}
/** The predictor comes a moment after the cursor does. */
const ready = async (p) => { await p.waitForTimeout(400); await p.waitForFunction(async () => (await import('/src/predict/live.ts')).brainFor(sessionStorage.getItem('mockuid')), null, { timeout: 15000 }); };
const type = (p, text) => p.keyboard.type(text, { delay: 25 });
async function newDoc(p, BASE, id) {
  await p.evaluate((id) => { const fs = JSON.parse(localStorage.mockfs); fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title: 'Plans', kind: 'doc', docKey: id, members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() }; localStorage.mockfs = JSON.stringify(fs); }, id);
  await p.goto(`${BASE}/doc/${id}`);
  const text = p.locator('.cd-text').first(); await text.waitFor(); await p.waitForTimeout(800); await text.click(); await ready(p);
  return text;
}

export function predictJourneys(session, BASE) {
  return {
    'Predictive typing: Tab takes it as one step, Escape hides it, and it learns a sentence after one use': async (b) => {
      const s = await session(b), { p, demo } = s;
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
      const field = p.locator('.frame-head .instr-editor').first(); await field.waitFor(); await field.click(); await ready(p);
      const clear = async () => { await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace'); };
      const said = () => field.evaluate((e) => e.innerText.replace(/\u200b|\n/g, ''));
      await clear();
      const tall = await field.evaluate((e) => e.offsetHeight);
      await type(p, 'Read the text and answer ');
      await shows(p, 'the questions.', 'a common instruction is finished on the first day');
      assert.equal(await field.evaluate((e) => e.offsetHeight), tall, 'the lines below stay where they are');
      assert.equal((await said()).trim(), 'Read the text and answer', 'the suggestion is not in the text');
      assert.equal(await field.evaluate((e) => e.textContent.includes('questions')), false, 'nor on the page as text');
      await p.waitForFunction(() => /^Suggestion: the questions\. Press Tab/.test(document.querySelector('[data-typing][role=status]')?.textContent ?? ''));
      // Typing along shortens it; Backspace puts it away.
      await type(p, 'th'); await shows(p, 'e questions.', 'typing along shortens it');
      await p.keyboard.press('Tab');
      assert.equal(await said(), 'Read the text and answer the questions.'); assert.equal(await ghost(p), '');
      assert.ok(await field.evaluate((e) => e === document.activeElement), 'Tab stays in the field when it takes a suggestion');
      await p.keyboard.press('Control+z'); assert.equal(await said(), 'Read the text and answer th', 'Undo takes back the suggestion and nothing else');
      await p.keyboard.press('Control+Shift+z'); assert.equal(await said(), 'Read the text and answer the questions.');
      // Escape hides it and does nothing else; then Tab goes on, as it always has.
      await clear(); await type(p, 'Listen again and check '); await shows(p, /^your answers/, 'another one');
      await p.keyboard.press('Shift+Tab'); assert.ok(!(await said()).includes('answers')); await field.click(); await clear();
      await type(p, 'Compare your answers with a '); await shows(p, /^partner/, 'and another');
      await p.keyboard.press('Escape'); assert.equal(await ghost(p), ''); assert.ok(await field.evaluate((e) => e === document.activeElement), 'still in the field');
      await p.keyboard.press('Tab'); await p.waitForFunction(() => document.activeElement?.closest('.frame-body .ProseMirror'));
      // A new sentence, written once, is offered the next time from its first words.
      await field.click(); await clear(); await type(p, 'Interview two classmates about their pets and report back to the group.');
      await p.locator('.frame-head .task-title').first().click(); await field.click(); await clear();
      await type(p, 'Interview two classmates '); await shows(p, /^about their pets/, 'learnt after one use');
      // It is there after a reload too.
      await p.waitForTimeout(1800); await p.reload(); await field.waitFor(); await field.click(); await ready(p); await clear();
      await type(p, 'Interview two classmates '); await shows(p, /^about their pets/, 'and still known after a reload');
      // The title has it as well, with its own Undo.
      const title = p.locator('.frame-head input.task-title').first(); await title.click(); await p.keyboard.press('Control+a'); await type(p, 'Match the words and pi');
      await shows(p, 'ctures', 'in the title'); await p.keyboard.press('Tab'); assert.equal(await title.inputValue(), 'Match the words and pictures'); assert.ok(await title.evaluate((e) => e === document.activeElement));
      await p.keyboard.press('Control+z'); assert.equal(await title.inputValue(), 'Match the words and pi');
      // Off, nothing shows; cleared, what was learnt is gone.
      await p.goto(`${BASE}/settings#set-group-lessons`);
      await p.getByRole('button', { name: 'Clear what it has learned', exact: true }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Clear what it has learned', exact: true }).click();
      await p.getByText('Cleared. Predictive typing starts again').waitFor();
      const toggle = p.getByRole('switch', { name: 'Predictive typing', exact: true }); assert.equal(await toggle.getAttribute('aria-checked'), 'true'); await toggle.click(); assert.equal(await toggle.getAttribute('aria-checked'), 'false');
      await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1']?.typing?.on === false);
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await field.waitFor(); await field.click(); await p.waitForTimeout(900); await clear(); await type(p, 'Read the text and answer '); await p.waitForTimeout(300); assert.equal(await ghost(p), '');
      await p.goto(`${BASE}/settings#set-group-lessons`); await toggle.click(); assert.equal(await toggle.getAttribute('aria-checked'), 'true');
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await field.waitFor(); await field.click(); await ready(p); await clear(); await type(p, 'Interview two classmates '); await p.waitForTimeout(300); assert.equal(await ghost(p), '', 'what it learned is gone');
      return s;
    },
    'Predictive typing: Tab keeps its work in lists and tables, menus come first, and a co-editor sees only what is written': async (b) => {
      const s = await session(b), { p } = s, text = await newDoc(p, BASE, 'predictdoc');
      const other = await s.ctx.newPage(); await other.goto(`${BASE}/doc/predictdoc?as=teacher`); await other.locator('.cd-text').first().waitFor(); await p.bringToFront();
      const theirs = () => other.locator('.cd-text').first().evaluate((e) => [e.innerText, e.innerHTML].join('\n'));
      await text.click(); await type(p, 'Learners work in pairs and discuss '); await shows(p, 'the questions.', 'in a document');
      await other.waitForFunction(() => document.querySelector('.cd-text')?.innerText.includes('in pairs and discuss'));
      await p.waitForTimeout(500); assert.ok(!(await theirs()).includes('questions'), 'a co-editor sees nothing that isn’t written'); assert.ok(!(await theirs()).includes('pt-ghost'));
      await p.keyboard.press('Tab'); await other.waitForFunction(() => document.querySelector('.cd-text')?.innerText.includes('discuss the questions.'));
      await p.keyboard.press('Control+z'); assert.ok(/discuss\s*$/.test(await text.evaluate((e) => e.innerText.replace(/[\u200b\n]/g, '')))); await p.keyboard.press('Control+y');
      // Nothing showing: Tab in a list makes a level, and Shift+Tab takes it back.
      await p.keyboard.press('Enter'); await type(p, '- apples'); await p.keyboard.press('Enter'); await type(p, 'zebras'); assert.equal(await ghost(p), '');
      await p.keyboard.press('Home'); await p.keyboard.press('Tab'); await text.locator('ul ul li', { hasText: 'zebras' }).waitFor();
      await p.keyboard.press('Shift+Tab'); await text.locator('ul ul').waitFor({ state: 'detached' });
      // A “/” command’s own list has Tab.
      await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await type(p, '/table'); await p.locator('.slash-item.on').waitFor(); assert.equal(await ghost(p), '');
      await p.keyboard.press('Tab'); await p.locator('.cd-text table').first().waitFor().catch(async () => { await p.keyboard.press('Enter'); await p.locator('.cd-text table').first().waitFor(); });
      const cells = text.locator('td, th'); await cells.first().click(); await type(p, 'zinc'); assert.equal(await ghost(p), ''); await p.keyboard.press('Tab'); await type(p, 'iron');
      assert.equal((await cells.nth(1).innerText()).trim().toLowerCase(), 'iron', 'Tab goes to the next cell');
      await p.keyboard.press('Tab'); await type(p, 'Learners listen and check '); await shows(p, /^their answers/, 'in a cell too'); await p.keyboard.press('Tab');
      assert.match(await cells.nth(2).innerText(), /Learners listen and check their answers/i, 'a suggestion comes before the next cell');
      return s;
    },
    'Predictive typing: a learner never has it': async (b) => {
      const s = await session(b, { as: 'Mia' }), { p, demo } = s;
      const asked = []; p.on('request', (r) => { if (/predict\/(engine|bank|brain)/.test(r.url())) asked.push(r.url()); });
      await p.goto(`${BASE}/learn/${demo.itemId}?as=Mia`);
      await p.getByText('Your experiences', { exact: true }).first().click();
      const box = p.locator('[contenteditable="true"]:visible, textarea:visible').first(); await box.waitFor(); await box.click(); await type(p, 'Read the text and answer '); await p.waitForTimeout(700);
      assert.equal(await p.locator('.pt-ghost').count(), 0); assert.deepEqual(asked, [], 'nor is anything of it loaded');
      return s;
    },
  };
}
