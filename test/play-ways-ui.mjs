// How a game can be played, on every screen where a teacher chooses one: the Minigames start page and its menu, on a
// computer and on a phone, the Add window and the settings of a game. Used by test/smoke.mjs. PLAY_WAYS_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const BOTH = ['On their own', 'Pairs or groups'], ALL = [...BOTH, 'Against the computer'], TABLE = [...BOTH, 'Whole class', 'Against the computer'], SHARED = ['Pairs or groups', 'Whole class'];
/** The words a screen reader has for these ways, a comma between them. */
const said = (ways) => ways.join(', ');
const squash = (t) => (t ?? '').replace(/\s+/g, ' ').trim();

export async function playWaysUi(s, base, axe, found) {
  const p = s.p, shots = process.env.PLAY_WAYS_SHOTS; if (shots) mkdirSync(shots, { recursive: true });
  const pic = async (q, name) => { if (shots) { await q.waitForTimeout(1200); await q.screenshot({ path: `${shots}/${name}.png` }); } };
  const waysOf = async (q, name) => squash(await q.locator('.mk-cards .mk-card', { hasText: name }).first().locator('.play-ways').textContent());
  const kind = (q, name) => q.getByRole('group', { name: 'Kinds of game' }).getByRole('button', { name, exact: true }).click();
  await p.setViewportSize({ width: 1366, height: 820 });

  // The start page: under each game's name. A ready-made set says only what is in it.
  await p.goto(base + '/minigames'); await p.locator('.mk-card').first().waitFor();
  assert.equal(await waysOf(p, 'Word bridge'), said(ALL));
  assert.equal(await p.locator('.mk-kinds button').count(), 4, 'Only the kinds of game stand above the games');
  await kind(p, 'Sounds and speaking'); assert.equal(await waysOf(p, 'Hot potato'), 'Pairs or groups');
  await kind(p, 'Classroom games'); assert.equal(await waysOf(p, 'Noughts and crosses'), said(ALL)); assert.equal(await waysOf(p, 'Odd one out'), said(ALL));
  assert.equal(await p.locator('.mk-cards .play-ways').count(), 3, 'The three games, not the sets');
  const over = await p.locator('.mk-cards .play-ways > span').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().right > x.closest('li').getBoundingClientRect().right + 1).length);
  assert.equal(over, 0, 'The words stay inside their card'); await axe(p, 'The Minigames start page, how each game is played', found); await pic(p, '1-start');
  // The menu: said after the name, which stays the name alone.
  await p.getByRole('button', { name: 'New minigame' }).click(); const row = p.getByRole('menuitem', { name: 'Noughts and crosses', exact: true }); await row.waitFor();
  assert.equal(squash(await row.evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent)), said(ALL));
  assert.ok(await p.locator('.ctx-menu').evaluate((m) => m.scrollWidth <= m.clientWidth), 'Every row fits in the menu'); await axe(p, 'The New minigame menu', found); await pic(p, '2-menu'); await p.keyboard.press('Escape');

  // A phone, light and dark: the page is no wider than the screen, and the sheet has the words under the names.
  for (const colorScheme of ['light', 'dark']) {
    const c = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme, storageState: await s.ctx.storageState() });
    try {
      const held = await p.evaluate(() => ({ ...sessionStorage })); await c.addInitScript((h) => { for (const [k, v] of Object.entries(h)) if (sessionStorage.getItem(k) === null) sessionStorage.setItem(k, v); }, held);
      const f = await c.newPage(); await f.goto(base + '/minigames');
      const make = f.getByRole('button', { name: 'Make', exact: true }); await make.waitFor();
      assert.ok(await f.evaluate(() => document.documentElement.scrollWidth <= 390 && window.innerWidth === 390), 'The page is wider than the phone'); await axe(f, `Minigames on a phone, ${colorScheme}`, found); await pic(f, `3-phone-${colorScheme}`);
      await make.click(); const sheet = f.locator('.pho-sheet'), card = (name) => sheet.locator('.mk-card', { hasText: name }).first(); await card('Word bridge').waitFor(); await f.waitForTimeout(600);
      for (const [name, ways] of [['Word bridge', said(ALL)], ['Odd one out', said(ALL)], ['Hot potato', 'Pairs or groups']]) assert.equal(squash(await card(name).locator('.play-ways').textContent()), ways);
      const out = await sheet.locator('.play-ways > span').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().right > x.closest('li').getBoundingClientRect().right + 1).length); assert.equal(out, 0, 'The words stay inside their card');
      const at = await card('Word bridge').evaluate((e) => ({ name: e.querySelector('b').getBoundingClientRect().bottom, ways: e.querySelector('.play-ways').getBoundingClientRect().top })); assert.ok(at.ways >= at.name - 1, 'On a phone the words go under the name: ' + JSON.stringify(at));
      await axe(f, `Make a minigame on a phone, ${colorScheme}`, found); await pic(f, `4-phone-menu-${colorScheme}`);
    } finally { await c.close(); }
  }

  // The Add window: one look for who takes part, on every card that says it.
  await p.goto(`${base}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await p.locator('.task-editor .ProseMirror').first().waitFor();
  await p.evaluate(() => document.querySelector('.task-editor .ProseMirror').editor.commands.focus('end')); await p.locator('.tb-add').first().click();
  const win = p.getByRole('dialog', { name: 'Add to task', exact: true }), card = (name) => win.getByRole('button', { name, exact: true }), told = async (name) => squash(await card(name).locator('.play-ways').textContent());
  await win.getByRole('tab', { name: /^Games and puzzles/ }).click();
  for (const n of ['Add go fish', 'Add battleships', 'Add secret picture']) assert.equal(await told(n), said(TABLE), n);
  assert.equal(await told('Add dominoes'), said(BOTH)); assert.equal(await told('Add taboo'), said(SHARED)); assert.equal(await told('Add sealed bids'), 'Whole class');
  assert.equal(await win.locator('.add-tag').filter({ hasText: /^(Pairs or groups|Whole class|On their own)$/ }).count(), 0, 'Nobody is said as a grey label'); await axe(p, 'The Add window, games and puzzles', found); await pic(p, '5-add');
  // A card with kinds: each kind says its own ways.
  await win.getByRole('button', { name: /^Taboo: choose from/ }).click(); const kindSaid = (name) => win.locator('.gallery-cell', { hasText: name }).locator('.play-ways').textContent().then(squash);
  assert.equal(await kindSaid('Taboo cards'), said(SHARED)); assert.equal(await kindSaid('Back to the board'), 'Whole class'); await axe(p, 'The kinds of Taboo', found); await pic(p, '5b-kinds');
  await win.getByRole('tab', { name: /^Communicative/ }).click(); assert.equal(await told('Add class survey'), said(SHARED)); assert.equal(await told('Add find someone who'), 'Whole class'); await pic(p, '5c-communicative');
  await win.getByRole('tab', { name: /^Minigames/ }).click(); assert.equal(await told('Add hot potato'), 'Pairs or groups');
  assert.match(squash(await card('Add noughts and crosses').evaluate((e) => e.getAttribute('aria-describedby').split(' ').map((i) => document.getElementById(i)?.textContent).join(' '))), /^On their own, Pairs or groups, Against the computer/);
  await win.getByRole('button', { name: 'List', exact: true }).click(); assert.equal(await told('Add odd one out'), said(ALL)); await axe(p, 'The Add window, minigames as a list', found); await pic(p, '6-list'); await win.getByRole('button', { name: 'Pictures', exact: true }).click();
  // The settings of a game say it for the game that is chosen, and follow the choice.
  await card('Add noughts and crosses').click(); const line = p.locator('.mini-line .play-ways'); await line.waitFor(); assert.equal(squash(await line.textContent()), said(ALL));
  await p.getByRole('radio', { name: 'Hot potato' }).check({ force: true }); await p.waitForFunction(() => document.querySelector('.mini-line .play-ways')?.textContent === 'Pairs or groups'); await pic(p, '7-change');
}
