// Quicker everyday editing in recordings (SOW-027): the keyboard, speech at the playhead, reading from a script on
// any take, the count-in and the microphone, zooming, Shift Delete, the effects and saving with its tracks.
import { choose as pick, listening, main, maker, ownLyrics, ownScript } from './makers.mjs';
import assert from 'node:assert/strict';
import { choose, tab } from './recording-editor.mjs';

const button = (p, name) => p.getByRole('button', { name, exact: true });
const clip = (id, at, len, more = {}) => ({ id, src: 'main', a: at % 5, b: (at % 5) + len, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
const track = (id, name, clips, more = {}) => ({ id, name, kind: 'voice', clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
const line = (id, tr, a, b, text) => ({ id, text, track: tr, a, b });
const DIALOGUE = {
  gain: 1, loud: false,
  tracks: [
    track('m', 'Maya', [clip('m1', 1, 4), clip('m2', 7.2, 2.2), clip('m3', 15, 4)]),
    track('t', 'Tom', [clip('t1', 10, 4), clip('t2', 20, 2)]),
    track('s', 'Sound effects', [], { kind: 'sfx' }),
  ],
  lines: [line('l1', 'm', 1, 5, 'Shall we go out tonight?'), line('l2', 'm', 7.2, 9.4, 'Which film did you watch?'), line('l3', 't', 10.1, 14, 'The one about the lighthouse.'), line('l4', 'm', 15, 19, 'Was it any good?'), line('l5', 't', 20, 22, 'Very good.')],
};
// A saved recording with its tracks, opened at its own address.
async function openSaved(p, base, demo, project = DIALOGUE, { seconds = 12, name = 'After the film', goto = true } = {}) {
  const id = await p.evaluate(async ({ demo, project, seconds, name }) => {
    const { saveSound, archiveAdd } = await import('/src/lib/archive.ts');
    const { saveTracks } = await import('/src/media/trackStore.ts');
    const { encodeMp3 } = await import('/src/lib/audioEncode.ts');
    const rate = 16000, x = Float32Array.from({ length: rate * seconds }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / rate) * 0.4 * Math.abs(Math.sin(i / rate * 3)));
    const kept = await saveTracks(demo.classId, project, { main: x }, { main: 'Take' }, rate, new Map());
    const script = project.lines.map((l) => ({ text: l.text, who: project.tracks.find((t) => t.id === l.track).name, t: l.a, e: l.b }));
    const { mediaId } = await saveSound(demo.classId, await encodeMp3(x, rate, 'small'), { title: name, script, duration: 22, project: kept });
    return archiveAdd('teacher1', { kind: 'audio', name, folder: '', tags: [], size: 9000, home: { classId: demo.classId, mediaId }, script, duration: 22 });
  }, { demo, project, seconds, name });
  if (!goto) return id;
  await p.goto(`${base}/media/recording/${id}?as=teacher`);
  await ready(p, project.tracks.reduce((n, t) => n + t.clips.length, 0));
  return id;
}
const ready = async (p, clips) => {
  await p.locator('.sx .sx-tl').waitFor({ timeout: 30000 });
  await p.waitForFunction((n) => document.querySelectorAll('.sx-clip').length === n, clips);
  await tab(p, 'Sound').click();
  await p.evaluate(() => document.activeElement?.blur?.());
};
// Names say where things are, as a screen reader hears them.
const names = (p) => p.locator('.sx-clip, .sx-line').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
const has = async (p, name) => p.waitForFunction((n) => [...document.querySelectorAll('.sx-clip, .sx-line')].some((x) => x.getAttribute('aria-label') === n), name, { timeout: 8000 }).catch(async () => { throw Error(`“${name}” isn’t there: ${(await names(p)).join(' | ')}`); });
const focused = (p) => p.evaluate(() => { const e = document.activeElement; return e?.getAttribute('aria-label') || e?.innerText?.trim() || e?.tagName; });
const head = (p) => p.locator('.daw-lcd b').innerText();
const at = async (p, clock) => { await p.waitForFunction((c) => document.querySelector('.daw-lcd b').textContent === c, clock, { timeout: 8000 }).catch(async () => { throw Error(`the playhead is at ${await head(p)}, not ${clock}`); }); };
// A click on the ruler puts the playhead there; the comma and the full stop take it to the tenth.
async function playhead(p, seconds) {
  await p.keyboard.press('Home');
  for (let i = 0; i < Math.floor(seconds); i++) await p.keyboard.press('ArrowRight');
  for (let i = 0; i < Math.round((seconds % 1) * 10); i++) await p.keyboard.press('.');
  await at(p, `0:${seconds.toFixed(2).padStart(5, '0')}`);
}
const xOf = (p, seconds) => p.evaluate((s) => { const [a, b] = [...document.querySelectorAll('.sx-tick')].slice(0, 2); const t = (e) => e.textContent.split(':').reduce((m, v) => m * 60 + Number(v), 0); const x = (e) => e.getBoundingClientRect().left; return x(a) + ((s - t(a)) * (x(b) - x(a))) / (t(b) - t(a)); }, seconds);
async function select(p, a, b) {
  const y = await p.locator('.sx-ruler').boundingBox();
  await p.keyboard.down('Alt');
  await p.mouse.move(await xOf(p, a), y.y + 12); await p.mouse.down(); await p.mouse.move(await xOf(p, b), y.y + 12, { steps: 4 }); await p.mouse.up();
  await p.keyboard.up('Alt');
  await p.locator('.sx-sel').waitFor();
}
// A microphone that plays a tone, as loud as the test says, and remembers every track it gave out.
const fakeMic = (p) => p.evaluate(() => {
  const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain();
  void ctx.resume(); osc.frequency.value = 300; gain.gain.value = 0.4; osc.connect(gain); osc.start();
  window.mic = { gain: (v) => { gain.gain.value = v; }, tracks: [], live: () => window.mic.tracks.filter((t) => t.readyState === 'live').length };
  const keep = (s) => { window.mic.tracks.push(...s.getTracks()); const clone = s.clone.bind(s); s.clone = () => keep(clone()); return s; };
  navigator.mediaDevices.getUserMedia = async () => { const to = ctx.createMediaStreamDestination(); gain.connect(to); return keep(to.stream); };
});
const quiet = (p) => p.evaluate(() => document.activeElement?.blur?.());
const live = (p) => p.evaluate(() => window.mic.live());

// ------------------------------------------------------------ the keyboard
export async function keyboardOnly(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openSaved(p, base, demo, DIALOGUE, { goto: false });
  await p.goto(`${base}/media?as=teacher`);
  await p.getByRole('link', { name: /After the film/ }).or(p.getByRole('button', { name: /After the film/ })).first().dblclick();
  await ready(p, 5);

  // From the bar with Tab: the transport, the start of every track, then the clips and lines in time order.
  await p.locator('.sx-name').focus();
  const seen = [];
  for (let i = 0; i < 100; i++) {
    await p.keyboard.press('Tab');
    const where = await p.evaluate(() => { const e = document.activeElement; return { name: e.getAttribute('aria-label') || e.innerText?.trim() || '', out: e !== document.body && !e.closest('.sx'), kind: e.closest('.daw-transport') ? 'transport' : e.matches('.sx-clip, .sx-line') ? 'thing' : e.closest('.sx-tl') ? 'head' : e.closest('.side-pane, .task-side') ? 'settings' : 'bar' }; });
    assert.equal(where.out, false, `Tab left the editor for “${where.name}”`);
    seen.push(where);
  }
  const once = seen.slice(0, seen.findIndex((x) => x.kind === 'settings'));
  assert.deepEqual([...new Set(once.map((x) => x.kind))], ['bar', 'transport', 'head', 'thing'], 'one Tab order through the editor');
  assert.deepEqual(once.filter((x) => x.kind === 'thing').map((x) => x.name), [
    'Maya, clip, 0:01.0 to 0:05.0', 'Maya, line, 0:01.0 to 0:05.0: Shall we go out tonight?', 'Maya, clip, 0:07.2 to 0:09.4', 'Maya, line, 0:07.2 to 0:09.4: Which film did you watch?', 'Maya, clip, 0:15.0 to 0:19.0', 'Maya, line, 0:15.0 to 0:19.0: Was it any good?',
    'Tom, clip, 0:10.0 to 0:14.0', 'Tom, line, 0:10.1 to 0:14.0: The one about the lighthouse.', 'Tom, clip, 0:20.0 to 0:22.0', 'Tom, line, 0:20.0 to 0:22.0: Very good.',
  ]);
  for (const n of ['Mute Maya', 'Solo Tom', 'Mute Sound effects', 'Maya volume']) assert(seen.some((x) => x.name === n), `Tab reaches “${n}”`);
  assert.deepEqual(await p.locator('.sx button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || b.innerText.trim()).filter((n) => n.length < 2)), [], 'no button’s name is one letter');

  // Enter on a track’s name goes to its first clip. Three presses move it 0.3 seconds, as one step for Undo.
  await p.locator('.sx-name').focus(); while (await focused(p) !== 'Tom') await p.keyboard.press('Tab');
  await p.keyboard.press('Enter'); assert.equal(await focused(p), 'Tom, clip, 0:10.0 to 0:14.0');
  assert(await p.evaluate(() => { const e = document.activeElement; return e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none' && e.matches('.picked'); }), 'the clip is picked and shows a ring');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await has(p, 'Tom, clip, 0:10.3 to 0:14.3'); assert.equal(await focused(p), 'Tom, clip, 0:10.3 to 0:14.3');
  await p.waitForFunction(() => [...document.querySelectorAll('.sx [role=status]')].some((x) => x.textContent.trim() === 'Tom’s clip now starts at 0:10.3.'));
  // Enter opens its settings, a key changes the volume, Escape goes back to the clip.
  await p.keyboard.press('Enter'); assert.equal(await focused(p), 'Clip volume');
  await p.keyboard.press('ArrowRight'); await p.waitForFunction(() => document.querySelector('.sx-pane .sx-set b').textContent === '105%');
  await axe(p, 'Recording editor: a clip’s settings from the keyboard', out);
  await p.keyboard.press('Escape'); assert.equal(await focused(p), 'Tom, clip, 0:10.3 to 0:14.3');
  await axe(p, 'Recording editor: a clip reached with the keyboard', out);
  // Escape again: the track. Then another clip goes with Delete, and the keyboard stays on the track.
  await p.keyboard.press('Escape'); assert.equal(await focused(p), 'Tom');
  while (await focused(p) !== 'Maya') await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Enter'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  assert.equal(await focused(p), 'Maya, clip, 0:07.2 to 0:09.4');
  await p.keyboard.press('Delete'); await p.waitForFunction(() => document.querySelectorAll('.sx-clip').length === 4);
  await p.waitForFunction(() => [...document.querySelectorAll('.sx [role=status]')].some((x) => x.textContent.trim().startsWith('Clip removed.')));
  assert.equal(await focused(p), 'Maya, clip, 0:15.0 to 0:19.0');
  // One Ctrl Z for each: the clip, the volume, the move.
  await p.keyboard.press('Control+z'); await has(p, 'Maya, clip, 0:07.2 to 0:09.4'); await has(p, 'Tom, clip, 0:10.3 to 0:14.3');
  await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await has(p, 'Tom, clip, 0:10.0 to 0:14.0');
  // A line: Enter opens its words and Escape leaves them.
  await p.keyboard.press('Tab'); assert.match(await focused(p), /^Maya, line, 0:15\.0/);
  await p.keyboard.press('Enter'); assert.equal(await focused(p), 'What is said'); await p.keyboard.type(' Really'); await p.keyboard.press('Escape');
  assert.match(await focused(p), /^Maya, line, 0:15\.0 to 0:19\.0: Was it any good\? Really$/); await p.keyboard.press('Control+z');

  // The voice is a list; noise and echo say that they are pressed.
  await p.keyboard.press('Shift+Tab'); await button(p, 'Voice').click(); await p.locator('.sel-list:visible').getByText('On the phone', { exact: true }).click();
  assert.match(await button(p, 'Voice').innerText(), /On the phone/); await quiet(p); await p.keyboard.press('Control+z');
  await p.locator('.sx-tname', { hasText: 'Maya' }).click();
  for (const g of ['Background noise', 'Room echo']) assert.equal(await p.getByRole('group', { name: g }).getByRole('button', { name: 'Leave' }).getAttribute('aria-pressed'), 'true');

  // With the mouse nothing changes: after a click on a clip the arrows still move the playhead by a second.
  await p.keyboard.press('Escape'); await p.locator('.sx-clip').nth(1).click(); const was = await head(p), secs = (c) => c.split(':').reduce((m, v) => m * 60 + Number(v), 0);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  assert(Math.abs(secs(await head(p)) - secs(was) - 1) < 0.011, 'the playhead moved a second'); await has(p, 'Maya, clip, 0:07.2 to 0:09.4');
  // Nor does its menu, closed with Escape, hand the clip to the arrows.
  await p.locator('.sx-clip').nth(1).click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Duplicate' }).waitFor(); await p.keyboard.press('Escape'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); await has(p, 'Maya, clip, 0:07.2 to 0:09.4');
  await quiet(p); await p.keyboard.press('?'); assert.match(await p.locator('.sc-panel').innerText(), /Split[\s\S]*Delete and close the gap[\s\S]*Show everything/i); await p.keyboard.press('Escape');

  // Closing puts the keyboard on + New.
  while (await button(p, 'Undo').isEnabled()) await button(p, 'Undo').click();
  await p.locator('.ed-mark .suite-icon').click();
  const discard = button(p, 'Discard recording'); await Promise.race([p.waitForURL(/\/media(\?|$)/), discard.waitFor().then(() => discard.click()).catch(() => {})]); await p.waitForURL(/\/media(\?|$)/);
  await p.waitForFunction(() => /New$/.test(document.activeElement?.innerText ?? ''), null, { timeout: 8000 });
}

// ------------------------------------------------------------ zoom, Shift Delete and the effects
export async function quickEdits(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openSaved(p, base, demo);
  const lines = p.locator('.sx-line');
  // Shift Delete: everything after it moves back by its length, on every track. One Ctrl Z puts it back.
  await p.locator('.sx-clip[aria-label^="Tom, clip, 0:10"]').click(); await p.keyboard.press('Shift+Delete');
  for (const n of ['Maya, clip, 0:11.0 to 0:15.0', 'Tom, clip, 0:16.0 to 0:18.0', 'Maya, line, 0:11.0 to 0:15.0: Was it any good?', 'Tom, line, 0:16.0 to 0:18.0: Very good.', 'Maya, clip, 0:07.2 to 0:09.4']) await has(p, n);
  assert.equal(await lines.count(), 4, 'its own line went with it');
  assert.equal(await p.locator('.ed-note span').innerText(), 'Clip removed and the gap closed. Press Ctrl+Z to restore the clip.');
  await p.keyboard.press('Control+z'); await has(p, 'Tom, clip, 0:10.0 to 0:14.0'); await has(p, 'Maya, clip, 0:15.0 to 0:19.0'); assert.equal(await lines.count(), 5);
  // Delete alone leaves the gap. The menu has both.
  const tom = p.locator('.sx-clip[aria-label^="Tom, clip, 0:10"]');
  await tom.click(); await p.keyboard.press('Delete'); await p.waitForFunction(() => document.querySelectorAll('.sx-clip').length === 4); await has(p, 'Maya, clip, 0:15.0 to 0:19.0'); await p.keyboard.press('Control+z');
  await p.keyboard.press('Escape'); await tom.click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Delete and close the gap/ }).click(); await has(p, 'Maya, clip, 0:11.0 to 0:15.0'); await p.keyboard.press('Control+z');

  // With nothing chosen the button that zooms to it is off. A stretch fills the view, 0 shows it all.
  await p.keyboard.press('Escape'); const zoom = button(p, 'Zoom to selection'), label = p.locator('.daw-zoom-n');
  assert.equal(await zoom.getAttribute('aria-disabled'), 'true'); await p.keyboard.press('z'); await p.waitForTimeout(150); assert.equal(await label.innerText(), 'All');
  await select(p, 7, 9); assert.equal(await zoom.getAttribute('aria-disabled'), 'false'); await zoom.click(); await p.waitForTimeout(200);
  const fills = () => p.evaluate(() => { const s = document.querySelector('.sx-sel, .sx-clip.picked').getBoundingClientRect(), v = document.querySelector('.sx-tl').getBoundingClientRect(); return { share: s.width / (v.width - 168), inside: s.left >= v.left + 167 && s.right <= v.right + 1 }; });
  let f = await fills(); assert(f.share >= 0.8 && f.inside, `the stretch fills ${Math.round(f.share * 100)}% of the view`);
  await axe(p, 'Recording editor: zoomed to a stretch', out);
  await p.keyboard.press('0'); await p.waitForFunction(() => document.querySelector('.daw-zoom-n').textContent === 'All');
  await p.keyboard.press('Escape'); await tom.click(); await zoom.click(); await p.waitForTimeout(200); f = await fills(); assert(f.share >= 0.8 && f.inside, 'the picked clip fills the view');
  await p.keyboard.press('0'); await p.keyboard.press('Escape');
  // Zooming keeps the playhead where it is on the screen, with the keys and with the buttons.
  await playhead(p, 11); const x = () => p.evaluate(() => document.querySelector('.sx-playhead').getBoundingClientRect().left), from = await x();
  for (const [how, more, less] of [['the keys', () => p.keyboard.press('+'), () => p.keyboard.press('-')], ['the buttons', () => button(p, 'Zoom in').click(), () => button(p, 'Zoom out').click()]])
    for (const step of [more, more, more, less, less, less]) { await step(); await p.waitForTimeout(80); assert(Math.abs(await x() - from) <= 2, `${how}: the playhead moved ${(await x() - from).toFixed(1)} px`); }

  // The same in a recording of eight minutes, with the playhead in the middle.
  const long = { ...DIALOGUE, lines: [], tracks: [track('m', 'Maya', [clip('m1', 0, 4), clip('m2', 476, 4)])] };
  await openSaved(p, base, demo, long, { name: 'Long talk' });
  const ruler = await p.locator('.sx-ruler .sx-lane').boundingBox(), shown = await p.locator('.sx-tl').boundingBox();
  await p.mouse.click(ruler.x + (shown.x + shown.width - ruler.x) / 2, ruler.y + 12); const mid = await x(), when = await head(p);
  for (const step of ['+', '+', '+', '-', '-', '-']) { await p.keyboard.press(step); await p.waitForTimeout(80); assert(Math.abs(await x() - mid) <= 2, `eight minutes, ${step}: the playhead moved ${(await x() - mid).toFixed(1)} px`); }
  assert.equal(await head(p), when);
  await openSaved(p, base, demo); await playhead(p, 11);

  // Effects: type to find one, Enter adds it at the playhead.
  await p.evaluate(() => document.activeElement?.blur()); await button(p, 'Add a sound effect').focus(); await p.keyboard.press('Enter');
  const find = p.getByRole('combobox', { name: 'Search the sounds' }); await find.waitFor(); assert(await find.evaluate((e) => e === document.activeElement));
  await axe(p, 'Recording editor: effects', out);
  await p.keyboard.type('door'); assert.match(await p.locator('.sx-sfxlist').innerText(), /Found[\s\S]*Doorbell/i); await axe(p, 'Recording editor: effects found', out);
  await p.keyboard.press('Enter'); await find.waitFor({ state: 'detached' }); await has(p, 'Sound effects, clip, 0:11.0 to 0:12.6');
  const pick = async (word) => { await button(p, 'Add a sound effect').click(); await find.waitFor(); await find.fill(word); await p.keyboard.press('Enter'); await find.waitFor({ state: 'detached' }); };
  await pick('CAFE'); await pick('cups');
  await openSaved(p, base, demo); await button(p, 'Add a sound effect').click();
  assert.match(await p.locator('.sx-sfxg').first().innerText(), /^used lately\s+Cups and spoons[\s\S]*Café chatter[\s\S]*Doorbell/i);
  await button(p, 'Hear Doorbell').first().waitFor();
  await find.fill('zebra'); assert.equal(await p.locator('.sx-sfxnone').innerText(), 'No sounds match “zebra”. Try another word, or choose Add, then Sounds from this device.'); await axe(p, 'Recording editor: no effect found', out);
  await p.keyboard.press('Escape'); await find.waitFor({ state: 'detached' }); assert.equal(await focused(p), 'Add a sound effect');

  // Whatever the window, the list is inside it and under the transport, its search box is seen and its rows scroll.
  for (const [width, height] of [[1440, 900], [1024, 768], [1024, 560], [1440, 420]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(150); await button(p, 'Add a sound effect').scrollIntoViewIfNeeded(); await button(p, 'Add a sound effect').click(); await find.waitFor();
    const at = () => p.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), l = document.querySelector('.sx-sfxlist'); return { pop: b('.sx-sfxpop'), bar: b('.daw-transport').bottom, find: b('.sx-sfxfind'), scrolls: l.scrollHeight > l.clientHeight, list: l.clientHeight }; });
    const inside = (g, when) => { const said = `${width} by ${height}, ${when}: ${JSON.stringify(g)}`; assert(g.pop.top >= g.bar && g.pop.bottom <= height && g.pop.left >= 0 && g.pop.right <= width, 'the effects list is outside its place at ' + said); assert(g.find.top >= g.pop.top && g.find.bottom <= g.pop.bottom && g.list >= 60 && g.scrolls, 'its search box or its list can’t be used at ' + said); };
    inside(await at(), 'opened'); for (let i = 0; i < 20; i++) await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100); inside(await at(), 'further down');
    await p.keyboard.press('Escape'); await find.waitFor({ state: 'detached' });
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  // A change while it plays: the sound goes on, with the new mix from the same place.
  await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement?.blur()); await playhead(p, 1); await p.keyboard.press('Space'); await button(p, 'Stop').waitFor(); await p.waitForTimeout(700);
  await p.evaluate(() => performance.clearMarks('recording-mix')); await p.getByRole('slider', { name: 'Maya volume' }).press('ArrowLeft'); await p.waitForFunction(() => performance.getEntriesByName('recording-mix').length > 0); await p.waitForTimeout(300);
  assert(await button(p, 'Stop').isVisible(), 'an edit doesn’t stop the sound'); assert(Number((await head(p)).split(':')[1]) > 1.8, 'and it doesn’t start again'); await button(p, 'Stop').click();
}

// ------------------------------------------------------------ takes: reading, counting in, the microphone
export async function takes(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openSaved(p, base, demo); await fakeMic(p);
  await p.evaluate(() => localStorage.removeItem('ll.countIn'));
  const rest = (await names(p)).filter((n) => !n.startsWith('Recording'));
  // A new track: its settings open, its head says Armed, and the microphone is heard before anything is recorded.
  await playhead(p, 2); await choose(p, 'Add', 'Recording on a new track'); await p.locator('.sx-armed').waitFor();
  assert.match(await p.locator('.sx-pane h4').innerText(), /^Speaker 1$/i);
  await p.getByRole('switch', { name: 'Write a script from my voice with AI' }).uncheck();
  const meter = p.locator('.sx-pane').getByRole('meter', { name: 'Microphone level' });
  await p.locator('.sx-pane .sx-level', { hasText: 'Good level' }).waitFor(); assert(Number(await meter.getAttribute('aria-valuenow')) > 5);
  await p.evaluate(() => window.mic.gain(0)); await p.locator('.sx-pane .sx-level', { hasText: 'Too quiet' }).waitFor();
  // “Too loud” has the colour of something wrong, and only “Good level” is green.
  const colour = async (words) => { const b = p.locator('.sx-pane .sx-level b', { hasText: words }); await b.waitFor(); return b.evaluate((e) => getComputedStyle(e).color); }, token = (name) => p.evaluate((n) => { const e = document.body.appendChild(document.createElement('i')); e.style.color = `var(--${n})`; const c = getComputedStyle(e).color; e.remove(); return c; }, name);
  const quiet = await colour('Too quiet'); await p.evaluate(() => window.mic.gain(4)); const loud = await colour('Too loud'); assert.equal(loud, await token('wrong'));
  if (process.env.PICTURES) { await p.locator('.sx-pane').screenshot({ path: process.env.PICTURES + 'too-loud.png' }); }
  await p.evaluate(() => window.mic.gain(0.4)); const good = await colour('Good level'); assert.equal(good, await token('right')); assert.notEqual(good, loud); assert.notEqual(good, quiet);
  // Closed, the microphone is let go.
  assert.equal(await live(p), 1); await tab(p, 'Sound').click(); await p.waitForFunction(() => window.mic.live() === 0); await p.locator('.sx-armed').waitFor({ state: 'detached' });

  // Read from the script: three lines, each timed as it is read, on the new track. Nothing else changes.
  await choose(p, 'Add', 'Recording from a script');
  const read = p.getByRole('switch', { name: 'Read from a script' }); await read.waitFor(); assert(await read.isChecked());
  await p.getByLabel('Script for this take').fill('Good evening.\nThe doors open at seven.\nPlease have your tickets ready.');
  await axe(p, 'Recording editor: the settings of a take', out);
  await p.keyboard.press('Escape'); await p.keyboard.press('r');
  const now = p.locator('.sx-prompter p.now'); await now.waitFor(); assert.equal(await now.innerText(), 'Good evening.'); assert.match(await p.locator('.sx-prompter').innerText(), /Space for the next line/);
  await p.waitForTimeout(900); await p.keyboard.press('Space'); await p.waitForFunction(() => document.querySelector('.sx-prompter p.now').textContent === 'The doors open at seven.'); await axe(p, 'Recording editor: reading from the script', out);
  assert(Number((await head(p)).split(':')[1]) > 2.7, 'the playhead goes along with the take');
  await p.waitForTimeout(700); await p.keyboard.press('Space'); await p.waitForTimeout(700); assert.match(await p.locator('.sx-prompter').innerText(), /Last line\. Press R to stop\./); await p.keyboard.press('r');
  await p.locator('.sx-clip[aria-label^="Speaker 1, clip, 0:02.0"]').waitFor({ timeout: 15000 });
  const mine = (await names(p)).filter((n) => n.startsWith('Speaker 1, line')).map((n) => /line, 0:([\d.]+) to 0:([\d.]+): (.*)/.exec(n).slice(1));
  assert.deepEqual(mine.map((m) => m[2]), ['Good evening.', 'The doors open at seven.', 'Please have your tickets ready.']);
  assert.equal(mine[0][0], '02.0'); assert(Number(mine[1][0]) > 2.7 && mine[0][1] === mine[1][0] && mine[1][1] === mine[2][0], JSON.stringify(mine));
  assert.equal((await names(p)).filter((n) => n.startsWith('Speaker 1, clip')).length, 1);
  assert.deepEqual((await names(p)).filter((n) => !n.startsWith('Speaker 1')), rest, 'the other tracks are unchanged');
  await p.waitForFunction(() => window.mic.live() === 0);
  await p.waitForFunction(() => [...document.querySelectorAll('.sx [role=status]')].some((x) => /^(Recording stopped\.|Tidy up (cuts|makes) .*)$/.test(x.textContent.trim()))); // and then that Tidy up is there

  // A stretch of Maya’s track: the box has its line, and only that stretch is new.
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.locator('.sx-tname', { hasText: 'Maya' }).click(); await select(p, 7.2, 9.4);
  await choose(p, 'Add', 'Recording from a script');
  assert.equal(await p.getByLabel('Script for this take').inputValue(), 'Which film did you watch?'); assert.match(await p.locator('.sx-pane h4').innerText(), /^Maya, 0:07\.\d to 0:09\.\d/i);
  await p.keyboard.press('r'); await now.waitFor(); await p.waitForTimeout(1200); await p.keyboard.press('r');
  await p.waitForFunction(() => [...document.querySelectorAll('.sx-clip')].filter((x) => /^Maya, clip, 0:0[789]/.test(x.getAttribute('aria-label'))).length === 2, null, { timeout: 15000 });
  const all = await names(p), take = all.find((n) => /^Maya, clip, 0:07/.test(n)), said = all.find((n) => /^Maya, line, 0:07/.test(n));
  assert.equal(said, `${take.replace('clip', 'line')}: Which film did you watch?`, 'the line has the time of the new take');
  for (const n of rest.filter((n) => !/^Maya, (clip|line), 0:07/.test(n))) assert(all.includes(n), `“${n}” is untouched`);

  // The count-in: off to start with; on, it counts three seconds without a sound and Escape stops it.
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); const clips = await p.locator('.sx-clip').count();
  await choose(p, 'Add', 'Recording on a new track'); const count = p.getByRole('switch', { name: 'Count in 3, 2, 1' }); assert.equal(await count.isChecked(), false); await count.click();
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('r');
  const big = p.locator('.sx-count'); await big.waitFor(); assert.match((await big.innerText()).replace(/\s+/g, ' '), /^Recording starts in 3… Press Esc to stop\.$/); await axe(p, 'Recording editor: counting in', out);
  await p.waitForFunction(() => /2…/.test(document.querySelector('.sx-count')?.textContent)); await p.keyboard.press('Escape'); await big.waitFor({ state: 'detached' }); await p.waitForTimeout(500);
  assert.equal(await p.locator('.sx-clip').count(), clips); assert.equal(await button(p, 'Stop recording').count(), 0);
  const t0 = Date.now(); await p.keyboard.press('r'); await button(p, 'Stop recording').first().waitFor(); const waited = Date.now() - t0; assert(waited > 2700 && waited < 5000, `it waited ${waited} ms`);
  await p.waitForTimeout(800); await p.keyboard.press('r'); await p.waitForFunction((n) => document.querySelectorAll('.sx-clip').length === n + 1, clips, { timeout: 15000 });
  const last = (await names(p)).filter((n) => /^Speaker \d, clip/.test(n)).at(-1), len = /0:([\d.]+) to 0:([\d.]+)/.exec(last); assert(len[2] - len[1] < 2, `nothing from the count is in the take: ${last}`);

  // Kept after a reload, on the start screen too, where the microphone has a window of its own. Off again, R starts at once.
  await p.goto(`${base}/media/recording/new?as=teacher`);
  await button(p, 'Start recording').waitFor(); await fakeMic(p); await p.getByText('Press record and start talking').waitFor(); await axe(p, 'Recording editor: the start screen', out);
  assert.equal(await live(p), 0, 'the start screen asks before it opens the microphone'); await p.locator('.rs-mic').click();
  const own = p.getByRole('dialog', { name: 'Microphone' }); await own.locator('.sx-level', { hasText: 'Good level' }).waitFor(); assert(await count.isChecked()); await axe(p, 'Recording editor: the microphone', out);
  await count.click(); await own.getByRole('switch', { name: 'Write a script from my voice with AI' }).uncheck(); await button(own, 'Done').click(); await own.waitFor({ state: 'detached' }); await p.waitForFunction(() => window.mic.live() === 0);
  await quiet(p); await p.keyboard.press('r'); await button(p, 'Stop recording').first().waitFor({ timeout: 1500 }); await p.waitForTimeout(600); await p.keyboard.press('r');
  await p.locator('.sx-clip').first().waitFor({ timeout: 15000 }); await p.waitForFunction(() => window.mic.live() === 0);
}

// ------------------------------------------------------------ speech and songs at the playhead
export async function atThePlayhead(s, base, axe, out, ai) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openSaved(p, base, demo); await p.evaluate(() => ['speech', 'song'].forEach((k) => localStorage.removeItem('ll.addAt.' + k)));
  const before = await names(p), menu = (name) => choose(p, 'Add', name + '…'), d = maker(p, 'Make a listening');
  const added = async () => (await names(p)).filter((n) => !before.includes(n));
  const speak = async (words, where, look) => {
    await menu('Make a listening'); await ownScript(d, words); await main(d, 'Make the voices').click(); await listening(d);
    if (look) await look();
    if (where) await d.getByRole('radio', { name: where }).check();
    await axe(p, 'Make a listening: where it goes', out);
    await main(d, 'Add to the recording').click(); await d.waitFor({ state: 'detached' });
  };
  await playhead(p, 14.4); await menu('Make a listening'); await d.waitFor(); await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' });
  await speak('Two tickets, please.', '', async () => assert(await d.getByRole('radio', { name: 'At the playhead · 0:14.4' }).isChecked(), 'the playhead is chosen to start with')); await p.waitForFunction((n) => document.querySelectorAll('.sx-clip, .sx-line').length === n + 2, before.length);
  let now = await added(); assert.equal(now.length, 2, `only the new clip and its line are new: ${now.join(' | ')}`);
  assert.match(now.find((n) => n.includes(', clip,')), /, clip, 0:14\.4 to /); assert.match(now.find((n) => n.includes(', line,')), /, line, 0:14\.4 to .*: Two tickets, please\.$/);
  await p.keyboard.press('Control+z'); await p.waitForFunction((n) => document.querySelectorAll('.sx-clip, .sx-line').length === n, before.length);
  await speak('See you there.', 'At the end'); await p.waitForFunction((n) => document.querySelectorAll('.sx-clip, .sx-line').length === n + 2, before.length);
  now = await added(); assert.equal(now.length, 2); for (const n of now) assert.match(n, /, 0:22\.\d to /);
  await p.keyboard.press('Control+z');
  await speak('And again.', '', async () => assert(await d.getByRole('radio', { name: 'At the end' }).isChecked(), 'the last choice is the one chosen next time')); await p.keyboard.press('Control+z');

  // A song has the same choice, of its own: left alone, it goes at the playhead.
  await p.evaluate(() => document.activeElement?.blur()); await playhead(p, 5);
  await menu('Make a song'); const e = maker(p, 'Make a song');
  await e.waitFor(); await pick(p, e, 'Music style', 'Pop'); await pick(p, e, 'Length', '30 seconds');
  await ownLyrics(e, 'Hello, hello, sing with me.'); await main(e, 'Make the song').click(); await ai.back(p, 'Your song');
  assert(await e.getByRole('radio', { name: 'At the playhead · 0:05.0' }).isChecked()); await axe(p, 'Make a song: where it goes', out);
  await e.locator('button:not(:disabled)', { hasText: 'Add to the recording' }).click({ timeout: 60000 }); await e.waitFor({ state: 'detached' });
  const song = (await added()).filter((n) => n.includes(', clip,')); assert(song.length > 0 && song.every((n) => /, clip, 0:05\.0 to /.test(n)), song.join(' | '));
}
export { fakeMic, openSaved, playhead, select, button, clip, track, line, DIALOGUE, has, at, focused };
