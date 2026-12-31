// Minigames: its start page and a minigame's own page. Used by test/smoke.mjs.
const mini = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id], id);
const idOf = (p) => p.url().split('/doc/')[1].split(/[?#]/)[0];
const sideways = async (p, where) => { const x = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (x > 1) throw Error(`${where} scrolls sideways by ${x} px.`); };
const SIZES = [[1440, 900], [390, 844], [320, 568], [844, 390], [667, 375]];

/** A new game opens with sample words. Cleared, it is an empty one with no name. */
const fresh = async (p) => { await p.getByRole('button', { name: 'Clear the samples', exact: true }).click(); await p.locator('.mini-sample').waitFor({ state: 'detached' }); await p.waitForFunction(() => /^Untitled minigame( \(\d+\))?$/.test(document.querySelector('.dp-title')?.value)); };

export async function minigamesHome(s, base, axe, found) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
  // From the apps grid, between Resource Hub and People, and from Search.
  await p.goto(base + '/'); await p.getByRole('button', { name: 'All apps', exact: true }).click();
  const apps = await p.getByRole('menu', { name: 'All apps' }).getByRole('menuitem').allInnerTexts(), at = apps.findIndex((t) => t.trim() === 'Minigames');
  if (apps[at - 1]?.trim() !== 'Resource Hub' || apps[at + 1]?.trim() !== 'Surveys') throw Error('Minigames should be after Resource Hub and before Surveys: ' + apps.join(', '));
  await p.keyboard.press('Escape'); await p.keyboard.press('ControlOrMeta+k'); await p.locator('.sp-input').fill('word bridge');
  // The game's own name finds the game, which opens the Minigames app on the games of its kind.
  await p.waitForFunction(() => document.querySelector('.sp-title')?.textContent === 'Word bridge'); await p.keyboard.press('Enter'); await p.waitForURL('**/minigames?game=bridge');
  await p.getByText('No minigames yet', { exact: true }).waitFor(); await axe(p, 'Minigames, empty', found);
  // One tile for every game, each with its own picture, the word sets after them.
  const groups = await p.evaluate(async () => (await import('/src/minigames/model.ts')).miniGroups().map((g) => ({ name: g.name, games: g.games.map((x) => x.name) })));
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(150); await sideways(p, `Minigames at ${width} by ${height}`);
    // On a phone they are in the sheet that Make opens, one group under the other.
    if (await p.locator('.pho-main').count()) {
      if (!await p.locator('.pho-sheet').count()) await p.locator('.pho-main').click(); const sheet = p.locator('.pho-sheet'); await sheet.waitFor();
      for (const g of groups) {
        const cards = sheet.getByRole('region', { name: g.name, exact: true }).locator('li'); await p.waitForFunction((n) => [...document.querySelectorAll('.pho-sheet section')].find((x) => x.getAttribute('aria-label') === n)?.querySelectorAll('img').length, g.name);
        for (const li of await cards.all()) await li.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
        const seen = await cards.evaluateAll((l) => l.map((e) => ({ name: e.querySelector('b').textContent, pic: e.querySelector('img')?.naturalWidth ?? 0 }))); if (seen.map((t) => t.name).join() !== g.games.join() || seen.some((t) => !t.pic)) throw Error(`At ${width} px the sheet should have the games, with their pictures: ${JSON.stringify(seen)}`);
      }
      await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); continue;
    }
    for (const g of groups) {
    if (groups.length > 1) await p.getByRole('group', { name: 'Kinds of game' }).getByRole('button', { name: g.name, exact: true }).click();
    const games = g.games;
    // Another kind's pictures are asked for when its tab opens.
    await p.waitForFunction((n) => { const all = [...document.querySelectorAll('.mk-cards > li')].slice(0, n).map((e) => e.querySelector('img')); return all.length === n && all.every((i) => i?.naturalWidth); }, games.length, { timeout: 15000 }).catch(() => {});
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
  if (await p.getByLabel('Word 1', { exact: true }).innerText() !== 'library') throw Error('The word set’s words should be in the game.');
  const made = await mini(p, idOf(p)); if (made.kind !== 'minigame' || made.mini.game !== 'bridge' || made.mini.items.length !== 8 || made.title !== 'Around town') throw Error('The file should be the word set: ' + JSON.stringify(made).slice(0, 300));
  // Speed sort calls its second column a group.
  await p.goto(base + '/minigames'); await p.getByRole('button', { name: '+ New minigame', exact: true }).click(); await p.getByRole('menuitem', { name: /^Speed sort/ }).click(); await p.waitForURL('**/doc/*');
  await p.getByLabel('Group 1', { exact: true }).waitFor(); await p.getByRole('tab', { name: 'Words and groups', exact: true }).waitFor();
  // The list says which game and how many words; rename, copy, delete and undo.
  await p.goto(base + '/minigames'); const row = (t) => p.locator('.af-row', { hasText: t }), menu = (t, item) => p.getByRole('button', { name: `More for ${t}`, exact: true }).click().then(() => p.getByRole('menuitem', { name: item, exact: true }).click());
  await row('Around town').getByText('Word bridge · 8 words').waitFor(); await row('Can you count it?').getByText('Speed sort · 12 words').waitFor();
  await menu('Around town', 'Rename'); await p.getByRole('dialog').or(p.getByRole('alertdialog')).last().getByRole('textbox').fill('Town race'); await p.keyboard.press('Enter'); await row('Town race').waitFor();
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
  // It opens with samples; cleared, it says what the game needs, and takes you to the words.
  await fresh(p);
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
  await p.reload(); await p.getByLabel('Word 1', { exact: true }).waitFor(); if (await p.getByLabel('Word 1', { exact: true }).innerText() !== 'lamp') throw Error('The words should be there after a reload.');
  // Every size: the game is whole and as large as the space, the settings open over it and nothing runs off the screen.
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(400); await sideways(p, `The file at ${width} by ${height}`);
    const r = await p.evaluate(() => { const b = document.querySelector('.mini-stage').getBoundingClientRect(), bar = document.querySelector('.dp-bar').getBoundingClientRect(); return { w: b.width, h: b.height, off: b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.top < bar.bottom - 1, bar: bar.height, spill: [...document.querySelectorAll('.dp-bar *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length }; });
    if (r.off || r.spill || r.bar > 66 || r.w * r.h < (width > 1100 ? 0.35 : 0.7) * width * (height - r.bar)) throw Error(`The game at ${width} by ${height}: ${JSON.stringify(r)}`);
    if (width <= 1100) {
      // On a phone they are a sheet from the button at the foot; wider, a pane from the handle at the edge.
      const phone = width <= 640; await p.getByRole('button', { name: phone ? 'Game settings' : 'Show the game settings', exact: true }).click(); const w = p.getByLabel('Word 1', { exact: true }); await w.waitFor(); await p.waitForTimeout(350);
      const pane = await p.locator(phone ? '.side-sheet' : '.task-side.folds').boundingBox(); if (pane.x < 0 || pane.x + pane.width > width + 1 || pane.y + pane.height > height + 1) throw Error(`The settings at ${width} by ${height} run off the screen: ${JSON.stringify(pane)}`);
      await axe(p, `A minigame’s words, ${width} by ${height}`, found); await p.getByRole('button', { name: phone ? 'Close' : 'Close game settings', exact: true }).click();
    }
  }
  s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/unavailable/.test(e)));
  return s;
}

/** Typing a list: Tab goes from box to box, one paste is one step to undo, nothing moves, and another game keeps what it can't use. */
export async function minigameTyping(s, base) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
  const open = async (name) => { await p.goto(base + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name }).click(); await p.waitForURL('**/doc/*'); };
  const at = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label')), on = (label) => p.waitForFunction((l) => document.activeElement?.getAttribute('aria-label') === l, label).catch(async () => { throw Error(`The focus should be in ${label}, not ${await at()}.`); });
  const paste = (label, text) => p.getByLabel(label, { exact: true }).evaluate((e, text) => { const d = new DataTransfer(); d.setData('text/plain', text); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
  const words = async () => (await mini(p, idOf(p)))?.mini.items.filter((i) => i.w || i.c).map((i) => i.w + '|' + i.c).join(' / '), has = async (want) => { for (let n = 0; n < 60; n++) { if (await words() === want) return; await p.waitForTimeout(100); } throw Error(`The list should be “${want}”, not “${await words()}”.`); };
  await open(/^Pop-ups/); await fresh(p); await p.getByRole('button', { name: 'Add words', exact: true }).click(); await on('Word 1');
  const top = await p.getByLabel('Word 2', { exact: true }).evaluate((e) => e.getBoundingClientRect().top);
  for (const t of ['lamp', 'It gives light.', 'desk']) { await p.keyboard.type(t, { delay: 5 }); await p.keyboard.press('Tab'); }
  await on('Clue 2'); await has('lamp|It gives light. / desk|');
  await p.getByText('1 word has no clue, so it won’t be in the game.', { exact: true }).waitFor();
  if (Math.abs(await p.getByLabel('Word 2', { exact: true }).evaluate((e) => e.getBoundingClientRect().top) - top) > 1) throw Error('The boxes moved while typing.');
  await p.keyboard.press('Shift+Tab'); await on('Word 2');
  // The picture button is a Right arrow away, at the end of the row's last box.
  await p.keyboard.press('Tab'); await p.keyboard.press('ArrowRight'); if (!(await p.evaluate(() => document.activeElement?.matches('.mini-pic, .mini-x')))) throw Error('The Right arrow should go to the row’s buttons, not ' + await at());
  await p.keyboard.press('Escape'); await on('Clue 2');
  // Pasted with dashes: every line in, and one Ctrl+Z takes all of it back.
  await p.getByLabel('Word 3', { exact: true }).click(); await paste('Word 3', 'ice-cream - It is cold.\nlunch - At 12:30.\nrug – It lies on the floor.');
  const all = 'lamp|It gives light. / desk| / ice-cream|It is cold. / lunch|At 12:30. / rug|It lies on the floor.'; await has(all);
  await p.keyboard.press('ControlOrMeta+z'); await has('lamp|It gives light. / desk|'); await p.keyboard.press('ControlOrMeta+y'); await has(all);
  // A quiz: the word game has the right answer, and changing back has every answer again.
  await open(/^Top prize/); await fresh(p); await p.getByLabel('Question, question 1', { exact: true }).click();
  for (const t of ['He … up at seven.', 'gets', 'get', 'getting', 'is get']) { await p.keyboard.type(t); await p.keyboard.press('Tab'); } await on('Question, question 2');
  const quiz = 'gets | get | getting | is get|He … up at seven.'; await has(quiz);
  const game = async (name) => { await p.getByRole('tab', { name: 'Game', exact: true }).click(); await p.getByRole('radio', { name }).check({ force: true }); };
  await game(/^Pop-ups/); await has('gets|He … up at seven.'); await game(/^Speed sort/); await has('gets|'); await p.getByText('Speed sort needs a group for each word.', { exact: false }).waitFor(); await game(/^Top prize/); await has(quiz);
  // What to change in a Bug hunt stands in whole lines, not a word a line.
  await p.goto(base + '/minigames'); await p.getByRole('group', { name: 'Kinds of game' }).getByRole('button', { name: /^Sentence/ }).click(); await p.locator('.mk-cards').getByRole('button', { name: /^Bug hunt/ }).click(); await p.waitForURL('**/doc/*'); await fresh(p); await p.getByLabel('Correct sentence 1', { exact: true }).or(p.locator('.mini-words [data-part="w"]').first()).first().click();
  for (const t of ['I go home.', 'I go home.']) { await p.keyboard.type(t); await p.keyboard.press('Tab'); }
  const line = p.locator('.mini-wrong li').first(); await line.waitFor(); const tall = await line.evaluate((e) => ({ h: e.getBoundingClientRect().height, line: parseFloat(getComputedStyle(e).lineHeight) || 20 }));
  if (process.env.MINI_SHOTS) await p.screenshot({ path: `${process.env.MINI_SHOTS}/bugs.png` });
  if (tall.h > tall.line * 3.5) throw Error(`A note under the sentences is ${tall.h} px tall.`);
  return s;
}

/** A game’s link: the teacher turns it on, somebody without an account plays, the teacher sees the score. */
export async function minigameLink(s, base, axe, found) {
  const p = s.p; await p.setViewportSize({ width: 1440, height: 900 }); await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await p.goto(base + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name: /^Pop-ups/ }).click(); await p.waitForURL('**/doc/*');
  const id = idOf(p), share = async () => { await p.locator('.dp-share').click(); await p.getByRole('menuitem', { name: 'Share a link to play…', exact: true }).click(); };
  // Without words there is nothing to share yet.
  await fresh(p);
  await share(); const turnOn = p.getByRole('button', { name: 'Turn on the link', exact: true }); await turnOn.waitFor(); if (!(await turnOn.isDisabled())) throw Error('A game without words can’t have a link.');
  const words = [['lamp', 'It gives light.'], ['desk', 'You work at this.'], ['shelf', 'You put books on this.']];
  await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await p.getByLabel('Word 1', { exact: true }).click();
  for (const t of words.flat()) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
  await p.getByLabel('Title of the game').or(p.locator('input.dp-title')).first().fill('Rooms at home'); await p.keyboard.press('Enter');
  await p.getByRole('tab', { name: 'Link', exact: true }).click(); await axe(p, 'A minigame’s link, off', found);
  // The server can't be reached: it says so and nothing changes. Then it is on, with the words just typed.
  await p.evaluate(() => localStorage.setItem('mock.minigameLinkFails', '1')); await turnOn.click(); await p.getByText('We couldn’t turn the link on.', { exact: false }).waitFor();
  await p.evaluate(() => localStorage.removeItem('mock.minigameLinkFails')); await turnOn.click();
  const box = p.getByLabel('Link to play', { exact: true }); await box.waitFor(); const url = await box.inputValue();
  if (!/\/g\/[2-9a-z]{12}$/.test(url)) throw Error('The link should be a short one: ' + url);
  await p.getByRole('button', { name: 'Copy link', exact: true }).click(); await p.getByRole('button', { name: 'Link copied', exact: true }).waitFor();
  if (await p.evaluate(() => navigator.clipboard.readText()) !== url) throw Error('Copy link should copy the link.');
  await p.getByText('No scores yet.', { exact: false }).waitFor(); await axe(p, 'A minigame’s link, on', found);
  const cut = await p.locator('.mini-link .btn').evaluateAll((l) => l.filter((e) => { const t = document.createRange(); t.selectNodeContents(e); return t.getBoundingClientRect().width > e.clientWidth; }).map((e) => e.textContent)); if (cut.length) throw Error('These buttons are narrower than their words: ' + cut);

  // Somebody without an account, on a phone either way up and on a computer.
  const g = await s.ctx.newPage(); await g.addInitScript(() => { sessionStorage.setItem('mockuid', ''); window.__miniPlain = true; });
  await g.setViewportSize({ width: 390, height: 844 }); await g.goto(url); const nick = g.getByLabel('Nickname', { exact: true }); await nick.waitFor();
  if (!/Rooms at home/.test(await g.locator('h1').innerText()) || !/don’t use your full name/.test(await g.locator('main').innerText())) throw Error('The page should name the game and ask for no full name.');
  if (/Teacher One|teacher@/.test(await g.locator('body').innerText())) throw Error('The page should not say whose game it is.');
  for (const [width, height] of SIZES) {
    await g.setViewportSize({ width, height }); await g.waitForTimeout(100); await sideways(g, `The nickname page at ${width} by ${height}`);
    const b = await g.getByRole('button', { name: 'Go to the game', exact: true }).boundingBox(); if (b.y + b.height > height) throw Error(`The button is under the edge at ${width} by ${height}.`);
  }
  await axe(g, 'A minigame’s nickname page', found); await g.setViewportSize({ width: 390, height: 844 });
  const go = () => g.getByRole('button', { name: 'Go to the game', exact: true }).click();
  await go(); await g.getByText('Type a nickname.', { exact: true }).waitFor(); await nick.fill('shit'); await go(); await g.getByText('Choose a different nickname.', { exact: true }).waitFor();
  await nick.fill('Mia'); await go();
  const play = async (first) => {
    await g.getByRole('button', { name: first, exact: true }).click(); let slip = first === 'Play';
    for (let n = 0; n < 60; n++) {
      if (await g.getByRole('button', { name: 'Play again', exact: true }).isVisible()) return;
      // The clue is read and answered in one go, so the next clue can't come in between on a slow machine.
      const answer = (wrong) => g.evaluate(({ words, wrong }) => {
        const clue = document.querySelector('.mini-plate')?.innerText ?? '', word = words.find(([, c]) => clue.includes(c))?.[0], say = wrong ? words.find(([w]) => word && w !== word)?.[0] : word;
        const b = say && document.querySelector(`button[data-point='${say}']`); if (!b || b.disabled) return false; b.click(); return true;
      }, { words, wrong });
      if (slip) slip = !(await answer(true)); else await answer(false);
      await g.waitForTimeout(150);
    }
    throw Error('The game never ended.');
  };
  await play('Play'); await g.getByText('Your teacher can see your score.', { exact: true }).waitFor(); await axe(g, 'A minigame’s result, from a link', found);
  for (const [width, height] of SIZES) { await g.setViewportSize({ width, height }); await g.waitForTimeout(100); await sideways(g, `The game from a link at ${width} by ${height}`); const r = await g.locator('.mini-stage').boundingBox(); if (width < 900 && (r.width < width || r.height < height)) throw Error(`On a phone the game should have the whole screen: ${JSON.stringify(r)} at ${width} by ${height}`); }
  // A score that can't be sent says so, and goes with Try again, once.
  await g.evaluate(() => localStorage.setItem('mock.minigamePlayFails', 'finish')); await play('Play again'); await g.getByText('We couldn’t send your score.', { exact: false }).waitFor();
  await g.evaluate(() => localStorage.removeItem('mock.minigamePlayFails')); await g.getByRole('button', { name: 'Try again', exact: true }).click(); await g.getByText('Your teacher can see your score.', { exact: true }).waitFor();
  if (await g.evaluate(() => [...Object.values(sessionStorage), ...Object.entries(localStorage).filter(([k]) => !/^mock/.test(k)).map(([, v]) => v)].join().includes('Mia'))) throw Error('The nickname should not be kept in the browser.');

  // The teacher sees them without doing anything.
  const scores = p.getByRole('region', { name: 'Scores', exact: true }); await scores.getByText('Played 2 times').waitFor();
  if (await scores.locator('tbody tr').count() !== 2 || !/Mia/.test(await scores.locator('tbody').innerText()) || await scores.locator('.mini-missed li').count() !== 1) throw Error('The scores should be there, with the word missed: ' + await scores.innerText());
  await scores.getByText('These scores don’t count as marks.', { exact: false }).waitFor(); await axe(p, 'A minigame’s scores', found);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await sideways(p, 'The link on a phone'); await p.setViewportSize({ width: 1440, height: 900 });

  // On paper: a black code 20 mm wide, that opens the link, with the address under it.
  await s.ctx.addInitScript(() => { window.print = () => {}; }); const [out] = await Promise.all([s.ctx.waitForEvent('page'), p.getByRole('button', { name: 'Print the QR code', exact: true }).click()]);
  await out.locator('.page .qr-block svg').waitFor({ timeout: 20000 });
  const paper = await out.evaluate(() => { const c = document.querySelector('.page .qr-code').getBoundingClientRect(); return { mm: c.width / 96 * 25.4, text: document.querySelector('.page .qr-block').innerText, pages: document.querySelectorAll('.page').length, svg: document.querySelector('.page .qr-code svg').outerHTML }; });
  if (Math.abs(paper.mm - 20) > 0.6 || paper.pages !== 1 || !paper.text.includes(url.replace(/^https?:\/\//, '')) || /Sign in/.test(paper.text) || !/#000000/.test(paper.svg)) throw Error('The printed code: ' + JSON.stringify({ ...paper, svg: '' }));
  await out.close();
  // A game in a lesson prints the same way: its code is made when the lesson prints, and stands where the game is.
  const lesson = await p.evaluate(async (docId) => {
    const { miniPaperBlock, miniPaperCodes } = await import('/src/minigames/share.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const sounds = await miniPaperCodes([{ id: 'g1', title: 'Rooms at home', place: { classId: 'c', itemId: 'i', taskId: 't', gameId: 'g1' } }]);
    const html = worksheetHtml('A lesson', [{ kind: 'task', task: { title: '', instructions: 'Play the game.', blocks: [miniPaperBlock('g1', 'Rooms at home')], answers: [], marks: 0 } }], { header: true, key: false, qr: false, sounds });
    const left = JSON.parse(localStorage.getItem('mockfs')); return { html, url: sounds.g1.url, share: Object.values(left).some((x) => x?.key === 'class/c/i/t/g1' && x.code), docId };
  }, id);
  if (!lesson.share || !lesson.html.includes(lesson.url.replace(/^https?:\/\//, '')) || !lesson.html.includes('Scan to play')) throw Error('A lesson’s game should print a code of its own.');

  // Deleting the scores, then turning the link off: it stops at once and the scores stay until they are deleted.
  const box2 = p.getByRole('alertdialog').or(p.getByRole('dialog')).last();
  await p.getByRole('button', { name: 'Turn off the link', exact: true }).click(); await box2.getByText('You can’t undo this.', { exact: false }).waitFor(); await box2.getByRole('button', { name: 'Turn off the link', exact: true }).click();
  await turnOn.waitFor(); await scores.getByText('Played 2 times').waitFor();
  await play('Play again'); await g.getByText('Your teacher has closed this game, so your score wasn’t sent.', { exact: true }).waitFor();
  await g.reload(); await g.getByText('We couldn’t find this game', { exact: true }).waitFor(); await g.getByText('Ask your teacher for a new link.', { exact: true }).waitFor(); await axe(g, 'A minigame’s link that is off', found);
  await p.getByRole('button', { name: 'Delete the scores', exact: true }).click(); await box2.getByRole('button', { name: 'Delete the scores', exact: true }).click(); await scores.waitFor({ state: 'detached' });
  await turnOn.click(); await box.waitFor(); if (await box.inputValue() === url) throw Error('A link turned on again should be a new one.');
  await g.close(); s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/unavailable|not-found|invalid-argument/.test(e)));
  return s;
}
