// The Recording editor: nothing recorded is lost, and every control can be reached (SOW-026).
import assert from 'node:assert/strict';

// A sound with bursts of a tone, so the wave shows where things are.
export function wav(seconds, rate = 16000) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 180 * i) / rate) * 14000 * Math.max(0, Math.sin((i / rate) * 5))), 44 + i * 2);
  return b;
}
const askBox = (p) => p.locator('.ask[role="dialog"], .ask-scrim [role="dialog"], .ask-scrim .ask').first();
const button = (p, name) => p.getByRole('button', { name, exact: true });
// The element at the control's own centre is the control: nothing lies over it.
export async function reachable(p, locator, what) {
  const covered = await locator.evaluate((e) => { const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(at) ? '' : at?.className || at?.tagName || 'nothing'; });
  assert.equal(covered, '', `${what} is covered by “${covered}”`);
}
// The colours on the screen, as a contrast ratio, with the ground looked up through see-through parents.
export const contrast = (locator) => locator.evaluate((e) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const px = (list) => { c.clearRect(0, 0, 1, 1); for (const x of list) { c.fillStyle = x; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const grounds = []; for (let n = e; n; n = n.parentElement) grounds.unshift(getComputedStyle(n).backgroundColor);
  const lum = (v) => { const [r, g, b] = v.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const a = lum(px(['#fff', ...grounds, getComputedStyle(e).color])), z = lum(px(['#fff', ...grounds]));
  return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
});
export async function openNew(p, base, demo, { name = 'At the café', seconds = 12 } = {}) {
  await p.goto(`${base}/media/recording/new?class=${demo.classId}&as=teacher`);
  await p.locator('input[type=file]').setInputFiles({ name: name + '.wav', mimeType: 'audio/wav', buffer: wav(seconds) });
}
// Opened, with its script made: two speakers, each on a track.
async function openReady(p, base, demo, o) { await openNew(p, base, demo, o); await editor(p); await p.waitForFunction(() => document.querySelector('.sx')?.textContent.includes('Script added')); await body(p); }
// A recording kept in a class and played by a task there, so replacing it says where.
export async function savedSound(p, demo, seconds = 6) {
  return p.evaluate(async ({ classId, itemId, bytes }) => {
    const { saveSound, archiveAdd } = await import('/src/lib/archive.ts');
    const fire = await import('/test/mock/firestore.ts');
    const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });
    const script = [{ text: 'A table for two, please.', who: 'Anna', t: 0.2, e: 2 }, { text: 'Of course. Inside or outside?', who: 'Waiter', t: 2.4, e: 4.5 }];
    const { mediaId } = await saveSound(classId, blob, { title: 'At the café', script, duration: 6 }, () => {});
    await fire.setDoc(fire.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'cafe-listening'), { kind: 'task', order: 91, title: 'Listening', content: { type: 'doc', content: [{ type: 'media', attrs: { media: mediaId, kind: 'audio', title: 'At the café', scriptMode: 'karaoke', plays: 0 } }] } });
    const id = await archiveAdd('teacher1', { kind: 'audio', name: 'At the café', folder: '', tags: [], size: blob.size, home: { classId, mediaId }, script, duration: 6 });
    return { id, mediaId };
  }, { ...demo, bytes: [...wav(seconds)] });
}
const editor = (p) => p.locator('.sx .sx-main').waitFor({ timeout: 30000 });
const clips = (p) => p.locator('.sx-clip:not(.sfx)').count();
const body = (p) => p.locator('.sx-main').evaluate(() => document.activeElement?.blur?.());

export async function neverLost(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openReady(p, base, demo);
  await p.keyboard.press('Control+z'); await p.waitForFunction(() => document.querySelectorAll('.sx-clip:not(.sfx)').length === 1);

  // Nothing would be lost: Discard just closes.
  const more = () => p.locator('.sx-tools').getByRole('button', { name: /^More/ }).click();
  await more(); await p.getByRole('menuitem', { name: 'Discard' }).click();
  await p.getByRole('heading', { name: 'Upload sound or video' }).waitFor();
  assert.equal(await askBox(p).count(), 0, 'Discard should not ask when nothing would be lost');

  await openReady(p, base, demo);
  // Split at the playhead, so there is something to lose.
  await p.locator('.sx-clip:not(.sfx)').nth(1).click({ position: { x: 200, y: 20 } });
  await p.keyboard.press('Control+b');
  await p.waitForFunction(() => document.querySelectorAll('.sx-clip:not(.sfx)').length === 3);

  // G then F: the editor's own keys, never “go to My Files”.
  await p.keyboard.press('g'); await p.keyboard.press('f'); await p.waitForTimeout(400);
  assert.match(p.url(), /\/sound|\/recording/, 'G F left the editor');
  await editor(p);

  // Discard asks, Escape keeps everything.
  await more(); await p.getByRole('menuitem', { name: 'Discard' }).click();
  const q = askBox(p); await q.waitFor();
  assert.match(await q.innerText(), /Discard this recording\?[\s\S]*Everything you’ve recorded or changed since you last saved goes\. You can’t undo this\./);
  await axe(p, 'Recording editor: the discard question', out);
  await button(p, 'Keep editing').click(); await q.waitFor({ state: 'detached' });
  assert.equal(await clips(p), 3);

  // Leaving asks too, with all three ways on.
  await p.locator('.ed-mark .suite-icon').click(); await q.waitFor();
  for (const name of ['Keep editing', 'Discard recording', 'Save and leave']) await button(p, name).waitFor();
  await p.keyboard.press('Escape'); await q.waitFor({ state: 'detached' });

  // The draft: written a few seconds after a change, offered after a reload.
  await p.waitForTimeout(3500);
  p.once('dialog', (d) => d.accept());
  await openNew(p, base, demo, { name: 'Another file', seconds: 3 });
  await q.waitFor({ timeout: 30000 });
  const offer = await q.innerText();
  assert.match(offer, /Carry on with your unsaved recording\?/);
  assert.match(offer, /We kept what you were doing today at \d\d:\d\d: “At the café”, 2 tracks, 0:12\./);
  assert.match(offer, /Kept in this browser until you save or start again\./);
  await axe(p, 'Recording editor: the draft question', out);
  await button(p, 'Carry on').click(); await editor(p);
  assert.equal(await clips(p), 3, 'the split came back');
  assert.equal(await p.locator('.sx-name').inputValue(), 'At the café');
  // The sound itself came back, not only the shape of it.
  await p.locator('.sx-clip:not(.sfx) canvas').first().waitFor();

  // Discarded: gone for good, so nothing is offered next time.
  await more(); await p.getByRole('menuitem', { name: 'Discard' }).click(); await q.waitFor();
  await button(p, 'Discard recording').click();
  await p.getByRole('heading', { name: 'Upload sound or video' }).waitFor();
  await openReady(p, base, demo);
  assert.equal(await q.count(), 0, 'A discarded recording must not be offered again');
  assert.equal(await clips(p), 2);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);

  // A menu on a light page can be read as well.
  await p.goto(`${base}/my-files?as=teacher`); await button(p, '+ New').click();
  const light = p.getByRole('menuitem').first(); await light.waitFor(); await light.hover();
  assert.ok(await contrast(light) >= 4.5, 'the highlighted item of a menu on a light page is hard to read'); await p.keyboard.press('Escape');
  // Outside the editor G then F still goes to My Files.
  await p.goto(`${base}/media?as=teacher`); await p.locator('main').first().waitFor(); await p.waitForTimeout(800);
  await p.keyboard.press('g'); await p.keyboard.press('f');
  await p.waitForURL(/\/my-files|\/archive/);
}

export async function controlsInReach(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openReady(p, base, demo);

  // Delete cuts the selection first, out of every track, and says so. Ctrl Z puts it back.
  const lane = p.locator('.sx-clip:not(.sfx)').nth(1);
  await lane.click({ position: { x: 60, y: 20 } });
  const box = await lane.boundingBox();
  const ruler = await p.locator('.sx-ruler').first().boundingBox();
  await p.mouse.move(box.x + 200, ruler.y + ruler.height / 2); await p.mouse.down(); await p.mouse.move(box.x + 300, ruler.y + ruler.height / 2, { steps: 5 }); await p.mouse.up();
  await lane.click({ position: { x: 20, y: 20 } });
  // Picking clears the selection, so select again with the clip still picked.
  await p.mouse.move(box.x + 200, ruler.y + ruler.height / 2); await p.mouse.down(); await p.mouse.move(box.x + 300, ruler.y + ruler.height / 2, { steps: 5 }); await p.mouse.up();
  await p.keyboard.press('Delete');
  await p.waitForFunction(() => /^Cut \d+:\d\d\.\d – \d+:\d\d\.\d from every track\. Ctrl Z puts it back\.$/.test(document.querySelector('.daw-keys')?.textContent ?? ''));
  assert.equal(await clips(p), 3, 'the stretch went, not the clip');
  await p.keyboard.press('Control+z');
  await p.waitForFunction(() => document.querySelectorAll('.sx-clip:not(.sfx)').length === 2);

  // The line across a clip is its volume: a click there still picks the clip, up and down changes the volume.
  await p.keyboard.press('Escape');
  const gain = lane.locator('.sx-gain'); const g = await gain.boundingBox();
  assert.ok(g.height <= 5, `the volume line takes ${g.height} px of the clip`);
  await p.mouse.click(g.x + 100, g.y + g.height / 2);
  await p.locator('.sx-clip.picked').waitFor(); await p.waitForTimeout(400); // it settles as it is picked
  const volume = () => p.locator('.sx-insp').innerText();
  const before = await volume();
  await p.mouse.move(g.x + 100, g.y + 2); await p.mouse.down(); await p.mouse.move(g.x + 100, g.y - 14, { steps: 4 }); await p.mouse.up();
  await p.waitForFunction((was) => document.querySelector('.sx-insp').innerText !== was, before); // dragged up: louder
  await p.keyboard.press('Control+z');

  // T where a line already is says why nothing happened.
  await p.keyboard.press('Escape'); await p.keyboard.press('Home');
  await p.locator('.sx-line').first().click(); await p.locator('.sx-line-text').waitFor();
  // A line on a track is said by that track: no second place to type a name.
  assert.match(await p.locator('.sx-speaker').innerText(), /Speaker 1[\s\S]*Rename the track/);
  // Escape leaves the text box, then the keys are the editor's again.
  await p.locator('.sx-line-text').fill('Good morning.');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement?.tagName), 'BODY');
  await p.keyboard.press('Home'); await p.keyboard.press('t');
  await p.waitForFunction(() => document.querySelector('.daw-keys')?.textContent === 'There’s already a line here. Click it to change it, or move the playhead to a gap.');
  const plays = async (why) => { await p.keyboard.press('Space'); await button(p, 'Stop').waitFor({ timeout: 5000 }).catch(() => { throw Error('Space should play ' + why); }); await p.keyboard.press('Space'); await button(p, 'Stop').waitFor({ state: 'detached' }); };
  await plays('after Escape leaves a text box');
  // A tick box worked with the mouse gives Space back; reached with Tab, Space ticks it.
  const tick = p.getByRole('checkbox', { name: 'Make a script after recording' });
  await tick.click(); await p.waitForTimeout(100); assert.equal(await tick.isChecked(), false);
  await plays('after a click on a tick box');
  await tick.focus(); await p.keyboard.press('Space'); assert.equal(await tick.isChecked(), true); await body(p);

  // The script stands below the transport: Split, Undo, Redo and the zoom stay in reach beside it.
  await p.keyboard.press('Escape');
  for (const width of [1440, 1024]) {
    await p.setViewportSize({ width, height: 900 });
    const script = p.locator('.sx-tools').getByRole('button', { name: 'Script', exact: true });
    if (await script.getAttribute('aria-expanded') !== 'true') await script.click();
    await p.locator('.recording-transcript').waitFor();
    // The script is dark like the editor around it, its cards and boxes too.
    for (const sel of ['.recording-transcript', '.recording-script-rows > div', '.recording-script-rows textarea']) assert(await p.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor.match(/\d+/g).slice(0, 3).every((n) => n < 60)), `${sel} is dark`);
    for (const c of await p.locator('.daw-transport :is(button, input, select, a)').all()) if (await c.isVisible()) await reachable(p, c, `${width}px: ${await c.getAttribute('aria-label') ?? await c.innerText()}`);
    await axe(p, `Recording editor with the script open at ${width}`, out);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  // What is picked takes the script's place, and one press brings the script back.
  await lane.click({ position: { x: 300, y: 20 } }); await p.locator('.sx-insp').waitFor();
  assert.equal(await p.locator('.recording-transcript').count(), 0);
  await button(p, 'Back to the script').click(); await p.locator('.recording-transcript').waitFor();
  // The track says who speaks: renamed, the script says the new name.
  await p.locator('.sx-line').first().click(); await button(p, 'Rename the track').click();
  const name = p.locator('.ask-input'); await name.waitFor(); await name.fill('Anna'); await p.keyboard.press('Enter'); await name.waitFor({ state: 'detached' });
  await button(p, 'Back to the script').click(); await p.locator('.recording-transcript').getByText('Anna').first().waitFor();
  // Kept closed next time, once the teacher has closed it.
  await button(p, 'Close the script').click(); await p.locator('.sx-insp').waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem('ll.scriptPanel')), 'closed');

  // Zoomed out to All, a clip dragged far past the end stays under the pointer (Alt: no snapping).
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); // the tracks take the room the script left
  const at = await lane.boundingBox(); const x0 = at.x + 80, y0 = at.y + 20;
  await p.keyboard.down('Alt'); await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x0 + 160, y0, { steps: 6 }); await p.mouse.move(x0 + 320, y0, { steps: 6 });
  const moved = await lane.boundingBox();
  assert.ok(Math.abs(moved.x - at.x - 320) <= 2, `the clip is ${Math.round(moved.x - at.x)} px along after a 320 px drag`);
  await p.mouse.up(); await p.keyboard.up('Alt'); await p.keyboard.press('Control+z');

  // Menus on the dark editor: the highlighted item can be read.
  await p.locator('.sx-tools').getByRole('button', { name: 'Record', exact: true }).click();
  const item = p.getByRole('menuitem').first(); await item.hover();
  assert.ok(await contrast(item) >= 4.5, `a highlighted menu item has a contrast of ${(await contrast(item)).toFixed(2)}`);
  await axe(p, 'Recording editor: Record menu', out);
  await p.getByRole('menuitem', { name: 'Record with others' }).click();
  const invite = p.getByRole('dialog', { name: 'Record together' }); await invite.waitFor(); await p.waitForTimeout(400);
  for (const b of await invite.locator('button:not(:disabled), h2, h3, label > span, .hint').all()) if (await b.isVisible() && (await b.innerText()).trim()) assert.ok(await contrast(b) >= 4.5, `Record together: “${await b.innerText()}” has a contrast of ${(await contrast(b)).toFixed(2)}`);
  await axe(p, 'Recording editor: Record together', out);
  await p.keyboard.press('Escape'); await invite.waitFor({ state: 'detached' });
  await button(p, 'Make with AI').click(); await item.hover();
  assert.ok(await contrast(item) >= 4.5, 'the highlighted item of Make with AI is hard to read');
  await axe(p, 'Recording editor: Make with AI menu', out);
  await p.keyboard.press('Escape');
  await button(p, 'Shortcuts').click(); await p.locator('.sx-keys').waitFor(); await axe(p, 'Recording editor: shortcuts', out); await p.keyboard.press('Escape');

  // Ctrl S: the card the first time (this browser has no quality yet), and from then on it saves at once.
  await p.evaluate(() => localStorage.removeItem('ll.soundQuality'));
  await p.keyboard.press('Control+s'); await p.locator('.sx-savepop').waitFor();
  assert.match(await p.locator('.sx-savepop').innerText(), /About [\d.]+ [KM]B: [\d.]+ [KM]B for the sound learners hear and [\d.]+ [KM]B for its tracks\./);
  await axe(p, 'Recording editor: save card', out);
  // The size it says is the space the save takes, to within 15%.
  const kept = () => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => /_p\d+$/.test(k)).reduce((n, [, d]) => n + (d.data?.length ?? 0), 0));
  const [, n, unit] = /About ([\d.]+) ([KM])B/.exec(await p.locator('.sx-savepop').innerText()); const said = Number(n) * (unit === 'K' ? 1024 : 1048576), was = await kept();
  await p.locator('.sx-savepop').getByRole('button', { name: 'Save', exact: true }).click();
  await p.locator('strong', { hasText: 'It’s in My Files' }).waitFor({ timeout: 60000 });
  const took = await kept() - was; assert.ok(Math.abs(said - took) / took <= 0.15, `the card said ${said} bytes and the save took ${took}`);
  assert.ok(await p.evaluate(() => localStorage.getItem('ll.soundQuality')), 'the quality is this browser’s from now on');
  // Saved: there is no draft to come back to. The next new recording saves at once with Ctrl S.
  await openReady(p, base, demo, { name: 'Second one', seconds: 4 });
  await p.keyboard.press('Control+s');
  await p.locator('strong', { hasText: 'It’s in My Files' }).waitFor({ timeout: 60000 });
}

export async function replacing(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => localStorage.setItem('ll.scriptPanel', 'open'));
  const { id } = await savedSound(p, demo);
  await p.goto(`${base}/media/recording/${id}?as=teacher`); await editor(p); await body(p);
  await p.locator('.recording-transcript').waitFor();
  // The first Ctrl S on a saved recording always asks how.
  await p.keyboard.press('Control+s');
  const card = p.locator('.sx-savepop'); await card.waitFor();
  await button(card, 'Save as a new recording').waitFor();
  await card.locator('.btn.primary').click();
  const q = askBox(p); await q.waitFor();
  const text = await q.innerText();
  assert.match(text, /Replace the recording in 1 place\?/); assert.match(text, /Learners will hear the new version here:/); assert.match(text, /“Listening”/); assert.match(text, /You can’t undo this\. To keep the old one, choose Save as a new recording\./);
  assert.equal(await p.evaluate(() => !!document.activeElement?.closest('.ask')), true, 'the question has the focus');
  for (const b of await q.locator('button').all()) { assert.ok(await contrast(b) >= 4.5, `${await b.innerText()} is hard to read`); await reachable(p, b, await b.innerText()); }
  await axe(p, 'Recording editor: replace question', out);
  await button(p, 'Cancel').click(); await q.waitFor({ state: 'detached' });
  await p.waitForFunction(() => /Save/.test(document.activeElement?.textContent ?? ''));
  await p.keyboard.press('Control+s'); await q.waitFor(); // the same choice again, no card
  await button(p, 'Replace everywhere').click();
  await p.getByText('The lessons that use it have the new sound and script.').waitFor({ timeout: 60000 });
}
