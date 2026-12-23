// Media Editor: one app for recordings and videos (SOW-017).
import assert from 'node:assert/strict';
import { wav, savedSound } from './recording-editor.mjs';

const pathOf = (p) => p.evaluate(() => location.pathname + location.search + location.hash);
const item = (p, name) => p.getByRole('menuitem', { name, exact: true });
const row = (p, name) => p.locator('.af-row', { hasText: name });
const count = (p, label) => p.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: new RegExp('^' + label) }).innerText().then((t) => Number(t.replace(/\D/g, '')));
const titles = (p) => p.locator('.af-row .af-t b').allInnerTexts();

// Recordings, a finished video and videos being made, one of them the project of the finished one.
async function seed(p, demo) {
  const cafe = await savedSound(p, demo);
  const rest = await p.evaluate(async (bytes) => {
    const { saveSound, archiveAdd } = await import('/src/lib/archive.ts');
    const { saveProject } = await import('/src/video/library.ts');
    const { createShare } = await import('/src/lib/sharing.ts');
    const { blankProject } = await import('/src/video/model.ts');
    const fire = await import('/test/mock/firestore.ts');
    const home = 'user:teacher1', blob = new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });
    const add = async (kind, name, duration, script) => {
      const { mediaId } = await saveSound(home, blob, { title: name, script, duration, video: kind === 'video' }, () => {});
      return archiveAdd('teacher1', { kind, name, folder: '', tags: [], size: blob.size, home: { classId: home, mediaId }, script, duration });
    };
    await add('audio', 'Weather report', 65, []);
    const film = await add('video', 'Market tour', 84, []);
    const project = (title, text) => {
      const v = blankProject(); v.title = title;
      if (text) v.tracks[0].clips.push({ id: 'c1', asset: '', at: 0, in: 0, out: 7, gain: 1, speed: 1, opacity: 1, fit: 'contain', x: 0, y: 0, scale: 1, fadeIn: 0, fadeOut: 0, text });
      return v;
    };
    await saveProject('teacher1', 'p1', project('School trip', 'Meet at the crossroads'));
    await saveProject('teacher1', 'p2', project('Untouched video', ''));
    await saveProject('teacher1', 'file-' + film, project('Market tour', 'Fresh pomegranates'));
    const share = { owner: 't2', ownerName: 'Noor', kind: 'media', mode: 'people', people: ['teacher1'], src: { archiveId: 'x' } };
    const add2 = (id, title, kind) => fire.setDoc(fire.doc({}, 'shares', id), { ...share, title, archive: { kind, name: title, duration: 30 }, at: Date.now(), updated: Date.now() });
    void createShare;
    await add2('sh1', 'Noor’s interview', 'audio'); await add2('sh2', 'Noor’s photo', 'image');
    return { film };
  }, [...wav(1)]);
  return { cafe, ...rest };
}

export async function oneList(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const made = await seed(p, demo);
  await p.goto(`${base}/media`); await row(p, 'Weather report').waitFor();
  assert.match(await p.title(), /^Media Editor · ELT Suite$/);
  const before = { all: await count(p, 'All'), rec: await count(p, 'Recordings'), vid: await count(p, 'Videos') };
  assert.equal(before.all, before.rec + before.vid);
  // One row for a finished video and its project; the two being made have rows of their own.
  assert.equal(before.vid, 3);
  assert.match(await row(p, 'At the café').innerText(), /Recording · Script with Anna and Waiter[\s\S]*0:06/);
  assert.match(await row(p, 'Weather report').innerText(), /No script yet[\s\S]*1:05/);
  assert.match(await row(p, 'Market tour').innerText(), /Video[\s\S]*1:24/);
  assert.match(await row(p, 'School trip').innerText(), /Video · Being made · 1 clip on 1 track[\s\S]*0:07/);
  // As cards, a video shows a screen with a play mark and a recording its sound wave.
  await p.getByRole('button', { name: 'Cards', exact: true }).click();
  for (const [name, art, other] of [['Market tour', '.fh-video', '.fh-wave'], ['School trip', '.fh-video', '.fh-wave'], ['Weather report', '.fh-wave', '.fh-video']]) {
    const card = p.locator('.af-card', { hasText: name }).first(); await card.locator(art).waitFor(); assert.equal(await card.locator(other).count(), 0, name);
  }
  await p.getByRole('button', { name: 'A list', exact: true }).click(); await row(p, 'School trip').waitFor();
  assert.equal(await row(p, 'School trip').locator('a').getAttribute('href'), '/media/video/p1');
  assert.equal(await row(p, 'Market tour').locator('a').getAttribute('href'), `/media/video/file-${made.film}`);
  assert.equal(await row(p, 'At the café').locator('a').getAttribute('href'), `/media/recording/${made.cafe.id}`);
  await axe(p, 'Media Editor list', out);

  // The filter is in the address and remembered.
  await p.getByRole('radio', { name: /^Videos/ }).click();
  assert.equal(await pathOf(p), '/media?show=videos');
  assert.deepEqual((await titles(p)).sort(), ['Market tour', 'School trip', 'Untouched video']);
  await p.reload(); await row(p, 'School trip').waitFor(); assert.equal(await row(p, 'Weather report').count(), 0);
  await p.goto(`${base}/media`); await row(p, 'School trip').waitFor(); assert.equal(await row(p, 'Weather report').count(), 0, 'the filter is remembered on this computer');
  await p.goto(`${base}/media?show=recordings`); await row(p, 'Weather report').waitFor(); assert.equal(await row(p, 'School trip').count(), 0);
  await p.getByRole('radio', { name: /^Recordings/ }).press('ArrowLeft'); await row(p, 'School trip').waitFor();
  assert.equal(await p.getByRole('radio', { name: /^All/ }).getAttribute('aria-checked'), 'true');

  // Words said in a recording and written in a caption find it.
  const box = p.getByRole('searchbox', { name: 'Filter this list' });
  await box.fill('inside or outside'); assert.deepEqual(await titles(p), ['At the café']);
  await box.fill('crossroads'); assert.deepEqual(await titles(p), ['School trip']);
  await box.fill('');

  // A star on a video being made stays after a reload.
  await p.getByRole('button', { name: 'Star School trip' }).click();
  await p.getByRole('button', { name: 'Remove the star from School trip' }).waitFor();
  await p.reload(); await p.getByRole('tab', { name: /^Starred/ }).click(); await row(p, 'School trip').waitFor();
  await p.getByRole('tab', { name: /^Shared with me/ }).click(); await row(p, 'Noor’s interview').waitFor();
  assert.match(await row(p, 'Noor’s interview').innerText(), /Noor\nJust now|Noor\n/);
  assert.equal(await row(p, 'Noor’s photo').count(), 0, 'a shared picture isn’t a recording or a video');
  await p.getByRole('radio', { name: /^Videos/ }).click(); await p.getByText('No videos shared with you yet').waitFor(); await p.getByRole('link', { name: 'Open My Files' }).waitFor();
  await p.getByRole('radio', { name: /^All/ }).click();

  // Rename, for each kind it is offered on.
  await p.getByRole('tab', { name: /^My Files/ }).click();
  const menu = (name) => p.getByRole('button', { name: `More for ${name}`, exact: true }).click();
  for (const [was, now] of [['School trip', 'Museum trip'], ['Weather report', 'Weather in May']]) {
    await menu(was); await item(p, 'Rename…').click();
    const field = p.locator('.ask-scrim input, .ask input').first(); await field.fill(now); await field.press('Enter');
    await row(p, now).waitFor();
  }
  await menu('Museum trip'); assert.equal(await item(p, 'Download').count(), 0, 'a video being made has nothing to download'); await p.keyboard.press('Escape');
  await menu('Weather in May'); const file = p.waitForEvent('download'); await item(p, 'Download').click(); assert.match((await file).suggestedFilename(), /^Weather in May/);

  // Deleting names the lessons that use it, and Undo brings it back.
  const lesson = await p.evaluate(({ classId, itemId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}`].title, demo);
  await menu('At the café'); await item(p, 'Delete…').click();
  const ask = p.locator('.ask-scrim'); await ask.getByText(lesson).waitFor();
  assert.match(await ask.innerText(), /Delete “At the café”\?[\s\S]*recycle bin in My Files for 30 days[\s\S]*that lesson too/);
  await axe(p, 'Delete a recording that a lesson uses', out);
  await ask.getByRole('button', { name: 'Delete recording' }).click(); await row(p, 'At the café').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Undo' }).click(); await row(p, 'At the café').waitFor();
  // Nothing uses it: it goes at once, with Undo.
  await menu('Market tour'); await item(p, 'Delete…').click(); await p.getByText('Deleted “Market tour”.').waitFor();
  assert.equal(await row(p, 'Market tour').count(), 0, 'neither the finished video nor its project is left in the list');
  await p.getByRole('button', { name: 'Undo' }).click(); await row(p, 'Market tour').waitFor();
  await menu('Untouched video'); await item(p, 'Delete…').click();
  await p.locator('.ask-scrim').getByText('A finished video made from it stays. You can’t undo this.').waitFor();
  await p.getByRole('button', { name: 'Delete video' }).click(); await row(p, 'Untouched video').waitFor({ state: 'detached' });

  // Ctrl+K: once as an app, and each file under Media Editor.
  await p.keyboard.press('Control+k'); const find = p.getByRole('combobox').first();
  for (const word of ['media editor', 'recordings', 'video editor']) {
    await find.fill(word); const apps = p.getByRole('listbox', { name: 'Results' }).locator('.sp-group[aria-label="Apps"] .sp-title');
    await apps.filter({ hasText: 'Media Editor' }).waitFor(); assert.equal((await apps.allInnerTexts()).filter((t) => /Media Editor|^Recordings|^Video/.test(t)).length, 1, word);
  }
  await find.fill('pomegranates'); await p.locator('[role=option]', { hasText: 'Market tour' }).getByText(/Media Editor · Video/).waitFor();
  await p.keyboard.press('Escape');

  // A phone: the same rows and choices, inside the screen.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${base}/media?show=videos`); await row(p, 'Museum trip').waitFor();
  const wide = await p.evaluate(() => ({ page: document.documentElement.scrollWidth <= document.documentElement.clientWidth, off: [...document.querySelectorAll('.af-show, .af-row, .af-row button')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length }));
  assert.deepEqual(wide, { page: true, off: 0 });
  await axe(p, 'Media Editor list on a phone', out);
}

export async function waysIn(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const blankRecording = async (what) => { await p.locator('.sx .sx-main').waitFor({ timeout: 30000 }); assert.equal(await p.getByLabel('Name', { exact: true }).inputValue(), 'Recording', what); assert.match(await p.locator('.ed-line').innerText(), /Recording · My Files\s*· Not saved yet/); };
  const blankVideo = async () => { await p.getByLabel('Video name').waitFor({ timeout: 30000 }); assert.match(await p.locator('.ed-line').innerText(), /Video · Being made( · Test preview)?\s*· Not saved yet/); };

  // The same start page as Lessons, Collab and PDF: a row of ways to start, that folds away.
  await p.goto(`${base}/media`); const starts = p.locator('.mk-cards .mk-card'); await starts.first().waitFor();
  assert.deepEqual(await starts.locator('b').allInnerTexts(), ['Blank recording', 'Blank video', 'Speech from a script', 'Song', 'Record together']);
  await p.getByRole('button', { name: 'Hide ways to start' }).click(); await starts.first().waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Show ways to start' }).click(); await starts.first().waitFor();
  await p.getByRole('button', { name: /^Speech from a script/ }).click(); await p.getByRole('dialog', { name: /spoken dialogue/i }).waitFor({ timeout: 30000 });
  await p.goto(`${base}/media`); await p.getByRole('button', { name: /^Song/ }).click(); await p.getByRole('dialog', { name: /song/i }).waitFor({ timeout: 30000 });
  // New asks one thing, by keyboard alone.
  await p.goto(`${base}/media`); await p.getByRole('button', { name: '+ New', exact: true }).click();
  const win = p.getByRole('dialog', { name: 'A recording or a video?' }); await win.waitFor();
  await axe(p, 'A recording or a video?', out);
  const on = () => p.evaluate(() => document.activeElement?.querySelector('strong')?.textContent);
  await p.waitForFunction(() => document.activeElement?.classList.contains('nm-choice')); assert.equal(await on(), 'A recording');
  await p.keyboard.press('ArrowRight'); assert.equal(await on(), 'A video');
  await p.keyboard.press('ArrowDown'); assert.equal(await on(), 'Record together');
  await p.keyboard.press('Enter'); await win.waitFor({ state: 'detached' }); await p.getByRole('dialog').waitFor(); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: '+ New', exact: true }).click(); await win.waitFor(); await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: '+ New', exact: true }).click(); await p.getByRole('button', { name: /^A video/ }).click(); await blankVideo();
  assert.equal(await pathOf(p), '/media/video/new'); assert.match(await p.title(), /^Media Editor/);
  await p.getByRole('link', { name: 'Back to Media Editor' }).click(); await p.waitForURL('**/media');
  await p.getByRole('button', { name: '+ New', exact: true }).click(); await p.getByRole('button', { name: /^A recording/ }).click(); await blankRecording('New');
  assert.equal(await pathOf(p), '/media/recording/new'); assert.match(await p.title(), /^Media Editor/);
  const tile = await p.locator('.ed-mark').evaluate((m) => ({ icon: m.querySelector('.app-logo').getBoundingClientRect().width, left: Math.round(m.getBoundingClientRect().left), kind: m.querySelector('.ed-kind').dataset.kind }));
  assert.deepEqual(tile, { icon: 28, left: 12, kind: 'audio' });

  // Home: whole rows, and Recording and Video each open a new one.
  await p.goto(base + '/'); const make = p.locator('.hm-make'); await make.waitFor();
  assert.deepEqual(await make.locator('b').allInnerTexts(), ['Lesson', 'Collab document', 'Flashcards', 'Reading Journal', 'Recording', 'Video', 'PDF']);
  for (const width of [390, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(200);
    // Every row ends where the card does: seven things in one row, or four and three.
    const ends = await make.evaluate((m) => { const by = {}; for (const e of m.querySelectorAll('.hm-make-it')) { const r = e.getBoundingClientRect(); by[Math.round(r.top)] = Math.round(r.right); } return Object.values(by).map((x) => Math.round(m.getBoundingClientRect().right) - x); });
    assert.ok(ends.every((x) => Math.abs(x) <= 1), `Make something leaves a gap at ${width} px: ${ends}`);
  }
  await make.getByRole('link', { name: 'Recording' }).click(); await blankRecording('Home');
  await p.goto(base + '/'); await make.getByRole('link', { name: 'Video' }).click(); await blankVideo();

  // The shortcuts.
  const keys = async (a, z) => { await p.goto(`${base}/classes`); await p.locator('.suite-topbar').waitFor(); await p.waitForTimeout(500); await p.keyboard.press(a); await p.keyboard.press(z); };
  await keys('g', 'a'); await p.waitForURL('**/media');
  await keys('n', 'r'); await p.waitForURL('**/media/recording/new');
  await keys('n', 'v'); await p.waitForURL('**/media/video/new');

  // The apps grid has the one app.
  await p.goto(`${base}/classes`); await p.getByRole('button', { name: 'All apps', exact: true }).click();
  await item(p, 'Media Editor').waitFor(); assert.equal(await p.getByRole('menuitem', { name: /^(Recordings|Video editor)$/ }).count(), 0); await p.keyboard.press('Escape');

  // My Files' New menu has one group.
  await p.goto(`${base}/my-files`); await p.getByRole('button', { name: /^\+? ?New$/ }).first().click();
  await p.locator('.ctx-group', { hasText: 'Media Editor' }).waitFor();
  for (const name of ['Recording', 'Video', 'Record together']) await p.getByRole('menuitem', { name: new RegExp('^' + name) }).first().waitFor();
  await p.keyboard.press('Escape');
  void demo;
}

export async function oldAddresses(s, base) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const cafe = await savedSound(p, demo);
  const q = `?class=${demo.classId}&media=${cafe.mediaId}`;
  const moved = [
    ['/recordings', '/media'], ['/recordings?show=videos#top', '/media?show=videos#top'],
    ['/studio/sound/new', '/media/recording/new'], [`/studio/sound/new?class=${demo.classId}&target=t1`, `/media/recording/new?class=${demo.classId}&target=t1`],
    [`/studio/sound/${cafe.id}`, `/media/recording/${cafe.id}`], [`/studio/sound/lesson${q}#script`, `/media/recording/lesson${q}#script`],
    ['/studio/video', '/media/video/new'], ['/studio/video/new', '/media/video/new'], ['/studio/video/new?archive=abc', '/media/video/new?archive=abc'],
    ['/studio/video/file-abc', '/media/video/file-abc'], ['/studio/session/s1', '/media/together/s1'],
  ];
  for (const [from, to] of moved) {
    await p.goto(`${base}/classes`); await p.locator('.suite-topbar').waitFor();
    await p.goto(base + from); await p.waitForFunction((t) => location.pathname + location.search + location.hash === t, to, { timeout: 30000 });
    await p.goBack(); await p.waitForURL('**/classes');
  }
}

export async function inLessons(s, base, axe, out, shots) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const cafe = await savedSound(p, demo);
  await p.evaluate(async ({ classId, itemId }) => {
    const fire = await import('/test/mock/firestore.ts');
    await fire.setDoc(fire.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'empty-media'), { kind: 'task', order: 92, title: 'Watch', content: { type: 'doc', content: [{ type: 'media', attrs: { media: '' } }] } });
  }, demo);
  // An empty Sound or video block offers both kinds, in one place.
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByText('Watch', { exact: true }).first().click();
  const tile = p.getByRole('group', { name: 'Media Editor' }).first(); await tile.waitFor({ timeout: 30000 }); await tile.scrollIntoViewIfNeeded();
  await shots?.('17-lesson-block');
  await tile.getByRole('button', { name: 'A video' }).click();
  await p.getByRole('dialog').getByLabel('Video name').waitFor({ timeout: 30000 }); await p.waitForTimeout(500);
  await axe(p, 'A video from a lesson block', out);
  await shots?.('17-lesson-video');
  assert.match(p.url(), /\/lesson\//, 'the lesson stays where it is');

  // Record together: a link sent before the move still opens the session, in Media Editor.
  const call = await p.evaluate(async () => (await import('/src/lib/studio.ts')).createSession({ uid: 'teacher1', name: 'Arda' }, [{ uid: 't2', name: 'Noor' }], 'Café dialogue'));
  await p.goto(`${base}/studio/session/${call}`); await p.waitForURL(`**/media/together/${call}`);
  await p.locator('.ed-title', { hasText: 'Café dialogue' }).waitFor({ timeout: 30000 });
  assert.equal(await p.title(), 'Media Editor · ELT Suite');

  // A QR code printed before the move still plays, on a phone.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${base}/play/${demo.classId}/${cafe.mediaId}`);
  await p.getByRole('button', { name: /^Play/ }).first().waitFor({ timeout: 30000 });
  assert.equal(await p.evaluate(() => location.pathname), `/play/${demo.classId}/${cafe.mediaId}`);
  await shots?.('17-play-390');
}
