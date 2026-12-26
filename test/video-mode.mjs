// Video mode in the Recordings look: saving, finishing, every feature, and recordings without video (SOW-018).
import assert from 'node:assert/strict';
import { film, project } from './video-media.mjs';
import { contrast, savedSound } from './recording-editor.mjs';

const btn = (p, name) => p.getByRole('button', { name, exact: true });
// Nothing in the bar says saved or not: Save is there to press while something isn’t.
const save = (p) => p.locator('.sx-tools').getByRole('button', { name: 'Save', exact: true });
const clean = (p) => p.waitForFunction(() => document.querySelector('.sx-tools .primary')?.disabled === false && document.querySelector('.sx-tools [aria-label="Save"]')?.disabled === true, null, { timeout: 30000 });
const changed = (p) => p.waitForFunction(() => document.querySelector('.sx-tools [aria-label="Save"]')?.disabled === false, null, { timeout: 30000 });
const pane = (p) => p.getByRole('complementary', { name: 'Settings' });
const fs = (p, start) => p.evaluate((start) => Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(start))), start);
const projects = async (p) => Object.fromEntries(Object.entries(await fs(p, 'users/teacher1/videoProjects/')).map(([k, v]) => [k.split('/').at(-1), v.project]));
const videos = async (p) => Object.entries(await fs(p, 'users/teacher1/archive/')).filter(([k, v]) => k.split('/').length === 4 && v.kind === 'video').map(([k, v]) => ({ id: k.split('/').at(-1), ...v }));
const assetCount = async (p) => Object.keys(await fs(p, 'videoAssets/')).filter((k) => k.split('/').length === 2).length;
const open = async (p, url) => { await p.goto(url); await p.locator('.sx-tl').waitFor({ timeout: 60000 }); await p.waitForFunction(() => !document.querySelector('.sx-tools .primary')?.disabled, null, { timeout: 60000 }); };
const menu = async (p, name) => { const m = p.locator('.sx-menus').getByRole('menuitem', { name, exact: true }); await m.click(); return p.locator('.document-menu-popup'); };
const choose = async (p, m, item) => { await menu(p, m); await p.locator('.document-menu-popup').getByRole('menuitem', { name: item, exact: true }).click(); };
const seed = async (s, base) => { const { p } = s; await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${base}/media/video/new`); await btn(p, 'Upload a video, picture or sound').waitFor({ timeout: 60000 }); return film(p, 3); };
const clips = (p) => p.locator('.sx-tl .sx-clip');

export async function saving(s, base) {
  const { p } = s;
  const made = await seed(s, base);
  await project(p, made);
  const before = (await projects(p)).trip;
  await open(p, `${base}/media/video/trip`); await clean(p);
  // Ctrl S saves, there is nothing left to save, and a reload shows it.
  await p.getByLabel('Video name').fill('Market day'); await changed(p); await p.keyboard.press('Control+s'); await clean(p);
  await p.reload(); await p.locator('.sx-tl').waitFor(); await p.waitForFunction(() => document.querySelector('[aria-label="Video name"]')?.value === 'Market day', null, { timeout: 30000 });
  assert.deepEqual((await projects(p)).trip, { ...before, title: 'Market day' }, 'nothing else in an older project changes');
  // A new version is its own project. The first is as it was, and Undo still works in the copy.
  await p.getByLabel('Video name').fill('Market day out');
  await choose(p, 'File', 'Save as a new video…');
  const name = p.locator('.ask-scrim input'); assert.equal(await name.inputValue(), 'Market day out, version B');
  await p.getByText('What should the new video be called?').waitFor();
  await name.fill('Market for beginners'); await name.press('Enter'); await clean(p);
  const all = await projects(p); assert.equal(all.trip.title, 'Market day'); assert.equal(Object.values(all).filter((x) => x.title === 'Market for beginners').length, 1);
  const copy = Object.keys(all).find((k) => all[k].title === 'Market for beginners');
  await p.waitForURL(`**/media/video/${copy}`); await p.waitForFunction(() => document.querySelector('[aria-label="Video name"]')?.value === 'Market for beginners', null, { timeout: 5000 }); assert(await btn(p, 'Undo').isEnabled());
  // Leaving asks, and each answer does what it says.
  const back = p.getByRole('link', { name: 'Back to Media Editor' });
  await p.getByLabel('Video name').fill('First change'); await back.click(); await btn(p, 'Keep editing').click();
  assert.equal(await p.getByLabel('Video name').inputValue(), 'First change'); await changed(p);
  await back.click(); await p.getByText('You have changes that aren’t saved yet').waitFor(); await btn(p, 'Discard changes').click(); await p.waitForURL('**/media'); assert.equal((await projects(p))[copy].title, 'Market for beginners');
  await p.locator('.af-open', { hasText: 'Market for beginners' }).dblclick(); await clean(p);
  await p.getByLabel('Video name').fill('Second change'); await p.goBack(); await btn(p, 'Save and leave').click(); await p.locator('.af-open', { hasText: 'Second change' }).waitFor(); assert.equal((await projects(p))[copy].title, 'Second change');
  // Discard changes goes back to what was saved, after asking.
  await p.locator('.af-open', { hasText: 'Second change' }).dblclick(); await clean(p);
  await p.getByLabel('Video name').fill('Third change'); await choose(p, 'File', 'Discard changes');
  await p.getByText('The video goes back to how it was when you last saved. You can’t undo this.').waitFor();
  await btn(p, 'Keep editing').click(); assert.equal(await p.getByLabel('Video name').inputValue(), 'Third change');
  await choose(p, 'File', 'Discard changes'); await btn(p, 'Discard changes').click(); await p.waitForFunction(() => document.querySelector('[aria-label="Video name"]')?.value === 'Second change'); await clean(p);
  // A new video takes its address at its first Save, and carries on where it was.
  await choose(p, 'File', 'New…'); await p.getByRole('button', { name: /^A video/ }).click(); await p.waitForURL('**/media/video/new'); await btn(p, 'Upload a video, picture or sound').waitFor(); assert.equal(await p.locator('.sx-tl').count(), 0, 'the timeline comes with the first clip'); await p.getByLabel('Video name').fill('Harbour'); await p.getByLabel('Video name').blur(); await p.keyboard.press('c'); await typing(p, 'Your caption'); await p.keyboard.press('Escape'); await p.keyboard.press('Control+s'); await clean(p);
  await p.waitForFunction(() => /video\/[\w-]{8,}$/.test(location.pathname)); assert(await btn(p, 'Undo').isEnabled()); assert.equal(await clips(p).count(), 1); await p.keyboard.press('Control+z'); assert.equal(await clips(p).count(), 0); await p.keyboard.press('Control+y'); await p.keyboard.press('Control+s'); await clean(p);
  // The list, with Videos chosen, opens another project.
  await choose(p, 'File', 'Open from the list…'); await p.waitForURL('**/media?show=videos'); assert.equal(await p.getByRole('radio', { name: /^Videos/ }).getAttribute('aria-checked'), 'true');
  await p.locator('.af-open', { hasText: 'Market day' }).dblclick(); await p.waitForURL('**/media/video/trip'); await clean(p); assert.equal(await clips(p).count(), 4);
}

// The words of a caption that was just added are selected, so typing replaces them.
const typing = (p, words) => p.waitForFunction((w) => { const e = document.activeElement; return e?.tagName === 'TEXTAREA' && e.value.slice(e.selectionStart, e.selectionEnd) === w; }, words, { timeout: 10000 });

// A stretch chosen on the ruler is what the keys and the pane work on, as in a recording; and new words can be typed at once.
export async function stretches(s, base, axe, out) {
  const { p } = s;
  await project(p, await seed(s, base));
  await open(p, `${base}/media/video/trip`); await clean(p);
  const spans = () => p.locator('.sx-row[data-vtrack]').evaluateAll((l) => l.map((r) => [...r.querySelectorAll('.sx-clip')].map((c) => c.getAttribute('aria-label'))));
  const long = () => p.locator('.daw-lcd span').innerText();
  const before = await spans(), was = await long();
  const picked = clips(p).filter({ hasText: 'Market' }).first(); await picked.click({ position: { x: 20, y: 20 } });
  const xOf = (t) => p.evaluate((t) => { const of = (e) => e.textContent.split(':').reduce((m, v) => m * 60 + Number(v), 0), [a, b] = document.querySelectorAll('.sx-tick'), x = (e) => e.getBoundingClientRect().left; return x(a) + ((t - of(a)) / (of(b) - of(a))) * (x(b) - x(a)); }, t);
  const drag = async (a, b) => { const r = await p.locator('.sx-ruler').boundingBox(); await p.mouse.move(await xOf(a), r.y + 12); await p.mouse.down(); await p.mouse.move(await xOf(b), r.y + 12, { steps: 5 }); await p.mouse.up(); await p.locator('.sx-sel').waitFor(); };
  await drag(1, 2);
  assert.equal(await p.locator('.sx-clip.picked').count(), 0, 'the clip is not what is picked any more');
  await btn(pane(p), 'Cut this part').waitFor(); await axe(p, 'Video mode: a stretch chosen', out);
  await p.keyboard.press('Shift+Delete'); await p.locator('.sx-sel').waitFor({ state: 'detached' });
  await p.locator('.ed-note', { hasText: /^Cut 0:0[01]\.\d – 0:0[12]\.\d from every track\./ }).waitFor();
  const seconds = (x) => parseFloat(x.split(':').at(-1));
  assert(Math.abs(seconds(was) - seconds(await long()) - 1) < 0.15, `${was} became ${await long()}`);
  assert((await spans()).flat().some((x) => x.startsWith('Market')), 'only the stretch went, not the clip');
  await p.keyboard.press('Control+z'); assert.deepEqual(await spans(), before, 'one step to undo'); assert.equal(await long(), was);
  // The pane’s button does the same. Escape lets the stretch go, and a click on the ruler too.
  await drag(1, 2); await btn(pane(p), 'Keep only this part').click(); assert(Math.abs(seconds(await long()) - 1) < 0.15, `kept ${await long()}`); await p.keyboard.press('Control+z');
  await drag(1, 2); await p.keyboard.press('Escape'); await p.locator('.sx-sel').waitFor({ state: 'detached' }); assert.deepEqual(await spans(), before);
  await drag(1, 2); await btn(pane(p), 'Play this part').click(); await btn(p, 'Pause').waitFor(); await btn(p, 'Play').waitFor({ timeout: 30000 }); assert(Math.abs(seconds(await p.locator('.daw-lcd b').innerText()) - 2) < 0.2, 'it stops at the end of the stretch');
  await p.mouse.click(await xOf(0.5), (await p.locator('.sx-ruler').boundingBox()).y + 12); await p.locator('.sx-sel').waitFor({ state: 'detached' });
  // A caption: from the menu, with the pane folded, and with its key.
  const loop = () => btn(p, 'Loop the clip').or(btn(p, 'Loop the video')).getAttribute('aria-pressed');
  await choose(p, 'Add', 'Caption'); await typing(p, 'Your caption'); await p.keyboard.type('Look at the clock.');
  await clips(p).filter({ hasText: 'Look at the clock.' }).waitFor(); assert.equal(await loop(), 'false', 'typing worked the editor’s keys'); await btn(p, 'Play').waitFor();
  await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await clips(p).filter({ hasText: 'Look at the clock.' }).waitFor({ state: 'detached' });
  await p.getByRole('button', { name: /^Hide the settings/ }).click(); await p.waitForTimeout(500); await p.keyboard.press('c'); await typing(p, 'Your caption'); await p.keyboard.press('Escape');
  await choose(p, 'Add', 'Pause for a question'); await typing(p, 'What happens next?');
  // Finish says when the pictures end first.
  await p.keyboard.press('Escape'); await p.keyboard.press('End'); await p.keyboard.press('c'); await typing(p, 'Your caption'); await p.keyboard.press('Control+e');
  await p.getByRole('dialog', { name: 'Finish the video' }).getByText(/^The pictures end at 0:\d\d and the video at 0:\d\d\./).waitFor();
}

export async function features(s, base, axe, out) {
  const { p } = s;
  const made = await seed(s, base);
  await project(p, made);
  await open(p, `${base}/media/video/trip`); await clean(p);
  const now = () => p.evaluate(() => { const v = {}; for (const r of document.querySelectorAll('.sx-row[data-vtrack]')) v[r.querySelector('.sx-tname').textContent] = r.querySelectorAll('.sx-clip').length; return v; });
  // The bar: its tools in order, 36 px high, and what is no longer there.
  assert.deepEqual(await p.locator('.sx-tools > *').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))), ['Save', 'Finish']);
  assert((await p.locator('.sx-bar .sx-tool').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height)))).every((h) => h === 36));
  for (const gone of ['Export', 'Add to library', 'Done', 'More tools']) assert.equal(await btn(p, gone).count(), 0, gone);
  assert.deepEqual(await p.locator('.sx-yours button').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')).filter(Boolean).slice(0, 3)).then((l) => l.map((x) => x.replace(/ .*/, ''))), ['Messages', 'Help', 'All']);
  assert.doesNotMatch(await p.locator('.vx').innerText(), /[▾▴▸]/);
  assert.equal(await p.locator('.vx-centre button, .vx-centre select, .vx-centre input').count(), 0, 'nothing sits under the preview');
  await axe(p, 'Video mode with a project open', out);
  // The menus hold everything, with the mouse and with the keys alone.
  const items = async (m) => { const l = await (await menu(p, m)).getByRole('menuitem').evaluateAll((x) => x.map((e) => e.querySelector('.ctx-l').textContent)); await p.keyboard.press('Escape'); return l; };
  assert.deepEqual(await items('File'), ['New…', 'Open from the list…', 'Save', 'Save as a new video…', 'Video size and background…', 'Finish the video…', 'Discard changes']);
  assert.deepEqual(await items('Edit'), ['Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Split at the playhead', 'Detach the sound', 'Keep only the selection', 'Delete', 'Delete and close the gap']);
  assert.deepEqual(await items('Add'), ['Video, picture or sound…', 'Record a voice-over', 'Caption', 'Pause for a question', 'Video track', 'Sound track', 'Caption track']);
  assert.deepEqual(await items('Help'), ['Search the menus', 'Keyboard shortcuts']);
  await p.locator('.sx-menus').getByRole('menuitem', { name: 'File', exact: true }).focus(); await p.keyboard.press('ArrowDown'); await p.locator('.document-menu-popup[aria-label="File"]').waitFor(); await p.keyboard.press('ArrowRight'); await p.locator('.document-menu-popup[aria-label="Edit"]').waitFor(); await p.keyboard.press('Escape');
  const pick = async (name, n = 0) => { await clips(p).filter({ hasText: name }).nth(n).click({ position: { x: 30, y: 20 } }); };
  const seek = async (t) => { await p.keyboard.press('Home'); for (let i = 0; i < Math.floor(t); i++) await p.keyboard.press('Shift+ArrowRight'); for (let i = 0; i < Math.round((t % 1) * 10); i++) await p.keyboard.press('ArrowRight'); };
  // Split, undo, redo, duplicate, cut, copy, paste, delete, ripple delete (found by name in the menus).
  await pick('Market', 0); await seek(1.5); await p.keyboard.press('Control+b'); assert.equal((await now())['Video 1'], 2);
  await p.keyboard.press('Control+z'); assert.equal((await now())['Video 1'], 1); await p.keyboard.press('Control+y'); assert.equal((await now())['Video 1'], 2);
  await pick('Market', 0); await p.keyboard.press('Alt+/'); await p.keyboard.type('close the gap'); await p.getByRole('option', { name: /Delete and close the gap/ }).or(p.locator('[role=menuitem]:has-text("Delete and close the gap")')).first().waitFor(); await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelectorAll('.sx-row')[2].querySelectorAll('.sx-clip').length === 1); assert(await clips(p).filter({ hasText: 'Market' }).first().evaluate((e) => parseFloat(e.style.left) < 1), 'the gap closed');
  // A right-click on a clip chooses it and has its own menu.
  await clips(p).filter({ hasText: 'Market' }).first().click({ button: 'right', position: { x: 20, y: 20 } });
  assert.deepEqual(await p.locator('.ctx-menu .ctx-l').allInnerTexts(), ['Play from here', 'Split here', 'Duplicate', 'Cut', 'Copy', 'Detach the sound', 'Delete', 'Delete and close the gap']);
  await p.getByRole('menuitem', { name: /^Duplicate/ }).click(); assert.equal((await now())['Video 1'], 2); await p.keyboard.press('Control+z'); assert.equal((await now())['Video 1'], 1);
  await pick('Market', 0); await p.keyboard.press('Control+d'); assert.equal((await now())['Video 1'], 2);
  await p.keyboard.press('Control+x'); assert.equal((await now())['Video 1'], 1); await p.keyboard.press('Control+v'); assert.equal((await now())['Video 1'], 2); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); assert.equal((await now())['Video 1'], 3);
  await p.keyboard.press('Delete'); assert.equal((await now())['Video 1'], 2);
  // Clip settings: speed, volume, frame, position and fades, typed times, another track.
  await pick('Market', 0); const insp = pane(p);
  const select = async (label, value) => { await insp.getByRole('button', { name: label, exact: true }).click(); await p.locator(`.sel-list:visible [role=option][data-value="${value}"]`).click(); };
  await select('Speed', '0.5'); await insp.getByRole('slider', { name: 'Volume' }).fill('1.5'); await insp.getByRole('button', { name: 'Fill', exact: true }).or(insp.getByRole('radio', { name: 'Fill', exact: true })).click();
  for (const [part, rows] of [['Size and place', [['Size', '0.8'], ['Across', '0.4'], ['Down', '0.6'], ['Opacity', '0.9']]], ['Fade in and out', [['Fade in', '0.2'], ['Fade out', '0.3']]]]) { await insp.getByRole('button', { name: part }).click(); for (const [l, v] of rows) await insp.getByLabel(l, { exact: true }).fill(v); }
  await insp.getByRole('button', { name: 'Exact times' }).click(); for (const [l, v] of [['Use from', '0.1'], ['Starts at', '0.5'], ['Lasts', '2']]) await insp.getByLabel(l, { exact: true }).fill(v);
  await select('Move to track', 't3'); assert.equal((await now())['Video 2'], 1);
  await choose(p, 'Edit', 'Detach the sound'); const sounds = Object.entries(await now()).reduce((n, [, v]) => n + v, 0); assert(sounds >= 6, 'its sound is a clip of its own');
  // Captions, a pause for a question, tracks: add, rename, move, mute, solo, hide, volume.
  await p.keyboard.press('End'); await p.keyboard.press('c'); await insp.locator('textarea').fill('Look at the stalls.'); await clips(p).filter({ hasText: 'Look at the stalls.' }).waitFor();
  const n = await p.locator('.sx-row[data-vtrack]').count(); await seek(1); await choose(p, 'Add', 'Pause for a question'); await p.waitForFunction((n) => document.querySelectorAll('.sx-row[data-vtrack]').length > n, n, { timeout: 30000 }); await insp.locator('textarea').waitFor(); // its question is in the pane, ready to change
  await choose(p, 'Add', 'Sound track'); for (const kind of ['Video track', 'Caption track']) { await p.locator('.sx-ruler').getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: kind, exact: true }).click(); } // the + over the tracks has the same list assert.equal(await p.locator('.sx-tname', { hasText: 'Sound ' }).count() > 0, true);
  await p.locator('.sx-tname', { hasText: 'Voice-over' }).dblclick(); await p.locator('.ask-scrim input').fill('Narrator'); await btn(p, 'Rename').click(); await btn(p, 'Mute Narrator').click(); await btn(p, 'Solo Narrator').click(); await btn(p, 'Hide Video 2').click(); await p.getByLabel('Narrator volume').fill('0.5');
  assert.equal(await btn(p, 'Mute Narrator').getAttribute('aria-pressed'), 'true'); assert.equal(await btn(p, 'Hide Video 2').getAttribute('aria-pressed'), 'true');
  await p.locator('.sx-tname', { hasText: 'Video 2' }).click(); const order = () => p.locator('.sx-tname').allInnerTexts(); const was = (await order()).indexOf('Video 2'); await btn(p, 'Move up').click(); assert.equal((await order()).indexOf('Video 2'), was - 1);
  // Size and background: in the inspector, and from File.
  await choose(p, 'File', 'Video size and background…'); const mine = pane(p); await mine.getByRole('button', { name: 'Size', exact: true }).click(); await p.locator('.sel-list:visible [data-value="1920x1080"]').click(); await mine.getByLabel('Background').fill('#223344');
  assert.equal(await p.locator('.vx-preview canvas').evaluate((c) => c.width / c.height > 1.7), true);
  // Drag a clip, trim its edge, make a panel wider, zoom, play and loop.
  await p.locator('.sx-tl').evaluate((e) => (e.scrollTop = 0)); const cap = clips(p).filter({ hasText: 'Look at the stalls.' }), box = await cap.boundingBox(); await p.mouse.move(box.x + 30, box.y + 15); await p.mouse.down(); await p.mouse.move(box.x + 90, box.y + 15, { steps: 4 }); await p.mouse.up(); assert((await cap.boundingBox()).x > box.x + 30, 'moved');
  const b2 = await cap.boundingBox(); await p.mouse.move(b2.x + b2.width - 2, b2.y + 15); await p.mouse.down(); await p.mouse.move(b2.x + b2.width - 40, b2.y + 15, { steps: 4 }); await p.mouse.up(); assert((await cap.boundingBox()).width < b2.width - 20, 'trimmed');
  const edge = p.getByRole('separator', { name: 'Resize timeline' }), tall = Number(await edge.getAttribute('aria-valuenow')); await edge.focus(); await p.keyboard.press('ArrowUp'); assert.equal(Number(await edge.getAttribute('aria-valuenow')), tall + 10); await edge.dblclick(); assert.equal(Number(await edge.getAttribute('aria-valuenow')), tall);
  await btn(p, 'Zoom in').click(); assert.match(await p.locator('.daw-zoom-n').innerText(), /×/); await p.locator('.daw-zoom-n').click();
  await btn(p, 'To the start').click(); await btn(p, 'Loop the clip').or(btn(p, 'Loop the video')).click(); await btn(p, 'Play').click(); await btn(p, 'Pause').waitFor(); await p.waitForFunction(() => parseFloat(document.querySelector('.daw-lcd b').textContent.split(':')[1]) > 0.3, null, { timeout: 30000 }); await p.keyboard.press('Space'); await btn(p, 'Play').waitFor();
  // Sharing a file with a colleague, and the keys sheet. Saved, it opens again as it was.
  await choose(p, 'Add', 'Video, picture or sound…'); const adding = p.getByRole('dialog', { name: 'Add a video, picture or sound' }); await adding.getByText('From your other videos', { exact: true }).click(); await adding.getByRole('button', { name: /^Share / }).first().click(); await p.getByRole('dialog', { name: /^Share / }).getByRole('button', { name: 'Cancel' }).click(); await p.keyboard.press('Escape'); await adding.waitFor({ state: 'detached' });
  await p.keyboard.press('?'); await p.getByRole('dialog', { name: 'Shortcuts' }).getByText('close the gap on its track').waitFor(); await p.keyboard.press('Escape');
  await p.keyboard.press('Control+s'); await clean(p); const kept = (await projects(p)).trip; assert.equal(kept.width, 1920); assert.equal(kept.background, '#223344'); assert.equal(kept.tracks.find((t) => t.name === 'Narrator').gain, 0.5);
  // The same parts as the Recording editor.
  const parts = ['.sx-bar', '.daw-transport', '.daw-play', '.daw-lcd', '.daw-meter', '.daw-zoom', '.sx-ruler .sx-tick', '.sx-playhead', '.sx-head-cell .sx-tname', '.sx-ms', '.sx-tvol', '.sx-clip', '.task-side'];
  const has = () => p.evaluate((l) => l.filter((x) => !document.querySelector(x)), parts), missing = await has(); assert.deepEqual(missing, []);
  const look = () => p.evaluate(() => { const g = (q, k) => getComputedStyle(document.querySelector(q))[k]; return ['.sx-bar', '.daw-transport', '.daw-play', '.sx-tl'].map((q) => g(q, 'backgroundColor')).concat(g('.sx-tool.primary', 'backgroundColor'), g('.sx-name', 'fontFamily'), g('.sx-tool', 'borderRadius')); }), video = await look();
  const { id: rec } = await savedSound(p, s.demo);
  await p.goto(`${base}/media/recording/${rec}`); await p.locator('.sx-tl').waitFor({ timeout: 60000 }); await p.locator('.sx-clip').first().waitFor();
  assert.deepEqual(await has(), []); assert.deepEqual(await look(), video);
}

// A voice-over: the video plays without its sound, and the take lands where the recording started.
export async function voiceOver(s, base) {
  const { p } = s;
  await project(p, await seed(s, base));
  await open(p, `${base}/media/video/trip`); await clean(p);
  await p.locator('.vx-preview').click(); // sound needs a click first
  await p.evaluate(() => {
    const ctx = new AudioContext(), tone = ctx.createOscillator(), to = ctx.createMediaStreamDestination(); tone.connect(to); tone.start(); void ctx.resume();
    navigator.mediaDevices.getUserMedia = async () => to.stream;
    // What goes to the loudspeakers, as the video plays.
    const set = AudioNode.prototype.connect; window.outs = []; AudioNode.prototype.connect = function (x, ...r) { if (x instanceof AudioDestinationNode) window.outs.push(this); return set.call(this, x, ...r); };
  });
  const at = () => p.evaluate(() => parseFloat(document.querySelector('.daw-lcd b').textContent.split(':')[1]));
  const take = async () => { await btn(p, 'Stop recording').first().waitFor(); await p.waitForFunction(() => parseFloat(document.querySelector('.daw-lcd b').textContent.split(':')[1]) > 2.3, null, { timeout: 30000 }); };
  await p.keyboard.press('Home'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Shift+ArrowRight'); assert.equal(await at(), 2);
  await p.keyboard.press('r'); await take();
  assert.deepEqual(await p.evaluate(() => window.outs.map((n) => n.gain?.value)), [0], 'the video’s own sound is off, so the microphone doesn’t hear it');
  assert(await btn(p, 'Split').isDisabled(), 'nothing else changes while it records');
  await p.keyboard.press('Space'); await p.locator('.sx-clip.picked[aria-label^="Voice-over 1"]').waitFor({ timeout: 30000 });
  const mine = await p.locator('.sx-row[data-vtrack]').evaluateAll((l) => l.filter((r) => r.querySelector('.sx-tname').textContent === 'Voice-over').flatMap((r) => [...r.querySelectorAll('.sx-clip')].map((c) => c.getAttribute('aria-label')))); assert.deepEqual(mine[1], 'Voice-over 1 at 0:02.0', mine.join(' | ')); await p.locator('.sx-clip.picked[aria-label^="Voice-over 1"]').waitFor();
  // Heard again when it is played, saved with the project, and one step to undo.
  await p.keyboard.press('Home'); await btn(p, 'Play').click(); await p.waitForFunction(() => parseFloat(document.querySelector('.daw-lcd b').textContent.split(':')[1]) > 0.2, null, { timeout: 30000 }); assert.equal(await p.evaluate(() => window.outs[0].gain.value), 1); await btn(p, 'Pause').click();
  await p.keyboard.press('Control+s'); await clean(p); const kept = (await projects(p)).trip.tracks.find((t) => t.name === 'Voice-over').clips; assert.equal(kept.length, 2); assert.equal(kept[1].at, 2); assert(kept[1].out > 0.2, `how long the take is: ${kept[1].out}`);
  await p.keyboard.press('Control+z'); assert.equal(await clips(p).count(), 4);
}

const make = async (p, { download = true, library = true } = {}) => {
  const w = p.getByRole('dialog', { name: 'Finish the video' }); await w.waitFor();
  if ((await w.getByLabel(/Add to My Files/).isChecked()) !== library) await w.getByLabel(/Add to My Files/).click();
  if ((await w.getByLabel(/Download a copy/).isChecked()) !== download) await w.getByLabel(/Download a copy/).click();
  await w.getByRole('button', { name: 'Make the video' }).click();
};
const ready = (p) => p.locator('.ed-note', { hasText: 'Your video is ready.' }).waitFor({ timeout: 90000 });

export async function finishing(s, base, axe, out) {
  const { p, demo } = s;
  const made = await seed(s, base);
  await project(p, made);
  await open(p, `${base}/media/video/trip`); await clean(p);
  const files = await videos(p), assets = await assetCount(p), saveds = [];
  p.on('download', (d) => saveds.push(d));
  await p.keyboard.press('Control+e'); const w = p.getByRole('dialog', { name: 'Finish the video' }); await w.waitFor();
  await w.getByText('captions kept as the script').waitFor(); await axe(p, 'Finish the video', out);
  // Another shape says so; too big a file says what to do. Then a wide 1080p video, for My Files and to download.
  const size = async (v) => { await w.getByRole('button', { name: 'Size' }).click(); await p.locator(`.sel-list:visible [data-value="${v}"]`).click(); };
  await size('720x1280'); await w.getByText('This size is another shape').waitFor(); await size('1920x1080'); assert.equal(await w.getByText('This size is another shape').count(), 0);
  await make(p); await p.getByText('Keep this tab open and in front until it’s ready.').waitFor(); await ready(p);
  await p.locator('.ed-note', { hasText: 'It’s in My Files, and the MP4 is in your downloads.' }).waitFor();
  // The way on from here can be read, in both themes.
  for (const theme of ['dark', 'light']) { await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme); for (const part of ['span', 'button:not(.ed-note-x)', '.ed-note-x']) assert(await contrast(p.locator(`.ed-note > ${part}`)) >= 4.5, `${part} in ${theme}`); }
  // One file in My Files, one download, no second copy, and nothing left of the conversion.
  assert.equal(saveds.length, 1); assert.equal(saveds[0].suggestedFilename(), 'Our market trip.mp4');
  const after = await videos(p); assert.equal(after.length, files.length + 1); const film1 = after.find((v) => !files.some((f) => f.id === v.id));
  await p.waitForFunction((n) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => /^videoAssets\/[^/]+$/.test(k)).length === n, assets, { timeout: 15000 });
  assert(await p.evaluate(() => !!localStorage.getItem('mockConverted')), 'this browser can’t record MP4, so the server route was used');
  assert.equal(film1.videoProject, 'trip'); assert.deepEqual(film1.script.map((l) => [l.t, l.e, l.text]), [[0.2, 1.5, 'Can I have some oranges, please?'], [1.6, 2.9, 'Of course. How many?']]);
  const shown = await p.evaluate(async ({ classId, mediaId }) => { const { loadManifest, soundUrl } = await import('/src/lib/archive.ts'); const m = await loadManifest(classId, mediaId), v = document.createElement('video'); v.src = await soundUrl(classId, mediaId, m); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); return { w: v.videoWidth, h: v.videoHeight, d: v.duration, video: m.video, project: m.videoProject }; }, film1.home);
  assert.equal(shown.w, 1920); assert.equal(shown.h, 1080); assert(Math.abs(shown.d - 3) < 0.4, `its length is in the file: ${shown.d}`); assert.equal(shown.video, true); assert.equal(shown.project, 'trip');
  // Hiding the tab stops it, and says the project is still here. Nothing is added.
  await p.keyboard.press('Control+e'); await make(p); await p.getByText('Putting the pictures and sound together').waitFor(); await p.waitForTimeout(700);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  await p.locator('.ed-note', { hasText: 'Your project is still here.' }).waitFor({ timeout: 20000 }); assert.equal((await videos(p)).length, after.length); assert.equal(saveds.length, 1);
  // From the list it opens its project, with every track. One made before opens as one clip and says so.
  await p.goto(`${base}/media/video/file-${film1.id}`); await p.waitForURL('**/media/video/trip'); await p.locator('.sx-clip').nth(3).waitFor({ timeout: 30000 }); assert.equal(await clips(p).count(), 4);
  const old = await p.evaluate(async (home) => { const { archiveAdd } = await import('/src/lib/archive.ts'); const { setDoc, doc, getDoc } = await import('/test/mock/firestore.ts'); const { mediaDoc } = await import('/src/lib/media.ts'); const { videoProject, ...m } = (await getDoc(mediaDoc(home.classId, home.mediaId))).data(); void videoProject; void doc; await setDoc(mediaDoc(home.classId, 'older'), m); for (let i = 0; i < (m.parts ?? 1); i++) await setDoc(mediaDoc(home.classId, `older_p${i}`), (await getDoc(mediaDoc(home.classId, `${home.mediaId}_p${i}`))).data()); return archiveAdd('teacher1', { kind: 'video', name: 'An older film', folder: '', tags: [], size: 10, home: { classId: home.classId, mediaId: 'older' }, script: [], duration: 3 }); }, film1.home);
  const n = await assetCount(p); await p.goto(`${base}/media/video/file-${old}`); await p.locator('.ed-note', { hasText: 'This video’s project isn’t in your files, so it opens as one clip.' }).waitFor({ timeout: 30000 }); assert.equal(await clips(p).count(), 1); assert.equal(await assetCount(p), n, 'opening it makes no copy'); await clips(p).filter({ hasText: 'An older film' }).waitFor();
  // In a lesson the captions come as the script, and learners turn them on and off.
  await inLesson(p, demo, film1);
  await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); sessionStorage.setItem('mockuid', Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]); });
  await p.goto(`${base}/learn/${demo.itemId}`); await learnerSees(p);
}
// The video, placed in a lesson as a teacher places it.
const inLesson = (p, demo, item) => p.evaluate(async ({ demo, item }) => {
  const { mediaIn } = await import('/src/lib/archive.ts'), { setDoc, doc } = await import('/test/mock/firestore.ts');
  const media = await mediaIn('teacher1', item, demo.classId);
  await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'market-video'), { kind: 'task', hidden: false, locked: false, order: 93, title: 'Watch the market', content: { type: 'doc', content: [{ type: 'media', attrs: { media, archiveId: item.id, kind: 'video', title: item.name, scriptMode: 'karaoke', plays: 0 } }] } });
}, { demo, item });
// The video in the lesson, as a learner gets it.
async function learnerSees(p) {
  await p.getByText('Watch the market', { exact: true }).first().click(); const v = p.locator('.vs-host').first(); await v.waitFor({ timeout: 60000 });
  assert.equal(await p.getByText('This recording has no script yet').count(), 0);
  await v.getByRole('button', { name: /^Captions (on|off)/ }).first().waitFor({ timeout: 30000 });
  await v.getByRole('button', { name: /^Play/ }).first().click(); await v.locator('.vs-cap', { hasText: 'Can I have some oranges, please?' }).waitFor({ timeout: 20000 });
  await v.getByRole('button', { name: /^Captions off/ }).click(); await v.locator('.vs-cap').waitFor({ state: 'detached' });
}

export async function again(s, base) {
  // Finishing again: it shows the lessons that use the video before anything is replaced.
  const { p, demo } = s;
  const made = await seed(s, base); await project(p, made); await open(p, `${base}/media/video/trip`); await clean(p);
  await p.keyboard.press('Control+e'); await make(p, { download: false }); await ready(p);
  const one = (await videos(p)).find((v) => v.videoProject === 'trip');
  await inLesson(p, demo, one);
  await p.keyboard.press('c'); await p.keyboard.press('Control+e'); const w = p.getByRole('dialog', { name: 'Finish the video' }); await w.getByText('You’ve finished this video before').waitFor(); await w.locator('.vf-uses li').first().waitFor({ timeout: 20000 });
  assert(await w.getByLabel(/Keep it and add a new one/).isChecked()); await w.getByLabel(/Replace it everywhere/).check(); await w.getByText('those lessons show the new one').waitFor();
  await make(p, { download: false }); await ready(p);
  const then = (await videos(p)).filter((v) => v.videoProject === 'trip'); assert.equal(then.length, 1); assert.equal(then[0].home.mediaId, one.home.mediaId); assert.equal(then[0].script.length, 3);
  await p.keyboard.press('Control+e'); await make(p, { download: false }); await ready(p); assert.equal((await videos(p)).filter((v) => v.videoProject === 'trip').length, 2);
  // If the MP4 can't be made, the teacher still gets the video.
  await p.evaluate(() => localStorage.setItem('mockConvertFail', '1')); const d = p.waitForEvent('download'); await p.keyboard.press('Control+e'); await make(p, { library: false }); assert.equal((await d).suggestedFilename(), 'Our market trip.webm'); await p.locator('.ed-note', { hasText: 'We couldn’t make the MP4 just now' }).waitFor();
}

export async function onlySound(s, base) {
  const { p, demo } = s;
  const made = await seed(s, base);
  const { id: rec } = await savedSound(p, demo);
  await p.goto(`${base}/media/recording/${rec}`); await p.locator('.sx-clip').first().waitFor({ timeout: 60000 });
  const words = []; const read = async (what) => words.push([what, await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('.daw [aria-label], .daw [data-tip], [role=menu] [aria-label]')].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.dataset.tip ?? ''}`).join(' '))]);
  await read('the editor');
  for (const name of ['File', 'Edit', 'Add']) { const m = await menu(p, name); await m.waitFor(); await read(name); if (name === 'File') for (const row of ['Discard changes', 'Save as a new recording…']) assert.equal(await m.getByRole('menuitem', { name: row, exact: true }).count(), 1); await p.keyboard.press('Escape'); }
  await p.keyboard.press('?'); await read('its shortcuts'); await p.keyboard.press('Escape');
  await p.locator('.sx-clip').first().click({ position: { x: 20, y: 40 } }); await read('a clip'); await p.locator('.sx-clip').first().click({ button: 'right', position: { x: 20, y: 40 } }); await read('a clip’s menu'); await p.keyboard.press('Escape');
  await p.locator('.sx-tname').first().click({ button: 'right' }); await read('a track’s menu'); await p.keyboard.press('Escape');
  for (const [what, text] of words) assert.doesNotMatch(text, /video|canvas|background colour|\bFinish\b/i, what);
  for (const sel of ['.vx-centre', '.vx-preview']) assert.equal(await p.locator(sel).count(), 0);
  // A video dropped here asks what it is for.
  const drop = () => p.evaluate((b) => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(b)], 'Market.webm', { type: 'video/webm' })); document.querySelector('.daw.sx').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d })); }, made.bytes);
  const tracks = await p.locator('.sx-voice').count(); await drop(); await p.getByText('Open it as a video, or use only its sound here?').waitFor(); await btn(p, 'Use its sound').click(); await p.waitForFunction((n) => document.querySelectorAll('.sx-voice').length === n + 1, tracks, { timeout: 30000 });
  await drop(); await btn(p, 'Open as a video').click(); await btn(p, 'Discard recording').click(); await p.waitForURL('**/media/video/new'); await clips(p).filter({ hasText: 'Market' }).waitFor({ timeout: 60000 }); assert.equal(await p.getByLabel('Video name').inputValue(), 'Market');
}
