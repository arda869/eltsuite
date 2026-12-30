// Making things on a phone: a map, a chart, a set of cards and a minigame, with real touches. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { drag, fingers, phone, pic, pinch, until, wide } from './phone-files.mjs';

/** A ready-made file of each kind, made by the teacher. */
const made = (s, kinds) => s.p.evaluate(async (kinds) => {
  const { TEMPLATES } = await import('/src/startPages/catalogue.ts'), { makeFromTemplate } = await import('/src/startPages/make.ts'), out = {};
  for (const k of kinds) out[k] = await makeFromTemplate(TEMPLATES[k][0], { uid: 'teacher1', name: 'Arda' });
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
export const phoneMakingJourneys = (axe) => ({ 'Phone making: a map, a chart, a conversation, a game and a set of cards': tools(axe), 'Phone making: a card held, carried and swiped, one list for a set, and Import cards': cards(axe) });
