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
          await p.waitForTimeout(1200); await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.locator('.document-menu-popup').getByText('As a learner', { exact: true }).click(); await p.locator('.task-view, .frame-body:not(:has(.task-editor))').first().waitFor(); await p.waitForTimeout(500);
          want(!await p.locator('.tbox').filter({ visible: true }).count(), 'Learners see an empty word box.');
          await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.locator('.document-menu-popup').getByText('As a learner', { exact: true }).click(); await p.locator(body).waitFor(); await p.waitForTimeout(500);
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
        await p.mouse.move(700, 5); // the pointer over a row shows its tick box in the number's place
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
      await w.waitFor({ state: 'detached' }); await p.locator('.fj li[data-state="done"]').getByText(/^The activity is in/).waitFor({ timeout: 15000 }); // the copy goes on in the panel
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
    'A pronunciation practice and a chart keep what the teacher types, and a file with no name goes in a lesson under its own title': async (b) => {
      const s = await session(b), p = s.p;
      const made = (kind, tool) => p.evaluate(async ({ kind, tool }) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, kind, '', '', tool ? { tool } : {}), { kind, tool });
      await p.goto(`${BASE}/doc/${await made('say')}`);
      const form = p.locator('.xt-form'), text = form.getByLabel('What learners record'), talk = form.getByLabel('Topic to discuss next'); await form.waitFor();
      await text.click(); await p.keyboard.type('They live here now', { delay: 30 }); await talk.click(); await p.keyboard.type('Your week and mine', { delay: 30 });
      want(await text.inputValue() === 'They live here now' && await talk.inputValue() === 'Your week and mine', 'Spaces went: ' + await text.inputValue() + ' / ' + await talk.inputValue());
      await form.getByRole('button', { name: 'Add two words' }).click(); await form.getByLabel('Pair 1, the first word').waitFor(); await p.waitForTimeout(200);
      await p.keyboard.type('live'); await form.getByLabel('Pair 1, the second word').fill('leave');
      want(await form.getByLabel('Pair 1, the first word').inputValue() === 'live', 'The new row does not have the cursor.');
      await p.getByRole('radio', { name: 'Task', exact: true }).click();
      want(!/Listen to the words/.test(await p.locator('body').innerText()), 'Learners are told to listen with no examples.');
      // A ready-made practice gets a row too.
      await p.goto(`${BASE}/language-feedback?show=speaking`); await p.getByRole('button', { name: /Long and short vowels/ }).first().click(); await form.waitFor();
      const rows = form.locator('.sy-pairs li'), had = await rows.count(); await form.getByRole('button', { name: 'Add two words' }).click(); await rows.nth(had).waitFor();

      // A chart: 1,200 is a number, a word is not, and cells are pasted from a spreadsheet.
      const figure = await p.evaluate(async () => { const { CHART_PRESETS } = await import('/src/figures/figureTemplates.ts'); return { ...structuredClone(CHART_PRESETS.find((x) => x.id === 'grouped-bars').figure), title: 'Coffee and tea' }; }), id = await made('chart', { figure });
      await p.goto(`${BASE}/doc/${id}`);
      const cell = p.locator('.dz-figure-data td input').nth(0), cells = p.locator('.dz-figure-data tbody tr').first().locator('input'); await cell.waitFor();
      const value = cells.nth(1); await value.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('1,200'); await p.keyboard.press('Tab'); await p.waitForTimeout(200);
      want(await value.inputValue() === '1200', '1,200 became ' + await value.inputValue());
      await value.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('about 40'); await p.keyboard.press('Tab');
      await p.getByRole('alert').filter({ hasText: 'about 40' }).waitFor(); want(await value.inputValue() === '1200', 'A word changed the figure to ' + await value.inputValue());
      await value.evaluate((el) => { const d = new DataTransfer(); d.setData('text/plain', '2,500\t7\n3 100\t8'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await p.waitForTimeout(200);
      const grid = await p.locator('.dz-figure-data tbody tr').evaluateAll((trs) => trs.slice(0, 2).map((tr) => [...tr.querySelectorAll('input')].slice(1, 3).map((x) => x.value)));
      want(JSON.stringify(grid) === '[["2500","7"],["3100","8"]]', 'Pasted cells are ' + JSON.stringify(grid));
      want(await p.locator('.dz-figure-series input[type="color"]').count() > 0, 'The chart has no colours.');
      await p.getByRole('button', { name: 'Type', exact: true }).click(); await p.getByRole('option', { name: 'Table', exact: true }).click(); await p.waitForTimeout(200);
      want(!await p.locator('.dz-figure-series input[type="color"]').count(), 'A table has colours to choose.');
      await p.waitForTimeout(1200);
      await p.getByRole('button', { name: 'Add to a lesson' }).click(); await p.locator('.xt-lessons [role="radio"]').nth(1).click(); await p.getByRole('button', { name: 'Add to lesson', exact: true }).click(); await p.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\//);
      const titles = await p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^classes\/[^/]+\/items\/[^/]+\/tasks\/[^/]+$/.test(k) && JSON.stringify(v.content ?? {}).includes('"title":"Coffee and tea"')).map(([, v]) => v.title));
      want(titles.length === 1 && titles[0] === 'Coffee and tea', 'The task is called ' + titles);
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'What waits for a teacher: a recording and a conversation open their own pages, one card each, and the class summary counts what was sent': async (b) => {
      const s = await session(b), p = s.p, { classId, itemId } = s.demo;
      const sayNode = { type: 'pronunciation', attrs: { id: 'say1', title: '', text: 'They live here.', pairs: [], sounds: [] } }, writeNode = { type: 'writing', attrs: { id: 'wr1', minWords: 0, getsBack: { kind: 'general', areas: [], guide: null } } };
      await seed(s, [{ id: 'saytask', title: 'Live or leave?', content: page(sayNode) }, { id: 'writetask', title: 'A letter', content: page(writeNode) }]);
      const mia = await p.evaluate(async ({ classId, itemId }) => {
        const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts'), fs = JSON.parse(localStorage.getItem('mockfs'));
        const learners = Object.entries(fs).filter(([k, v]) => k.startsWith(`classes/${classId}/learners/`) && v.authUid), [k, l] = learners.find(([, v]) => v.displayName === 'Mia Chan') ?? learners[0], learnerId = k.split('/').pop(), uid = l.authUid;
        for (const x of Object.keys(fs)) if (x.startsWith(`classes/${classId}/answers/`)) await setDoc(doc({}, ...x.split('/')), { ...fs[x], toMark: [], checked: false, corrections: {} });
        const answer = (taskId, qid, responses) => setDoc(doc({}, 'classes', classId, 'answers', `${taskId}_${uid}`), { itemId, taskId, learnerId, learnerUid: uid, checked: true, waiting: true, toMark: [qid], responses, submittedAt: Date.now(), at: serverTimestamp() });
        for (const f of ['f1', 'f2']) await setDoc(doc({}, 'classes', classId, 'files', f), { name: f + '.webm', type: 'audio/webm', size: 9, parts: 1, owner: uid, learnerId: '', taskId: 'saytask', createdAt: serverTimestamp() });
        await answer('saytask', 'say1', { say1: { files: [{ id: 'f1', name: 'f1.webm', secs: 4 }, { id: 'f2', name: 'f2.webm', secs: 5 }] } });
        return { uid, name: l.displayName, answer: `classes/${classId}/answers/` };
      }, { classId, itemId }), first = mia.name.split(' ')[0];
      // Home: one card for two tries, with the learner and the practice, and it opens the page to check it on.
      await p.goto(`${BASE}/`);
      const card = p.locator('main').getByRole('link', { name: new RegExp(`${mia.name} recorded`) }); await card.first().waitFor();
      want(await card.count() === 1 && /recorded “Live or leave\?” again/.test(await card.innerText()), 'Home says: ' + await card.allInnerTexts());
      await card.click(); await p.waitForURL(/\/language-feedback\/recordings\//); await p.getByRole('heading', { name: 'What we heard' }).or(p.locator('.chw')).first().waitFor();
      // The class: Mark them opens the same page.
      await p.goto(`${BASE}/class/${classId}`); await p.locator('.cw-needs').filter({ hasText: 'to mark' }).click(); await p.waitForURL(/\/language-feedback\/recordings\//);
      const at = new URL(p.url()).pathname;
      want(at === `/language-feedback/recordings/${classId}/${itemId}/saytask/say1`, 'Mark them opened ' + at);
      // Answered, it waits nowhere.
      await p.evaluate(async ({ classId, uid }) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'classes', classId, 'answers', `saytask_${uid}`), { marks: { say1: { score: null, comment: '', given: true, say: [{ file: 'f1' }, { file: 'f2' }] } }, waiting: false }); }, { classId, uid: mia.uid });
      await p.goto(`${BASE}/`); await p.locator('main').waitFor(); await p.waitForTimeout(2500); want(!await card.count(), 'Home still has a card for a recording that was answered.');

      // A conversation: the same strip on the class page, to its own page.
      await p.evaluate(async ({ classId, uid, name }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); const check = (id, turns) => setDoc(doc({}, 'classes', classId, 'feedbackChecks', 'talk_' + id), { kind: 'talk', taskKey: 'talk_act1', link: `/ai-conversation/check/${classId}/act1`, title: 'At the café', uid, name, itemId: '', sessionId: id, activityId: 'act1', turns, draft: { kind: 'general', areas: [], guide: null, well: 'You ask clearly.', quotes: [], fix: null, next: 'Say please.' }, mistakes: [], state: 'waiting', opened: false, edit: null, at: Date.now() }); await check('one', []); }, { classId, ...mia });
      await p.goto(`${BASE}/class/${classId}`); const strip = p.locator('.cw-needs').filter({ hasText: 'conversation to check in “At the café”' }); await strip.click(); await p.waitForURL(new RegExp(`/language-feedback/conversations/${classId}/act1`));
      await p.locator('.chq-row').getByText('Didn’t say anything', { exact: false }).waitFor(); await p.locator('.chq-row').click(); await p.getByText(`${first} didn’t say anything in this conversation.`).waitFor();

      // Writing: a code put on before the feedback is sent counts once it is sent, and so does one added after.
      const read = `${BASE}/language-feedback/texts/${classId}/${itemId}/writetask/wr1`, sentence = 'My brother go there every day. He like the park.';
      await p.evaluate(async ({ classId, itemId, uid, sentence, learnerId }) => { const { doc, setDoc, addDoc, collection, serverTimestamp } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', classId, 'answers', `writetask_${uid}`), { itemId, taskId: 'writetask', learnerId: Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => k.startsWith(`classes/${classId}/learners/`) && v.authUid === uid)[0].split('/').pop(), learnerUid: uid, checked: true, waiting: true, toMark: ['wr1'], responses: { wr1: sentence }, submittedAt: Date.now(), at: serverTimestamp() });
        window.__code = 0; }, { classId, itemId, uid: mia.uid, sentence });
      const code = (quote, code) => p.evaluate(async ({ classId, itemId, uid, sentence, quote, code }) => { const { addAnnotation } = await import('/src/lib/annotations.ts'); await addAnnotation(classId, { taskId: 'writetask', target: 'answer', qid: 'wr1', learnerUid: uid, start: sentence.indexOf(quote), end: sentence.indexOf(quote) + quote.length, quote, kind: 'code', code, visibility: 'private', replies: [] }, itemId); }, { classId, itemId, uid: mia.uid, sentence, quote, code });
      await p.goto(read); await p.locator('.chq-row').first().waitFor(); await code('go', 'Agr');
      const next = p.getByRole('region', { name: 'For your next lesson' }); await p.waitForTimeout(500); want(!await next.count(), 'Marks nobody was sent are counted.');
      await p.locator('.chq-row').first().click(); await p.getByRole('textbox', { name: 'What went well' }).fill('Your ideas are clear.'); await p.getByRole('textbox', { name: 'Try this next' }).fill('Look at your verbs.'); await p.getByRole('button', { name: /^Send/ }).last().click();
      await next.getByText('Agreement', { exact: false }).waitFor(); want(/1 of 1 learner/.test(await next.innerText()), 'The summary says ' + await next.innerText());
      await code('like', 'Gr'); await next.getByText('Grammar', { exact: true }).waitFor();
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
    'An AI conversation in which nothing was said tells the learner so, and lets them try again': async (b) => {
      const s = await session(b), p = s.p, { classId, itemId } = s.demo;
      await seed(s, [{ id: 'talktask', title: 'At the café', content: page({ type: 'speakingPractice', attrs: { id: 'act2', title: 'At the café', scenario: 'Order a drink.', learnerRole: 'A customer', partnerRole: 'The waiter', level: 'B1', seconds: 120, focus: '', feedback: { kind: 'general', areas: [], guide: null } } }) }]);
      await p.evaluate(async ({ classId }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', classId, 'speakingActivities', 'act2'), { id: 'act2', title: 'At the café', scenario: 'Order a drink.', learnerRole: 'A customer', partnerRole: 'The waiter', level: 'B1', seconds: 120, focus: '', feedback: { kind: 'general', areas: [], guide: null }, enabled: true }); }, { classId });
      await p.goto(`${BASE}/learn/${itemId}?as=Mia&task=talktask`); await p.getByRole('button', { name: 'Start speaking' }).waitFor();
      const kept = await p.evaluate(async ({ classId }) => {
        const { doc, setDoc, getDoc } = await import('/test/mock/firestore.ts'), { getAuth } = await import('/test/mock/auth.ts'), { httpsCallable } = await import('/test/mock/functions.ts'), uid = getAuth().currentUser.uid, ref = doc({}, 'classes', classId, 'speakingActivities', 'act2', 'sessions', 'quiet');
        await setDoc(ref, { uid, name: 'Mia Chan', config: { title: 'At the café', seconds: 120 }, startedAt: Date.now(), deadline: Date.now(), updatedAt: Date.now(), status: 'ended', turns: [{ role: 'partner', text: 'Hello.', at: 1 }] });
        const said = (await httpsCallable({}, 'speakingTask')({ classId, activityId: 'act2', action: 'finish', sessionId: 'quiet' })).data;
        return { said, check: (await getDoc(doc({}, 'classes', classId, 'feedbackChecks', 'talk_quiet'))).exists() };
      }, { classId });
      want(kept.said.silent && !kept.check, 'Nothing was said, but a teacher is asked to check it: ' + JSON.stringify(kept));
      await p.getByText('We didn’t hear you.').waitFor(); want(!await p.getByText('Well done.', { exact: false }).count(), 'It says well done.');
      await p.getByRole('button', { name: 'Practise again' }).waitFor();
      if (s.errors.length) throw Error(s.errors.join('; '));
      return s;
    },
  };
};
