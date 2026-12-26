// Writing without surprises: letters typed in a lesson, a document or a small chat stay there, and what is added
// to a task is ready to write in.
export const writingJourneys = ({ session, see, slash, BASE }) => {
  const text = (t) => ({ type: 'paragraph', ...(t ? { content: [{ type: 'text', text: t }] } : {}) });
  const page = (...content) => ({ type: 'doc', content });
  // The demo lesson with these tasks only.
  const seed = (s, list) => s.p.evaluate(({ classId, itemId, list }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/${itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    list.forEach((t, i) => { fs[root + (t.id ?? 'w' + i)] = { kind: 'task', instructions: '', order: i, hidden: false, locked: false, ...t }; });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { ...s.demo, list });
  const open = async (s) => { await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await s.p.locator('.frame-body .ProseMirror').first().waitFor(); await s.p.waitForTimeout(500); };
  const body = '.frame-body .task-editor .ProseMirror';
  const json = (s) => s.p.evaluate((q) => document.querySelector(q).editor.getJSON(), body);
  const empty = async (s) => { await s.p.evaluate((q) => { const e = document.querySelector(q).editor; e.commands.clearContent(); e.commands.focus('start'); }, body); await s.p.waitForTimeout(250); };
  const path = (s) => new URL(s.p.url()).pathname;
  const files = (s) => s.p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => /^sharedDocs\/[^/]+$/.test(k)).length);
  const letters = async (s, a, z) => { await s.p.keyboard.press(a); await s.p.keyboard.press(z); await s.p.waitForTimeout(700); };
  const want = (ok, say) => { if (!ok) throw Error(say); };

  return {
    'Letters typed with the cursor nowhere never leave a lesson, a document or a small chat, and still work on lists': async (b) => {
      const s = await session(b), p = s.p;
      await open(s);
      const lesson = path(s), had = await files(s), pages = p.context().pages().length;
      await p.evaluate(() => document.activeElement?.blur());
      await letters(s, 'n', 'd'); await letters(s, 'g', 'c');
      want(path(s) === lesson && await files(s) === had && p.context().pages().length === pages, 'Letters typed in a lesson opened ' + path(s));
      const doc = await p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc'));
      await p.goto(`${BASE}/doc/${doc}`); await p.locator('.ProseMirror').first().waitFor(); await p.waitForTimeout(500);
      // Enter in the document’s name goes on to its page.
      const name = p.getByRole('textbox', { name: 'Title', exact: true }); await name.click(); await name.fill('Exam tips for Friday'); await p.keyboard.press('Enter');
      await p.waitForTimeout(100); await p.keyboard.type('Writing to a friend and more'); await p.waitForTimeout(300);
      want((await p.locator('.editor-host .ProseMirror').first().innerText()).includes('Writing to a friend and more') && path(s) === '/doc/' + doc, 'What was typed after naming the document is not in it.');
      await p.evaluate(() => document.activeElement?.blur());
      await letters(s, 'g', 'c'); want(path(s) === '/doc/' + doc, 'Letters typed in a document opened ' + path(s));
      // On a list, a small chat just opened has the cursor, and what is typed goes in it.
      await p.goto(`${BASE}/classes`); await p.locator('.suite-topbar').waitFor(); await p.waitForTimeout(500);
      await p.locator('.suite-topbar').getByRole('button', { name: /^Messages/ }).click();
      await p.locator('.dock-pop').getByRole('searchbox', { name: 'Find a person or a group' }).fill('Mia');
      await p.locator('.dock-pop').getByRole('option', { name: /Mia Chan/ }).click();
      const box = p.locator('.dock-win .chat-editor .ProseMirror');
      await box.waitFor(); await p.waitForTimeout(900);
      want(await box.evaluate((el) => document.activeElement === el), 'A chat just opened does not have the cursor in its message box.');
      await p.keyboard.type('go class');
      await p.evaluate(() => document.activeElement?.blur());
      await letters(s, 'g', 'h');
      want(path(s) === '/classes', 'Typing with a chat open went to ' + path(s));
      want((await box.innerText()).trim() === 'go classgh', 'The message box has: ' + await box.innerText());
      // Sent, the cursor is still in the message box.
      await box.click(); await p.keyboard.press('Enter'); await p.waitForTimeout(700); await p.keyboard.type('next');
      want((await box.innerText()).trim() === 'next', 'After sending, the message box has: ' + await box.innerText());
      // The page is in use again: its shortcuts work.
      await p.locator('.dock-win').getByRole('button', { name: 'Close', exact: true }).click(); await p.waitForTimeout(400);
      await p.evaluate(() => document.activeElement?.blur());
      await p.keyboard.press('g'); await p.keyboard.press('h'); await p.waitForURL((u) => new URL(u).pathname === '/');
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'What is typed after adding a box goes in it, a word box starts empty, and # and ## make a heading': async (b) => {
      const s = await session(b), p = s.p;
      await seed(s, [{ title: 'Boxes', content: page(text()) }]); await open(s);
      const typed = (n, inside = false) => n.text?.includes('zebra') ? inside : (n.content ?? []).some((c) => typed(c, inside || ['textBox', 'picturePanel', 'reveal'].includes(n.type)));
      for (const name of ['information', 'speech bubbles', 'reveal', 'word box']) {
        await empty(s); await slash(p, name);
        if (name === 'word box') {
          want(!/journey|luggage/.test(JSON.stringify(await json(s))), 'A new word box has sample words in it.');
          const grey = await p.locator('.tbox-node .tbox-content p').first().evaluate((el) => getComputedStyle(el, '::before').content);
          want(/for example/.test(grey), 'An empty word box has no grey example: ' + grey);
          await p.waitForTimeout(1200); await p.keyboard.press('Control+Shift+P'); await p.locator('.task-view, .frame-body:not(:has(.task-editor))').first().waitFor(); await p.waitForTimeout(500);
          want(!await p.locator('.tbox').filter({ visible: true }).count(), 'Learners see an empty word box.');
          await p.keyboard.press('Control+Shift+P'); await p.locator(body).waitFor(); await p.waitForTimeout(500);
          await empty(s); await slash(p, name);
        }
        await p.keyboard.type('zebra'); await p.waitForTimeout(150);
        want(typed(await json(s)), `Typing after adding ${name} did not go in it: ${JSON.stringify(await json(s))}`);
      }
      for (const signs of ['# ', '## ', '### ']) {
        await empty(s); await p.keyboard.type(signs + 'Food');
        const first = (await json(s)).content[0];
        want(first.type === 'heading' && first.attrs.level === 3 && first.content[0].text === 'Food', `“${signs}” gave ${JSON.stringify(first)}`);
      }
      // A picture is not an empty line, so no grey words stand behind it.
      await p.evaluate((q) => document.querySelector(q).editor.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' } }] }] }), body);
      await p.waitForTimeout(300);
      const behind = await p.locator(body + ' > p').first().evaluate((el) => getComputedStyle(el, '::before').content);
      want(/^(none|normal|"")$/.test(behind), 'Grey words behind a picture: ' + behind);
      // The words of an empty instruction stay above the line under the heading, however narrow it is.
      await p.locator('.frame-head').evaluate((el) => { el.style.width = '300px'; }); await p.waitForTimeout(200);
      const line = await p.locator('.frame-head .instr-editor p').first().evaluate((el) => ({ words: parseFloat(getComputedStyle(el, '::before').height), box: el.getBoundingClientRect().height }));
      want(line.words > 30 && line.box >= line.words, 'The instruction’s grey words run past it: ' + JSON.stringify(line));
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'Task numbers with a Version B: the same in the list and on the card in every style, and the version’s name is not cut': async (b) => {
      const s = await session(b), p = s.p;
      await seed(s, [
        { id: 'na', title: 'A trip to Lisbon and back again', content: page(text('First.')), variants: ['nb'], order: 0 },
        { id: 'nb', title: 'A trip to Lisbon and back again', content: page(text('First, again.')), family: 'na', variant: 'Version B', order: 0.5 },
        { id: 'nc', title: 'Two', content: page(text('Second.')), order: 1 },
      ]);
      for (const style of ['young', 'exam', '']) {
        await p.evaluate(({ classId, style }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['classes/' + classId].lessonStyle = style; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { ...s.demo, style });
        await open(s);
        const chip = await p.locator('.task-row .variant-count').first().evaluate((el) => ({ text: el.textContent, cut: el.scrollWidth - el.clientWidth }));
        want(chip.text === 'Version A' && chip.cut <= 0, 'The version’s name is cut: ' + JSON.stringify(chip));
        for (const [row, n] of [[1, '1'], [2, '2']]) {
          await p.locator('.task-row .task-pick').nth(row).click(); await p.waitForTimeout(900);
          want(await p.locator('main[data-activity-number]').getAttribute('data-activity-number') === n, `${style || 'usual'} style: row ${row + 1} is not task ${n} on the card.`);
          if (style === 'young') want(await p.locator('.frame-head .yl-activity-number').innerText() === n, 'The Young learner card has another number.');
          if (style === 'exam') want((await p.locator('.frame-head').innerText()).toLowerCase().includes('part ' + n), 'The Exam Prep card has another number.');
        }
        want(await p.locator('.task-row .n').last().innerText() === '2', 'The list’s last task is not 2.');
      }
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'Writing a task by keyboard: Enter and Tab go title, instruction, text, a gap lands at the cursor, and a settings field’s bar covers nothing': async (b) => {
      const s = await session(b), p = s.p;
      await seed(s, [{ title: '', content: page(text()) }]); await open(s);
      const title = p.locator('.frame-head input.task-title');
      await p.getByRole('textbox', { name: 'Lesson title' }).click(); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      want(await title.evaluate((el) => document.activeElement === el), 'Enter in the lesson’s name did not go to its first field.');
      await title.click(); await p.keyboard.type('Past simple'); await p.keyboard.press('Enter');
      await p.keyboard.type('Complete the sentences.'); await p.keyboard.press('Shift+Enter'); await p.keyboard.type('Use one word.'); await p.keyboard.press('Enter');
      await p.waitForTimeout(150); await p.keyboard.type('Last night I ');
      want(await title.inputValue() === 'Past simple', 'The title is ' + await title.inputValue());
      want(/Complete the sentences\.\s+Use one word\./.test(await p.locator('.frame-head .instr-editor').innerText()), 'The instruction is wrong.');
      await p.locator('.lesson-start__pill', { hasText: /^Gap$/ }).click(); await p.waitForTimeout(400);
      const first = (await json(s)).content[0];
      want(first.content?.[0]?.text?.startsWith('Last night I') && first.content.some((n) => n.type === 'gap'), 'The gap is not in the sentence: ' + JSON.stringify(first));
      // Tab: title, instruction, text, Add a label, and on.
      await empty(s);
      const at = () => p.evaluate(() => { const a = document.activeElement; return a.matches('input.task-title') ? 'title' : a.matches('.instr-editor') ? 'instruction' : a.matches('.task-editor .ProseMirror') ? 'text' : a.matches('.aid-row button') ? 'label' : 'other'; });
      await title.click(); const stops = [await at()];
      for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(150); stops.push(await at()); }
      want(stops.join() === 'title,instruction,text,label,other', 'Tab goes ' + stops);
      // Categorise: the bar of the field being written opens in its own box.
      await empty(s); await slash(p, 'categorise');
      const fields = p.locator('.el-win .cf.el-field-box'); await fields.nth(2).locator('.instr-editor, .cf-words').first().click(); await p.waitForTimeout(300);
      const over = await p.evaluate(() => { const bar = [...document.querySelectorAll('.el-win .instr-bar')].find((x) => x.getClientRects().length); if (!bar) return 'none'; const r = bar.getBoundingClientRect(), own = bar.closest('.cf'); return [...document.querySelectorAll('.el-win .cf')].filter((f) => f !== own).some((f) => { const q = f.getBoundingClientRect(); return q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left; }) || r.bottom > own.querySelector('.instr-editor').getBoundingClientRect().top + 1; });
      want(over === false, 'The formatting bar covers a field: ' + over);
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'Adding from an empty topic’s Resource Hub link keeps the topic, and the Calendar takes online from the lesson': async (b) => {
      const s = await session(b), p = s.p, { classId } = s.demo;
      await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
      await p.evaluate(({ classId }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${classId}/topics/empty`] = { name: 'Food', order: 99 }; fs[`classes/${classId}/topics/other`] = { name: 'Travel', order: 100 };
        delete fs['classes/' + classId].video;
        const at = new Date().setHours(12, 0, 0, 0); fs[`classes/${classId}/items/lone`] = { type: 'lesson', title: 'Online on its own', order: 50, mode: 'online', schedule: { at }, taskCount: 1 }; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { classId });
      // Both topics are empty: + Add takes the later one, and each empty topic adds to itself.
      const chosen = () => p.getByRole('dialog').getByRole('button', { name: /Topic/ }).or(p.getByRole('dialog').getByRole('combobox', { name: /Topic/ })).first().innerText();
      const start = async (button, where) => { await button.click(); await p.getByRole('menuitem', { name: /^Online lesson/ }).click(); await p.getByRole('dialog').waitFor(); const now = await chosen(); want(now.includes(where), `Adding to ${where} chose ${now}`); await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'hidden' }); };
      await p.goto(`${BASE}/class/${classId}`); const food = p.getByRole('region', { name: 'Food', exact: true }); await food.waitFor();
      await start(p.locator('.cw-head button').last(), 'Travel');
      await start(food.getByRole('button', { name: 'Add to this topic', exact: true }), 'Food');
      await food.getByRole('button', { name: 'Add to this topic', exact: true }).click(); await p.getByRole('menuitem', { name: 'From the Resource Hub' }).click();
      await p.waitForURL((u) => u.searchParams.get('topicId') === 'empty');
      await p.goto(`${BASE}/resource-hub?activity=upr-003&classId=${classId}&topicId=empty`);
      await p.locator('.hb-pv').getByRole('button', { name: /^Add to/ }).first().click();
      const w = p.getByRole('dialog', { name: /^Add to/ }); await w.waitFor({ timeout: 15000 });
      const topic = w.getByRole('button', { name: /Topic/ }).or(w.getByRole('combobox', { name: /Topic/ })).first(); await topic.waitFor();
      want(/Food/.test(await topic.innerText()), 'The topic it came from is not chosen: ' + await topic.innerText());
      await w.getByLabel('New lesson name').fill('From the Hub'); await w.getByRole('button', { name: /^Add to / }).last().click();
      await w.getByRole('heading', { name: /^It’s in/ }).waitFor({ timeout: 15000 });
      const made = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mockfs'))).find((v) => v?.title === 'From the Hub')?.topicId);
      want(made === 'empty', 'The lesson went to topic ' + made);
      await p.goto(`${BASE}/timetable`); await p.locator('[data-occ]', { hasText: 'Online on its own' }).first().click();
      const card = p.locator('.ttb-card'); await card.waitFor();
      want(!/In person|Face to face/.test(await card.innerText()), 'The Calendar says in person: ' + await card.innerText());
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'A teacher’s first class: Home opens the window, and a note about a name goes when the name changes': async (b) => {
      const s = await session(b), p = s.p;
      await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); localStorage.setItem('was', JSON.stringify(fs)); for (const k of Object.keys(fs)) if (k.startsWith('classes/') || k.startsWith('sessions/')) delete fs[k]; localStorage.setItem('mockfs', JSON.stringify(fs)); });
      await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'Make a class', exact: true }).click();
      await p.getByRole('dialog', { name: 'Make a class' }).waitFor(); want(path(s) === '/', 'Home left for ' + path(s));
      await p.evaluate(() => localStorage.setItem('mockfs', localStorage.getItem('was')));
      await p.goto(`${BASE}/class/${s.demo.classId}?tab=learners&add=1`);
      const w = p.getByRole('dialog', { name: 'Add learners', exact: true }); await w.waitFor();
      const name = await p.evaluate(({ classId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/learners/`))[1].displayName, s.demo);
      await w.locator('textarea').fill(name); await w.getByRole('button', { name: /^Add 1 / }).click();
      await w.getByText(/already in the class/).waitFor();
      await w.locator('textarea').fill('Sofia Rossi');
      want(!await w.getByText(/already in the class/).count(), 'The note about the old name is still there.');
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
  };
};
