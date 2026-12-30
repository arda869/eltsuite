// “Copy to paste later”: something copied in one place, pasted where it should go, or its link pasted. What a place can't
// hold is refused with a notice, by the same table as its Add window. PASTE_SHOTS=<folder> keeps pictures, twice the size.
import assert from 'node:assert/strict';

const SHOTS = process.env.PASTE_SHOTS;
export const pasteThingsJourneys = ({ session, BASE, axe }) => ({
  'Copy to paste later: a game goes into any task, a task into any lesson, and a link becomes the thing it leads to': async (b) => {
    const s = await session(b);
    let p = s.p;
    if (SHOTS) {
      const held = await p.evaluate(() => ({ ...sessionStorage })), c = await b.newContext({ viewport: { width: 1300, height: 860 }, deviceScaleFactor: 2, storageState: await s.ctx.storageState() });
      await c.addInitScript((h) => { for (const [k, v] of Object.entries(h)) if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, v); }, held);
      p = await c.newPage();
    }
    p.setDefaultTimeout(30000);
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const pic = async (n) => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
    await p.goto(`${BASE}/minigames`);
    const made = await p.evaluate(async (from) => {
      const f = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts'), { importLesson } = await import('/src/lib/textformat.ts'), { newSharedDoc } = await import('/src/lib/sharedDocs.ts');
      const put = (id, d) => f.setDoc(f.doc(db, 'sharedDocs', id), { owner: 'teacher1', ownerName: 'Arda', docKey: id, path: '', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: { toMillis: () => Date.now() }, ...d });
      await put('pt-game', { kind: 'minigame', title: 'Travel words', mini: { game: 'bridge', title: '', items: [['airport', 'Planes leave from here.'], ['suitcase', 'You pack it.'], ['ticket', 'You show it on the train.'], ['platform', 'You wait here for a train.']].map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: true }, sounds: [{ say: 'suitcase', audioId: 'snd', by: 'own' }] } });
      await f.setDoc(f.doc(db, 'sharedDocs', 'pt-game', 'media', 'snd'), { data: 'data:audio/mpeg;base64,AAAA', type: 'audio/mpeg', size: 3, use: 'minigame' });
      await put('pt-secret', { kind: 'minigame', title: 'Private words', owner: 'someone', mini: { game: 'bridge', title: '', items: [{ w: 'x', c: 'y' }], settings: {} } });
      const cls = await f.getDoc(f.doc(db, 'classes', from.classId));
      await f.setDoc(f.doc(db, 'classes', 'pt-class'), { ...cls.data(), name: 'B2 Morning', code: 'PTCLASS' });
      const lesson = (id) => createLessonFromImport(id, null, 'On the move', importLesson('# On the move\n\n## Task 1: Warm up\nTalk about it.\n\nWe travel by train.\n\n## Task 2: Read\nRead it.\n\nShe {{went}} home.\n').tasks);
      return { to: await lesson('pt-class'), from: await lesson(from.classId), doc: await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Reading notes') };
    }, s.demo);
    const toast = (t) => p.locator('.wn-toast').getByText(t, { exact: true }).first().waitFor();
    const ed = p.locator('.task-editor .ProseMirror').first(), rows = p.locator('.task-row .task-pick');
    const games = () => p.evaluate(() => { const out = []; document.querySelector('.task-editor .ProseMirror').editor.state.doc.descendants((n) => { if (n.type.name === 'miniGame') out.push(JSON.parse(JSON.stringify(n.attrs))); }); return out; });
    const text = (sel = '.task-editor .ProseMirror') => p.evaluate((sel) => document.querySelector(sel).editor.state.doc.textContent, sel);
    const until = async (f, what) => { for (let i = 0; i < 150; i++) { if (await f()) return; await p.waitForTimeout(100); } throw Error(what); };
    const open = async (cls, id) => { await p.goto(`${BASE}/class/${cls}/lesson/${id}`); await ed.waitFor(); await p.waitForTimeout(800); };
    const atEnd = async () => { await ed.evaluate((el) => el.editor.commands.focus('end')); await p.waitForTimeout(50); };
    const paste = () => p.keyboard.press('ControlOrMeta+v');
    const write = (t) => p.evaluate((t) => navigator.clipboard.writeText(t), t);

    // Copied from the window that asks for a class and a lesson.
    await p.reload(); await p.getByText('Travel words').first().waitFor(); await p.waitForTimeout(1500); await p.getByText('Travel words').first().click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Add to a class…' }).click();
    const win = p.getByRole('dialog', { name: /Add to a class/ }), later = win.getByRole('button', { name: 'Copy to paste later' }); await win.getByRole('radio', { name: 'In a lesson' }).click();
    await win.getByText('You can also paste the minigame’s link into a task.', { exact: true }).waitFor(); await win.getByRole('radio', { name: /New lesson/ }).waitFor();
    await axe(p, 'Add to a class, with Copy to paste later'); await pic('window');
    await later.click(); await win.waitFor({ state: 'detached' }); await toast('Minigame copied. Paste into any task.'); await pic('copied');
    const held = await p.evaluate(async () => { const i = (await navigator.clipboard.read())[0]; return { text: await (await i.getType('text/plain')).text(), html: await (await i.getType('text/html')).text() }; });
    assert.equal(held.text, 'Travel words', 'another program gets the name'); assert.ok(!/suitcase|http/.test(held.html + Buffer.from(/data-elt-thing="([^"]+)"/.exec(held.html)[1], 'base64')), 'nothing of the game is on the clipboard');

    // Into a task in another class, after loading the page again: the whole game, with its recording in that class.
    await open('pt-class', made.to); await atEnd(); await paste(); await until(async () => (await games()).length === 1, 'the game is in the task');
    const [g] = await games(), sound = g.mini.sounds[0].audioId; assert.equal(g.mini.items.length, 4); assert.notEqual(sound, 'snd');
    assert.equal((await store())[`classes/pt-class/media/${sound}`]?.data, 'data:audio/mpeg;base64,AAAA', 'the recording is with the class');
    await p.locator('.task-editor .mini-embed, .task-editor [data-type="mini-game"], .task-editor .mini-node, .task-editor [class*="mini"]').first().waitFor(); await pic('pasted-game');
    await atEnd(); await p.keyboard.press('ControlOrMeta+z'); await until(async () => !(await games()).length, 'one Undo takes the game away'); assert.match(await text(), /We travel by train/);
    // The same from the right-click menu.
    const line = ed.locator('p').filter({ hasText: 'We travel' }).first(); await line.click(); await line.click({ button: 'right' }); await p.locator('.ctx-menu').getByRole('menuitem', { name: 'Paste', exact: true }).click(); await until(async () => (await games()).length === 1, 'the menu pastes too');

    // Not in the instruction, a text field or a Collab document. Nothing goes in, and the notice says where it can go.
    const instr = p.locator('.instr-editor').first(), was = await instr.innerText(); await instr.click(); await paste(); await toast('Minigames can go in lessons, not in instructions.'); assert.equal(await instr.innerText(), was);
    const title = p.locator('input.task-title'); await title.click(); const named = await title.inputValue(); await paste(); await toast('Minigames can go in lessons, not in text boxes.'); assert.equal(await title.inputValue(), named);
    await p.goto(`${BASE}/doc/${made.doc}`); const page = p.locator('.cd-text').first(); await page.waitFor(); await p.waitForTimeout(1500); await page.click(); await p.keyboard.type('Notes '); await paste();
    await toast('Minigames can go in lessons, not in Collab documents.'); await pic('collab-notice'); assert.equal((await text('.cd-text')).trim(), 'Notes');
    // A link is never refused: there it stays a link.
    const link = `${BASE}/doc/pt-game`; await write(link); await paste(); await until(async () => (await text('.cd-text')).includes(link), 'the link is in the document'); await p.waitForTimeout(1200); assert.ok((await text('.cd-text')).includes(link));

    // In a task, the link becomes the game. Undo brings the link back, and so does the button.
    await p.goto(`${BASE}/class/pt-class/lesson/${made.to}`); await rows.nth(1).click(); await until(async () => /She/.test(await text()), 'the second task is open'); await atEnd(); await paste();
    await until(async () => (await games()).length === 1, 'the link became the game'); assert.ok(!(await text()).includes(link)); await pic('link-became-game');
    await atEnd(); await p.keyboard.press('ControlOrMeta+z'); await until(async () => !(await games()).length && (await text()).includes(link), 'one Undo gives the link back');
    await p.keyboard.press('ControlOrMeta+z'); await until(async () => !(await text()).includes(link), 'and one more takes the link away');
    await paste(); await until(async () => (await games()).length === 1, 'again'); await p.getByRole('button', { name: 'Keep the link', exact: true }).click(); await until(async () => !(await games()).length && (await text()).includes(link), 'the link is kept');
    // With words chosen, a link goes on the words.
    await p.getByRole('button', { name: 'Edit task', exact: true }).click(); await ed.locator('p').first().click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Play here'); await ed.evaluate((el) => { el.editor.commands.setTextSelection({ from: 6, to: 10 }); }); await p.waitForTimeout(100); await paste(); await p.waitForTimeout(1200);
    assert.equal((await text()).trim(), 'Play here', await ed.evaluate((el) => JSON.stringify(el.editor.getJSON()))); assert.equal((await games()).length, 0); assert.equal(await ed.locator('a').innerText(), 'here');
    // One that this person can't open stays a link, and the notice says so.
    await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'sharedDocs/pt-secret', count: 9, code: 'permission-denied' }])));
    const secret = `${BASE}/doc/pt-secret`; await write(secret); await atEnd(); await p.keyboard.press('Enter'); await paste(); await toast('You don’t have access to this link, so only the link was pasted.'); assert.ok((await text()).includes(secret)); assert.equal((await games()).length, 0);
    // The same for something a colleague copied: what is on the clipboard opens nothing by itself.
    await p.evaluate(async () => { const { thingHtml } = await import('/src/things/thing.ts'), { writeClipboard } = await import('/src/lib/clip.ts'); await writeClipboard(thingHtml({ kind: 'minigame', name: 'Private words', from: { at: 'file', id: 'pt-secret' } }), 'Private words'); });
    await atEnd(); await paste(); await toast('We couldn’t open the minigame. The minigame may be deleted, or not shared with you.'); assert.equal((await games()).length, 0); await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));

    // A whole task, from the other class: a new task after the open one, with its answers.
    await open(s.demo.classId, made.from); await rows.nth(1).click(); await rows.nth(1).click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Copy to another lesson…' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Copy to paste later' }).waitFor(); await pic('window-task');
    await p.getByRole('dialog').getByRole('button', { name: 'Copy to paste later' }).click(); await toast('Task copied. Paste into any lesson.');
    await open('pt-class', made.to); assert.equal(await rows.count(), 2); await p.evaluate(() => document.activeElement?.blur()); await paste(); await until(async () => (await rows.count()) === 3, 'a new task');
    assert.match(await rows.nth(1).innerText(), /Read/); await until(async () => /She/.test(await text()), 'it is open'); await pic('pasted-task');
    const all = await store(), copy = Object.entries(all).filter(([k]) => k.startsWith(`classes/pt-class/items/${made.to}/tasks/`) && k.endsWith('/private/key')).map(([, v]) => JSON.stringify(v)); assert.equal(copy.filter((k) => k.includes('went')).length, 1, 'its answers came with it');
    await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(async () => (await rows.count()) === 2, 'Undo takes the task away');
    return s;
  },
});
