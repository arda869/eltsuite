// The keyboard shortcuts at work: the lists G and N open, the switch for letters, what learners have, what a class can
// see, a clicker, keyboards that aren't English, and the browser's own keys. Used by test/smoke.mjs.
import assert from 'node:assert/strict';

const menu = (p, name) => p.getByRole('menu', { name, exact: true });
const toClasses = async (p, base) => { await p.goto(base + '/classes'); await p.getByRole('button', { name: 'Make a class', exact: true }).first().waitFor(); await p.waitForTimeout(500); };
// A press as one keyboard sends it: the character it types and the place of the key. Says whether the page kept it.
const send = (p, key, code, mods = {}) => p.evaluate(({ key, code, mods }) => {
  const e = new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...mods });
  (document.activeElement ?? document.body).dispatchEvent(e); return e.defaultPrevented;
}, { key, code, mods });
const nothing = async (p, why) => { await p.waitForTimeout(250); assert.equal(await p.locator('.ctx-menu, .sc-panel').count(), 0, why); };
export const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

export async function lists(s, base, axe, found) {
  const { p } = s;
  await toClasses(p, base);
  await p.keyboard.press('g'); await menu(p, 'Go to…').waitFor(); await shot(p, 'g-list'); if (axe) await axe(p, 'Shortcuts: the G list', found);
  assert.deepEqual(await menu(p, 'Go to…').locator('.ctx-letter').allInnerTexts(), ['H', 'C', 'F', 'P', 'T', 'R', 'D', 'M', 'S']);
  await p.keyboard.press('Escape'); await menu(p, 'Go to…').waitFor({ state: 'detached' });
  await p.keyboard.press('g'); await menu(p, 'Go to…').waitFor(); await p.keyboard.press('f'); await p.waitForURL('**/my-files**');
  // The arrows and Enter do the same. The first row has the keyboard.
  await toClasses(p, base); await p.keyboard.press('g'); await menu(p, 'Go to…').waitFor(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForURL('**/my-files**');
  // Pressed at once, before the list has the keyboard, they still count from the first row.
  await toClasses(p, base);
  const at = await p.evaluate(async () => {
    const press = (key, code) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
    press('g', 'KeyG'); while (!document.querySelector('.ctx-letters')) await Promise.resolve();
    for (let i = 0; i < 5; i++) await Promise.resolve(); // no key can come sooner than this
    press('ArrowDown', 'ArrowDown'); return document.activeElement?.textContent ?? '';
  });
  assert.match(at, /^Classes/, `one press down went to ${at.slice(0, 40)}`); await p.keyboard.press('Escape'); await menu(p, 'Go to…').waitFor({ state: 'detached' });
  // N: a page's own things (in Classes, a class and joining one) come first, then the four that are everywhere.
  await toClasses(p, base); await p.keyboard.press('n'); await menu(p, 'New…').waitFor(); await shot(p, 'n-list'); if (axe) await axe(p, 'Shortcuts: the N list', found);
  const rows = await menu(p, 'New…').getByRole('menuitem').allInnerTexts(); assert.match(rows[0], /^Class\b/); assert.match(rows[1], /^Join a class\b/); assert.equal(rows.length, 6);
  await p.keyboard.press('c'); await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape');
  // The ? panel lists the same things as N does here.
  await p.getByRole('dialog').first().waitFor({ state: 'detached' }); await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('?'); await p.locator('.sc-panel .sc-letters').nth(1).waitFor();
  assert.deepEqual(await p.locator('.sc-panel .sc-letters').nth(1).locator('kbd').allInnerTexts(), ['C', 'J', 'D', 'L', 'R', 'V']); await p.keyboard.press('Escape'); await p.locator('.sc-panel').waitFor({ state: 'detached' });
  // Calendar: N and then D is a Collab document, chosen from a list that says so, and never made by one quick press.
  await p.goto(base + '/timetable'); await p.getByRole('radio', { name: 'Week', exact: true }).waitFor(); await p.waitForTimeout(500);
  await p.keyboard.press('n'); await menu(p, 'New…').waitFor(); await p.keyboard.press('c'); await p.locator('.ttb-dialog').waitFor(); await p.keyboard.press('Escape'); await p.locator('.ttb-dialog').waitFor({ state: 'detached' });
  await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('d'); await p.locator('[role=radio][aria-checked=true]', { hasText: 'Day' }).waitFor(); assert.match(p.url(), /timetable/);
  await p.keyboard.press('m'); await p.locator('[role=radio][aria-checked=true]', { hasText: 'Month' }).waitFor(); await p.keyboard.press('t'); await p.keyboard.press('w'); await p.locator('[role=radio][aria-checked=true]', { hasText: 'Week' }).waitFor();
  // A lesson: N works in the task list, with the lesson's own things. In the text it is a letter.
  await p.goto(`${base}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await p.locator('.task-row .task-pick').first().waitFor(); await p.locator('.frame-body .ProseMirror').first().waitFor();
  const tasks = await p.locator('.task-row').count();
  await p.locator('.task-row .task-pick').first().focus(); await p.keyboard.press('n'); await menu(p, 'New…').waitFor(); await shot(p, 'n-list-lesson');
  assert.match((await menu(p, 'New…').getByRole('menuitem').first().innerText()), /^Task\b/); assert.equal(await menu(p, 'New…').getByText('Video').count(), 0);
  await p.keyboard.press('t'); await p.waitForFunction((n) => document.querySelectorAll('.task-row').length === n + 1, tasks);
}

export async function lettersWait(s, base) {
  const { p } = s;
  await toClasses(p, base);
  // Writing: the letters are letters.
  await p.keyboard.press('Control+k'); const box = p.getByRole('combobox').first(); await box.waitFor(); await p.keyboard.type('gn?'); assert.equal(await box.inputValue(), 'gn?'); assert.equal(await p.locator('.ctx-menu, .sc-panel').count(), 0);
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await box.waitFor({ state: 'detached' });
  // A window over the page, with the keyboard on one of its buttons.
  await p.getByRole('button', { name: 'Make a class', exact: true }).first().click(); const w = p.getByRole('dialog').first(); await w.waitFor(); await w.getByRole('button').first().focus();
  for (const k of ['g', 'n', '?']) await p.keyboard.press(k);
  await nothing(p, 'a letter works behind a window'); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  // An unfinished character (Japanese, Chinese, a dead key) is never a shortcut.
  await p.evaluate(() => document.activeElement?.blur?.()); await send(p, 'g', 'KeyG', { isComposing: true }); await send(p, 'Dead', 'KeyG'); await nothing(p, 'a key runs while composing');
  // Switched off in Settings: no letter works, and the keys that aren't letters still do. It stays off after a reload.
  await p.goto(base + '/settings#set-keyboard-shortcuts'); const off = p.getByRole('switch', { name: /letter shortcuts/i }); await off.waitFor(); await shot(p, 'settings'); await off.click();
  await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1'].letterKeys === false);
  await toClasses(p, base); await p.evaluate(() => document.activeElement?.blur?.()); for (const k of ['g', 'n', '?']) await p.keyboard.press(k);
  await nothing(p, 'letters work when they are off');
  await p.goto(base + '/timetable'); const view = p.locator('.ttb-views [aria-checked=true]'); await view.waitFor(); const was = await view.innerText(); await p.keyboard.press('m'); await p.waitForTimeout(300); assert.equal(await view.innerText(), was, 'M works in the Calendar when letters are off');
  await p.keyboard.press('Control+k'); await p.getByRole('combobox').first().waitFor(); await p.keyboard.press('Escape');
}

export async function learnersHaveNone(s, base) {
  const { p, demo } = s;
  await p.goto(base + '/'); await p.locator('main').first().waitFor(); await p.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 8000 }).catch(() => {}); await p.waitForTimeout(600);
  for (const k of ['g', 'n']) await p.keyboard.press(k);
  await nothing(p, 'a learner has a letter shortcut');
  // ? shows only what learners have.
  await p.keyboard.press('?'); const list = p.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true }); await list.waitFor(); const words = await list.innerText();
  assert.doesNotMatch(words, /Go to…|New…|Teaching|Marking|Media Editor|Settings/); await p.keyboard.press('Escape'); await list.waitFor({ state: 'detached' });
  await p.goto(`${base}/learn/${demo.itemId}`); await p.locator("main").first().waitFor(); await p.waitForTimeout(1500);
  const url = p.url(); for (const k of ['g', 'n', 'h', 'Shift+R', 'c', 's', 't']) await p.keyboard.press(k); await nothing(p, 'a learner’s lesson has letters'); assert.equal(p.url(), url);
}

export async function classSees(s, base) {
  const { p, demo } = s, live = () => p.evaluate((k) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[k] ?? {}, (n, v) => (/At$|^at$|seen|beat/i.test(n) ? undefined : v)), `classes/${demo.classId}/live/state`);
  const tasks = () => p.evaluate((k) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([x]) => x.startsWith(k)).map(([x, v]) => [x, v.hidden, v.locked]).sort().join('|'), `classes/${demo.classId}/items/${demo.itemId}/tasks/`);
  await p.evaluate((root) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    fs[root + 'gap'] = { kind: 'task', title: 'One gap', instructions: '', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'gap', attrs: { id: 'one', answers: [] } }, { type: 'text', text: ' at home.' }] }] } };
    fs[root + 'gap/private/key'] = { one: { kind: 'gap', answers: ['work'] } }; localStorage.setItem('mockfs', JSON.stringify(fs));
  }, `classes/${demo.classId}/items/${demo.itemId}/tasks/`);
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`); await p.locator('.mode-btn').click(); await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
  const show = p.getByRole('button', { name: 'Show the answers', exact: true }); await show.waitFor(); await p.waitForTimeout(800); await p.locator('.frame-head').first().click({ position: { x: 4, y: 4 } });
  const before = await live(), had = await tasks();
  for (const k of 'abcdehijklmnopqrstuvwxyz0123456789') await p.keyboard.press(k);
  for (const k of ['Shift+H', 'Shift+A', 'Shift+S', 'Shift+T']) await p.keyboard.press(k);
  await p.waitForTimeout(700);
  assert.equal(await tasks(), had, 'a letter hid or locked a task'); assert.deepEqual(Object.values(JSON.parse(await live()).revealed ?? {}).filter(Boolean), [], 'a letter showed an answer');
  assert.equal(!!JSON.parse(await live()).sync, !!JSON.parse(before).sync, 'a letter moved the class'); assert.equal(!!JSON.parse(await live()).timer, false, 'a letter started a timer');
  assert.equal(await p.locator('.ctx-menu, .timer-menu, .ct-pop').count(), 0);
  // ? opens the list for teaching.
  await p.keyboard.press('?'); const list = p.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true }); await list.waitFor(); await list.getByRole('heading', { name: 'Teaching', exact: true }).waitFor(); await shot(p, 'panel-teaching'); await p.keyboard.press('Escape');
}

export async function quizClicker(s, base) {
  const { p } = s;
  await p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), now = Date.now(), q = { type: 'mcq', text: 'Which word is a fruit?', options: ['Pear', 'Chair'], seconds: 600, points: 1 };
    fs['quizRuns/clicker'] = { owner: 'teacher1', title: 'Fruit', code: '654321', status: 'question', slide: 0, slides: 2, classId: null, mode: 'live', source: { kind: 'doc', id: 'fixture' } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
    localStorage.setItem('mockrtdb', JSON.stringify({ quizLive: { clicker: { title: 'Fruit', code: '654321', total: 2, mode: 'live', phase: 'question', slide: 0, startsAt: now - 5000, endsAt: now + 600000, q: JSON.stringify(q), players: { a: { n: 'Mia', s: 0 }, b: { n: 'Leo', s: 0 } } } } }));
  });
  const phase = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockrtdb')).quizLive.clicker.phase);
  await p.goto(base + '/quiz-host/clicker'); await p.getByRole('button', { name: 'Show the answer', exact: true }).waitFor(); await p.evaluate(() => document.activeElement?.blur?.());
  for (const k of ['PageDown', 'ArrowRight', 'Space', 'Enter', 'r', 'n']) await p.keyboard.press(k);
  await p.waitForTimeout(900); assert.equal(await phase(), 'question', 'a clicker ended the question'); await p.getByRole('button', { name: 'Show the answer', exact: true }).waitFor();
  const asked = p.evaluate(() => new Promise((ok) => { const b = [...document.querySelectorAll('.qz-next')][0]; new MutationObserver(() => (b.disabled || !b.isConnected) && ok(true)).observe(document.body, { subtree: true, childList: true, attributes: true }); setTimeout(() => ok(false), 6000); }));
  await p.keyboard.press('Shift+R'); assert.equal(await asked, true, 'Shift+R shows the answer');
}

export async function otherKeyboards(s, base) {
  const { p } = s;
  await toClasses(p, base); await p.evaluate(() => document.activeElement?.blur?.());
  // German: − is where / is in English, so Ctrl and − is the browser's zoom and nothing else.
  assert.equal(await send(p, '-', 'Slash', { ctrlKey: true }), false); assert.equal(await send(p, '-', 'Slash'), false); await nothing(p, 'Ctrl and − opened the shortcuts');
  assert.equal(await send(p, '?', 'Minus', { shiftKey: true }), true); await p.locator('.sc-panel').waitFor(); await p.keyboard.press('Escape'); await p.locator('.sc-panel').waitFor({ state: 'detached' });
  // Turkish: the key beside L types i. Greek and Russian letters go by the place of the key.
  for (const [key, code] of [['g', 'KeyG'], ['п', 'KeyG'], ['γ', 'KeyG']]) { assert.equal(await send(p, key, code), true, key); await menu(p, 'Go to…').waitFor(); await p.keyboard.press('Escape'); await menu(p, 'Go to…').waitFor({ state: 'detached' }); }
  assert.equal(await send(p, 'ğ', 'BracketLeft'), false); assert.equal(await send(p, 'k', 'KeyK', { ctrlKey: true }), true); await p.getByRole('combobox').first().waitFor(); await p.keyboard.press('Escape');
  // AltGr (Ctrl and Alt together) types: @ on a Turkish keyboard, { on a German one. In a document nothing takes it.
  const id = await p.evaluate(async () => { const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'); return newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc'); });
  await p.goto(`${base}/doc/${id}`); const text = p.locator('.cd-host .ProseMirror').first(); await text.waitFor(); await p.waitForTimeout(800); await text.click(); await p.keyboard.type('Merhaba');
  for (const [key, code] of [['@', 'KeyQ'], ['€', 'KeyE'], ['{', 'Digit7'], ['ß', 'Minus'], ['ę', 'KeyE'], ['ł', 'KeyL'], ['₺', 'KeyT'], ['1', 'Digit1'], ['m', 'KeyM'], ['f', 'KeyF']]) assert.equal(await send(p, key, code, { ctrlKey: true, altKey: true }), false, `AltGr ${key}`);
  assert.equal(await text.locator('h1, h2, .doc-fn').count(), 0); assert.equal(await p.getByRole('textbox', { name: 'Write a comment' }).count(), 0);
  // Z and Y change places on a German keyboard: Ctrl+Z is the key that types z.
  await p.keyboard.press('Control+a'); assert.equal(await send(p, 'b', 'KeyB', { ctrlKey: true }), true); await text.locator('strong').waitFor();
  assert.equal(await send(p, 'z', 'KeyY', { ctrlKey: true }), true); await text.locator('strong').waitFor({ state: 'detached' });
  assert.equal(await send(p, 'y', 'KeyZ', { ctrlKey: true }), true); await text.locator('strong').waitFor();
}

export async function browsersOwn(s, base) {
  const { p, demo } = s;
  const own = [['d', 'KeyD'], ['e', 'KeyE'], ['h', 'KeyH'], ['r', 'KeyR'], ['j', 'KeyJ'], ['l', 'KeyL'], ['t', 'KeyT'], ['w', 'KeyW'], ['n', 'KeyN'], ['-', 'Minus'], ['0', 'Digit0'], ['1', 'Digit1'], ...['B', 'C', 'R', 'S', 'P', 'N', 'T', 'O', 'E', 'H'].map((k) => [k, 'Key' + k, true])];
  const free = async (where) => { for (const [key, code, shiftKey] of own) assert.equal(await send(p, key, code, { ctrlKey: true, shiftKey: !!shiftKey }), false, `Ctrl+${shiftKey ? 'Shift+' : ''}${key} doesn’t reach the browser in ${where}`); };
  await toClasses(p, base); await free('Classes');
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`); const task = p.locator('.task-editor .ProseMirror').first(); await task.waitFor(); await task.click(); const was = await task.innerHTML(); await free('a lesson');
  assert.equal((await task.innerHTML()).replace(/ class="[^"]*"/g, ''), was.replace(/ class="[^"]*"/g, ''), 'one of them changed the task');
  await p.goto(`${base}/timetable`); await p.locator('.ttb-views').waitFor(); await free('the Calendar');
  const id = await p.evaluate(async () => { const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'); return newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc'); });
  await p.goto(`${base}/doc/${id}`); const text = p.locator('.cd-host .ProseMirror').first(); await text.waitFor(); await p.waitForTimeout(800); await text.click(); await p.keyboard.type('A line of words'); await free('a document');
  // Ctrl+S in a file that saves itself never opens the browser's window, and says so.
  assert.equal(await send(p, 's', 'KeyS', { ctrlKey: true }), true); await p.getByText('Your work saves by itself as you go.').waitFor();
  // Ctrl+F opens ours; again, and the browser's opens.
  assert.equal(await send(p, 'f', 'KeyF', { ctrlKey: true }), true); await p.getByRole('dialog', { name: /^Find/ }).waitFor(); await p.waitForTimeout(200); assert.equal(await send(p, 'f', 'KeyF', { ctrlKey: true }), false, 'the second Ctrl+F is the browser’s');
}

export async function ownKeysStay(s, base) {
  const { p } = s;
  await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['users/teacher1'].keys = { 'go-files': 'G X', 'go-home': 'Mod+D', 'go-messages': 'Alt+J' }; localStorage.mockfs = JSON.stringify(fs); });
  await toClasses(p, base);
  // One of theirs is a browser key now: it stops, and we say so once.
  const note = p.getByText('is your browser’s key', { exact: false }); await note.waitFor(); assert.equal(await send(p, 'd', 'KeyD', { ctrlKey: true }), false);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.mockfs)['users/teacher1'].keys), { 'go-files': 'G X', 'go-home': 'Mod+D', 'go-messages': 'Alt+J' }, 'saved keys were changed');
  await toClasses(p, base); await p.waitForTimeout(700); assert.equal(await note.count(), 0, 'it is said again');
  await p.keyboard.press('g'); await menu(p, 'Go to…').waitFor(); await p.keyboard.press('x'); await p.waitForURL('**/my-files**');
  await toClasses(p, base); await p.keyboard.press('Alt+j'); await p.waitForURL('**/people**');
  // A key that has gone says once where its action is now.
  await toClasses(p, base); await p.evaluate(() => document.activeElement?.blur?.()); await send(p, '/', 'Slash', { ctrlKey: true }); await p.getByText('Press ? to see the shortcuts').waitFor(); await p.reload(); await p.waitForTimeout(1500); await send(p, '/', 'Slash', { ctrlKey: true }); await p.waitForTimeout(300); assert.equal(await p.getByText('Press ? to see the shortcuts').count(), 0);
}
