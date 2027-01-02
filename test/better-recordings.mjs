// Tidy up, one sentence recorded again, and names that say what is in a recording. Journeys of test/smoke.mjs, with a
// microphone made of a tone that can be silent, and the script the stand-in writes.
import assert from 'node:assert/strict';
import { fingers, phone, pic, until } from './phone-files.mjs';
import { tab } from './recording-editor.mjs';

const button = (p, name) => p.getByRole('button', { name, exact: true });
const mic = (p) => p.evaluate(() => {
  const ctx = new AudioContext(), osc = ctx.createOscillator(), g = ctx.createGain(); void ctx.resume();
  osc.frequency.value = 220; g.gain.value = 0; osc.connect(g); osc.start();
  window.talk = (v) => { g.gain.value = v; }; window.streams = [];
  navigator.mediaDevices.getUserMedia = async () => { const to = ctx.createMediaStreamDestination(); g.connect(to); window.streams.push(to.stream); return to.stream; };
});
const talk = (p, v) => p.evaluate((x) => window.talk(x), v);
const files = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^users\/teacher1\/archive\/[^/]+$/.test(k) && v.kind === 'audio' && !v.deletedAt).map(([k, v]) => ({ id: k.split('/').pop(), ...v })).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)));
const clean = (p) => p.evaluate(() => { const all = JSON.parse(localStorage.mockfs); for (const k of Object.keys(all)) if (/^users\/teacher1\/(archive|media)\//.test(k)) delete all[k]; localStorage.mockfs = JSON.stringify(all); });
const LINES = [[2.4, 5.2, 'Good morning, and welcome to the city museum.'], [5.9, 9.1, 'The tour starts at half past ten by the main door.'], [9.8, 12.4, 'Please don’t touch the paintings.']];
// 15 seconds: a quiet room, three sentences, a quiet room.
async function open(p, base, { ai = false, times = true } = {}) {
  const id = await p.evaluate(async ({ LINES, ai, times }) => {
    const { saveSound, archiveAdd } = await import('/src/lib/archive.ts'), { saveTracks } = await import('/src/media/trackStore.ts'), { encodeMp3 } = await import('/src/lib/audioEncode.ts');
    const rate = 16000, space = 'user:teacher1', x = Float32Array.from({ length: rate * 15 }, (_, i) => { const t = i / rate; return LINES.some(([a, b]) => t >= a + 0.1 && t < b - 0.1) ? 0.1 * Math.sin(2 * Math.PI * 220 * t) : 0; });
    const clip = { id: 'c1', src: 'main', a: 0, b: 15, at: 0, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }, more = { gain: 1, mute: false, solo: false, noise: 0, echo: 0 };
    const project = { gain: 1, loud: false, markers: [{ id: 'k', t: 11, name: 'Marker 1' }], tracks: [{ id: 'v', name: 'Speaker 1', kind: 'voice', clips: [clip], ...more }, { id: 's', name: 'Sound effects', kind: 'sfx', clips: [], ...more }], lines: LINES.map(([a, b, text], i) => ({ id: 'l' + i, text, track: 'v', a, b, ...(ai ? { ai: { src: 'main', voice: 'alloy', way: 'clear' } } : {}), ...(times ? {} : { untimed: true }) })) };
    const kept = await saveTracks(space, project, { main: x }, { main: 'Recording' }, rate, new Map()), script = project.lines.map((l) => ({ text: l.text, who: 'Speaker 1', t: l.a, e: l.b }));
    const { mediaId } = await saveSound(space, await encodeMp3(x, rate, 'small'), { title: 'The museum', script, duration: 15, project: kept });
    return archiveAdd('teacher1', { kind: 'audio', name: 'The museum', folder: '', tags: [], size: 90000, home: { classId: space, mediaId }, script, duration: 15, kept: true });
  }, { LINES, ai, times });
  await p.goto(`${base}/media/recording/${id}?as=teacher`); await p.locator('.sx .sx-tl').waitFor({ timeout: 60000 }); await p.locator('.sx-clip').first().waitFor();
  return id;
}
const row = async (p, id) => (await files(p)).find((x) => x.id === id);
const starts = (p) => p.locator('.sx-line').evaluateAll((l) => l.map((x) => { const [, m, s] = /(\d+):([\d.]+) to/.exec(x.getAttribute('aria-label')) ?? []; return m * 60 + +s; }));
const long = async (p) => { const [, m, s] = /\/ (\d+):([\d.]+)/.exec(await p.locator('.sx').innerText()); return m * 60 + +s; };
const note = (p, words) => p.locator('.ed-note', { hasText: words });
const noSave = async (p) => assert.doesNotMatch(await p.locator('.ed-bar, .sx-bar').first().innerText().catch(() => ''), /\bsav(e|ed|ing)\b/i);

async function tidy(s, base, axe) {
  const { p } = s; await p.setViewportSize({ width: 1300, height: 900 }); await clean(p); const id = await open(p, base);
  await tab(p, 'Sound').click(); await p.getByText('Tidy up cuts 5 seconds of silence and makes the volume even.').waitFor(); const was = await starts(p);
  const head = async () => { const [, m, s] = /(\d+):([\d.]+)\s*\/ \d/.exec(await p.locator('.sx').innerText()); return m * 60 + +s; }; await p.keyboard.press('End'); await until(p, 'the playhead isn’t at the end', async () => (await head()) === 15);
  await button(p, 'Tidy up').click(); await note(p, 'Cut 5 seconds of silence. The volume is even now.').waitFor(); await p.getByText('The recording has no silence at the ends, and the volume is even.').waitFor();
  assert.ok(await button(p, 'Tidy up').isDisabled()); assert.ok(await p.getByRole('switch', { name: 'Even out voices' }).isChecked()); const len = await long(p); assert.ok(len > 9.9 && len < 10.8, `it is ${len} s long`); assert.ok((await head()) <= len, 'the playhead stands after the end');
  const now = await starts(p); assert.equal(now.length, 3); assert.ok(Math.abs(was[1] - now[1] - 2.25) < 0.12, `the script moved: ${was} ${now}`); await noSave(p); await axe(p, 'Recording editor: tidied up'); await pic(p, 'tidy');
  // My Files has the shorter one, and the raw sound is still whole.
  await until(p, 'the tidied sound isn’t in My Files', async () => Math.abs((await row(p, id)).duration - len) < 0.1, 60000);
  // One Undo, in the note, and everything is back.
  await note(p, 'Cut 5 seconds').getByRole('button', { name: 'Undo' }).click(); assert.equal(await long(p), 15); assert.deepEqual(await starts(p), was); assert.ok(!(await p.getByRole('switch', { name: 'Even out voices' }).isChecked())); await note(p, 'Cut 5 seconds').waitFor({ state: 'detached' }); assert.ok(await button(p, 'Undo').isDisabled());
  await until(p, 'the whole sound isn’t back in My Files', async () => (await row(p, id)).duration === 15, 60000);
}

async function sayAgain(s, base, axe) {
  const { p } = s; await p.setViewportSize({ width: 1300, height: 900 }); await clean(p); await open(p, base); await mic(p);
  const win = p.getByRole('dialog', { name: 'Record this sentence again' }), size = async () => { const b = await win.boundingBox(); return `${b.width}x${b.height}`; }, was = await starts(p), len = await long(p);
  const take = async (v, ms) => { await win.getByText('Listen to the seconds before the sentence…').waitFor(); await win.getByText(/^Say the sentence in/).waitFor({ timeout: 15000 }); sizes.add(await size()); await button(win, 'Stop recording').waitFor({ timeout: 15000 }); await p.waitForTimeout(500); await talk(p, v); await p.waitForTimeout(ms); await talk(p, 0); await p.waitForTimeout(500); sizes.add(await size()); await button(win, 'Stop recording').click(); };
  await tab(p, 'Script').click(); await button(p, 'Record this sentence again').nth(1).click(); await win.getByText('The tour starts at half past ten by the main door.').waitFor(); await p.waitForTimeout(500); const sizes = new Set([await size()]); await axe(p, 'Record this sentence again: ready');
  // Nobody spoke: it says so, and nothing changed.
  await button(win, 'Record the sentence').click(); await take(0, 600); await win.getByText('We couldn’t hear a voice in the new take. Move closer to the microphone and try again. The recording hasn’t changed.').waitFor({ timeout: 30000 }); sizes.add(await size());
  // A quieter voice, for longer. Old and new can be heard; the old one stays when the teacher says so.
  await button(win, 'Record the sentence').click(); await take(0.03, 4500); await button(win, 'Keep the new one').waitFor({ timeout: 30000 }); sizes.add(await size()); assert.equal(sizes.size, 1, `the window changes size: ${[...sizes]}`); await axe(p, 'Record this sentence again: old and new'); await pic(p, 'say-again');
  for (const k of ['the old one', 'the new one']) { await button(win, `Play ${k}`).click(); await button(win, `Stop ${k}`).waitFor(); }
  await button(win, 'Keep the old one').click(); await win.waitFor({ state: 'detached' }); assert.deepEqual(await starts(p), was); assert.equal(await p.evaluate(() => window.streams.flatMap((x) => x.getTracks()).filter((t) => t.readyState === 'live').length), 0, 'the microphone is still on');
  // The new one takes its place: what comes after moves, and it is as loud as the rest.
  await button(p, 'Record this sentence again').nth(1).click(); await button(win, 'Record the sentence').click(); await take(0.03, 4500); await button(win, 'Keep the new one').click({ timeout: 30000 }); await note(p, 'The new sentence is in the recording.').waitFor();
  const now = await starts(p), by = (await long(p)) - len; assert.ok(by > 0.8 && by < 3.5, `it grew by ${by}`); assert.deepEqual(now.slice(0, 2), was.slice(0, 2)); assert.ok(Math.abs(now[2] - was[2] - by) < 0.15, `the third line moved by ${now[2] - was[2]}, not ${by}`); assert.equal(await p.locator('.sx-clip').count(), 3);
  const gain = await p.locator('.sx-clip').nth(1).innerText(); assert.match(gain, /3\d\d%|2\d\d%|300%/, `a quiet take is turned up: ${gain}`);
  await until(p, 'the new take isn’t in My Files', async () => (await files(p))[0].duration > 15.5, 60000);
  await note(p, 'The new sentence').getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await starts(p), was); assert.equal(await long(p), len);
}

// A mistake cut out of a sentence first, then that sentence made again with a real voice: a recorded one, through the microphone.
async function cutThenAgain(s, base) {
  const { p } = s; await p.setViewportSize({ width: 1300, height: 900 }); await clean(p); const id = await open(p, base), was = await starts(p);
  await p.evaluate(async () => {
    const ctx = new AudioContext(), to = ctx.createMediaStreamDestination(); void ctx.resume();
    const voice = await ctx.decodeAudioData(await (await fetch('/test/fixtures/landing/line1.wav')).arrayBuffer());
    window.speak = () => new Promise((done) => { const s = ctx.createBufferSource(); s.buffer = voice; s.connect(to); s.onended = () => done(voice.duration); s.start(); });
    navigator.mediaDevices.getUserMedia = async () => to.stream.clone();
  });
  // A second cut out of the middle sentence, dragging along the times.
  const clip = await p.locator('.sx-clip').first().boundingBox(), ruler = await p.locator('.sx-ruler, .tl-ruler').first().boundingBox(), at = (t) => clip.x + (clip.width * t) / 15, y = ruler.y + ruler.height / 2;
  await p.mouse.move(at(7), y); await p.mouse.down(); await p.mouse.move(at(8), y, { steps: 8 }); await p.mouse.up(); await button(p, 'Cut this part').click();
  await until(p, 'the mistake isn’t cut', async () => Math.abs((await long(p)) - 14) < 0.2); const cut = await starts(p), len = await long(p); assert.deepEqual(cut.slice(0, 2), was.slice(0, 2)); assert.ok(Math.abs(was[2] - cut[2] - 1) < 0.2, `the third line is at ${cut[2]}`);
  // The sentence again. Two parts of the old one are left, and both of them go.
  const win = p.getByRole('dialog', { name: 'Record this sentence again' }); await tab(p, 'Script').click(); await button(p, 'Record this sentence again').nth(1).click(); await win.getByText('The tour starts at half past ten by the main door.').waitFor();
  await button(win, 'Record the sentence').click(); await button(win, 'Stop recording').waitFor({ timeout: 30000 }); const said = await p.evaluate(() => window.speak()); await p.waitForTimeout(500); await button(win, 'Stop recording').click();
  await button(win, 'Keep the new one').click({ timeout: 30000 }); await note(p, 'The new sentence is in the recording.').waitFor();
  const now = await starts(p), by = (await long(p)) - len; assert.deepEqual(now.slice(0, 2), cut.slice(0, 2)); assert.ok(Math.abs(now[2] - cut[2] - by) < 0.15, `the third line moved by ${now[2] - cut[2]}, not ${by}`);
  // What is saved: the first and the third sentence as they were, and only the new voice between them.
  const whole = await long(p); await until(p, 'the new sentence isn’t in My Files', async () => Math.abs((await row(p, id)).duration - whole) < 0.2, 60000);
  const heard = await p.evaluate(async (file) => {
    const { archiveGet, loadManifest, soundUrl } = await import('/src/lib/archive.ts'), f = await archiveGet('teacher1', file), m = await loadManifest(f.home.classId, f.home.mediaId);
    const ctx = new AudioContext(), b = await ctx.decodeAudioData(await (await fetch(await soundUrl(f.home.classId, f.home.mediaId, m))).arrayBuffer()), x = b.getChannelData(0), r = b.sampleRate; await ctx.close();
    // How loud each tenth of a second is, and how much of it is the old tone.
    return Array.from({ length: Math.floor((x.length / r) * 10) }, (_, k) => { const n = Math.round(r / 10), from = k * n; let all = 0, c = 0, d = 0; for (let i = 0; i < n; i++) { const v = x[from + i], a = (2 * Math.PI * 220 * i) / r; all += v * v; c += v * Math.cos(a); d += v * Math.sin(a); } return { rms: Math.sqrt(all / n), tone: all ? (2 * (c * c + d * d)) / (n * all) : 0 }; });
  }, id);
  const part = (a, b) => heard.slice(Math.ceil(a * 10), Math.floor(b * 10)), old = (l) => l.filter((h) => h.rms > 0.02 && h.tone > 0.9).length, loud = (l) => l.filter((h) => h.rms > 0.01).length;
  const first = part(2.6, 5), middle = part(5.4, now[2] - 0.2), third = part(now[2] + 0.3, now[2] + 2.2);
  assert.ok(old(first) > first.length * 0.9, 'the first sentence has changed'); assert.ok(old(third) > third.length * 0.9, 'the third sentence has changed');
  assert.equal(old(middle), 0, 'some of the old sentence is left'); assert.ok(loud(middle) > said * 4, `the new voice isn’t there: ${loud(middle)} tenths of ${said} s`);
}

async function whichPart(s, base) {
  const { p } = s; await p.setViewportSize({ width: 1300, height: 900 }); await clean(p);
  // No times in the script: the teacher is told to choose the words on the wave, and that part is what is recorded.
  await open(p, base, { times: false }); await mic(p); await tab(p, 'Script').click(); await button(p, 'Record this sentence again').first().click(); await note(p, 'The script doesn’t show when this sentence is said.').waitFor(); assert.equal(await p.getByRole('dialog').count(), 0);
  const ruler = await p.locator('.sx-ruler, .tl-ruler').first().boundingBox(); await p.mouse.move(ruler.x + 100, ruler.y + ruler.height / 2); await p.mouse.down(); await p.mouse.move(ruler.x + 260, ruler.y + ruler.height / 2, { steps: 6 }); await p.mouse.up();
  await button(p, 'Record this part again').click(); await p.getByRole('dialog', { name: 'Record this part again' }).getByText(/^The part you chose is \d+ seconds? long\.$/).waitFor(); await p.keyboard.press('Escape');
  // A voice made with AI offers its own way in the same place.
  await clean(p); await open(p, base, { ai: true }); await tab(p, 'Script').click(); await button(p, 'Make it again as…').first().waitFor(); assert.equal(await button(p, 'Record this sentence again').count(), 0);
}

async function names(s, base, axe) {
  const { p, demo } = s; await p.setViewportSize({ width: 1300, height: 900 }); await clean(p); await p.evaluate(() => localStorage.setItem('ll.countIn', '{}'));
  const name = p.locator('.sx-name'), called = (what) => p.waitForFunction((n) => document.querySelector('.sx-name')?.value === n, what, { timeout: 60000 });
  const record = async (at, quiet = 1200) => { await mic(p); await button(at, 'Start recording').click(); await button(at, 'Stop recording').or(button(at, 'Stop')).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(quiet); await talk(p, 0.1); await p.waitForTimeout(1500); await talk(p, 0); await p.waitForTimeout(quiet); await button(at, 'Stop recording').or(button(at, 'Stop')).first().click(); await p.locator('.sx-clip').first().waitFor(); };
  const fresh = async () => { await p.goto(`${base}/media/recording/new?as=teacher`); await button(p, 'Start recording').waitFor({ timeout: 60000 }); };
  // Its first words, once the script is there, and Tidy up is offered, never done.
  await fresh(); await record(p); await called('Could you explain that?'); await note(p, /^The script is ready\. Tidy up cuts \d seconds? of silence and makes the volume even\./).waitFor(); await axe(p, 'Recording editor: Tidy up is offered'); await pic(p, 'offer');
  assert.equal(await p.locator('.sx-line').count(), 2); await note(p, 'The script is ready').getByRole('button', { name: 'Tidy up' }).click(); await note(p, /^Cut \d seconds? of silence\. The volume is even now\./).waitFor();
  await until(p, 'My Files has another name', async () => (await files(p))[0]?.name === 'Could you explain that?', 60000);
  // The same words again get a number.
  await fresh(); await record(p, 600); await until(p, 'the second has no number', async () => (await files(p)).some((x) => x.name === 'Could you explain that? (2)'), 60000); await called('Could you explain that? (2)'); await p.waitForTimeout(4000); assert.deepEqual((await files(p)).map((x) => x.name).sort(), ['Could you explain that?', 'Could you explain that? (2)']);
  // A name the teacher typed stays, whatever the script says.
  await fresh(); await name.fill('My own name'); await record(p, 600); await note(p, 'The script is ready').waitFor({ timeout: 60000 }); await until(p, 'the typed name went', async () => (await files(p)).some((x) => x.name === 'My own name'), 60000); assert.equal(await name.inputValue(), 'My own name');
  // In a task, with no words heard: the task’s name.
  await p.evaluate(async ({ classId, itemId }) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'classes', classId, 'items', itemId, 'tasks', 'station'), { kind: 'task', order: 93, title: 'At the station', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Listen to this.' }] }] } }); }, demo);
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher&task=station`); const words = p.locator('.ProseMirror', { hasText: 'Listen to this.' }).first(); await words.waitFor({ timeout: 60000 });
  await words.click(); await p.keyboard.press('End'); await p.keyboard.type('/sound'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.getByText('Record your voice here and edit it.').or(p.getByRole('tab', { name: 'Record' })).or(p.getByRole('button', { name: /^Record/ })).first().click();
  const ed = p.getByRole('dialog', { name: 'Recording editor' }); await ed.waitFor(); await record(ed, 600); await called('At the station');
  await until(p, 'the recording made in a task isn’t in My Files', async () => (await files(p)).length === 4, 60000); await until(p, 'it isn’t named after its words', async () => (await files(p)).filter((x) => /^Could you explain that\?( \(\d\))?$/.test(x.name)).length === 3, 60000); // it is in the class’s own folder, so it needs no number
}

async function onAPhone(s, base, axe) {
  await clean(s.p); const d = await phone(s, 390, 760); await d.goto(`${base}/media`); await button(d, 'Record').waitFor({ timeout: 90000 }); await mic(d);
  await button(d, 'Record').tap(); await button(d, 'Stop').waitFor(); await d.waitForTimeout(2500); await talk(d, 0.1); await d.waitForTimeout(3000); await talk(d, 0); await d.waitForTimeout(2500); await button(d, 'Stop').tap();
  const name = d.getByRole('textbox', { name: 'Name' }); await button(d, 'Tidy up').waitFor({ timeout: 60000 }); assert.equal(await name.inputValue(), 'Could you explain that?'); await until(d, 'My Files has another name', async () => (await files(d))[0]?.name === 'Could you explain that?', 30000);
  const was = (await files(d))[0].duration; await fingers(d, '.pm-listen', 'the recording'); await axe(d, 'A recording on a phone, with Tidy up');
  await button(d, 'Tidy up').tap(); await d.getByText(/^Cut \d seconds of silence\. The volume is even now\.$/).waitFor(); await until(d, 'the tidied sound isn’t in My Files', async () => (await files(d))[0].duration < was - 2, 30000);
  await button(d, 'Undo').tap(); await until(d, 'Undo didn’t put it back', async () => (await files(d))[0].duration === was, 30000); await button(d, 'Tidy up').waitFor();
  // A sentence again, by touch.
  const win = d.getByRole('dialog', { name: 'Record this sentence again' }); await button(d, 'Record this sentence again').first().tap(); await win.waitFor(); await d.waitForTimeout(400); await fingers(d, '.wn.ra', 'the window'); await button(win, 'Record the sentence').tap(); await button(win, 'Stop recording').waitFor({ timeout: 20000 }); await talk(d, 0.1); await d.waitForTimeout(2500); await talk(d, 0); await button(win, 'Stop recording').tap(); await button(win, 'Keep the new one').waitFor({ timeout: 30000 }); await fingers(d, '.wn.ra', 'old and new'); await axe(d, 'Record this sentence again on a phone'); await pic(d, 'phone-again');
  await button(win, 'Keep the new one').tap(); await d.getByText('The new sentence is in the recording.').waitFor(); await until(d, 'the new sentence isn’t in My Files', async () => { const f = (await files(d))[0]; return f.duration !== was && f.script?.length === 2; }, 30000); assert.equal((await files(d)).length, 1); assert.doesNotMatch(await d.locator('.pm').innerText(), /\bsav(e|ed|ing)\b/i);
  // A name the teacher types stays.
  await name.fill('At the café'); await name.press('Enter'); await until(d, 'the typed name isn’t kept', async () => (await files(d))[0].name === 'At the café');
}

// Opened later, not straight after recording: the same Tidy up, Undo and sentence again.
async function laterOnAPhone(s, base, axe) {
  await clean(s.p); const id = await open(s.p, base), d = await phone(s, 390, 760), row = async (x = id) => (await files(d)).find((f) => f.id === x);
  const manifest = (x) => d.evaluate((m) => JSON.parse(localStorage.mockfs)[`users/teacher1/media/${m}`] ?? Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k.endsWith('/' + m))?.[1], x);
  // One without tracks, as a recording made on a phone and never changed is; one a lesson plays; one of AI voices.
  const more = await d.goto(`${base}/media`).then(() => button(d, 'Record').waitFor({ timeout: 90000 })).then(() => d.evaluate(async (from) => {
    const { archiveAdd, archiveGet, loadManifest, saveSound, soundUrl } = await import('/src/lib/archive.ts'), space = 'user:teacher1', was = await archiveGet('teacher1', from), m = await loadManifest(space, was.home.mediaId), blob = await (await fetch(await soundUrl(space, was.home.mediaId, m))).blob();
    const make = async (name, meta, row) => { const script = m.script.map(({ who: _, ...l }) => l), { mediaId } = await saveSound(space, blob, { title: name, script, duration: 15, ...meta }); return archiveAdd('teacher1', { kind: 'audio', name, folder: '', tags: [], size: 90000, home: { classId: space, mediaId }, script, duration: 15, kept: true, ...row }); };
    const p = JSON.parse(m.project); p.project.lines = p.project.lines.map((l) => ({ ...l, ai: { src: 'main', voice: 'alloy', way: 'clear' } }));
    return { plain: await make('Plain', {}, {}), used: await make('Used', {}, { usedAt: 5 }), ai: await make('Voices', { project: JSON.stringify(p) }, {}) };
  }, id));
  const show = async (x) => { await d.goto(`${base}/media/recording/${x}`); await d.locator('.pm-script p').first().waitFor({ timeout: 60000 }); };
  const again = button(d, 'Record this sentence again'), win = d.getByRole('dialog', { name: 'Record this sentence again' });

  await show(more.plain); await button(d, 'Tidy up').waitFor(); assert.equal(await again.count(), 3); assert.doesNotMatch(await d.locator('.pm-script').innerText(), /Speaker 1/, 'the script is as it was kept');
  await fingers(d, '.pm-listen', 'a recording opened later'); await axe(d, 'A recording opened later on a phone'); await pic(d, 'phone-later');
  const was = await row(more.plain); await button(d, 'Tidy up').tap(); await d.getByText(/^Cut \d seconds of silence\. The volume is even now\.$/).waitFor({ timeout: 60000 }); await pic(d, 'phone-later-tidied');
  await until(d, 'the tidied sound isn’t in My Files', async () => (await row(more.plain)).duration < was.duration - 2, 30000); assert.ok((await manifest(was.home.mediaId)).project, 'its tracks are kept, so a computer can change it'); assert.doesNotMatch(await d.locator('.pm-script').innerText(), /Speaker 1/); assert.ok((await row(more.plain)).script.every((l) => !l.who), 'nobody is named in the script');
  await button(d, 'Undo').tap(); await until(d, 'Undo didn’t put it back', async () => (await row(more.plain)).duration === was.duration, 30000);
  await button(d, 'Tidy up').tap(); await until(d, 'tidied again', async () => (await row(more.plain)).duration < was.duration - 2, 30000);
  // Opened once more: it has been tidied, and a sentence goes in.
  await show(more.plain); await again.first().waitFor(); assert.equal(await button(d, 'Tidy up').count(), 0); await mic(d); const short = (await row(more.plain)).duration;
  await again.nth(1).tap(); await win.waitFor({ timeout: 60000 }); await button(win, 'Record the sentence').tap(); await button(win, 'Stop recording').waitFor({ timeout: 20000 }); await talk(d, 0.1); await d.waitForTimeout(2500); await talk(d, 0); await button(win, 'Stop recording').tap(); await button(win, 'Keep the new one').tap({ timeout: 30000 });
  await d.getByText('The new sentence is in the recording.').waitFor(); await until(d, 'the new sentence isn’t in My Files', async () => (await row(more.plain)).duration !== short, 30000); assert.equal((await row(more.plain)).script.length, 3);

  // With tracks and a pause point: the point stays with its words. Without a connection the change waits, and leaving asks.
  await d.evaluate(async (x) => { const { archiveGet, loadManifest } = await import('/src/lib/archive.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'), f = await archiveGet('teacher1', x), m = await loadManifest(f.home.classId, f.home.mediaId), p = JSON.parse(m.project); p.project.markers[0].pause = true; await updateDoc(doc(db, 'users', 'teacher1', 'media', f.home.mediaId), { project: JSON.stringify(p) }).catch(() => {}); }, id);
  await show(id); await button(d, 'Tidy up').waitFor(); const old = await row(); await d.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => window.isOn ?? false, configurable: true }); });
  await button(d, 'Tidy up').tap(); await d.getByText('We couldn’t put your change in My Files. Keep this page open, and we’ll keep trying.').waitFor({ timeout: 60000 }); assert.equal((await row()).duration, old.duration);
  await d.locator('.pm-bar a, .pm-bar button').first().tap(); await button(d, 'Stay here').tap(); await d.evaluate(() => { window.isOn = true; window.dispatchEvent(new Event('online')); });
  await until(d, 'the change went up when the connection came back', async () => (await row()).duration < old.duration - 2, 30000); await d.getByText('This recording is in My Files.').waitFor();
  const marks = JSON.parse((await manifest(old.home.mediaId)).project).project.markers; assert.equal(marks.length, 1); assert.ok(marks[0].t < 10, 'the marker moved with its words'); assert.ok((await row()).tracks.length);

  // AI voices are never recorded over here.
  await show(more.ai); await button(d, 'Tidy up').waitFor(); assert.equal(await again.count(), 0);
  // Changed on a computer meanwhile: the newer one stays.
  await show(more.used); await button(d, 'Tidy up').waitFor(); const u = await row(more.used);
  await d.evaluate(async (x) => { const { archiveGet, loadManifest, replaceSound } = await import('/src/lib/archive.ts'), f = await archiveGet('teacher1', x), m = await loadManifest(f.home.classId, f.home.mediaId); await replaceSound('teacher1', f, null, { script: m.script, duration: 14 }, undefined, { v: 7 }); }, more.used);
  await button(d, 'Tidy up').tap(); await d.getByText(/^This recording was changed somewhere else/).waitFor({ timeout: 60000 }); assert.equal((await row(more.used)).duration, 14); assert.equal(await button(d, 'Tidy up').count(), 0);
  // In a lesson: learners hear it, so it stays as it is, and a copy can change.
  await d.evaluate(async (m) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await setDoc(doc(db, 'sharedDocs', 'lesson-x'), { owner: 'teacher1', kind: 'lesson', title: 'The museum' }); await setDoc(doc(db, 'sharedDocs', 'lesson-x', 'tasks', 't1'), { title: 'Listen', content: { type: 'doc', content: [{ type: 'mediaPlayer', attrs: { media: m } }] } }); }, u.home.mediaId);
  await show(more.used); await d.getByText('A lesson plays this recording, so it stays as it is. You can change a copy.').waitFor(); for (const x of ['Tidy up', 'Edit the recording']) assert.equal(await button(d, x).count(), 0); assert.equal(await again.count(), 0);
  await button(d, 'Make a copy').tap(); await button(d, 'Edit the recording').waitFor({ timeout: 60000 }); assert.equal(await d.getByRole('textbox', { name: 'Name' }).inputValue(), 'Used 2'); assert.equal((await row(more.used)).duration, 14, 'the one in the lesson has changed'); await d.goBack(); await button(d, 'Make a copy').waitFor();
}

export const betterRecordings = {
  'Better recordings: Tidy up cuts the silence and evens the volume, and one Undo puts everything back': tidy,
  'Better recordings: one sentence is recorded again, in one window, and the rest moves to fit': sayAgain,
  'Better recordings: a mistake is cut out, and the sentence is made again with a real voice': cutThenAgain,
  'Better recordings: without times a part of the wave is recorded again, and an AI voice makes its line again': whichPart,
  'Better recordings: a new recording is named after its words or its task, and a typed name stays': names,
  'Better recordings: Tidy up, a sentence again and the name on a phone, by touch': onAPhone,
  'Better recordings: Tidy up and a sentence again in a recording opened later on a phone': laterOnAPhone,
};
