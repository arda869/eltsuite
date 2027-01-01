// Typos put right as people write: in a lesson, a document and chats; taken back; and never in a learner's answers or
// where a teacher writes something wrong on purpose. TYPO_SHOTS=<folder> also keeps pictures.
import { seedPeople } from './people-seed.mjs';

export const typoJourneys = ({ session: begin, BASE }) => {
  // A busy computer takes its time to open a page.
  const session = async (b) => { const s = await begin(b); s.p.setDefaultTimeout(120000); return s; };
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const quiet = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); return s; };
  const shot = async (p, name) => { if (process.env.TYPO_SHOTS) await p.screenshot({ path: `${process.env.TYPO_SHOTS}/${name}.png` }); };
  const text = (t) => ({ type: 'paragraph', ...(t ? { content: [{ type: 'text', text: t }] } : {}) });
  const doc = (...content) => ({ type: 'doc', content });
  const seed = (s, list) => s.p.evaluate(({ classId, itemId, list }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/${itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    list.forEach((t, i) => { fs[root + (t.id ?? 'w' + i)] = { kind: 'task', instructions: '', order: i, hidden: false, locked: false, ...t }; });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { ...s.demo, list });
  const open = async (s) => { await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await s.p.locator('.frame-body .ProseMirror').first().waitFor({ timeout: 120000 }); };
  const body = '.frame-body .task-editor .ProseMirror';
  const words = (p, sel) => p.locator(sel).first().evaluate((el) => (el.editor ? el.editor.getText({ blockSeparator: '\n' }).replace(/\n+$/, '') : el.value));
  const says = async (p, sel, need, what, timeout = 6000) => {
    const end = Date.now() + timeout; let got = '';
    do { got = await words(p, sel); if (got === need) return; await p.waitForTimeout(40); } while (Date.now() < end);
    throw Error(`${what}: “${got}”. It should be “${need}”.`);
  };
  /** Until the fixer has its words: a typo only they can put right is put right. */
  const awake = async (p, sel) => {
    for (let i = 0; i < 60; i++) {
      await p.keyboard.type('homwork ', { delay: 25 }); await p.waitForTimeout(150);
      const ok = (await words(p, sel)).toLowerCase().includes('homework'); await clear(p, sel);
      if (ok) return;
    }
    throw Error('The fixer never came.');
  };
  const clear = async (p, sel) => { await p.locator(sel).first().evaluate((el) => { if (el.editor) { el.editor.commands.clearContent(true); el.editor.commands.focus('start'); } }); if (await p.locator(sel).first().evaluate((el) => !el.editor)) await p.locator(sel).first().fill(''); };
  const type = (p, t) => p.keyboard.type(t, { delay: 30 });

  return {
    'Typos put themselves right in a lesson: the task, its title and its instruction; Backspace, undo and a click put a word back': async (b) => {
      const s = await session(b), p = s.p;
      await seed(s, [{ title: 'Travel', instructions: 'Read this.', content: doc(text()) }]); await open(s);
      await p.locator(body).first().click(); await awake(p, body);
      await type(p, 'The studnets recieved thier homwork tomorow.'); await says(p, body, 'The students received their homework tomorrow.', 'The task');
      await clear(p, body); await type(p, 'Talk about teh next qusetion, then '); await says(p, body, 'Talk about the next question, then ', 'The task');
      await p.waitForFunction(() => [...(CSS.highlights?.get('elt-fixed') ?? [])].some((r) => r.toString() === 'question'), null, { timeout: 3000 }); await shot(p, 'lesson-fixed');
      // Backspace straight after puts back what was typed and nothing else, and it is not fixed again.
      await clear(p, body); await type(p, 'My freind '); await says(p, body, 'My friend ', 'Before Backspace'); await p.keyboard.press('Backspace'); await says(p, body, 'My freind ', 'Backspace'); await shot(p, 'lesson-put-back');
      await type(p, 'and my freind '); await says(p, body, 'My freind and my freind ', 'A word put back'); await p.keyboard.press('Backspace'); await says(p, body, 'My freind and my freind', 'Backspace after that');
      // Undo does the same.
      await clear(p, body); await type(p, 'A beutiful '); await says(p, body, 'A beautiful ', 'Before undo'); await p.keyboard.press('ControlOrMeta+z'); await says(p, body, 'A beutiful ', 'Undo');
      // Enter, and a mark that ends a sentence.
      await clear(p, body); await type(p, 'Wait untill'); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await type(p, 'Teh end.'); await says(p, body, 'Wait until\nThe end.', 'Enter');
      // A click on the marked word offers what was typed.
      await clear(p, body); await type(p, 'In teh excercise '); await says(p, body, 'In the exercise ', 'Before the click');
      const at = await p.evaluate(() => { const r = [...CSS.highlights.get('elt-fixed')][0].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await p.mouse.click(at.x, at.y); await p.getByRole('button', { name: 'Put back “excercise”' }).waitFor(); await shot(p, 'lesson-offer'); await p.getByRole('button', { name: 'Put back “excercise”' }).click(); await says(p, body, 'In the excercise ', 'The click');
      // What stays: struck words, a sentence marked wrong, names, Turkish, a capital.
      await clear(p, body); await type(p, '*He recieve teh book. '); await says(p, body, '*He recieve teh book. ', 'A sentence marked wrong');
      await clear(p, body); await p.locator(body).first().evaluate((el) => el.editor.commands.toggleStrike()); await type(p, 'recieve teh '); await says(p, body, 'recieve teh ', 'Struck words'); await p.locator(body).first().evaluate((el) => el.editor.commands.unsetStrike());
      await clear(p, body); await type(p, 'Ask Ahmet and zeynep, merhaba nasilsin '); await says(p, body, 'Ask Ahmet and zeynep, merhaba nasilsin ', 'Names and Turkish');
      await clear(p, body); await type(p, 'Go to teh.com, then teh.'); await says(p, body, 'Go to teh.com, then the.', 'An address');
      // The title and the instruction.
      const title = 'input.task-title'; await p.locator(title).fill(''); await p.locator(title).click(); await type(p, 'A qusetion about teh weather'); await says(p, title, 'A question about the weather', 'The title');
      await p.locator(title).fill(''); await type(p, 'My freidn '); await says(p, title, 'My friend ', 'The title'); await p.keyboard.press('Backspace'); await says(p, title, 'My freidn ', 'Backspace in the title');
      const instr = '.instr-editor'; await p.locator(instr).first().click(); await clear(p, instr); await type(p, 'Complete teh sentances.'); await says(p, instr, 'Complete the sentences.', 'The instruction');
      return quiet(s);
    },
    'Typos stay where a teacher may mean them: options, gaps, a task about mistakes, spell check turned off': async (b) => {
      const s = await session(b), p = s.p;
      await seed(s, [{ title: 'Travel', instructions: 'Choose.', content: doc(text('Look at this. '), { type: 'mcq', attrs: { id: 'q1', prompt: '', options: ['', ''], correct: [] } }) }, { title: 'Editing', instructions: 'Find the mistakes in this email.', content: doc(text()) }]); await open(s);
      const top = p.locator(body).first().getByText('Look at this.'); 
      // An empty question can still be arriving and take the cursor, so the cursor is checked to be in the line.
      const inLine = () => p.evaluate(() => document.activeElement?.matches('.ProseMirror') && !/^Option/.test(document.activeElement.getAttribute('aria-label') ?? ''));
      await top.click(); await p.waitForTimeout(400); for (let i = 0; i < 20 && !(await inLine()); i++) { await top.click(); await p.waitForTimeout(250); }
      await p.keyboard.press('End'); await awakeAtTop(p);
      await p.locator(body).first().locator('.c-empty').first().click(); await p.locator(body).first().locator('.c-opt-in').first().click(); await p.waitForFunction(() => /^Option/.test(document.activeElement?.getAttribute('aria-label') ?? '')); await type(p, 'recieve teh ');
      const option = await p.evaluate(() => document.activeElement.textContent); want(option.trim() === 'recieve teh', `An option: “${option}”.`);
      // The mistakes in a task about mistakes stay.
      await p.getByRole('button', { name: /Editing/ }).first().click(); await p.locator(title(p)).first().waitFor(); await p.waitForTimeout(500);
      await p.locator(body).first().click(); await type(p, 'I recieved you letter becuase '); await says(p, body, 'I recieved you letter becuase ', 'A task about mistakes');
      // Off is off.
      await p.evaluate(async () => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'users', 'teacher1'), { spelling: { autocorrect: false } }); });
      await p.getByRole('button', { name: /Travel/ }).first().click(); await p.waitForTimeout(700);
      await top.click(); await p.keyboard.press('End'); await type(p, ' becuase teh '); want((await words(p, body)).includes('becuase teh '), 'A typo was fixed with the switch off: ' + await words(p, body));
      return quiet(s);

      function title() { return 'input.task-title'; }
      async function awakeAtTop(q) { for (let i = 0; i < 20; i++) { await q.keyboard.type('Do your homwork. ', { delay: 25 }); await q.waitForTimeout(150); if (/homework/i.test(await words(q, body))) return; } await shot(q, 'stay'); throw Error('The fixer never came: ' + await words(q, body) + await q.evaluate(() => document.activeElement.outerHTML.slice(0, 300))); }
    },
    'Typos put themselves right in chats, for teachers and for learners on a phone, and what is sent is what was fixed': async (b) => {
      const s = await session(b); await seedPeople(s.p, BASE); const p = s.p, box = '.chat-compose .ProseMirror';
      await p.goto(`${BASE}/people`); await p.getByRole('option', { name: /Lena Park/ }).first().click(); await p.locator(box).first().click(); await awake(p, box);
      await type(p, 'I dont know wich lesson'); await says(p, box, "I don't know which lesson", 'A teacher’s chat');
      await clear(p, box); await type(p, 'See you tomorow'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.locator('.bub', { hasText: 'See you tomorrow' }).last().waitFor();
      // A learner, on a phone.
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, storageState: await p.context().storageState() }), f = await c.newPage(); f.setDefaultTimeout(120000);
      f.on('pageerror', (e) => s.errors.push('phone: ' + e.message));
      await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 120000 });
      await f.goto(`${BASE}/people`); await f.getByRole('option').first().tap(); await f.locator(box).first().waitFor(); await f.locator(box).first().tap(); await awake(f, box);
      await type(f, 'Sorry, I forgot my homwork '); await says(f, box, 'Sorry, I forgot my homework ', 'A learner’s chat'); await shot(f, 'phone-chat-fixed');
      const at = await f.evaluate(() => { const r = [...CSS.highlights.get('elt-fixed')][0].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await f.touchscreen.tap(at.x, at.y); const back = f.getByRole('button', { name: 'Put back “homwork”' }); await back.waitFor(); const r = await back.boundingBox(); want(r.height >= 44 && r.x >= 0 && r.x + r.width <= 390, 'The offer is too small, or off the screen.'); await shot(f, 'phone-chat-offer');
      await back.tap(); await says(f, box, 'Sorry, I forgot my homwork ', 'Put back');
      // The phone's own correction: the word changes by itself, then a space. Nothing is fixed on top of it, or against it.
      await clear(f, box); await type(f, 'Helo'); const client = await c.newCDPSession(f);
      await f.locator(box).first().evaluate((el) => { const ed = el.editor; ed.commands.insertContentAt({ from: 1, to: 5 }, 'Helllo'); }); await client.send('Input.insertText', { text: ' ' }); await f.waitForTimeout(400); await says(f, box, 'Helllo ', 'A word the phone chose');
      // While a word is being composed, nothing happens.
      await clear(f, box); await client.send('Input.imeSetComposition', { text: 'teh ', selectionStart: 4, selectionEnd: 4 }); await f.waitForTimeout(300); await says(f, box, 'teh ', 'Composing');
      await c.close();
      return quiet(s);
    },
    'A learner’s answers are never helped more than before: only the few typos ELT Suite always knew, and only as the class allows': async (b) => {
      const s = await session(b);
      await seed(s, [{ id: 'typos', title: 'Writing', instructions: 'Write.', content: doc(text('Write about a trip.'), { type: 'writing', attrs: { id: 'w1', minWords: null, maxWords: null, model: '', rich: false, spellcheck: false, points: 5 } }, { type: 'writing', attrs: { id: 'w2', minWords: null, maxWords: null, model: '', rich: true, spellcheck: false, points: 5 } }) }]);
      const p = s.p; await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 120000 });
      await p.goto(`${BASE}/learn/${s.demo.itemId}?task=typos`);
      const plain = p.locator('.task-body textarea').first(); await plain.waitFor(); await plain.click();
      const typed = 'My homwork is teh best, becuase i dont like alot of excercises tomorow. ';
      await p.waitForTimeout(1500); await type(p, typed); await p.waitForTimeout(1200);
      // “teh” before a space is on the old list; “becuase” too. Nothing else changes.
      const as = 'My homwork is the best, because i dont like alot of excercises tomorow. ';
      want(await plain.inputValue() === as, 'An answer: ' + await plain.inputValue());
      const rich = p.locator('.task-body .rich-answer-doc').first(); await rich.click(); await type(p, typed); await p.waitForTimeout(1200);
      want((await rich.innerText()).trim() === as.trim(), 'An answer with formatting: ' + await rich.innerText());
      want(!await p.evaluate(() => performance.getEntriesByType('resource').some((x) => /\/typos\/en\.txt/.test(x.name))), 'The fixer was fetched for an answer.');
      await p.evaluate(async (id) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'classes', id), { spelling: { autocorrect: false } }); }, s.demo.classId);
      await p.waitForTimeout(800); await plain.fill(''); await plain.click(); await type(p, 'teh becuase '); await p.waitForTimeout(500); want(await plain.inputValue() === 'teh becuase ', 'The class turned it off: ' + await plain.inputValue());
      return quiet(s);
    },
    'Collab: typos put themselves right beside the document’s own corrections, in suggestions too, and undo takes one back': async (b) => {
      const s = await session(b), p = s.p, box = '.editor-host .ProseMirror, .cd-host .ProseMirror';
      const id = await p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc'));
      await p.goto(`${BASE}/doc/${id}`); await p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor); await p.locator(box).first().click(); await awake(p, box);
      await type(p, 'teh studnets dont "undrestand" - yet. '); await says(p, box, 'The students don’t “understand” – yet. '.replace('don’t', "don't"), 'Collab');
      await clear(p, box); await type(p, 'A beutiful '); await says(p, box, 'A beautiful ', 'Before undo'); await p.keyboard.press('ControlOrMeta+z'); await says(p, box, 'A beutiful ', 'Undo in Collab');
      // Suggesting: the fixed word is part of the same suggestion, and nothing is left crossed out.
      await clear(p, box); await p.locator('.cd-mode button').first().click(); await p.getByRole('option', { name: /^Suggesting/ }).first().click(); await p.locator(box).first().evaluate((el) => el.editor.commands.focus('end')); await p.waitForTimeout(400); await p.locator(box).first().evaluate((el) => el.editor.commands.focus('end'));
      await type(p, 'We need teh homwork '); await says(p, box, 'We need the homework ', 'Suggesting');
      const runs = await p.locator(box).first().evaluate((el) => el.editor.getJSON().content[0].content.map((r) => (r.marks ?? []).map((m) => m.type).join())); want(runs.length === 1 && runs[0] === 'suggestIns', 'Suggesting: ' + JSON.stringify(runs));
      await p.keyboard.press('Backspace'); await says(p, box, 'We need the homwork ', 'Put back in a suggestion');
      return quiet(s);
    },
    'Settings: the words we leave alone are listed, one can be added or removed, and the list cleared': async (b) => {
      const s = await session(b), p = s.p;
      await p.evaluate(() => localStorage.setItem('ll.keptWords.teacher1', JSON.stringify(['freind', 'excercise', 'gapfillz'])));
      await p.goto(`${BASE}/settings#set-spelling`); const list = p.getByRole('group', { name: 'Words we leave alone' }); await list.getByText('freind', { exact: true }).waitFor(); await list.scrollIntoViewIfNeeded(); await shot(p, 'settings');
      await list.getByRole('button', { name: 'Remove freind' }).click(); await list.getByText('freind', { exact: true }).waitFor({ state: 'detached' });
      await list.getByRole('textbox', { name: 'Add a word' }).fill('storyfier'); await list.getByRole('button', { name: 'Add', exact: true }).click(); await list.getByText('storyfier', { exact: true }).waitFor();
      want((await p.evaluate(() => localStorage.getItem('ll.keptWords.teacher1'))) === '["storyfier","excercise","gapfillz"]', 'The list was not kept.');
      await list.getByRole('button', { name: 'Clear the list' }).click(); want(!await p.evaluate(() => localStorage.getItem('ll.keptWords.teacher1')), 'The list was not cleared.');
      return quiet(s);
    },
  };
};
