// Communicative activities made and taught, on screen: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(250)) { try { last = await f(); if (last === true || (Array.isArray(last) && !last.length)) return; } catch (e) { last = e.message; } } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const calm = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); };
const row = (p, title) => p.locator('.task-list .task-row', { hasText: title }).first();
const saved = (p, d) => p.evaluate((pre) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(pre) && k.split('/').length === 6).map(([, t]) => t), `classes/${d.classId}/items/${d.itemId}/tasks/`);

/** The demo lesson with only these tasks: a title and its fixtures each; `spotless` is Spot the difference with no picture B, `coming` a cue card whose picture never arrives. */
const lesson = (p, tasks) => p.evaluate(async (tasks) => {
  const d = JSON.parse(localStorage.mockdemo), store = JSON.parse(localStorage.mockfs), f = await import('/test/mock/firestore.ts');
  const { addTask } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
  const pre = `classes/${d.classId}/items/${d.itemId}/tasks/`;
  for (const k of Object.keys(store)) if (k.startsWith(pre)) await f.deleteDoc(f.doc({}, k));
  const make = (kind, id) => {
    const node = communicativeFixture({ spotless: 'spot', coming: 'cue' }[kind] ?? kind); node.attrs.id = id; delete node.attrs.settings?.mode;
    if (kind === 'spotless') { node.content[1].attrs.picture = null; node.attrs.settings = { ...node.attrs.settings, versions: [], differences: [] }; }
    if (kind === 'cue' || kind === 'coming') {
      node.content = node.content.slice(0, 1); node.content[0].attrs.title = 'A museum guide';
      node.content[0].attrs.picture = communicativeFixture('spot').content[0].attrs.picture;
      if (kind === 'coming') node.content[0].attrs.picture = { ...node.content[0].attrs.picture, src: 'media:still-coming' };
      node.content[0].content = [{ type: 'paragraph', content: [{ type: 'text', text: 'You work at the museum. Tell your partner about the rooms, the opening times and the price of a ticket.' }] }];
    }
    return node;
  };
  for (const [n, [title, ...kinds]] of tasks.entries()) await addTask(d.classId, d.itemId, n, 'task', { title, instructions: '', content: { type: 'doc', content: [...kinds.map((k, i) => make(k, `act-${n}-${i}`)), { type: 'paragraph' }] } });
}, tasks);

// What is wrong with an activity's look: words cut, words broken, something over something else, more than one page.
const wrong = (p, { board = false } = {}) => p.evaluate(({ board }) => {
  const out = [], seen = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent && e.getClientRects().length);
  const cas = seen('.ca:is([data-fit], .ca-kind-board)'); if (!cas.length) return ['nothing is drawn'];
  for (const card of seen('.as-side .prc-card')) {
    const words = card.querySelector('.prc-text').getBoundingClientRect(), box = card.getBoundingClientRect(), last = [...card.querySelectorAll('.prc-text *')].at(-1)?.getBoundingClientRect() ?? words;
    if (Math.max(words.bottom, last.bottom) > box.bottom - 2) out.push(`“${card.innerText.slice(0, 24)}” runs out of its box`);
  }
  for (const cell of seen('.ca-bingo .ca-cell')) {
    const text = cell.innerText.trim(), r = document.createRange(), walk = document.createTreeWalker(cell, 4);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) { out.push(`“${text}” is broken`); break; } }
  }
  const pager = seen('.ca-cues')[0]?.closest('.fb')?.querySelector('.fb-pager'); if (pager) out.push('the cue card is in pages: ' + pager.innerText);
  for (const pic of seen('.ca-cue .ca-pic')) if (pic.getBoundingClientRect().height < 50) out.push('the picture is too small to see');
  if (board) {
    const side = seen('.ca-board-wrap .as-side')[0].getBoundingClientRect();
    const over = seen('.ca-board-stage [data-sq]').filter((sq) => sq.getBoundingClientRect().right > side.left + 1); if (over.length) out.push(`${over.length} squares are over the side`);
  }
  return out;
}, { board });

async function whole(s, BASE) {
  const { p, ctx, demo: d } = s;
  await p.setViewportSize({ width: 1366, height: 768 });
  await lesson(p, [['Cue', 'cue'], ['Bingo', 'bingo'], ['Snap', 'snap'], ['Pelmanism', 'memory'], ['Spot', 'spotless'], ['Two games', 'board', 'findSomeone'], ['Coming', 'coming']]);
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`);
  for (const t of ['Cue', 'Bingo', 'Snap', 'Pelmanism', 'Spot']) {
    await row(p, t).click();
    await until(p, `${t} in the editor`, async () => ((await p.locator('.frame-body .ca:visible').count()) ? wrong(p) : ['nothing yet']));
    await p.waitForTimeout(700); assert.deepEqual(await wrong(p), [], `${t} in the editor`);
  }
  // While a picture is still coming its place is kept, so the card doesn't change under whoever is reading it.
  await row(p, 'Coming').click();
  await until(p, 'a picture still loading keeps its place', async () => (await p.locator('.ca-cue [data-gives-way]:visible').first().evaluate((e) => e.tagName === 'SPAN' && e.offsetHeight >= 100, null, { timeout: 2000 })));
  const L = await ctx.newPage(); await L.setViewportSize({ width: 1366, height: 768 }); await L.goto(`${BASE}/dev.html?as=Mia`);
  await L.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.getByRole('group', { name: 'Teaching tools' }).waitFor({ timeout: 30000 });
  await L.goto(`${BASE}/learn/${d.itemId}`);
  for (const pg of [p, L]) { await pg.locator('.ca-cue-title').first().waitFor({ timeout: 30000 }); await until(pg, 'the cue card taught live', () => wrong(pg)); }
  await row(p, 'Two games').click(); await p.locator('.ca-board-stage').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(1500); await until(p, 'the board taught live, beside a second activity', () => wrong(p, { board: true }));
  await L.close(); calm(s);
}

async function making(s, BASE) {
  const { p, demo: d } = s, photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.setViewportSize({ width: 1440, height: 900 });
  await lesson(p, [['New task'], ['My own title'], ['Board', 'board'], ['Cue', 'cue']]);
  const open = async () => { await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await row(p, 'Board').waitFor({ timeout: 30000 }); };
  await open();
  // An activity names a task nobody has named; a title the teacher typed is kept.
  const slash = async (words) => { const doc = p.locator('.frame-body .ProseMirror[contenteditable="true"]:visible').first(); await doc.click(); await p.keyboard.type('/' + words); await p.locator('.slash-menu, [role="listbox"]').getByText(/bingo/i).first().click(); await p.locator('.frame-body .ca-kind-bingo, .frame-body .ca-editing-bingo').first().waitFor(); };
  await row(p, 'New task').click(); await slash('bingo');
  await until(p, 'the task is named after its activity', async () => (await saved(p, d)).some((t) => t.title === 'Bingo') && !(await saved(p, d)).some((t) => t.title === 'New task'));
  await row(p, 'My own title').click(); await slash('bingo');
  await until(p, 'the second activity is saved', async () => (await saved(p, d)).filter((t) => JSON.stringify(t.content ?? '').includes('"bingo"')).length === 2);
  assert.ok((await saved(p, d)).some((t) => t.title === 'My own title'), 'the teacher’s own title is gone');

  // One click on a square of the resting board, then typing.
  await open(); await row(p, 'Board').click();
  const square = (n) => p.locator(`.ca-board-look [data-sq="${n}"]:visible, .ca-board-typed [data-sq="${n}"]:visible`).first(), field = p.locator('.ca-sq-edit');
  const middle = async (n) => { await square(n).waitFor({ timeout: 30000 }); await p.waitForTimeout(800); const b = await square(n).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  // What the editor holds (the saved lesson keeps an activity's words apart, for the teacher only).
  const board = () => p.locator('.frame-body .ProseMirror[contenteditable="true"]').first().evaluate((e) => e.editor.getJSON().content.find((n) => n.type === 'communicativeActivity'));
  const squares = (await board()).content.length;
  await middle(2); await field.waitFor({ timeout: 5000 }); await p.waitForFunction(() => document.activeElement?.matches('.ca-sq-edit'), null, { timeout: 5000 });
  await p.keyboard.press('Control+a'); await p.keyboard.type('Talk about your town'); await p.keyboard.press('Enter');
  await until(p, 'the words are on the square', async () => (await board())?.content[2].attrs.title === 'Talk about your town' && (await board()).content.length === squares);
  // Clicked away and back again: still one click. And with the board only chosen, keys change nothing.
  await p.keyboard.press('Escape'); await p.keyboard.press('Control+a'); await p.keyboard.type('zz'); await p.waitForTimeout(1500);
  assert.equal((await board())?.content.length, squares, 'typing with the board chosen replaced it');
  await p.locator('.frame-title, .task-title, .frame-head').first().click(); await middle(3);
  await p.waitForFunction(() => document.activeElement?.matches('.ca-sq-edit'), null, { timeout: 5000 });
  await p.keyboard.press('Control+a'); await p.keyboard.type('A good trip'); await p.keyboard.press('Enter');
  await until(p, 'the next square has its words', async () => (await board())?.content[3].attrs.title === 'A good trip');
  // Words still being typed stay when the lesson is opened as a learner straight from the pane.
  await p.keyboard.press('Escape'); await middle(2); await p.waitForFunction(() => document.activeElement?.matches('.ca-sq-edit'), null, { timeout: 5000 });
  await p.keyboard.press('Control+a'); await p.keyboard.type('Typed just before');
  await p.getByRole('button', { name: 'As a learner', exact: true }).last().click(); await p.locator('.dv-desk').waitFor({ timeout: 30000 });
  await p.locator('.as-learner-btn').click(); await p.locator('.dv-desk').waitFor({ state: 'detached' }); await square(2).waitFor({ timeout: 30000 });
  await until(p, 'the words typed just before are kept', async () => (await board())?.content[2].attrs.title === 'Typed just before');

  // A picture uploaded for an activity is in My Files too, and Upload there opens the chooser at once.
  const kept = () => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^users\/teacher1\/archive\//.test(k) && v.kind === 'image').map(([, v]) => v.name));
  await p.evaluate(async () => { const store = JSON.parse(localStorage.mockfs), f = await import('/test/mock/firestore.ts'); for (const [k, v] of Object.entries(store)) if (/^users\/teacher1\/archive\//.test(k) && v.kind === 'image') await f.deleteDoc(f.doc({}, k)); });
  assert.deepEqual(await kept(), []);
  await row(p, 'Cue').click(); await p.locator('.frame-body .ca-cue-title:visible').first().click({ force: true });
  await p.getByRole('button', { name: 'Change picture' }).first().click();
  const dialog = p.getByRole('dialog').last();
  await dialog.getByRole('button', { name: /My Files/ }).or(dialog.getByRole('tab', { name: /My Files/ })).first().click();
  await dialog.getByText('No pictures in My Files yet.').waitFor();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), dialog.locator('.fb-empty .fb-up').click()]);
  await chooser.setFiles({ name: 'market.png', mimeType: 'image/png', buffer: photo });
  await until(p, 'the picture is in My Files', async () => (await kept()).join() === 'market');
  calm(s);
}

async function cannotStart(s, BASE) {
  const { p, demo: d } = s;
  await p.setViewportSize({ width: 1366, height: 768 });
  await lesson(p, [['Spot', 'spotless'], ['Bingo', 'bingo']]);
  const near = async (words) => {
    const box = p.locator('.gb-table:visible'), why = box.getByRole('alert'); await why.waitFor({ timeout: 30000 }); assert.match(await why.innerText(), words);
    const a = await box.getByRole('button', { name: 'Start the activity' }).boundingBox(), b = await why.boundingBox(); assert.ok(b.y >= a.y + a.height && b.y - a.y - a.height < 40, 'the reason is not beside the button');
    assert.ok(await why.evaluate((e) => { const r = e.getBoundingClientRect(), f = e.closest('.frame-body').getBoundingClientRect(); return r.top >= f.top && r.bottom <= f.bottom + 1; }), 'the reason is out of sight');
  };
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.getByRole('group', { name: 'Teaching tools' }).waitFor({ timeout: 30000 });
  await near(/isn’t finished\. Add picture B\. Edit the lesson/);
  await p.getByRole('button', { name: 'Start the activity' }).click(); await near(/Add picture B/);
  // Nobody has joined: that is said, and goes as soon as somebody has.
  await p.evaluate(async (c) => { const store = JSON.parse(localStorage.mockfs), f = await import('/test/mock/firestore.ts'); for (const k of Object.keys(store)) if (k.startsWith(`classes/${c}/learners/`)) await f.deleteDoc(f.doc({}, k)); }, d.classId);
  await row(p, 'Bingo').click(); await near(/No learners here yet\. Share the code/);
  await p.evaluate(async (c) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, `classes/${c}/learners/late`), { displayName: 'Mia', authUid: 'late-uid' }); }, d.classId);
  await p.locator('.gb-table').getByRole('alert').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Start the activity' }).click(); await p.locator('.frame-body .ca-kind-bingo').first().waitFor();
}

export const activityJourneys = {
  'Communicative activities: words, cards and squares are whole in the editor and taught live': whole,
  'Communicative activities: one click types on a square, a task takes the activity’s name, a picture is kept in My Files': making,
  'Communicative activities: Start says why it can’t start': cannotStart,
};
