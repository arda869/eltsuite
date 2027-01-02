// The Add window's Minigames, From My Files: a game the teacher already made goes into a lesson as a copy. Used by test/smoke.mjs.
// OWN_GAMES_SHOTS=<folder> keeps pictures of it.
import { mkdirSync } from 'node:fs';
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pairs = (list) => list.map(([w, c]) => ({ w, c })), words = (n, c) => Array.from({ length: n }, (_, i) => ({ w: 'word' + (i + 1), c: c ? c[i % c.length] : 'clue ' + (i + 1) }));
const settings = { time: 0, lives: 3, shuffle: true, sound: true };
const TRAVEL = {
  game: 'popup', title: '', look: 'simple', settings: { time: 90, lives: 0, shuffle: false, sound: false },
  items: [{ w: 'suitcase', c: 'You pack it.', p: ['media:pic-one'], rich: { w: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'suit' }, { type: 'text', marks: [{ type: 'bold' }], text: 'case' }] }] } }, about: { w0: { alt: 'A red case', words: true } } }, ...pairs([['ticket', 'You show it.'], ['passport', 'It has your photo.'], ['map', 'It shows the way.']])],
  sounds: [{ say: 'suitcase', audioId: 'sound-one', by: 'own' }], aside: { word: { game: 'bridge', items: pairs([['trip', 'A short journey.']]) } },
};
const GAMES = [
  ['og-travel', 'Travel words', TRAVEL], ['og-unit', 'Unit 4 revision', { game: 'track', title: '', items: words(12), settings }], ['og-verbs', 'Irregular verbs', { game: 'ladder', title: '', items: words(15).map((i) => ({ ...i, w: `${i.w} | wrong | not it` })), settings }],
  ['og-parts', 'Parts of speech', { game: 'sort', title: '', items: words(16, ['Noun', 'Verb', 'Adjective', 'Adverb']), settings }], ['og-blank', 'Untitled minigame', { game: 'bridge', title: '', items: pairs([['', ''], ['', '']]), settings }],
];

export async function ownMinigames(s, base, axe, found) {
  let p = s.p; const shots = process.env.OWN_GAMES_SHOTS;
  if (shots) {
    // The same person and data, on a screen with twice the pixels.
    mkdirSync(shots, { recursive: true }); const held = await p.evaluate(() => ({ ...sessionStorage }));
    const c = await s.ctx.browser().newContext({ deviceScaleFactor: 2, storageState: await s.ctx.storageState() }); await c.addInitScript((h) => { for (const [k, v] of Object.entries(h)) if (sessionStorage.getItem(k) === null && !k.includes('faults')) sessionStorage.setItem(k, v); }, held);
    p = await c.newPage();
  }
  await p.setViewportSize({ width: 1366, height: 820 });
  const pic = async (name) => { if (shots) { await p.mouse.move(2, 2); await p.waitForTimeout(700); await p.screenshot({ path: `${shots}/${name}.png` }); } };
  const win = p.getByRole('dialog', { name: 'Add to task', exact: true }), own = win.getByRole('group', { name: 'Your minigames' }), which = win.getByRole('group', { name: 'Which minigames' });
  const card = (t) => own.getByRole('button', { name: `Add ${t.charAt(0).toLowerCase()}${t.slice(1)}` }).or(own.getByRole('button', { name: `Add ${t}` })).first();
  const file = (id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id], id);
  const inTask = () => p.evaluate(() => { const out = []; document.querySelector('.task-editor .ProseMirror')?.editor?.state.doc.descendants((n) => { if (n.type.name === 'miniGame') out.push(JSON.parse(JSON.stringify(n.attrs))); }); return out; });
  const waitGames = async (n) => { for (let i = 0; i < 100; i++) { const g = await inTask(); if (g.length === n) return g; await p.waitForTimeout(100); } throw Error(`The task should have ${n} games, not ${(await inTask()).length}.`); };
  const openAdd = async () => { await p.locator('.task-editor .ProseMirror').first().waitFor(); await p.evaluate(() => { const e = document.querySelector('.task-editor .ProseMirror').editor; e.commands.focus('end'); }); await p.locator('.tb-add').first().click(); await win.waitFor(); };
  const toMine = async () => { await win.getByRole('tab', { name: /^Minigames/ }).click(); await which.getByRole('button', { name: 'From My Files', exact: true }).click(); };
  const lesson = `${base}/class/${s.demo.classId}/lesson/${s.demo.itemId}`;

  // Nothing made yet: the list says how to fill it.
  await p.goto(lesson); await openAdd(); await win.getByRole('tab', { name: /^Minigames/ }).click();
  if (await which.getByRole('button', { name: 'New', exact: true }).getAttribute('aria-pressed') !== 'true') throw Error('Minigames should open on New.');
  await win.getByRole('button', { name: 'Add word bridge', exact: true }).waitFor(); await pic('1-new');
  await which.getByRole('button', { name: 'From My Files', exact: true }).click(); await win.getByText('No minigames in My Files yet.', { exact: false }).waitFor(); await axe(p, 'From My Files, empty', found); await pic('2-empty');

  await p.evaluate(async ({ GAMES, PIC }) => {
    const { db } = await import('/src/lib/firebase.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts'), now = Date.now();
    const put = (id, title, mini, more = {}, i = 0) => setDoc(doc(db, 'sharedDocs', id), { owner: 'teacher1', ownerName: 'Arda', title, kind: 'minigame', mini, path: '', docKey: id, members: {}, memberIds: [], createdAt: now, updatedAt: { toMillis: () => 0 }, order: i, ...more });
    for (const [i, [id, title, mini]] of GAMES.entries()) await put(id, title, mini, {}, i);
    await put('og-shared', 'Ship or sheep', { game: 'safari', title: '', items: [{ w: 'ship', c: 'sheep' }, { w: 'bit', c: 'beat' }], settings: GAMES[1][2].settings }, { owner: 'colleague9', ownerName: 'Ana', members: { teacher1: { role: 'view', name: 'Arda' } }, memberIds: ['teacher1'] });
    await put('og-binned', 'Old holiday words', GAMES[1][2], { deletedAt: now });
    await setDoc(doc(db, 'sharedDocs', 'og-travel', 'media', 'pic-one'), { data: PIC, type: 'image/png', size: 90 });
    await setDoc(doc(db, 'sharedDocs', 'og-travel', 'media', 'sound-one'), { data: 'data:audio/mpeg;base64,AAAA', type: 'audio/mpeg', size: 3, use: 'minigame' });
    await setDoc(doc(db, 'sharedDocs', 'og-lesson'), { owner: 'teacher1', ownerName: 'Arda', title: 'My lesson file', kind: 'lesson', standaloneLesson: true, docKey: 'og-lesson', members: {}, memberIds: [], createdAt: now, updatedAt: now });
    await setDoc(doc(db, 'sharedDocs', 'og-lesson', 'tasks', 'first'), { order: 0, kind: 'task', title: 'New task', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
  }, { GAMES, PIC });

  // They are all there, with how much is in each and its game; a binned one isn't.
  await p.reload(); await openAdd(); await toMine(); await card('Travel words').waitFor();
  await win.getByText('Games you made. A copy goes into this lesson.', { exact: true }).waitFor();
  const told = (await own.locator('.gallery-card').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).sort();
  const want = ['Irregular verbs 15 questions Top prize', 'Parts of speech 16 words Speed sort', 'Ship or sheep 2 words Sound safari', 'Travel words 4 words Pop-ups', 'Unit 4 revision 12 questions Track dash', 'Untitled minigame No words yet Word bridge'];
  if (JSON.stringify(told) !== JSON.stringify(want)) throw Error('The teacher’s games: ' + JSON.stringify(told));
  if (await win.getByRole('button', { name: 'As a learner', exact: true }).count()) throw Error('As a learner has nothing to show for these.');
  await p.waitForFunction(() => [...document.querySelectorAll('[data-own] img')].every((i) => i.naturalWidth)); await axe(p, 'From My Files', found); await pic('3-from-my-files');
  await win.getByRole('button', { name: 'List', exact: true }).click(); await pic('4-list'); await win.getByRole('button', { name: 'Pictures', exact: true }).click();
  if (shots) { await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await pic('5-dark'); await axe(p, 'From My Files, dark', found); await p.evaluate(() => { delete document.documentElement.dataset.theme; }); }
  // In the narrowest window a lesson is made in (a phone shows it, and makes nothing), the choice is there and nothing runs off the side.
  await p.setViewportSize({ width: 641, height: 844 }); await which.getByRole('button', { name: 'New', exact: true }).waitFor(); await card('Travel words').waitFor();
  const off = await win.evaluate((e) => [...e.querySelectorAll('.add-main *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).length); if (off) throw Error('The list runs off the side of a narrow window.');
  await pic('6-narrow'); await p.setViewportSize({ width: 1366, height: 820 });

  // A picture that can't be read: it says so, and nothing goes in. Then again, by keyboard alone.
  const was = (await inTask()).length;
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'sharedDocs/og-travel/media/', count: 9, code: 'unavailable' }])));
  await card('Travel words').click(); await win.getByRole('alert').getByText('We couldn’t add “Travel words”.', { exact: false }).waitFor(); await axe(p, 'From My Files, not added', found); await pic('7-not-added');
  await p.evaluate(() => sessionStorage.removeItem('mockfs-faults')); if ((await inTask()).length !== was) throw Error('A game went in without its picture.');
  await which.getByRole('button', { name: 'From My Files', exact: true }).focus(); await win.getByRole('button', { name: 'List', exact: true }).focus(); await p.keyboard.press('Tab'); await p.keyboard.press('End'); await p.waitForTimeout(100); await p.keyboard.press('Home'); await p.waitForTimeout(100);
  for (let i = 0; i < 8 && !(await p.evaluate(() => document.activeElement?.closest('[data-own="og-travel"]'))); i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100); }
  if (!(await p.evaluate(() => !!document.activeElement?.closest('[data-own="og-travel"]')))) throw Error('The arrow keys should reach every game.');
  await p.keyboard.press('Enter'); await win.waitFor({ state: 'detached' });

  // The whole of it is in the lesson: words, formatting, picture, recording, look, settings and the lists kept aside.
  const check = async (g, space) => {
    const [pid, sid] = [g.mini.items[0].p[0].slice(6), g.mini.sounds[0].audioId];
    if (pid === 'pic-one' || sid === 'sound-one') throw Error('The copy should have its own picture and recording.');
    const back = JSON.parse(JSON.stringify(g.mini).replaceAll(pid, 'pic-one').replaceAll(sid, 'sound-one')), same = (a) => JSON.stringify(a, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
    // And which file it came from, so it can be copied again.
    const from = back.from; if (from?.id !== 'og-travel' || from.title !== 'Travel words' || !(Date.now() - from.at < 120000)) throw Error('The copy should know its file: ' + JSON.stringify(from)); delete back.from;
    if (same(back) !== same({ ...TRAVEL, title: 'Travel words' })) throw Error('The copy isn’t the same game: ' + same(back));
    const media = await p.evaluate(([space, pid, sid]) => { const f = JSON.parse(localStorage.getItem('mockfs')); return [f[`${space}/media/${pid}`]?.data, f[`${space}/media/${sid}`]?.data, f[`${space}/media/${sid}`]?.use]; }, [space, pid, sid]);
    if (media[0] !== PIC || media[1] !== 'data:audio/mpeg;base64,AAAA' || media[2] !== 'minigame') throw Error('Its picture and recording should be with the lesson: ' + JSON.stringify(media));
  };
  let games = await waitGames(was + 1), put = games.find((g) => g.mini.title === 'Travel words'); await check(put, `classes/${s.demo.classId}`);
  await p.waitForTimeout(500); await pic('8-in-the-lesson');
  // Neither changes the other.
  await p.evaluate(() => { const e = document.querySelector('.task-editor .ProseMirror').editor; e.state.doc.descendants((n, pos) => { if (n.type.name === 'miniGame' && n.attrs.mini.title === 'Travel words') e.view.dispatch(e.state.tr.setNodeAttribute(pos, 'mini', { ...n.attrs.mini, items: n.attrs.mini.items.map((i, k) => (k === 1 ? { ...i, w: 'boarding card' } : i)) })); }); });
  if ((await file('og-travel')).mini.items[1].w !== 'ticket') throw Error('A change in the lesson changed the file.');
  await p.evaluate(async () => { const { db } = await import('/src/lib/firebase.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc(db, 'sharedDocs', 'og-travel'), { 'mini.game': 'balloon' }); });
  await p.waitForTimeout(1500); await p.reload(); put = (await waitGames(was + 1)).find((g) => g.mini.title === 'Travel words');
  if (put.mini.game !== 'popup' || put.mini.items[1].w !== 'boarding card') throw Error('The lesson’s copy should be kept as it was changed there: ' + JSON.stringify(put.mini).slice(0, 200));
  await p.evaluate(async () => { const { db } = await import('/src/lib/firebase.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc(db, 'sharedDocs', 'og-travel'), { 'mini.game': 'popup' }); });

  // The search finds one by its name, and Enter adds it. A shared one too.
  await openAdd(); await win.getByRole('searchbox').fill('travel wor'); const hit = win.getByRole('option', { name: 'Add travel words' }).or(win.getByRole('option', { name: 'Add Travel words' })).first();
  await hit.getByText('Pop-ups · 4 words', { exact: true }).waitFor(); await axe(p, 'From My Files, searched', found); await pic('9-search');
  await win.getByRole('searchbox').fill('ship or sheep'); await win.getByRole('option').getByText('Sound safari · 2 words', { exact: true }).waitFor(); await p.keyboard.press('Enter'); await win.waitFor({ state: 'detached' });
  await waitGames(was + 2);
  await openAdd(); await win.getByRole('searchbox').fill('old holiday'); await win.getByText('No matches', { exact: false }).first().waitFor(); if (await win.getByRole('option', { name: /holiday/ }).count()) throw Error('A binned game shouldn’t be found.');

  // The same in a lesson file; a file nobody has named gives no title.
  await p.goto(base + '/doc/og-lesson'); await openAdd(); await toMine(); await card('Travel words').click(); await win.waitFor({ state: 'detached' });
  await check((await waitGames(1))[0], 'users/teacher1'); await openAdd(); await toMine(); await card('Untitled minigame').click(); await win.waitFor({ state: 'detached' });
  if (!(await waitGames(2)).some((g) => g.mini.game === 'bridge' && g.mini.title === '')) throw Error('A game with no name should have no title.');
  await p.waitForTimeout(500); await pic('10-lesson-file');
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/unavailable/.test(e)));
  return s;
}
