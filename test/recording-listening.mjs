// Listening tools for recordings (SOW-028): markers and pause points, downloads, even voices, a slower copy, gaps to
// repeat, music under speech, shorter pauses, noise before and after, and the player that stops for a learner.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openNew, says, choose, tab } from './recording-editor.mjs';
import { openSaved, playhead, select, button, clip, track, line, DIALOGUE, has, at } from './recording-everyday.mjs';

const flag = (p, name) => p.locator('.sx-flag', { hasText: name });
const foot = (p) => p.locator('.ed-note span');
const quiet = (p) => p.evaluate(() => document.activeElement?.blur?.());
const tools = async (p) => { await quiet(p); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await tab(p, 'Sound').click(); await p.locator('.lt').waitFor(); };
// One part of the listening tools, open.
const part = async (p, name) => { const b = p.locator('.lt .el-fold-top', { hasText: name }); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
const media = (p, classId) => p.evaluate((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${c}/media/`) && k.split('/').length === 4).map(([k, v]) => ({ id: k.split('/')[3], ...v })), classId);
const total = (p) => p.locator('.daw-lcd').innerText().then((t) => t.split('/').pop().trim().split(':').reduce((m, v) => m * 60 + Number(v), 0));
// The owner’s rule: nothing that opens goes outside the screen.
async function inside(p, locator, what) {
  const r = await locator.evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: innerWidth - b.right, b: innerHeight - b.bottom }; });
  assert(Math.min(r.l, r.t, r.r, r.b) >= 0, `${what} goes outside the screen: ${JSON.stringify(r)}`);
}
const save = async (p) => { await quiet(p); await p.keyboard.press('Control+s'); };
const near = (a, b, by, what) => assert(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

// ------------------------------------------------------------ markers and pause points, in the editor
export async function markers(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await openSaved(p, base, demo);
  const before = (await media(p, demo.classId)).find((m) => m.title === 'After the film');
  await axe(p, 'Recording editor: listening tools', out);
  await playhead(p, 7); await p.keyboard.press('p');
  await p.locator('.sx-flag[aria-label="Marker 1, marker at 0:07.0"]').waitFor();
  await p.keyboard.press('Escape');
  await p.keyboard.press('Home'); for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowRight');
  await at(p, '0:07.00');
  // Cutting 0:02 to 0:04 moves it with everything else, and one Ctrl Z puts it back.
  await select(p, 2, 4); await p.keyboard.press('Delete'); await p.locator('.sx-flag[aria-label="Marker 1, marker at 0:05.0"]').waitFor();
  await p.keyboard.press('Control+z'); await p.locator('.sx-flag[aria-label="Marker 1, marker at 0:07.0"]').waitFor();
  // Dragged along the ruler, then back with the keyboard. Delete takes a picked one away.
  const b = await flag(p, 'Marker 1').boundingBox();
  await p.keyboard.down('Alt'); await p.mouse.move(b.x + 5, b.y + 8); await p.mouse.down(); await p.mouse.move(b.x + 65, b.y + 8, { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Alt');
  assert.equal(await p.locator('.sx-card').count(), 0, 'dragging opens no card'); assert.notEqual(await flag(p, 'Marker 1').getAttribute('aria-label'), 'Marker 1, marker at 0:07.0');
  await p.keyboard.press('Control+z'); await p.locator('.sx-flag[aria-label="Marker 1, marker at 0:07.0"]').waitFor();
  await flag(p, 'Marker 1').click(); await p.locator('.sx-card').waitFor(); await p.keyboard.press('Escape'); await p.locator('.sx-card').waitFor({ state: 'detached' });
  await flag(p, 'Marker 1').focus(); await p.keyboard.press('ArrowRight'); await p.locator('.sx-flag[aria-label="Marker 1, marker at 0:07.1"]').waitFor(); await p.keyboard.press('Control+z');
  await p.keyboard.press('Delete'); await p.locator('.sx-flag').waitFor({ state: 'detached' }); await p.waitForFunction(() => [...document.querySelectorAll('.sx [role=status]')].some((x) => x.textContent.trim() === 'Marker removed.'));
  await p.keyboard.press('Control+z'); await flag(p, 'Marker 1').waitFor();
  // Its card: a pause point with a question. The words typed in it aren’t the editor’s keys.
  await flag(p, 'Marker 1').click(); const card = p.locator('.sx-card'); await card.waitFor();
  await card.getByRole('switch', { name: 'Pause point' }).check(); await card.getByLabel('Question for learners (optional)').fill('What does Maya ask Tom?');
  await axe(p, 'Recording editor: a pause point’s card', out); await inside(p, card, 'the marker’s card');
  for (const [width, height] of [[1024, 640], [1440, 900]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(250); await inside(p, card, `the marker’s card at ${width}`); }
  await card.getByLabel('Name', { exact: true }).fill('Maya'); assert.equal(await p.locator('.sx-flag').count(), 1, 'P in a name adds no marker');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => document.activeElement?.matches('.sx-flag')); await tools(p); await part(p, 'Pause points'); assert.match(await p.locator('.lt-points').innerText(), /0:07\.0\s*What does Maya ask Tom\?/);
  // One press adds a pause point, open at its question.
  await playhead(p, 9); await button(p, 'Add a pause point').click(); await p.waitForFunction(() => document.activeElement?.matches('.sx-card textarea')); assert.equal(await card.getByRole('switch', { name: 'Pause point' }).isChecked(), true);
  await p.keyboard.type('Play it again?'); await card.getByRole('button', { name: 'Delete' }).click(); await card.waitFor({ state: 'detached' });
  await playhead(p, 12); await p.keyboard.press('p'); await flag(p, 'Marker').waitFor(); // a plain one stays with the teacher
  await quiet(p); await choose(p, 'File', 'Save as a new recording…'); await p.locator('.ask-input').fill('After the film 2'); await button(p, 'Save').last().click();
  await p.waitForFunction(({ c, n }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.startsWith(`classes/${c}/media/`) && k.split('/').length === 4 && v.pauses?.length).length === n, { c: demo.classId, n: 2 }, { timeout: 60000 });
  const saved = (await media(p, demo.classId)).find((m) => m.pauses?.length && m.title === 'After the film 2');
  assert.deepEqual(saved.pauses.map(({ id: _, ...x }) => x), [{ t: 7, name: 'Maya', ask: 'What does Maya ask Tom?' }]);
  const script = (m) => p.evaluate(({ c, m }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/mediaScripts/${m}`]?.script, { c: demo.classId, m });
  assert.deepEqual((await script(saved.id)).map((l) => [l.who, l.text, l.t, l.e]), (await script(before.id)).map((l) => [l.who, l.text, l.t, l.e]), 'the saved script is as before');
  assert.deepEqual((await media(p, demo.classId)).find((m) => m.id === before.id).pauses, saved.pauses, 'the first one kept its own changes first'); assert.equal((await media(p, demo.classId)).filter((m) => /^After the film/.test(m.title) && !/track/.test(m.title)).length, 2);
  // Still there when it is opened again.
  const newId = await p.evaluate((m) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([, v]) => v?.home?.mediaId === m)[0].split('/').pop(), saved.id); assert.notEqual(newId, id);
  await p.goto(`${base}/media/recording/${newId}?as=teacher`); await p.locator('.sx-flag[aria-label="Maya, pause point at 0:07.0"]').waitFor({ timeout: 30000 }); assert.equal(await p.locator('.sx-flag').count(), 2);
  // With a second pause point, the same sound has both.
  await flag(p, 'Marker').click(); await card.getByRole('switch', { name: 'Pause point' }).check(); await p.keyboard.press('Escape'); await quiet(p); await save(p);
  await p.waitForFunction(({ c, m }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/media/${m}`]?.pauses?.length === 2, { c: demo.classId, m: saved.id }, { timeout: 60000 });
}

// ------------------------------------------------------------ the learner’s player
// A recording of six seconds with pause points, in a task of its own.
const inTask = (p, demo, name, { pauses, plays = 0, seconds = 6 } = {}) => p.evaluate(async ({ demo, name, pauses, plays, seconds }) => {
  const { saveSound } = await import('/src/lib/archive.ts'), { encodeMp3 } = await import('/src/lib/audioEncode.ts');
  const { setDoc, doc } = await import('/test/mock/firestore.ts');
  const x = Float32Array.from({ length: 16000 * seconds }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / 16000) * 0.3);
  const { mediaId } = await saveSound(demo.classId, await encodeMp3(x, 16000, 'small'), { title: name, script: [], duration: seconds, pauses });
  await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'listen-' + name), { kind: 'task', hidden: false, locked: false, order: 90, title: name, content: { type: 'doc', content: [{ type: 'media', attrs: { media: mediaId, kind: 'audio', title: name, scriptMode: 'none', plays } }] } });
  return mediaId;
}, { demo, name, pauses, plays, seconds });
const learner = (p) => p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); const uid = Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]; sessionStorage.setItem('mockuid', uid); return uid; });
const time = (p) => p.locator('.mp-time').innerText().then((t) => t.split('/')[0].trim());
const pos = (p) => p.locator('.mp .wv[role=slider]').evaluate((e) => parseFloat(e.querySelector('.wv-head').style.left) * 6 / 100);

export async function learnerStops(s, base, axe, out) {
  const { p, demo } = s;
  const ask = 'What does Tom buy?', w1 = await inTask(p, demo, 'Stop here', { plays: 2, pauses: [{ id: 'one', t: 1.5, name: 'Marker 1', ask, answer: true }, { id: 'two', t: 3, name: 'Marker 2', ask: 'Where are they?', wait: 10 }] });
  const plain = await inTask(p, demo, 'Straight on');
  await inTask(p, demo, 'Go back', { pauses: [{ id: 'one', t: 1.5, name: 'Marker 1', ask }] });
  const uid = await learner(p);
  await p.setViewportSize({ width: 390, height: 844 });
  const open = async (title) => { await p.goto(`${base}/learn/${demo.itemId}?task=listen-${encodeURIComponent(title)}`); /* the address opens the task; on a phone the list stays closed */ await p.locator('.mp-title', { hasText: title }).waitFor({ timeout: 60000 }); };
  await open('Stop here'); const card = p.locator('.pp-card'), play = p.locator('.mp-play');
  // It counts once it is heard, so loading the page again at a stop never gives a play back.
  const left = async (n, what) => assert.match(await p.locator('.mp-plays').innerText(), new RegExp(`^${n}$`), what); await left('2 plays left', 'nothing is heard yet');
  await play.click(); await card.waitFor(); await p.locator('.pp-tick').nth(1).waitFor(); near(await pos(p), 1.5, 0.2, 'it stops at the pause point'); await left('1 play left', 'what was heard is one play');
  assert.equal(await play.getAttribute('aria-label'), 'Play Stop here'); assert.match(await card.innerText(), /Stop and think · Question 1\s*What does Tom buy\?\s*Write your answer, then press Play on\./);
  await axe(p, 'As a learner: Stop and think', out); await inside(p, card, 'the card on a phone');
  await card.getByRole('textbox').fill('Two oranges'); await card.getByRole('button', { name: 'Play on' }).click(); await card.waitFor({ state: 'detached' });
  await p.waitForFunction(() => /^Pause/.test(document.querySelector('.mp-play').getAttribute('aria-label'))); assert((await pos(p)) >= 1.45, 'it carries on from the same place');
  // The second waits ten seconds, then plays on by itself.
  await card.waitFor(); near(await pos(p), 3, 0.2, 'the second stop'); await left('1 play left', 'a stop isn’t a play'); const from = Date.now(); await p.getByText('Playing in 10…').waitFor(); await card.waitFor({ state: 'detached', timeout: 15000 }); near((Date.now() - from) / 1000, 10, 1.2, 'it waits');
  // One play, with both stops and its end.
  const one = () => p.waitForFunction(() => /^1 play left$/.test(document.querySelector('.mp-plays').textContent), null, { timeout: 15000 }); await one();
  // With a number of plays it can’t be moved: everyone hears it from start to end, and the end is one play.
  const wave = p.locator('.mp .wv[role=slider]'), r = await wave.boundingBox(); await wave.click({ position: { x: r.width * 0.05, y: 15 }, force: true }); assert(await pos(p) >= 2.95, 'it was moved back'); assert.equal(await p.getByRole('button', { name: 'Back 5 seconds' }).count(), 0);
  await p.waitForFunction(() => /^Play/.test(document.querySelector('.mp-play').getAttribute('aria-label')), null, { timeout: 15000 }); await one(); assert.equal(await card.count(), 0);
  await p.getByRole('button', { name: 'Question 1' }).click(); await card.getByText(ask).waitFor(); assert.equal(await card.getByRole('textbox').inputValue(), 'Two oranges');
  // The answer is with the learner’s others, and the teacher sees it there.
  await p.waitForFunction(({ uid, c }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${c}/`) && JSON.stringify(v?.responses ?? '').includes('Two oranges') && v.learnerUid === uid), { uid, c: demo.classId }, { timeout: 15000 });
  // Without a number of plays it can go back past a point, which doesn’t stop it again on this visit.
  await open('Go back'); await play.click(); await card.waitFor(); await card.getByRole('button', { name: 'Play on' }).click(); await card.waitFor({ state: 'detached' }); await wave.click({ position: { x: r.width * 0.05, y: 15 } }); assert(await pos(p) < 1.2);
  await p.waitForFunction(() => parseFloat(document.querySelector('.mp .wv-head').style.left) > 35); assert.equal(await card.count(), 0);
  // A recording with no pause points has no ticks and plays to its end.
  await open('Straight on'); await play.click(); await p.waitForTimeout(3500); assert.equal(await p.locator('.pp-tick, .pp-card').count(), 0); assert(await pos(p) > 2.5);
  // The page a printed QR code opens plays straight through.
  await p.goto(`${base}/play/${demo.classId}/${w1}`); await p.locator('.mp-play').click(); await p.waitForTimeout(3600); assert.equal(await p.locator('.pp-tick, .pp-card').count(), 0); assert.match(await p.locator('.mp-play').getAttribute('aria-label'), /^Pause/, 'the QR page plays past it');
  // Copied to another class, the lesson’s player still stops. The recording without points has none there either.
  const copy = await p.evaluate(async ({ demo, w1, plain }) => {
    sessionStorage.setItem('mockuid', 'teacher1');
    const { lessonBundle, importBundle } = await import('/src/lib/fullcopy.ts'), { createClass } = await import('/src/lib/classes.ts');
    const to = await createClass('teacher1', { name: 'Copy class', level: 'B1', ages: 'adults', themeColor: 'flame' });
    await importBundle(to, await lessonBundle(demo.classId, demo.itemId));
    // The same when it is added to a class from My Files.
    const { archiveAdd, mediaIn } = await import('/src/lib/archive.ts');
    const file = { kind: 'audio', name: 'Stop here', folder: '', tags: [], size: 9, home: { classId: demo.classId, mediaId: w1 }, script: [], duration: 6 };
    const other = await createClass('teacher1', { name: 'Another class', level: 'B1', ages: 'adults', themeColor: 'flame' }), there = await mediaIn('teacher1', { id: await archiveAdd('teacher1', file), ...file }, other);
    if (JSON.parse(localStorage.getItem('mockfs'))[`classes/${other}/media/${there}`]?.pauses?.length !== 2) throw Error('added from My Files, it lost its pause points');
    return Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${to}/media/`) && k.split('/').length === 4).map(([, v]) => ({ title: v.title, pauses: v.pauses }));
  }, { demo, w1, plain });
  assert.deepEqual(copy.find((m) => m.title === 'Stop here').pauses.map((x) => x.t), [1.5, 3]); assert.equal(copy.find((m) => m.title === 'Straight on').pauses, undefined);
  // The teacher: it stops on the teaching screen too, and the learner’s answers show the line.
  await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher&task=listen-Stop%20here`);
  await p.locator('.mode-btn').click(); await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await p.locator('.mp-play').first().waitFor({ timeout: 30000 }); await p.locator('.mp-play').first().click(); await card.waitFor(); assert.equal(await card.getByRole('textbox').count(), 0, 'the teacher writes nothing');
  await card.getByRole('button', { name: 'Play on' }).click(); await card.waitFor({ state: 'detached' });
  const name = await p.evaluate((uid) => JSON.parse(localStorage.getItem('mockfs'))['users/' + uid].displayName, uid);
  await p.getByRole('complementary', { name: 'Live answers' }).getByRole('button', { name, exact: true }).click(); const work = p.getByRole('dialog', { name, exact: true });
  await work.locator('.pp-answers', { hasText: 'Two oranges' }).waitFor(); assert.match(await work.locator('.pp-answers').innerText(), /Question 1 · What does Tom buy\?\s*Two oranges/); await axe(p, 'A learner’s answers, with one from a pause point', out);
}

// ------------------------------------------------------------ taking files out
// All that is stored, but not the log of the visit, which is written every few seconds whatever is done.
const doc = (p) => p.evaluate(() => JSON.stringify(Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k !== '~wrote' && !k.startsWith('usage/'))));
export async function downloads(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const tracks = [...DIALOGUE.tracks.slice(0, 2), { ...DIALOGUE.tracks[2], clips: [clip('x1', 9.4, 0.5, { src: 'sfx:cups', a: 0, b: 0.5, caption: 'cups and spoons' })] }];
  await openSaved(p, base, demo, { ...DIALOGUE, tracks, markers: [{ id: 'k', t: 7, name: 'Marker 1', pause: true, ask: 'Who speaks?' }] });
  // Renamed: the files say the new name.
  await p.locator('.sx-tname', { hasText: 'Maya' }).click(); await p.locator('.sx-pane').getByLabel('Name').fill('Zoe'); await quiet(p); await p.keyboard.press('Escape');
  // It keeps itself first, so what is written after that would be a download’s doing.
  await p.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('mockfs'))).some((v) => v?.home && v.script?.some((l) => l.who === 'Zoe')), null, { timeout: 60000 }); const seconds = await total(p);
  // Its tracks come after the sound: when nothing has been written for two seconds, it is all there.
  let was = await doc(p); for (let k = 0, now; k < 30 && ((now = (await p.waitForTimeout(2000), await doc(p))) !== was || now.includes('"tracksComing":true')); k++) was = now;
  // File, then Download: every kind with its size beside it, inside the screen.
  const kinds = async () => { await choose(p, 'File'); await p.locator('.document-menu-popup').getByRole('menuitem', { name: 'Download', exact: true }).click(); await p.locator('.document-submenu').waitFor(); };
  for (const [width, height] of [[1024, 560], [1440, 900]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(200); await kinds(); await inside(p, p.locator('.document-submenu'), `Download at ${width}`); if (width === 1440) await axe(p, 'Recording editor: Download', out); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); }
  const get = async (name) => { const d = p.waitForEvent('download', { timeout: 60000 }); await kinds(); await p.locator('.document-submenu').getByRole('menuitem', { name, exact: true }).click(); const f = await d; await p.waitForTimeout(200); return { name: f.suggestedFilename(), data: readFileSync(await f.path()) }; };
  const mp3 = await get('Sound (MP3)'), wavFile = await get('Sound (WAV)'), txt = await get('Script'), vtt = await get('Captions (WebVTT)'), srt = await get('Captions (SRT)');
  assert.deepEqual([mp3, wavFile, txt, vtt, srt].map((f) => f.name), ['After the film.mp3', 'After the film.wav', 'After the film - script.txt', 'After the film.vtt', 'After the film.srt']);
  const w = wavFile.data; assert.deepEqual([w.toString('latin1', 0, 4), w.readUInt16LE(20), w.readUInt16LE(22), w.readUInt16LE(34)], ['RIFF', 1, 1, 16]); near(w.readUInt32LE(40) / 2 / w.readUInt32LE(24), seconds, 0.05, 'the WAV’s length');
  const heard = await p.evaluate(async ({ mp3, wav }) => { const c = new AudioContext(); const len = async (b, type) => { const x = Uint8Array.from(atob(b), (v) => v.charCodeAt(0)); const a = new Audio(URL.createObjectURL(new Blob([x], { type }))); await new Promise((r, j) => { a.onloadedmetadata = r; a.onerror = j; }); return [a.duration, (await c.decodeAudioData(x.buffer)).duration]; }; return { mp3: await len(mp3, 'audio/mpeg'), wav: await len(wav, 'audio/wav') }; }, { mp3: mp3.data.toString('base64'), wav: w.toString('base64') });
  near(heard.wav[0], seconds, 0.05, 'the WAV plays'); near(Math.min(...heard.mp3.map((x) => Math.abs(x - seconds))), 0, 0.05, `the MP3’s length (${heard.mp3})`); near(mp3.data.length * 8 / seconds / 1000, 64, 3, 'the MP3’s bit rate');
  const text = txt.data.toString('utf8'); assert.match(text, /^After the film\r?\n/); assert.match(text, /\nZoe: Shall we go out tonight\?/); assert.match(text, /\nTom: Very good\./); assert.match(text, /\n\(cups and spoons\)/); assert.doesNotMatch(text, /Maya/);
  assert.match(vtt.data.toString('utf8'), /<v Zoe>Shall we go out tonight\?/); assert.match(vtt.data.toString('utf8'), /NOTE[\s\S]*Who speaks\?/);
  const cues = await p.evaluate(async (t) => { const v = document.createElement('video'), k = document.createElement('track'); k.kind = 'captions'; k.default = true; k.src = URL.createObjectURL(new Blob([t], { type: 'text/vtt' })); v.append(k); document.body.append(v); k.track.mode = 'showing'; await new Promise((r, j) => { k.onload = r; k.onerror = j; }); const n = [...k.track.cues].map((c) => c.text); v.remove(); return n; }, vtt.data.toString('utf8'));
  assert.equal(cues.length, 6, cues.join(' | ')); assert(cues.includes('(cups and spoons)'));
  assert.match(srt.data.toString('utf8').replace(/\r/g, ''), /^1\n00:00:01,000 --> 00:00:05,000\nZoe: Shall we go out tonight\?\n\n2\n/);
  assert.equal(await doc(p), was, 'a download writes nothing');
}

// ------------------------------------------------------------ even voices, and a slower copy
export async function evenAndSlower(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const quietTom = { ...DIALOGUE, tracks: DIALOGUE.tracks.map((t) => (t.id === 't' ? { ...t, clips: t.clips.map((c) => ({ ...c, gain: 0.4 })) } : t)), markers: [{ id: 'k', t: 7, name: 'Marker 1', pause: true, ask: 'Who speaks?' }] };
  await openSaved(p, base, demo, quietTom); await tools(p); const names = await p.locator('.sx-tname').count();
  const even = p.getByRole('switch', { name: 'Even out voices' }); assert.equal(await even.isChecked(), false, 'off in a recording saved before');
  await even.check(); await p.waitForFunction(() => document.querySelectorAll('.lt-levels dd [aria-hidden]').length === 2, null, { timeout: 30000 });
  const levels = (await p.locator('.lt-levels dd [aria-hidden]').allInnerTexts()).map((t) => t.replaceAll('−', '-').match(/-?\d+/g).map(Number));
  near(levels[0][0] - levels[1][0], 8, 1, 'Tom is 8 dB quieter before'); for (const l of levels) near(l[1], -16, 1, 'after');
  await axe(p, 'Recording editor: voices evened out', out);
  await p.locator('.sx-tname', { hasText: 'Tom' }).click(); assert(await p.getByRole('switch', { name: 'Even out this voice' }).isChecked()); await p.getByRole('switch', { name: 'Even out this voice' }).uncheck(); await tools(p); assert.equal(await even.isChecked(), false); await even.check();
  // The slower copy: a new recording beside this one, which stays as it was.
  const before = await media(p, demo.classId), first = before.find((m) => m.title === 'After the film');
  await part(p, 'Slower version'); await button(p, 'Make a slower version…').click();
  const w = p.getByRole('dialog', { name: /Make a slower version/ }); await w.getByText('“After the film (slower, 90%)” · 0:24.4. Pause points move with the speech.').waitFor(); await axe(p, 'Recording editor: a slower version', out); await inside(p, w, 'Make a slower version');
  await w.getByRole('button', { name: 'Make a slower version' }).click(); await w.getByText(/Making a slower version… \d+%/).waitFor(); await says(p, /^Made “After the film \(slower, 90%\)”\. It’s in your recordings\./);
  const now = await media(p, demo.classId), slow = now.find((m) => m.title === 'After the film (slower, 90%)');
  assert.deepEqual(now.find((m) => m.id === first.id), first, 'the original isn’t touched'); near(slow.duration, 22 / 0.9, 0.1, 'its length'); near(slow.pauses[0].t, 7 / 0.9, 0.05, 'its pause point');
  const script = await p.evaluate(({ c, m }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/mediaScripts/${m}`].script, { c: demo.classId, m: slow.id }); DIALOGUE.lines.forEach((l, i) => near(script[i].t, l.a / 0.9, 0.05, 'a line'));
  await button(p, 'Open it').click(); const leave = p.getByRole('button', { name: /^(Discard|Leave|Save as a draft|Keep)/ }).first(); await Promise.race([leave.waitFor({ timeout: 8000 }).then(() => leave.click()).catch(() => {}), p.waitForURL((u) => u.href.includes(slow.id), { timeout: 8000 })]);
  await p.waitForFunction(() => document.querySelector('.sx-name')?.value === 'After the film (slower, 90%)', null, { timeout: 30000 });
  await has(p, 'Maya, clip, 0:01.1 to 0:05.6'); await has(p, 'Tom, line, 0:22.2 to 0:24.4: Very good.'); await p.locator('.sx-flag[aria-label="Marker 1, pause point at 0:07.8"]').waitFor(); assert.equal(await p.locator('.sx-tname').count(), names, 'every track');
}

// ------------------------------------------------------------ gaps, pauses and music
export async function gapsAndMusic(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const music = { ...DIALOGUE, tracks: [...DIALOGUE.tracks.slice(0, 2), track('b', 'Band', [clip('b1', 0, 12, { a: 0, b: 12 })]), DIALOGUE.tracks[2]] };
  await openSaved(p, base, demo); await tools(p);
  const long = await total(p), size = async () => { await p.waitForTimeout(150); return total(p); }, repeat = p.locator('.sx-clip[aria-label*="gap to repeat"]');
  await part(p, 'Gaps to repeat'); await p.getByRole('combobox', { name: 'Length of each gap' }).or(button(p, 'Length of each gap')).first().click(); await p.getByRole('option', { name: 'As long as the line' }).click();
  await button(p, 'Add gaps to repeat').click(); await says(p, /^5 gaps added\. Press Ctrl\+Z to remove the gaps\.$/); assert.equal(await repeat.count(), 5);
  near(await size(), long + 4 + 2.2 + 3.9 + 4 + 2, 0.06, 'longer by its lines'); await has(p, 'Maya, gap to repeat, 0:05.0 to 0:09.0');
  await axe(p, 'Recording editor: gaps to repeat', out);
  // One taken out closes its gap; one Ctrl Z each puts it, then all of them, back.
  await repeat.first().click(); await p.keyboard.press('Delete'); await p.waitForFunction(() => document.querySelectorAll('.sx-clip[aria-label*="gap to repeat"]').length === 4); await has(p, 'Maya, line, 0:07.2 to 0:09.4: Which film did you watch?');
  await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.waitForFunction(() => !document.querySelector('.sx-clip[aria-label*="gap to repeat"]')); near(await size(), long, 0.01, 'back');
  // Shorter pauses, everywhere at once.
  await tools(p); await part(p, 'Shorter pauses'); const found = p.locator('.lt').getByRole('button', { name: /^Shorten \d+ pauses$/ }); const n = Number((await found.innerText()).match(/\d+/)[0]); assert(n >= 4, `${n} pauses`);
  await found.click(); await says(p, new RegExp(`^${n} pauses shortened\\. The recording is 0:0\\d shorter\\. Press Ctrl\\+Z to undo the change\\.$`)); const cut = Number((await foot(p).innerText()).match(/0:(\d\d) shorter/)[1]);
  near(long - await size(), cut, 0.6, 'the time saved'); await tools(p); await part(p, 'Shorter pauses'); await p.getByText('None that long').waitFor(); await p.keyboard.press('Control+z'); near(await size(), long, 0.01, 'all back');
  // Without a script there is nothing to repeat.
  await openSaved(p, base, demo, { ...DIALOGUE, lines: [] }, { name: 'No script' }); await tools(p); await part(p, 'Gaps to repeat'); await p.getByText('Add a script first, so we know where each line ends.').waitFor(); assert.equal(await button(p, 'Add gaps to repeat').count(), 0);
  // Music goes down under the voices: a line on its clip, until it is switched off.
  await openSaved(p, base, demo, music, { name: 'With a band' }); assert.equal(await p.locator('.sx-dip').count(), 0, 'nothing is marked as music');
  await p.locator('.sx-tname', { hasText: 'Band' }).click(); await p.getByRole('switch', { name: 'This is music' }).check(); await p.locator('.sx-dip').waitFor(); assert(await p.getByRole('switch', { name: 'Quieter under speech' }).isChecked()); assert.equal(await button(p, 'Clearly').getAttribute('aria-pressed'), 'true');
  assert.match(await p.locator('.sx-dip path').getAttribute('d'), /( L[\d.]+ 54){2}/); await p.getByText('quieter under speech', { exact: true }).waitFor(); assert.equal(await p.getByRole('switch', { name: 'Even out this voice' }).count(), 0);
  await axe(p, 'Recording editor: music under speech', out);
  await p.getByRole('switch', { name: 'Quieter under speech' }).uncheck(); await p.locator('.sx-dip').waitFor({ state: 'detached' });
  await p.locator('.sx-tname', { hasText: 'Sound effects' }).click(); assert.equal(await p.getByRole('switch', { name: 'Quieter under speech' }).isChecked(), false);
}

// ------------------------------------------------------------ noise, before and after
export async function noiseHeard(s, base, axe, out) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openNew(p, base, demo, { name: 'Eight minutes', seconds: 480 }); await p.locator('.sx-clip').first().waitFor({ timeout: 60000 });
  await p.locator('.sx-tname').first().click(); const listen = button(p, 'Listen before and after'); assert.equal(await listen.count(), 0, 'nothing to compare on Leave');
  await p.getByRole('group', { name: 'Background noise' }).getByRole('button', { name: 'Reduce' }).click();
  await p.waitForFunction(() => !document.querySelector('.sx-pane')?.textContent.match(/Cleaning/), null, { timeout: 120000 }).catch(() => {});
  await p.evaluate(() => { performance.clearMarks(); document.addEventListener('click', () => performance.mark('noise-asked'), { capture: true, once: true }); }); await listen.click();
  const ba = p.getByRole('group', { name: 'Before or after' }); await ba.waitFor({ timeout: 30000 });
  const took = await p.evaluate(() => performance.getEntriesByName('noise-heard')[0].startTime - performance.getEntriesByName('noise-asked')[0].startTime); assert(took < 1500, `it started after ${Math.round(took)} ms`);
  assert.equal(await ba.getByRole('button', { name: 'After' }).getAttribute('aria-pressed'), 'true'); await ba.getByRole('button', { name: 'Before' }).click(); assert.equal(await ba.getByRole('button', { name: 'Before' }).getAttribute('aria-pressed'), 'true');
  await axe(p, 'Recording editor: noise before and after', out);
  await button(p, 'Stop listening').click(); await ba.waitFor({ state: 'detached' });
  // The slider between the three: it has a name, says its value, and the three buttons still set the three.
  const finer = p.getByRole('slider', { name: 'Finer background noise' }); assert.equal(await finer.getAttribute('aria-valuetext'), 'Reduce'); await finer.focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  assert.equal(await finer.getAttribute('aria-valuetext'), 'Between Reduce and More, 50%'); await p.getByRole('group', { name: 'Background noise' }).getByRole('button', { name: 'More' }).click(); await p.locator('[role=slider][aria-valuetext="More"], input[type=range][aria-valuetext="More"]').waitFor();
}
