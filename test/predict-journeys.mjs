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
  const text = p.locator('.cd-text').first(); await text.waitFor({ timeout: 90000 }); await p.waitForTimeout(800); await text.click(); await ready(p);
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
      await type(p, 'Read the text and answer the ');
      await shows(p, 'questions.', 'a common instruction is finished on the first day');
      assert.equal(await field.evaluate((e) => e.offsetHeight), tall, 'the lines below stay where they are');
      assert.equal((await said()).trim(), 'Read the text and answer the', 'the suggestion is not in the text');
      assert.equal(await field.evaluate((e) => e.textContent.includes('questions')), false, 'nor on the page as text');
      await p.waitForFunction(() => /^Suggestion: questions\. Press Tab/.test(document.querySelector('[data-typing][role=status]')?.textContent ?? ''));
      // Typing along shortens it; Backspace puts it away.
      await type(p, 'qu'); await shows(p, 'estions.', 'typing along shortens it');
      await p.keyboard.press('Tab');
      assert.equal(await said(), 'Read the text and answer the questions.'); assert.equal(await ghost(p), '');
      assert.ok(await field.evaluate((e) => e === document.activeElement), 'Tab stays in the field when it takes a suggestion');
      await p.keyboard.press('Control+z'); assert.equal(await said(), 'Read the text and answer the qu', 'Undo takes back the suggestion and nothing else');
      await p.keyboard.press('Control+Shift+z'); assert.equal(await said(), 'Read the text and answer the questions.');
      // Escape hides it and does nothing else; then Tab goes on, as it always has.
      await clear(); await type(p, 'Listen again and check your '); await shows(p, /^answers/, 'another one');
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
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await field.waitFor(); await field.click(); await p.waitForTimeout(900); await clear(); await type(p, 'Read the text and answer the '); await p.waitForTimeout(300); assert.equal(await ghost(p), '');
      await p.goto(`${BASE}/settings#set-group-lessons`); await toggle.click(); assert.equal(await toggle.getAttribute('aria-checked'), 'true');
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); await field.waitFor(); await field.click(); await ready(p); await clear(); await type(p, 'Interview two classmates '); await p.waitForTimeout(300); assert.equal(await ghost(p), '', 'what it learned is gone');
      return s;
    },
    'Predictive typing: Tab keeps its work in lists and tables, menus come first, and a co-editor sees only what is written': async (b) => {
      const s = await session(b), { p } = s, text = await newDoc(p, BASE, 'predictdoc');
      const other = await s.ctx.newPage(); await other.goto(`${BASE}/doc/predictdoc?as=teacher`); await other.locator('.cd-text').first().waitFor({ timeout: 90000 }); await p.bringToFront();
      const theirs = () => other.locator('.cd-text').first().evaluate((e) => [e.innerText, e.innerHTML].join('\n'));
      await text.click(); await type(p, 'Learners work in pairs and discuss the '); await shows(p, 'questions.', 'in a document');
      await other.waitForFunction(() => document.querySelector('.cd-text')?.innerText.includes('in pairs and discuss'));
      await p.waitForTimeout(500); assert.ok(!(await theirs()).includes('questions'), 'a co-editor sees nothing that isn’t written'); assert.ok(!(await theirs()).includes('pt-ghost'));
      await p.keyboard.press('Tab'); await other.waitForFunction(() => document.querySelector('.cd-text')?.innerText.includes('discuss the questions.'));
      await p.keyboard.press('Control+z'); assert.ok(/discuss the\s*$/.test(await text.evaluate((e) => e.innerText.replace(/[\u200b\n]/g, '')))); await p.keyboard.press('Control+y');
      // Nothing showing: Tab in a list makes a level, and Shift+Tab takes it back.
      await p.keyboard.press('Enter'); await type(p, '- apples'); await p.keyboard.press('Enter'); await type(p, 'zebras'); assert.equal(await ghost(p), '');
      await p.keyboard.press('Home'); await p.keyboard.press('Tab'); await text.locator('ul ul li', { hasText: 'zebras' }).waitFor();
      await p.keyboard.press('Shift+Tab'); await text.locator('ul ul').waitFor({ state: 'detached' });
      // A “/” command’s own list has Tab.
      await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await type(p, '/table'); await p.locator('.slash-item.on').waitFor(); assert.equal(await ghost(p), '');
      await p.keyboard.press('Tab'); await p.locator('.cd-text table').first().waitFor().catch(async () => { await p.keyboard.press('Enter'); await p.locator('.cd-text table').first().waitFor(); });
      const cells = text.locator('td, th'); await cells.first().click(); await type(p, 'zinc'); assert.equal(await ghost(p), ''); await p.keyboard.press('Tab'); await type(p, 'iron');
      assert.equal((await cells.nth(1).innerText()).trim().toLowerCase(), 'iron', 'Tab goes to the next cell');
      await p.keyboard.press('Tab'); await type(p, 'Learners listen and check their '); await shows(p, /^answers/, 'in a cell too'); await p.keyboard.press('Tab');
      assert.match(await cells.nth(2).innerText(), /Learners listen and check their answers/i, 'a suggestion comes before the next cell');
      return s;
    },
    'Predictive typing with AI: off it sends nothing, on it suggests where the browser can’t, and typing on cancels it': async (b) => {
      const s = await session(b), { p, demo } = s;
      const sent = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockTyping') ?? '[]')), set = (k, v) => p.evaluate(([k, v]) => localStorage.setItem(k, v), [k, v]);
      const lesson = async () => { await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`); const f = p.locator('.frame-head .instr-editor').first(); await f.waitFor(); await f.click(); await ready(p); return f; };
      let field = await lesson();
      const clear = async () => { await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace'); }, said = () => field.evaluate((e) => e.innerText.replace(/\u200b|\n/g, ''));
      await clear(); await type(p, 'Learners tell their neighbour '); await p.waitForTimeout(1500);
      assert.deepEqual(await sent(), [], 'off by default, nothing is sent'); assert.equal(await ghost(p), '');
      // Turned on in Settings, and saved with the account.
      await p.goto(`${BASE}/settings#set-group-lessons`); const ai = p.getByRole('switch', { name: 'AI suggestions', exact: true }); await ai.waitFor(); assert.equal(await ai.getAttribute('aria-checked'), 'false');
      await p.getByText(/The words just before the cursor go to our AI provider as you type.*A name we don’t recognise may be included.*less than 1% of your week’s AI/).waitFor();
      await ai.click(); const agree = p.getByRole('dialog').getByRole('button', { name: /^(Yes|I agree|Agree)/ }); if (await agree.count()) await agree.first().click();
      await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1']?.typing?.ai === true); assert.equal(await ai.getAttribute('aria-checked'), 'true');
      field = await lesson(); await clear();
      await type(p, 'Learners tell their neighbour '); await shows(p, 'where they would most like to live and why.', 'a new sentence is finished by AI');
      let all = await sent(); assert.equal(all.length, 1); assert.equal(all[0].text.endsWith('Learners tell their neighbour '), true); assert.deepEqual(Object.keys(all[0]).filter((k) => !['text', 'kind', 'level', 'topic'].includes(k)), []); assert.ok(all[0].text.length <= 600);
      // Typing along keeps it, without asking again; Tab takes it, as one step.
      await type(p, 'whe'); await shows(p, 're they would most like to live and why.', 'typed along with'); await p.keyboard.press('Tab');
      assert.equal(await said(), 'Learners tell their neighbour where they would most like to live and why.'); await p.keyboard.press('Control+z'); assert.equal(await said(), 'Learners tell their neighbour whe'); assert.equal((await sent()).length, 1);
      // The same place never asks twice.
      for (let i = 0; i < 3; i++) await p.keyboard.press('Backspace'); await type(p, 'x'); await p.keyboard.press('Backspace'); await p.waitForTimeout(900); await clear(); await type(p, 'Learners tell their neighbour '); await shows(p, /^where they/, 'from before'); assert.equal((await sent()).length, 1);
      // Typing on before the pause is over sends nothing; typing on while it is on its way drops an answer that no longer fits.
      await clear(); await type(p, 'Everybody writes one long letter about '); const now = (await sent()).length; await type(p, 'going to sea'); await p.waitForTimeout(800); assert.equal((await sent()).length, now);
      await set('mockTypingWait', '900'); await clear(); await type(p, 'Somebody draws the kitchen from '); await p.waitForFunction((n) => JSON.parse(localStorage.getItem('mockTyping')).length > n, now); await type(p, 'memory'); await p.waitForTimeout(1300); assert.equal(await ghost(p), '', 'a late answer that doesn’t fit is dropped'); await set('mockTypingWait', '60');
      // A learner's name is never sent, and what the browser knows comes first and asks nobody.
      const before = (await sent()).length; await clear(); await type(p, 'tell mia to sit '); await p.waitForTimeout(900); await clear(); await type(p, 'Read the text and answer the '); await shows(p, /^questions/, 'the browser’s own'); await p.waitForTimeout(900);
      all = await sent(); assert.equal(all.length, before); assert.ok(!JSON.stringify(all).toLowerCase().includes('mia'));
      // Used up: it goes quiet, and says nothing.
      await set('mockTypingOut', '1'); await clear(); await type(p, 'Partners sketch the old bridge '); await p.waitForTimeout(1200); const out = (await sent()).length; assert.ok(out <= before + 1); await clear(); await type(p, 'Partners sketch the tall tower '); await p.waitForTimeout(1200); assert.equal((await sent()).length, out, 'it isn’t asked again'); assert.equal(await ghost(p), '');
      // No AI in the organisation: Settings says so in place of the switch.
      await set('mockTypingCan', 'org'); await p.goto(`${BASE}/settings#set-group-lessons`); await p.getByText('Your organisation doesn’t include AI for its teachers', { exact: false }).waitFor(); assert.equal(await p.getByRole('switch', { name: 'AI suggestions', exact: true }).count(), 0);
      return s;
    },
    'Predictive typing: it reads a teacher’s own recent lessons and documents, and nobody else’s words': async (b) => {
      const s = await session(b), { p, demo } = s;
      await p.evaluate(() => {
        const fs = JSON.parse(localStorage.mockfs), now = Date.now(), mine = Object.values(fs).length;
        const klass = (id, more) => { fs['classes/' + id] = { teacherId: 'teacher1', name: id, level: 'B1', createdAt: now, ...more }; };
        const lesson = (c, id, instructions, more = {}) => { fs[`classes/${c}/items/${id}`] = { type: 'lesson', title: id, order: 0, hidden: true, locked: false, createdAt: now, topicId: null }; fs[`classes/${c}/items/${id}/tasks/t1`] = { kind: 'task', title: 'Before the trip', instructions, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The lighthouse keeper waited.' }] }] }, order: 0, hidden: false, locked: false, ...more }; };
        const file = (id, title, text, more = {}) => { fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title, kind: 'doc', docKey: id, members: {}, memberIds: [], createdAt: now, updatedAt: now, searchAt: now, ...more }; fs[`sharedDocs/${id}/index/text`] = { text, at: now }; };
        klass('own-class', {}); lesson('own-class', 'old', 'Interview two classmates about their pets and report back to the group.'); lesson('own-class', 'hub', 'Swap hats with somebody wearing blue socks today.', { fromHub: true });
        fs['classes/own-class/learners/l9'] = { displayName: 'Tamsin Vell' };
        klass('two-teachers', { teacherIds: ['t2'], coTeachers: { t2: { role: 'co', name: 'Orla Finch', email: 'o@example.com' } } }); lesson('two-teachers', 'both', 'Juggle three oranges while your partner counts aloud.');
        file('own-doc', 'Week 3', 'Ask your group to invent a festival for the town.\nTamsin was late.'); file('shared-doc', 'Week 4', 'Ask everyone to borrow a ladder from the school.', { members: { t2: { role: 'edit', name: 'Orla Finch', kind: 'teacher' } }, memberIds: ['t2'] }); file('people-doc', 'Notes about learners', 'Ask her parents to come to the office soon.');
        localStorage.mockfs = JSON.stringify(fs); return mine;
      });
      await p.goto(`${BASE}/settings`); await p.waitForTimeout(1500);
      const got = await p.evaluate(async () => {
        const [{ brainOf }, { readOwn, peopleOf, WRITING }] = await Promise.all([import('/src/predict/brain.ts'), import('/src/predict/own.ts')]), b = await brainOf('teacher1');
        const reads = await readOwn('teacher1', b, () => true), again = await readOwn('teacher1', b, () => true);
        return { reads, again, most: WRITING, kept: JSON.stringify(b.p.save()), next: b.p.offer('Interview two classmates ', { kind: 'instruction' })?.text, people: await peopleOf('teacher1', true) };
      });
      assert.ok(got.reads > 0 && got.reads <= got.most, `${got.reads} read`); assert.equal(got.again, 0, 'once a week');
      assert.match(got.next ?? '', /^about their pets/, 'offered on the first day, from an older lesson'); assert.match(got.kept, /invent a festival/, 'and a document of theirs');
      for (const no of ['Swap hats', 'Juggle', 'ladder', 'parents', 'Tamsin', 'lighthouse keeper']) assert.ok(!got.kept.includes(no), no);
      for (const name of ['Tamsin Vell', 'Orla Finch']) assert.ok(got.people.includes(name), name);
      console.log(`      ${got.reads} documents read from the server`);
      return s;
    },
    'Predictive typing: a learner never has it': async (b) => {
      const s = await session(b, { as: 'Mia' }), { p, demo } = s;
      const asked = []; p.on('request', (r) => { if (/predict\/(engine|bank|brain)/.test(r.url())) asked.push(r.url()); });
      await p.goto(`${BASE}/learn/${demo.itemId}?as=Mia`);
      await p.getByText('Your experiences', { exact: true }).first().click();
      const box = p.locator('[contenteditable="true"]:visible, textarea:visible').first(); await box.waitFor(); await box.click(); await type(p, 'Read the text and answer the '); await p.waitForTimeout(700);
      assert.equal(await p.locator('.pt-ghost').count(), 0); assert.deepEqual(asked, [], 'nor is anything of it loaded');
      return s;
    },
  };
}
