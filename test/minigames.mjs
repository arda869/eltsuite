// Minigames: its start page and a minigame's own page. Used by test/smoke.mjs.
const mini = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id], id);
const idOf = (p) => p.url().split('/doc/')[1].split(/[?#]/)[0];
const sideways = async (p, where) => { const x = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (x > 1) throw Error(`${where} scrolls sideways by ${x} px.`); };
const SIZES = [[1440, 900], [390, 844], [320, 568], [844, 390], [667, 375]];

export async function minigamesHome(s, base, axe, found) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
  // From the apps grid, between Resource Hub and People, and from Search.
  await p.goto(base + '/'); await p.getByRole('button', { name: 'All apps', exact: true }).click();
  const apps = await p.getByRole('menu', { name: 'All apps' }).getByRole('menuitem').allInnerTexts(), at = apps.findIndex((t) => t.trim() === 'Minigames');
  if (apps[at - 1]?.trim() !== 'Resource Hub' || apps[at + 1]?.trim() !== 'People') throw Error('Minigames should be after Resource Hub and before People: ' + apps.join(', '));
  await p.keyboard.press('Escape'); await p.keyboard.press('ControlOrMeta+k'); await p.locator('.sp-input').fill('word bridge');
  await p.waitForFunction(() => document.querySelector('.sp-title')?.textContent === 'Minigames'); await p.keyboard.press('Enter'); await p.waitForURL('**/minigames');
  await p.getByText('No minigames yet', { exact: true }).waitFor(); await axe(p, 'Minigames, empty', found);
  // One tile for every game, each with its own picture, the word sets after them.
  const groups = await p.evaluate(async () => (await import('/src/minigames/model.ts')).miniGroups().map((g) => ({ name: g.name, games: g.games.map((x) => x.name) })));
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(150); await sideways(p, `Minigames at ${width} by ${height}`);
    for (const g of groups) {
    if (groups.length > 1) await p.getByRole('group', { name: 'Kinds of game' }).getByRole('button', { name: g.name, exact: true }).click();
    const games = g.games;
    const tiles = await p.locator('.mk-cards > li').evaluateAll((l) => l.map((e) => ({ name: e.querySelector('b').textContent, pic: e.querySelector('img')?.naturalWidth ?? 0, shape: (() => { const r = e.querySelector('.mk-tile').getBoundingClientRect(); return r.width / r.height; })() })));
    if (tiles.slice(0, games.length).some((t, i) => t.name !== games[i] || !t.pic || Math.abs(t.shape - 4 / 3) > 0.03)) throw Error(`At ${width} px the tiles should be the games, with 4:3 pictures: ${JSON.stringify(tiles)}`);
    if (tiles.length < games.length) throw Error(`At ${width} px every game should be in the row: ${tiles.length} of ${games.length}.`);
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  // A word set, made from More templates: its game, its words and its name.
  await p.getByRole('button', { name: 'More templates', exact: true }).click();
  const win = p.getByRole('dialog', { name: 'More templates' }); await win.locator('.mk-grid .mk-card', { hasText: 'Around town' }).click();
  await win.getByRole('button', { name: 'Make this minigame', exact: true }).click(); await p.waitForURL('**/doc/*');
  await p.getByLabel('Word 1', { exact: true }).waitFor();
  if (await p.getByLabel('Word 1', { exact: true }).inputValue() !== 'library') throw Error('The word set’s words should be in the game.');
  const made = await mini(p, idOf(p)); if (made.kind !== 'minigame' || made.mini.game !== 'bridge' || made.mini.items.length !== 8 || made.title !== 'Around town') throw Error('The file should be the word set: ' + JSON.stringify(made).slice(0, 300));
  // Speed sort calls its second column a group.
  await p.goto(base + '/minigames'); await p.getByRole('button', { name: '+ New minigame', exact: true }).click(); await p.getByRole('menuitem', { name: /^Speed sort/ }).click(); await p.waitForURL('**/doc/*');
  await p.getByLabel('Group 1', { exact: true }).waitFor(); await p.getByRole('tab', { name: 'Words and groups', exact: true }).waitFor();
  // The list says which game and how many words; rename, copy, delete and undo.
  await p.goto(base + '/minigames'); const row = (t) => p.locator('.af-row', { hasText: t }), menu = (t, item) => p.getByRole('button', { name: `More for ${t}`, exact: true }).click().then(() => p.getByRole('menuitem', { name: item, exact: true }).click());
  await row('Around town').getByText('Word bridge · 8 words').waitFor(); await row('Untitled minigame').getByText('Speed sort · No words yet').waitFor();
  await menu('Around town', 'Rename…'); await p.getByRole('dialog').or(p.getByRole('alertdialog')).last().getByRole('textbox').fill('Town race'); await p.keyboard.press('Enter'); await row('Town race').waitFor();
  await menu('Town race', 'Make a copy'); await row('Town race (copy)').getByText('Word bridge · 8 words').waitFor();
  await menu('Town race (copy)', 'Delete'); await row('Town race (copy)').waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Undo', exact: true }).click(); await row('Town race (copy)').waitFor();
  await p.getByRole('button', { name: 'Cards', exact: true }).click(); await p.locator('.af-card .fh-prev.img img').first().waitFor(); await axe(p, 'Minigames as cards', found);
  await p.getByRole('button', { name: 'A list', exact: true }).click(); await axe(p, 'Minigames', found);
  return s;
}

export async function minigameFile(s, base, axe, found) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(base + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name: /^Maze run/ }).click(); await p.waitForURL('**/doc/*');
  const id = idOf(p), saved = (f, arg) => p.waitForFunction(([id, f, arg]) => new Function('m', 'arg', 'return ' + f)(JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id], arg), [id, f, arg]);
  // Empty: it says what the game needs, and takes you to the words.
  await p.getByText('Maze run needs 4 words, each with a clue.').waitFor(); await axe(p, 'A new minigame', found);
  await p.getByRole('button', { name: 'Add words', exact: true }).click(); await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Word 1');
  // Typing alone fills it: Enter goes on to the clue, then to the next word.
  for (const t of ['lamp', 'It gives light.', 'desk', 'You work at this.']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
  await p.getByText('You have 2.').waitFor();
  await p.getByLabel('Word 3', { exact: true }).evaluate((e) => { const d = new DataTransfer(); d.setData('text/plain', 'shelf\tYou put books on this.\nrug\tIt lies on the floor.\nmirror\tYou see yourself in this.'); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await p.getByLabel('Word 5', { exact: true }).waitFor(); await saved('m.mini.items.length === 5 && m.mini.items[4].w === "mirror"');
  await p.locator('.mini-needs').waitFor({ state: 'detached' });
  // Delete one, and undo.
  await p.getByRole('button', { name: 'Delete word 1', exact: true }).click(); await saved('m.mini.items[0].w === "desk"');
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await saved('m.mini.items[0].w === "lamp" && m.mini.items.length === 5');
  // The game's own settings; the title is the file's name.
  await p.getByRole('tab', { name: 'Game', exact: true }).click(); await p.getByRole('radio', { name: /^Pop-ups/ }).check({ force: true }); await saved('m.mini.game === "popup"');
  await p.getByRole('switch', { name: 'Sound', exact: true }).click(); await saved('m.mini.settings.sound === false');
  await p.getByLabel('Title of the game').fill('Rooms race'); await p.keyboard.press('Enter'); await saved('m.title === "Rooms race"');
  if (await p.locator('.dp-title').first().inputValue() !== 'Rooms race') throw Error('The bar should have the same name as the settings.');
  await axe(p, 'A minigame’s settings', found);
  if (/\bSav(ing|ed)\b/.test(await p.locator('body').innerText())) throw Error('Nothing should say Saving or Saved.');
  // It can't be saved: it says so, keeps the work, and Try again saves it.
  await p.evaluate((id) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'update', path: 'sharedDocs/' + id, count: 9, code: 'unavailable' }])), id);
  await p.getByRole('switch', { name: 'Shuffle the words', exact: true }).click(); await p.getByText('Your work is still here.', { exact: false }).waitFor();
  await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
  await p.getByRole('button', { name: 'Try again', exact: true }).click(); await saved('m.mini.settings.shuffle === false'); await p.getByText('Your work is still here.').waitFor({ state: 'detached' });
  await p.reload(); await p.getByLabel('Word 1', { exact: true }).waitFor(); if (await p.getByLabel('Word 1', { exact: true }).inputValue() !== 'lamp') throw Error('The words should be there after a reload.');
  // Every size: the game is whole and as large as the space, the settings open over it and nothing runs off the screen.
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(400); await sideways(p, `The file at ${width} by ${height}`);
    const r = await p.evaluate(() => { const b = document.querySelector('.mini-stage').getBoundingClientRect(), bar = document.querySelector('.dp-bar').getBoundingClientRect(); return { w: b.width, h: b.height, off: b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.top < bar.bottom - 1, bar: bar.height, spill: [...document.querySelectorAll('.dp-bar *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length }; });
    if (r.off || r.spill || r.bar > 66 || r.w * r.h < (width > 1100 ? 0.35 : 0.7) * width * (height - r.bar)) throw Error(`The game at ${width} by ${height}: ${JSON.stringify(r)}`);
    if (width <= 1100) {
      await p.getByRole('button', { name: 'Show the game settings', exact: true }).click(); const w = p.getByLabel('Word 1', { exact: true }); await w.waitFor(); await p.waitForTimeout(350);
      const pane = await p.locator('.task-side.folds').boundingBox(); if (pane.x < 0 || pane.x + pane.width > width + 1 || pane.y + pane.height > height + 1) throw Error(`The settings at ${width} by ${height} run off the screen: ${JSON.stringify(pane)}`);
      await axe(p, `A minigame’s words, ${width} by ${height}`, found); await p.getByRole('button', { name: 'Close game settings', exact: true }).click();
    }
  }
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/unavailable/.test(e)));
  return s;
}
