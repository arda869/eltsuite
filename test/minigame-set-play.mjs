// A minigame's words from a flashcard set, a lesson's game copied again from its file, and what a narrow screen has to show whole.
// Used by test/smoke.mjs. SET_GAME_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const SHOTS = process.env.SET_GAME_SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const LONG = 'the person who shows visitors round a castle';
const CARDS = [['delay', 'when something is late', 'There was a long delay at the airport.'], ['luggage', 'bags and suitcases', 'Put your luggage here.'], ['beach', '', '', 'media:pic-beach'], ['gate', '', ''], [LONG, 'a guide', '']];
const settings = { time: 0, lives: 3, shuffle: false, sound: false }, pairs = (l) => l.map(([w, c]) => ({ w, c }));
const until = async (p, what, f) => { for (let i = 0; i < 150; i++) { if (await f()) return; await p.waitForTimeout(100); } throw Error(what); };
/** What is outside its frame, cut short, or lies on another. */
const wrong = (p, frame, parts) => p.evaluate(([frame, parts]) => {
  const m = document.querySelector(frame).getBoundingClientRect(), bad = [], all = [...document.querySelectorAll(parts)].filter((e) => e.offsetParent).map((e) => [(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30), e.getBoundingClientRect(), e]);
  if (!all.length) bad.push('nothing to look at');
  for (const [t, r, e] of all) { if (r.left < m.left - 1 || r.right > m.right + 1 || r.top < m.top - 1 || r.bottom > m.bottom + 1) bad.push(t + ' is outside'); if (e.scrollWidth > e.clientWidth + 1) bad.push(t + ' is cut short'); }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const x = all[i][1], y = all[j][1]; if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) bad.push(`${all[i][0]} lies on ${all[j][0]}`); }
  return bad;
}, [frame, parts]);

export const setGameJourneys = ({ session, BASE, axe }) => {
  const ready = async (b, scale = 2) => {
    const s = await session(b); let p = s.p;
    if (SHOTS) {
      const held = await p.evaluate(() => ({ ...sessionStorage })), c = await b.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: scale, storageState: await s.ctx.storageState() });
      await c.addInitScript((h) => { for (const [k, v] of Object.entries(h)) if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, v); }, held); p = await c.newPage();
    }
    p.setDefaultTimeout(30000); await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const pic = async (n) => { if (SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
    await p.goto(`${BASE}/minigames`);
    await p.evaluate(async ({ CARDS, PIC, settings, items }) => {
      const f = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts');
      const put = (id, d) => f.setDoc(f.doc(db, 'sharedDocs', id), { owner: 'teacher1', ownerName: 'Arda', docKey: id, path: '', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: { toMillis: () => Date.now() }, ...d });
      const fields = [['word', 'Word', 'text'], ['pic', 'Picture', 'image'], ['meaning', 'Meaning', 'text'], ['example', 'Example', 'rich']].map(([id, name, type]) => ({ id, name, type }));
      await put('sg-set', { kind: 'flash', title: 'Airport words', flash: { fields, front: ['word', 'pic'], back: ['meaning', 'example'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' } } });
      await f.setDoc(f.doc(db, 'sharedDocs', 'sg-set', 'media', 'pic-beach'), { data: PIC, type: 'image/png', size: 90 });
      for (const [i, [word, meaning, example, pic]] of CARDS.entries()) await f.setDoc(f.doc(db, 'sharedDocs', 'sg-set', 'cards', 'c' + i), { order: i, f: { word, meaning, example, ...(pic ? { pic } : {}) } });
      await put('sg-game', { kind: 'minigame', title: 'Travel words', mini: { game: 'bridge', title: '', items, settings } });
      await put('sg-odd', { kind: 'minigame', title: 'Odd ones', mini: { game: 'odd', title: '', items: [{ w: 'cat | dog | *bus', c: '' }], settings } });
    }, { CARDS, PIC, settings, items: pairs([['ticket', 'You buy it to travel.'], ['dealy', 'The plane is late.']]) });
    return { s, p, pic };
  };
  const file = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id].mini, id);

  return {
    'Minigames: words from a flashcard set, chosen or pasted, and what didn’t fit is named': async (b) => {
      const { s, p, pic } = await ready(b), words = async (id = 'sg-game') => (await file(p, id)).items.filter((i) => i.w || i.c).map((i) => i.w).join();
      const note = p.locator('.mini-fit'), use = p.getByRole('button', { name: 'Use a flashcard set', exact: true }), undo = () => p.locator('.wn-toast, .undo-toast, [class*=toast]').getByRole('button', { name: 'Undo', exact: true }).last().click();
      const write = (kind, id, name) => p.evaluate(async ([kind, id, name]) => { const { thingHtml } = await import('/src/things/thing.ts'), { writeClipboard } = await import('/src/lib/clip.ts'); await writeClipboard(thingHtml({ kind, name, from: { at: 'file', id } }), name); }, [kind, id, name]);
      const box = () => p.locator('.mini-words [data-side="w"]').first().locator('input, [contenteditable=true]').first();
      // Make on Home leads to where a game is chosen by its picture.
      await p.goto(BASE + '/'); await p.getByRole('button', { name: 'Make', exact: true }).first().click(); await p.getByRole('menuitem', { name: 'Minigame', exact: true }).click(); await p.waitForURL('**/minigames'); await p.getByText('Pop-ups', { exact: true }).first().waitFor(); await pic('home-make-minigame');
      await p.goto(`${BASE}/doc/sg-game`); await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await use.waitFor();
      // The apps menu is in front of the writing bar.
      await box().click(); await p.getByRole('button', { name: 'All apps', exact: true }).click(); const menu = p.getByRole('menu', { name: 'All apps' }); await menu.waitFor(); await p.waitForTimeout(400); await pic('apps-menu');
      assert.deepEqual(await menu.evaluate((m) => { const r = m.getBoundingClientRect(), out = []; for (let x = r.left + 8; x < r.right - 8; x += 24) for (let y = r.top + 8; y < r.bottom - 8; y += 12) { const e = document.elementFromPoint(x, y); if (!e || !m.contains(e)) out.push(e?.className ?? 'nothing'); } return [...new Set(out)]; }), [], 'nothing lies on the apps menu');
      await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' });

      await pic('words'); await use.click(); const win = p.getByRole('dialog', { name: 'Use a flashcard set' }); await win.getByText('The cards go after the words you have.').waitFor(); const set = win.getByRole('button', { name: /Airport words/ }); await set.waitFor();
      await axe(p, 'Use a flashcard set'); await pic('choose-a-set'); await set.click(); await win.waitFor({ state: 'detached' });
      await note.getByText('3 of 5 cards from “Airport words” are in the game.').waitFor(); const said = await note.innerText();
      assert.match(said, /“gate” has no meaning, example or picture\./); assert.match(said, /“the person who shows visitors round a ca…” is longer than 40 letters\./);
      await axe(p, 'What didn’t fit'); await pic('what-didnt-fit');
      await until(p, 'the words are in the game', async () => await words() === 'ticket,dealy,delay,luggage,beach');
      const beach = (await file(p, 'sg-game')).items.find((i) => i.w === 'beach'); assert.match(beach.cp[0], /^media:(?!pic-beach)/, 'the picture is the clue, kept with the game');
      // Again: what is there already is said, not doubled.
      await use.click(); await set.click(); await note.getByText('No cards from “Airport words” went into the game.').waitFor(); assert.match(await note.innerText(), /are already in the game/); assert.equal(await words(), 'ticket,dealy,delay,luggage,beach');
      await note.getByRole('button', { name: 'Close this note' }).click(); await note.waitFor({ state: 'detached' });

      // A set copied with “Copy to paste later”, pasted into a word’s box. One Undo takes it away.
      await p.evaluate(async ({ items }) => { const f = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await f.updateDoc(f.doc(db, 'sharedDocs', 'sg-game'), { 'mini.items': items }); }, { items: pairs([['ticket', 'You buy it to travel.'], ['map', 'It shows the way.']]) });
      await p.reload(); await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await use.waitFor(); await write('flash', 'sg-set', 'Airport words'); await box().click(); await p.keyboard.press('ControlOrMeta+v');
      await until(p, 'the pasted set is in the game', async () => await words() === 'ticket,map,delay,luggage,beach'); await undo(); await until(p, 'Undo takes the cards away', async () => await words() === 'ticket,map'); await note.waitFor({ state: 'detached' });
      // Something else is refused, and the message is about that.
      await write('minigame', 'sg-odd', 'Odd ones'); await box().click(); await p.keyboard.press('ControlOrMeta+v'); await p.locator('.wn-toast').getByText('A game’s words can come from a flashcard set, a list or a spreadsheet. Nothing was pasted.').waitFor(); assert.equal(await words(), 'ticket,map');

      // Two cards marked in the set with the mouse and copied: those two go in, each with its own meaning.
      await p.goto(`${BASE}/doc/sg-set`); const row = (i) => p.locator('.fl-row[data-card]').nth(i); await row(0).waitFor(); await p.waitForTimeout(500);
      await p.evaluate(() => { const l = document.querySelectorAll('.fl-row[data-card]'), s = getSelection(); s.setBaseAndExtent(l[0].querySelector('.fl-t'), 0, l[1].querySelector('.fl-t'), 1); }); await p.keyboard.press('ControlOrMeta+c');
      await p.goto(`${BASE}/doc/sg-game`); await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await use.waitFor(); await box().click(); await p.keyboard.press('ControlOrMeta+v');
      await until(p, 'the two cards are in the game', async () => await words() === 'ticket,map,delay,luggage'); assert.equal((await file(p, 'sg-game')).items[2].c, 'when something is late');

      // A game of sets can’t use cards: there is no button, and a pasted set says why.
      await p.goto(`${BASE}/doc/sg-odd`); await p.locator('.mini-words').or(p.getByRole('tab', { name: /^Sets?/ })).first().waitFor(); const tab = p.getByRole('tab', { name: /^Sets?/ }); if (await tab.count()) await tab.click(); await p.locator('.mini-words').waitFor(); assert.equal(await use.count(), 0);
      await write('flash', 'sg-set', 'Airport words'); await box().click(); await p.keyboard.press('ControlOrMeta+v'); await p.locator('.wn-toast').getByText(/^Odd one out needs sets/).waitFor(); assert.equal((await file(p, 'sg-odd')).items.length, 1);
      return s;
    },

    'Minigames: a lesson’s copy is copied again from its file, with a warning and Undo': async (b) => {
      const { s, p, pic } = await ready(b), lesson = `${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`;
      const inTask = () => p.evaluate(() => { let g = null; document.querySelector('.task-editor .ProseMirror')?.editor?.state.doc.descendants((n) => { if (n.type.name === 'miniGame') g ??= JSON.parse(JSON.stringify(n.attrs.mini)); }); return g; });
      const words = async () => (await inTask())?.items.map((i) => i.w).join();
      await p.goto(lesson); await p.locator('.task-editor .ProseMirror').first().waitFor(); await p.evaluate(() => document.querySelector('.task-editor .ProseMirror').editor.commands.focus('end')); await p.locator('.tb-add').first().click();
      const add = p.getByRole('dialog', { name: 'Add to task', exact: true }); await add.getByRole('tab', { name: /^Minigames/ }).click(); await add.getByRole('button', { name: 'From My Files', exact: true }).click(); await add.getByRole('button', { name: /^Add travel words/i }).click(); await add.waitFor({ state: 'detached' });
      await until(p, 'the game is in the lesson', async () => await words() === 'ticket,dealy');
      // The spelling is put right in the file, with a word before it, and the settings changed.
      await p.evaluate(async (items) => { const f = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await f.updateDoc(f.doc(db, 'sharedDocs', 'sg-game'), { 'mini.items': items, 'mini.settings.time': 60 }); }, pairs([['gate', 'You board here.'], ['ticket', 'You buy it to travel.'], ['delay', 'The plane is late.']]));
      assert.equal(await words(), 'ticket,dealy', 'the lesson’s copy is its own');
      const game = p.locator('.task-editor .ProseMirror .mini').first(); await game.waitFor(); await p.evaluate(() => { const e = document.querySelector('.task-editor .ProseMirror').editor; e.state.doc.descendants((n, pos) => { if (n.type.name === 'miniGame') e.commands.setNodeSelection(pos); }); });
      const from = p.locator('.mini-from'); await from.waitFor(); assert.match(await from.innerText(), /Travel words\s*From a file, copied \d+ \w+/); await axe(p, 'A game from a file'); await pic('from-a-file');
      const copy = async (ok) => { await from.getByRole('button', { name: 'More for this game' }).click(); if (ok) await pic('from-menu'); await p.getByRole('menuitem', { name: 'Copy the game again', exact: true }).click(); const box = p.getByRole('dialog').filter({ hasText: 'Copy “Travel words” again?' }); await box.waitFor(); assert.match(await box.innerText(), /What you changed only in this lesson goes\. Your learners’ results stay\./); if (ok) { await axe(p, 'Copy the game again'); await pic('copy-again'); } await box.getByRole('button', { name: ok ? 'Copy the game again' : 'Cancel', exact: true }).click(); await box.waitFor({ state: 'detached' }); };
      await copy(false); assert.equal(await words(), 'ticket,dealy'); await copy(true);
      // Each line keeps its place, where learners’ answers to it are kept; the new word comes after them.
      await until(p, 'the lesson has the file’s words', async () => await words() === 'ticket,delay,gate'); assert.equal((await inTask()).settings.time, 60); await pic('copied-again');
      await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(p, 'Undo brings the lesson’s game back', async () => await words() === 'ticket,dealy' && (await inTask()).settings.time === 0);
      // The file is gone: it says so, and the game stays.
      await p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await f.deleteDoc(f.doc(db, 'sharedDocs', 'sg-game')); }); await copy(true);
      await p.locator('.wn-toast').getByText(/isn’t in My Files any more, so it can’t be copied again\. The game here still works\./).waitFor(); assert.equal(await words(), 'ticket,dealy');
      return s;
    },

    'Add to a lesson: a minigame on its own in the class isn’t a lesson, and flashcards’ settings don’t repeat the card': async (b) => {
      const { s, p, pic } = await ready(b), c = s.demo.classId;
      await p.evaluate(async (c) => { const { addItem } = await import('/src/lib/classes.ts'); await addItem(c, null, 'A game on its own', 0, 'practice', null, { tool: 'minigame', game: 'bridge' }); }, c);
      await p.goto(`${BASE}/minigames`); await p.getByText('Travel words').first().waitFor(); await p.waitForTimeout(1000); await p.getByText('Travel words').first().click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Add to a class…' }).click();
      const win = p.getByRole('dialog', { name: /Add to a class/ }); await win.getByRole('radio', { name: 'In a lesson' }).click(); await win.getByRole('radio', { name: /^New lesson/ }).waitFor(); await win.getByRole('radio', { name: /At the airport/ }).first().waitFor().catch(() => undefined);
      assert.ok(await win.getByRole('radio').count() > 3, 'the class’s lessons are listed'); assert.equal(await win.getByText('A game on its own').count(), 0, 'a game is not a lesson'); await pic('add-to-a-lesson'); await p.keyboard.press('Escape');
      // A set in a task: the cards are on the page, the settings beside them.
      await p.goto(`${BASE}/class/${c}/lesson/${s.demo.itemId}`); await p.locator('.task-editor .ProseMirror').first().waitFor();
      await p.evaluate(async () => { const { takeDeck } = await import('/src/flash/deck.ts'), deck = await takeDeck('sg-set'), e = document.querySelector('.task-editor .ProseMirror').editor; e.commands.insertContentAt(e.state.doc.content.size, { type: 'flashDeck', attrs: { deck } }); });
      // Left and chosen again, as one that was there when the lesson opened.
      await p.locator('input.task-title').click(); const look = p.locator('.task-editor .ar-rest').last(); await look.getByText('Airport words').first().waitFor(); await look.click({ position: { x: 20, y: 20 } });
      const pane = p.locator('.el-win'); await pane.getByText('Airport words').first().waitFor(); await p.waitForTimeout(800); await pic('flashcards-settings');
      assert.equal(await pane.locator('.fc, .deck-play, .dk').count(), 0, 'the card isn’t in its settings too'); assert.ok(await p.locator('.task-editor .ProseMirror').getByText('Airport words').count(), 'it is on the page');
      return s;
    },

    'Saying it aloud in a game: every word of the microphone notice can be read, in every look, light and dark': async (b) => {
      const s = await session(b), ear = `window.__miniQuality = 0; class Ear { start() {} stop() {} abort() {} } for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { configurable: true, value: Ear });`;
      const tall = [390, 780], side = [844, 390];
      for (const [game, url] of [['ships', 'grid.html?kind=ships&at=middle&people=1'], ['secret', 'grid.html?kind=secretPicture&at=middle&people=1'], ['fish', 'fish.html?people=1']])
        for (const [look, [width, height], theme] of [['young', tall, 'light'], ['simple', tall, 'dark'], ['adult', tall, 'dark'], ['adult', side, 'light']]) {
          const what = `${game}, ${look}, ${width}x${height}, ${theme}`, p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 3 : 1 }); p.setDefaultTimeout(30000); await p.addInitScript(ear);
          if (theme === 'dark') await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.theme = 'dark'; }));
          await p.goto(`${BASE}/test/${url}&look=${look}`);
          if (game === 'ships') { await p.locator('.gg-grid [data-cell]:not([disabled])').first().waitFor(); for (const c of ['0:0', '1:1', '2:3', '4:4', '3:2']) { const r = await p.locator(`.gg-grid [data-cell="${c}"]`).boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(250); if (await p.locator('.talk-btn').count()) break; } }
          if (game === 'fish') { await p.locator('.gft-acts button, .gf button').first().waitFor(); for (let i = 0; i < 3 && !(await p.locator('.talk-btn').count()); i++) { await p.locator('.gft-acts button, .gf button').first().click({ timeout: 3000 }).catch(() => undefined); await p.waitForTimeout(400); } }
          await p.locator('.talk-btn').first().click(); await p.locator('.talk-ask').waitFor(); await p.waitForTimeout(300);
          const seen = await p.evaluate(() => {
            const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }, lum = (v) => v.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
            return [...document.querySelectorAll('.talk-ask :is(button, p)')].map((e) => { let n = e; while (n.parentElement && rgb(getComputedStyle(n).backgroundColor)[3] < 200) n = n.parentElement; const x = lum(rgb(getComputedStyle(e).color)), y = lum(rgb(getComputedStyle(n).backgroundColor)), r = e.getBoundingClientRect(); return { t: e.textContent.trim(), on: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), h: r.height, button: e.tagName === 'BUTTON', in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; });
          });
          // Nothing shows through it or stands behind it.
          assert.deepEqual(await p.evaluate(() => {
            const ask = document.querySelector('.talk-ask'), a = ask.getBoundingClientRect(), c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(ask).backgroundColor; c.fillRect(0, 0, 1, 1); const solid = c.getImageData(0, 0, 1, 1).data[3] === 255;
            const under = [...ask.closest('.gg-acts, .gft-acts, .gf-acts').querySelectorAll('p, button, input')].filter((e) => !ask.contains(e) && e.checkVisibility({ visibilityProperty: true })).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top; }).map((e) => e.textContent);
            return { solid, under };
          }), { solid: true, under: [] }, `${what}: the notice covers what is behind it`);
          if (SHOTS) await p.screenshot({ path: `${SHOTS}/microphone-${game}-${look}-${width}-${theme}.png` });
          assert.ok(seen.some((x) => x.t === 'Type instead'), `${what}: ${JSON.stringify(seen)}`);
          for (const x of seen) { assert.ok(x.on >= 4.5, `${what}: “${x.t}” is ${x.on.toFixed(1)}:1`); if (x.button) assert.ok(x.h >= 43.5 && x.in, `${what}: “${x.t}” is ${x.h} high, ${x.in ? 'on' : 'off'} the screen`); }
          await p.close();
        }
      return s;
    },

    'Noughts and crosses on a phone: both teams’ names and Check are whole, and a result says all it has to': async (b) => {
      const s = await session(b), nine = encodeURIComponent(Array.from({ length: 9 }, (_, i) => `You show this at the border${' again'.repeat(i % 2)}.:passport`).join('|'));
      for (const [look, width, height, touch] of [['adult', 390, 844, 1], ['young', 360, 640, 1], ['simple', 320, 568, 1], ['adult', 844, 390, 1], ['adult', 356, 700, 0], ['young', 306, 700, 0]]) {
        const what = `${look} ${width}x${height}`, ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 3 : 1, hasTouch: !!touch, isMobile: !!touch }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
        await p.addInitScript(() => { window.__miniQuality = 0; window.__miniIntro = false; });
        await p.goto(`${BASE}/test/minigames.html?game=noughts&seed=b&look=${look}&share=nx${look}${width}&me=Ken&people=Ken,Mia&words=${nine}&keep=${encodeURIComponent(JSON.stringify({ level: 0, sides: 1 }))}`);
        await p.locator('.mini-go').first().click(); await p.locator('.mini-hit').nth(4).waitFor(); await p.locator('.pp-mid .mini-pill').first().waitFor(); await p.waitForTimeout(600);
        assert.deepEqual(await wrong(p, '.mini', '.pp-mid .mini-pill, .mini-tools button'), [], `${what}, the board`); if (SHOTS) await p.screenshot({ path: `${SHOTS}/noughts-${look}-${width}-board.png` });
        await p.locator('.mini-hit').nth(4).click(); await p.locator('.mini-ask input').waitFor(); await p.waitForTimeout(600);
        assert.deepEqual(await wrong(p, '.mini', '.pp-mid .mini-pill, .mini-ask button, .mini-ask input'), [], `${what}, a question`); assert.ok((await p.locator('.mini-ask input').boundingBox()).width >= 88, `${what}: room to type`); if (SHOTS) await p.screenshot({ path: `${SHOTS}/noughts-${look}-${width}-question.png` });
        await ctx.close();
      }
      // The result in a narrow page: the words to look at again and both buttons are there without moving anything inside it.
      const ctx = await b.newContext({ viewport: { width: 356, height: 760 }, deviceScaleFactor: SHOTS ? 3 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
      await p.addInitScript(() => { window.__miniQuality = 0; window.__miniIntro = false; localStorage.setItem('mini:end', JSON.stringify({ k: 'a', go: 1, s: 0, e: 30, d: 1, a: { 0: { r: 1, t: 3 }, 1: { n: 3, x: 1, t: 9, w: ['a', 'b', 'c'] }, 2: { n: 3, x: 1, t: 12, w: ['a', 'b', 'c'] }, 3: { n: 3, x: 1, t: 15, w: ['a', 'b', 'c'] }, 1001: { n: 3, x: 1, t: 19 }, 1002: { n: 3, x: 1, t: 21 }, 1003: { n: 3, x: 1, t: 23 }, 2001: { n: 3, x: 1, t: 29 }, 2002: { n: 3, x: 1, t: 31 }, 2003: { n: 3, x: 1, t: 33 } } })); });
      await p.goto(`${BASE}/test/minigames.html?game=popup&look=adult&share=end&me=Ken&people=Ken&words=${encodeURIComponent('ticket:You buy it.|passport:You show this at the border.|luggage:Your bags and suitcases.|delay:The plane is two hours late.')}`);
      const card = p.locator('.mini-card.is-end'); await card.waitFor(); await p.waitForTimeout(900); if (SHOTS) await p.screenshot({ path: `${SHOTS}/result-narrow.png`, fullPage: true });
      assert.equal(await card.locator('.mini-again li').count(), 3); assert.deepEqual(await wrong(p, '.mini', '.mini-card.is-end button, .mini-card.is-end li, .mini-card.is-end h3'), []);
      assert.deepEqual(await card.evaluate((c) => [c, ...c.querySelectorAll('.mini-again')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.className)), [], 'nothing of the result is out of sight'); await ctx.close();
      return s;
    },
  };
};
