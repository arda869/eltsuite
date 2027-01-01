// Making things on a phone: a map, a chart, a set of cards and a minigame, with real touches. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { drag, fingers, phone, pic, pinch, until, wide } from './phone-files.mjs';

/** A ready-made file of each kind, made by the teacher. Maps and charts have no start page any more: theirs are files made before. */
const made = (s, kinds) => s.p.evaluate(async (kinds) => {
  const { TEMPLATES } = await import('/src/startPages/catalogue.ts'), { makeFromTemplate } = await import('/src/startPages/make.ts'), out = {};
  const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { CHART_PRESETS, MAP_PRESETS } = await import('/src/figures/figureTemplates.ts'), before = { maps: ['map', MAP_PRESETS], charts: ['chart', CHART_PRESETS] };
  for (const k of kinds) out[k] = before[k] ? await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, before[k][0], 'Made before', '', { tool: { figure: structuredClone(before[k][1][0].figure) } }) : await makeFromTemplate(TEMPLATES[k][0], { uid: 'teacher1', name: 'Arda' });
  return out;
}, kinds);
const open = async (d, BASE, id, ready) => { await d.goto(`${BASE}/doc/${id}`); await d.locator(ready).first().waitFor({ timeout: 60000 }); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' }); };
const tools = (axe) => async (s, BASE) => {
  await s.p.goto(`${BASE}/files`); await s.p.locator('body').waitFor();
  const ids = await made(s, ['maps', 'charts', 'talks', 'minigames', 'flashcards']);
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark'], [320, 568], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), foot = d.locator('.phone-foot'), more = d.getByRole('button', { name: 'More', exact: true });
    for (const [kind, what] of [['maps', 'map'], ['charts', 'chart']]) {
      await open(d, BASE, ids[kind], '.xt-figure canvas'); assert.equal(await d.getByText('larger screen').count(), 0); await wide(d, `a ${what} ${at}`);
      await fingers(d, '.dp-bar', `the top line of a ${what} ${at}`); await fingers(d, '.phone-foot', `the foot of a ${what} ${at}`); await axe(d, `A ${what} file ${at}`); await pic(d, `${what}-${w}`);
      await foot.getByRole('button', { name: `Edit ${what}` }).tap(); const w2 = d.getByRole('dialog', { name: `Edit ${what}` }); await w2.waitFor(); await d.waitForTimeout(400);
      assert.ok(!(await d.evaluate(() => /INPUT|TEXTAREA/.test(document.activeElement?.tagName))), `the keyboard comes up before the ${what} was seen ${at}`); await axe(d, `Editing a ${what} ${at}`); await pic(d, `${what}-edit-${w}`);
      if (what === 'map') {
        // Two fingers make the map larger, and put nothing on it, whichever tool is on. What can be drawn is in one row.
        const size = w2.locator('.dz-map-zoom > span'), undo = w2.getByRole('button', { name: 'Undo', exact: true });
        await w2.locator('.dz-map-pen').first().tap(); await w2.locator('.dz-map-center').scrollIntoViewIfNeeded(); await d.waitForTimeout(300); const c = await w2.locator('.dz-map-center').boundingBox(); await pinch(d, c.x + c.width / 2, c.y + c.height / 2, 60, 130); await d.waitForTimeout(400); assert.ok(parseInt(await size.innerText(), 10) > 160, `two fingers don’t make the map larger ${at}`);
        assert.equal(await w2.getByText('Click the starting point').or(w2.getByText('Tap the starting point')).count(), 1, `two fingers put a point on the map ${at}`); assert.ok(await undo.isDisabled());
        for (const k of [.3, .6]) await d.touchscreen.tap(c.x + c.width * k, c.y + c.height * .6); await w2.getByRole('button', { name: 'Finish line' }).tap(); assert.ok(!(await undo.isDisabled()), `a line isn’t drawn ${at}`); await undo.tap();
      }
      if (what === 'chart') { assert.equal(await w2.getByText('pie chart', { exact: false }).count(), 0); const box = w2.getByRole('textbox', { name: 'Title', exact: true }); await box.fill(`Coffee ${w}`); }
      await d.goBack(); await w2.waitFor({ state: 'detached' }); assert.match(d.url(), new RegExp(ids[kind]));
      if (what === 'chart') await until(d, `the chart isn’t kept ${at}`, () => d.evaluate(async ([id, name]) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); return JSON.stringify((await getDoc(doc(db, 'sharedDocs', id))).data() ?? '').includes(name); }, [ids[kind], `Coffee ${w}`]));
      await more.tap(); for (const name of ['Add to a lesson…', 'Print', 'Download']) await d.getByRole('menuitem', { name, exact: true }).waitFor(); await d.goBack(); await d.locator('.ctx-menu').waitFor({ state: 'detached' });
    }
    // A conversation: the page is its settings, and what learners get opens over it.
    await open(d, BASE, ids.talks, '.xt-form'); assert.equal(await d.locator('.xt-see').count(), 0); await fingers(d, '.dp-bar', `the top line of a conversation ${at}`);
    await foot.getByRole('button', { name: 'As a learner' }).tap(); const seen = d.getByRole('dialog', { name: 'As a learner' }); await seen.getByRole('button', { name: 'Start speaking' }).waitFor(); await axe(d, `A conversation as a learner ${at}`);
    await seen.getByRole('radio', { name: 'Feedback' }).tap(); await seen.locator('.xt-task').waitFor(); await d.goBack(); await seen.waitFor({ state: 'detached' }); await d.locator('.xt-form').waitFor();
    // A minigame's Play is on the screen whichever way the phone is held, and its name is ready to change, with no menu over it.
    await open(d, BASE, ids.minigames, '.mini-go'); await d.waitForTimeout(600); await fingers(d, '.mini-go', `Play ${at}`, true);
    await d.locator('.dp-bar .dp-title').tap(); await d.waitForTimeout(500); assert.equal(await d.locator('.ctx-menu').count(), 0, `a menu lies over the name ${at}`);
    assert.ok(await d.evaluate(() => { const e = document.activeElement; return e.classList.contains('dp-title') && e.selectionStart === e.selectionEnd; }), `the name isn’t ready to be changed ${at}`);
    // Back from practising goes to the set, never out of it.
    await open(d, BASE, ids.flashcards, '.fl-rows .fl-row'); await foot.getByRole('button', { name: 'Practise' }).tap(); await d.locator('.fl-full').waitFor(); await fingers(d, '.fl-full-h', `the top of Practise ${at}`);
    await d.goBack(); await d.locator('.fl-full').waitFor({ state: 'detached' }); assert.match(d.url(), new RegExp(ids.flashcards)); await d.locator('.fl-rows .fl-row').first().waitFor();
    assert.equal(await d.getByRole('menubar').count(), 0, `a computer’s menus ${at}`); await d.context().close();
  }
};
/** A finger that rests on the page, and moves on to `to` when there is one. */
async function rest(p, x, y, ms, to) {
  const cdp = await p.context().newCDPSession(p), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x, y }]); await p.waitForTimeout(ms);
  if (to) for (let i = 1; i <= 12; i++) { await send('touchMove', [{ x, y: y + ((to - y) * i) / 12 }]); await p.waitForTimeout(16); }
  await send('touchEnd', []);
}
const cards = (axe) => async (s, BASE) => {
  await s.p.goto(`${BASE}/files`); await s.p.locator('body').waitFor();
  for (const [w, h, scheme] of [[390, 844], [360, 740, 'dark'], [844, 390]]) {
    const { flashcards: id } = await made(s, ['flashcards']), at = `at ${w} px`, d = await phone(s, w, h, scheme), rows = d.locator('.fl-row[data-card]'), words = () => rows.locator('.is-word').allInnerTexts(), more = d.getByRole('button', { name: 'More', exact: true }), menu = d.locator('.ctx-menu');
    await open(d, BASE, id, '.fl-rows .fl-row'); await fingers(d, '.dp-bar', `the top line of a set ${at}`); await axe(d, `A set of cards ${at}`);
    const was = await words(), box = (n) => rows.nth(n).boundingBox();
    // The empty place beside a word is the card, not a picture's search.
    const b = await box(1); await d.touchscreen.tap(b.x + b.width * .55, b.y + 20); await d.waitForTimeout(400); assert.equal(await d.locator('.wn').count(), 0, `a tap beside a word opens a picture ${at}`);
    await d.reload(); await rows.first().waitFor({ timeout: 60000 }); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });
    // Held, a card shows its menu, with its own word over it.
    const c = await box(1); await rest(d, c.x + 40, c.y + 20, 700); await menu.waitFor(); await d.getByRole('heading', { name: was[1], exact: true }).waitFor(); await d.getByRole('menuitem', { name: 'Duplicate' }).waitFor(); await axe(d, `A card’s menu ${at}`); await d.goBack(); await menu.waitFor({ state: 'detached' });
    // ••• on the card that is open has the same menu: holding is never the only way.
    await rows.nth(1).locator('.is-word').tap(); await d.getByRole('button', { name: `More for ${was[1]}`, exact: true }).tap(); await d.getByRole('menuitem', { name: 'Duplicate' }).waitFor(); await d.goBack(); await menu.waitFor({ state: 'detached' });
    await d.reload(); await rows.first().waitFor({ timeout: 60000 }); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });
    // Carried down over the next one, it goes after that; Undo is in •••.
    const [from, to] = [await box(0), await box(1)]; await rest(d, from.x + 60, from.y + 20, 420, to.y + to.height * .6);
    const moved = [was[1], was[0], ...was.slice(2)]; await until(d, `the card isn’t carried ${at}`, async () => String(await words()) === String(moved)); assert.equal(await menu.count(), 0);
    await more.tap(); await menu.waitFor(); await fingers(d, '.ctx-menu header', `the top of ••• ${at}`); await axe(d, `The one list of a set ${at}`); await pic(d, `set-more-${w}`);
    for (const name of ['Find a word', 'Import cards…', 'Show in class', 'Voice…', 'Print…']) await d.getByRole('menuitem', { name, exact: true }).waitFor();
    await d.getByRole('menuitem', { name: 'Undo', exact: true }).tap(); await until(d, `Undo doesn’t put it back ${at}`, async () => String(await words()) === String(was));
    // Every way to practise is a second list; Back is the first one, then the set.
    await more.tap(); await d.getByRole('menuitem', { name: /^Every way to practise/ }).tap(); await d.getByRole('menuitem', { name: 'Match', exact: true }).waitFor(); await d.goBack(); await d.getByRole('menuitem', { name: 'Find a word', exact: true }).waitFor(); await d.goBack(); await menu.waitFor({ state: 'detached' }); assert.match(d.url(), new RegExp(id));
    // To the left: Picture, Duplicate and Delete, and Delete has Undo.
    const r = await box(1); await drag(d, [r.x + r.width - 60, r.x + r.width - 240], r.y + 40, r.y + 40); await d.locator('.row-swipe').getByRole('button', { name: 'Delete' }).tap();
    await until(d, `the card isn’t deleted ${at}`, async () => !(await words()).includes(was[1])); await d.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(d, `it doesn’t come back ${at}`, async () => String(await words()) === String(was));
    // Next adds the word and goes on to its meaning, then to the next word.
    const type = d.getByRole('textbox', { name: 'Type a word' }); await type.tap(); await d.keyboard.type('window'); assert.equal(await d.getByText(/\b(Tab|Enter)\b/).filter({ visible: true }).count(), 0, `a key a phone doesn’t have is named ${at}`);
    await d.keyboard.press('Enter'); await until(d, `the meaning isn’t next ${at}`, () => d.evaluate(() => document.activeElement?.closest('[data-part=meaning]'))); await d.keyboard.type('Glass in a wall.'); await d.keyboard.press('Enter');
    await until(d, `the next word isn’t next ${at}`, () => d.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Type a word')); await rows.filter({ hasText: 'Glass in a wall.' }).waitFor();
    // Import: the box and what was found; how it is split only when asked.
    await d.evaluate(() => document.activeElement.blur()); await more.tap(); await d.getByRole('menuitem', { name: /^Import cards/ }).tap(); const win = d.locator('.fi-dialog'); await win.waitFor(); assert.equal(await win.getByRole('radio').count(), 0);
    await win.getByLabel('Cards to import').fill('take off - leave the ground\nlook after - take care of'); await win.getByText('2 cards to add').waitFor(); assert.ok(!(await win.locator('th').allInnerTexts()).includes('Pronunciation'), 'a meaning goes to the pronunciation');
    const split = win.getByRole('button', { name: /^Not right/ }); await split.tap(); await win.getByRole('radio', { name: /^Dash/, checked: true }).waitFor(); await axe(d, `Import cards ${at}`); await pic(d, `import-${w}`); await split.tap();
    await win.getByRole('button', { name: 'Add 2 cards' }).tap(); await win.waitFor({ state: 'detached' }); await until(d, `the cards aren’t added ${at}`, async () => (await words()).includes('look after')); await wide(d, `a set ${at}`); await d.context().close();
  }
};
// The start pages have your own files first and Make in the corner. An activity in the Hub shows its page soon, and what can be done with it at the foot.
const starts = (axe) => async (s, BASE) => {
  await s.p.goto(`${BASE}/files`); await s.p.locator('body').waitFor(); await s.p.evaluate(async () => (await import('/test/hub-home-seed.ts')).seedHubHome());
  await made(s, ['minigames', 'talks']);
  for (const [w, h, scheme] of [[390, 844], [320, 568, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), make = d.locator('.pho-main'), sheet = d.locator('.pho-sheet.mks'), ready = () => d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });
    const first = async (path, row) => { await d.goto(BASE + path); await d.locator(row).first().waitFor({ timeout: 60000 }); await ready(); assert.equal(await d.locator('.mk-make, .fbs').count(), 0, `cards stand over your files ${at}`); if (h > 600) assert.ok((await d.locator(row).first().boundingBox()).y < 420, `your files are far down ${path} ${at}`); await wide(d, `${path} ${at}`); await make.tap(); await sheet.waitFor(); await d.waitForTimeout(400); };
    await first('/minigames', '.af-row, .af-table [data-sel]'); for (const name of ['Words', 'Or start from a template']) await sheet.getByRole('heading', { name, exact: true }).waitFor(); await axe(d, `Make a minigame ${at}`); await pic(d, `make-game-${w}`);
    await d.goBack(); await sheet.waitFor({ state: 'detached' }); assert.match(d.url(), /\/minigames$/);
    await make.tap(); await sheet.getByRole('button', { name: /^Word bridge/ }).first().tap(); await d.waitForURL(/\/doc\//, { timeout: 60000 }); await d.locator('.phone-foot').waitFor({ timeout: 60000 });
    await first('/language-feedback', '.af-row, .af-table [data-sel]'); for (const name of [/^Writing/, /^A conversation/, /^Pronunciation/]) assert.ok((await sheet.locator('.mks-way').filter({ hasText: name }).boundingBox()).height >= 44); await axe(d, `Make a task ${at}`); await pic(d, `make-task-${w}`);
    await sheet.locator('.mks-way').filter({ hasText: /^A conversation/ }).tap(); await d.locator('.xt-form').waitFor({ timeout: 60000 }); assert.match(d.url(), /\/doc\//);

    await d.goto(`${BASE}/resource-hub`); await d.locator('.hb-card h3 button').first().waitFor({ timeout: 60000 }); await ready(); await d.locator('.hb-card h3 button').first().tap(); const win = d.locator('.hb-pv'), page = win.locator('.hb-pv-left'); await win.waitFor(); await page.locator('img.hb-pv-page').first().waitFor({ timeout: 60000 });
    if (h > 600) assert.ok((await page.boundingBox()).y < 400, `the page of an activity is far down ${at}`);
    const small = await win.locator('button:visible').evaluateAll((l) => l.map((e) => [e.getAttribute('aria-label') || e.innerText, e.getBoundingClientRect(), parseFloat(getComputedStyle(e, '::before').height) || 0]).filter(([, r, room]) => Math.max(r.height, room) < 43.5).map(([n]) => n)); assert.deepEqual(small, [], `small buttons in an activity ${at}`); await wide(d, `an activity ${at}`); await axe(d, `An activity ${at}`);
    await win.getByRole('radio', { name: 'As a learner' }).tap(); await page.and(d.locator('.is-learner')).waitFor(); assert.equal(await win.getByText('With a keyboard').count(), 0); await win.getByRole('radio', { name: 'Paper', exact: true }).tap();
    const more = win.getByRole('button', { name: /^More for/ }), row = (name) => d.getByRole('menuitem', { name, exact: true });
    await more.tap(); for (const name of ['Download PDF', 'Save', 'Copy link']) await row(name).waitFor(); await row('Save').tap(); await d.locator('.ctx-menu').waitFor({ state: 'detached' }); await more.tap(); await row('Remove from Saved').tap(); await d.locator('.ctx-menu').waitFor({ state: 'detached' });
    await win.locator('.phone-foot').getByRole('button', { name: 'Add to a class' }).tap(); const add = d.getByRole('dialog').last(); await d.waitForTimeout(600); assert.notEqual(await add.evaluate((e) => e.classList.contains('hb-pv')), true); await d.goBack(); await d.waitForTimeout(600); assert.equal(await win.count(), 1, `Back from adding leaves the activity ${at}`);
    await d.goBack(); await win.waitFor({ state: 'detached' }); assert.match(d.url(), /\/resource-hub/); await d.context().close();
  }
};
// The script of a sound kept as a link: its words, who says them and when, in one column.
const script = (axe) => async (s, BASE) => {
  await s.p.goto(`${BASE}/files`); await s.p.locator('body').waitFor();
  const id = await s.p.evaluate(async () => (await import('/src/lib/archive.ts')).saveLink('user:teacher1', 'https://media.example/a.mp3', { title: 'Station news', script: [{ who: 'Anna', text: 'The train is late.', t: 0 }, { who: 'Ben', text: 'How late is the train to York today?', t: 3 }] }));
  for (const [w, h, scheme] of [[390, 844], [320, 568, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), page = d.locator('.se-page'), line = page.getByRole('textbox', { name: 'Line 2', exact: true });
    await d.goto(`${BASE}/media/recording/x?class=user:teacher1&media=${id}`); await line.waitFor({ timeout: 60000 }); await d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' }); assert.equal(await d.getByText('bigger screen').count(), 0); assert.ok(!(await d.locator('kbd').count()));
    await wide(d, `a script ${at}`); assert.deepEqual(await page.locator('.se-rows button, .se-tools button').evaluateAll((l) => l.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 || r.right > innerWidth; }).map((b) => b.getAttribute('aria-label') || b.innerText)), [], `small buttons in a script ${at}`); await axe(d, `Script and timing ${at}`); await pic(d, `script-${w}`);
    await line.fill(`How late is it, ${w}?`); await page.getByRole('button', { name: 'Save', exact: true }).tap(); await d.waitForURL(/\/media$/);
    await until(d, `the words aren’t kept ${at}`, () => d.evaluate(async ([id, w]) => JSON.stringify(await (await import('/src/lib/archive.ts')).loadTeacherManifest('user:teacher1', id)).includes(`How late is it, ${w}?`), [id, w])); await d.context().close();
  }
};
/** A phone's keyboard: it takes 300 px while a field that wants it has the cursor. */
const keyboard = (d) => d.addInitScript(() => {
  const vv = window.visualViewport, writes = (e) => !!e && e.getAttribute('inputmode') !== 'none' && (e.isContentEditable || e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && /^(text|search|)$/.test(e.type)));
  Object.defineProperty(vv, 'height', { get: () => (writes(document.activeElement) ? innerHeight - 300 : innerHeight) });
  for (const t of ['focusin', 'focusout']) addEventListener(t, () => setTimeout(() => vv.dispatchEvent(new Event('resize')), 30), true);
});
/** The text tools of a minigame's words: over the keyboard, each choice in a sheet, and the keyboard back after it. */
const wordTools = (axe) => async (s, BASE) => {
  const ids = await made(s, ['minigames']), d = await phone(s, 390, 844), sheet = d.locator('.tool-sheet'), row = d.locator('.mini-tools-row'), tool = (name) => row.getByRole('button', { name, exact: true }), clue = d.getByLabel('Clue 1', { exact: true });
  await keyboard(d); await open(d, BASE, ids.minigames, '.mini-go'); await d.getByRole('button', { name: 'Game settings' }).tap(); await clue.waitFor();
  const word = async (keys = 'Shift+Control+ArrowLeft') => { await clue.tap({ position: { x: 20, y: 14 } }); await row.waitFor(); await d.keyboard.press('Control+a'); await d.keyboard.type('You cut bread'); await d.waitForTimeout(150); await d.keyboard.press(keys); await d.waitForTimeout(150); };
  const has = (q, words = 'bread') => until(d, `no ${q}`, async () => (await clue.locator(q).allInnerTexts()).some((t) => t.includes(words)));
  await word(); await fingers(d, '.mini-tools-row', 'the text tools of a word'); await axe(d, 'The text tools of a minigame on a phone'); await pic(d, 'word-tools');
  await tool('Bold').tap(); await has('strong'); assert.equal(await tool('Bold').getAttribute('aria-pressed') ?? 'true', 'true');
  await word(); await tool('Text colour').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await axe(d, 'Text colour on a phone'); await pic(d, 'word-colour'); await sheet.getByRole('radio', { name: 'Red' }).tap(); await has('[data-tc=red]'); await sheet.waitFor({ state: 'detached' }); await row.waitFor();
  await word(); await tool('Highlight').tap(); await sheet.getByRole('radio', { name: 'Green' }).tap(); await has('mark[data-color=green]'); await sheet.waitFor({ state: 'detached' });
  await word(); await tool('Grammar').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await axe(d, 'Grammar on a phone'); await sheet.getByRole('button', { name: '?', exact: true }).tap(); await has('.pr-gl');
  // A sheet that stays for the next choice: Back closes it, not the settings, and the keyboard is there again.
  await word(); await tool('Pronunciation').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await axe(d, 'Pronunciation on a phone'); await pic(d, 'word-sounds'); await wide(d, 'Pronunciation'); await sheet.getByTitle('Rising').or(sheet.getByRole('button', { name: 'Rising' })).first().tap(); await has('[data-t=rise]'); await sheet.getByRole('button', { name: 'Main stress' }).tap(); await has('[data-l=main]'); await d.goBack(); await sheet.waitFor({ state: 'detached' }); await clue.waitFor(); await row.waitFor();
  // Linking joins a chosen word to the next one, and never takes its place.
  await word(); await tool('Pronunciation').tap(); await sheet.getByRole('button', { name: /Long pause/ }).tap(); await until(d, 'no pause', async () => (await clue.locator('[data-k=stop]').count()) === 1); assert.match(await clue.innerText(), /You cut bread/); await d.goBack(); await sheet.waitFor({ state: 'detached' });
  await word('Shift+Control+ArrowLeft'); await d.keyboard.press('Shift+Control+ArrowLeft'); await tool('Pronunciation').tap(); await sheet.getByTitle('Linking: turn‿off').tap(); await until(d, 'no link', async () => (await clue.locator('[data-k=link]').count()) === 1); assert.match((await clue.innerText()).replace(/\s+/g, ''), /^Youcut‿?bread$/);
  await d.context().close();
};
/** The same in a set of cards: its bar, with the same tools and sheets. */
const cardTools = (axe) => async (s, BASE) => {
  const ids = await made(s, ['flashcards']);
  for (const [w, h] of [[390, 844], [320, 640]]) {
    const d = await phone(s, w, h), at = `at ${w} px`, sheet = d.locator('.tool-sheet'), row = d.locator('.fl-tools'), tool = (name) => row.getByRole('button', { name, exact: true }), rows = d.locator('.fl-row[data-card]'), field = rows.first().locator('[data-part=word]'), up = () => d.evaluate(() => document.documentElement.hasAttribute('data-keyboard'));
    await keyboard(d); await open(d, BASE, ids.flashcards, '.fl-rows .fl-row');
    const word = async () => { if (await field.count()) await field.tap({ position: { x: 12, y: 12 } }); else await rows.first().locator('.is-word').tap({ position: { x: 12, y: 12 } }); await field.waitFor(); await row.waitFor(); await d.keyboard.press('Control+a'); await d.waitForTimeout(150); };
    const has = (q) => until(d, `no ${q} ${at}`, async () => (await field.locator(q).count()) > 0), back = async (what) => { await sheet.waitFor({ state: 'detached' }); await until(d, `the keyboard isn’t back after ${what} ${at}`, up); assert.match(d.url(), new RegExp(ids.flashcards)); };
    await word(); assert.deepEqual(await row.locator('button:visible').evaluateAll((all) => all.filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44).map((b) => b.getAttribute('aria-label') || b.textContent)), [], `small tools ${at}`); await wide(d, at); await axe(d, `The text tools of a card ${at}`); await pic(d, `card-tools-${w}`);
    await tool('Bold').tap(); await has('strong');
    for (const [name, choice, q] of [['Text colour', 'Red', '[data-tc=red]'], ['Highlight', 'Green', 'mark[data-color=green]']]) { await word(); await tool(name).tap(); await sheet.waitFor(); await until(d, `the keyboard is over ${name} ${at}`, async () => !(await up())); await d.waitForTimeout(400); assert.deepEqual(await sheet.locator('.hl-swatches > button').evaluateAll((all) => all.filter((b) => { const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return [[-21, 0], [21, 0], [0, -21], [0, 21]].some(([i, j]) => document.elementFromPoint(x + i, y + j) !== b); }).map((b) => b.getAttribute('aria-label'))), [], `small colours in ${name} ${at}`); await axe(d, `${name} for a card ${at}`); await pic(d, `card-${q.includes('tc') ? 'colour' : 'highlight'}-${w}`); await sheet.getByRole('radio', { name: choice }).tap(); await has(q); await back(name); }
    await word(); await tool('Grammar').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await wide(d, `Grammar ${at}`); await axe(d, `Grammar for a card ${at}`); await pic(d, `card-grammar-${w}`); await sheet.getByRole('button', { name: '?', exact: true }).tap(); await has('.pr-gl'); if (await sheet.count()) await d.goBack(); await back('Grammar');
    await word(); await tool('Pronunciation').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await wide(d, `Pronunciation ${at}`); await axe(d, `Pronunciation for a card ${at}`); await pic(d, `card-sounds-${w}`); await sheet.getByRole('button', { name: 'Main stress' }).tap(); await has('[data-l=main]'); await d.goBack(); await back('Pronunciation');
    // A detail in the card’s settings is over the same one bar, in sight above it.
    if (w === 390) {
      await d.evaluate((id) => { const all = JSON.parse(localStorage.mockfs), k = `sharedDocs/${id}`; all[k].flash = { ...all[k].flash, fields: [['word', 'Word'], ['meaning', 'Meaning'], ['example', 'Example'], ['notes', 'Notes']].map(([id, name]) => ({ id, name, type: 'text' })) }; localStorage.mockfs = JSON.stringify(all); }, ids.flashcards);
      await d.reload(); await d.getByRole('button', { name: 'Card settings' }).tap(); const notes = d.getByRole('textbox', { name: 'Notes', exact: true }), pane = d.getByRole('dialog', { name: 'Card settings' }); await notes.tap(); await row.waitFor(); await d.keyboard.type('Sharp'); await d.waitForTimeout(500); await d.keyboard.press('Control+a'); await d.waitForTimeout(150);
      assert.equal(await d.locator('.instr-bar:visible').count(), 0, 'two bars of tools'); assert.ok(await notes.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + 12, r.bottom - 6)) && r.bottom < document.querySelector('.fl-tools').getBoundingClientRect().top; }), 'the words being written are out of sight'); await axe(d, 'A detail in a card’s settings'); await pic(d, 'card-detail');
      await tool('Highlight').tap(); await sheet.getByRole('radio', { name: 'Green' }).tap(); await notes.locator('mark').waitFor(); await back('Highlight in the settings'); await tool('Pronunciation').tap(); await sheet.waitFor(); await d.waitForTimeout(400); await d.goBack(); await back('Pronunciation in the settings'); await pane.waitFor();
    }
    await d.context().close();
  }
};

export const phoneMakingJourneys = (axe) => ({
  'Phone making: bold, colour, highlight, grammar and pronunciation in a minigame’s word': wordTools(axe), 'Phone making: colours, grammar and pronunciation in a set of cards': cardTools(axe), 'Phone making: a map, a chart, a conversation, a game and a set of cards': tools(axe), 'Phone making: Make in the corner, and an activity in the Hub': starts(axe), 'Phone making: the script of a linked sound': script(axe), 'Phone making: a card held, carried and swiped, one list for a set, and Import cards': cards(axe) });
