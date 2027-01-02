// Cutting a recording on a phone, reading from a script, a sound from the phone, and Record together between two phones,
// with real touches. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { main, maker, ownLyrics, ownScript } from './makers.mjs';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';

const mic = (d) => d.addInitScript(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain(), to = ctx.createMediaStreamDestination();
    void ctx.resume(); osc.frequency.value = 300; gain.gain.value = 0.3; osc.connect(gain).connect(to); osc.start(); return to.stream;
  };
});
const button = (d, name) => d.getByRole('button', { name, exact: true });
const kept = (d) => d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^users\/teacher1\/archive\/[^/]+$/.test(k) && v.kind === 'audio' && !v.deletedAt).map(([k, v]) => ({ id: k.split('/').pop(), ...v })));
const clean = (p) => p.evaluate(() => { const all = JSON.parse(localStorage.mockfs); for (const k of Object.keys(all)) if (/^users\/teacher1\/(archive|media)\//.test(k)) delete all[k]; localStorage.mockfs = JSON.stringify(all); });
/** Four seconds that hum, in a file. */
const wav = (secs) => { const n = 16000 * secs, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 9)), 44 + i * 2); return b; };
const said = (d, words) => d.locator('.pe-say', { hasText: words }).waitFor({ timeout: 30000 });
const total = async (d) => { const [m, s] = (await d.locator('.pe-time small').innerText()).replace('of ', '').split(':'); return m * 60 + +s; };
const to = async (d, part) => { await d.locator('.pe-scroll').evaluate((b, part) => { b.scrollLeft = (b.firstElementChild.offsetWidth - b.clientWidth) * part; }, part); await d.waitForTimeout(250); };
/** A finger that rests on a sound, then takes it sideways. */
const held = async (d, from, to, y) => { const cdp = await d.context().newCDPSession(d), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); await send('touchStart', [{ x: from, y }]); await d.waitForTimeout(520); for (let i = 1; i <= 12; i++) { await send('touchMove', [{ x: from + ((to - from) * i) / 12, y }]); await d.waitForTimeout(16); } await send('touchEnd', []); };
const shut = async (d) => { await d.waitForTimeout(350); await d.goBack(); await d.locator('.pho-sheet').waitFor({ state: 'detached' }); };
async function upload(s, BASE, w, h, scheme) {
  await clean(s.p); const d = await phone(s, w, h, scheme); await mic(d); await d.goto(`${BASE}/media`); await button(d, 'Make something else').waitFor({ timeout: 90000 });
  await button(d, 'Make something else').tap(); const [pick] = await Promise.all([d.waitForEvent('filechooser'), d.getByRole('button', { name: /^Upload a sound/ }).tap()]);
  await pick.setFiles({ name: 'Street music.wav', mimeType: 'audio/wav', buffer: wav(4) }); await button(d, 'Edit the recording').waitFor({ timeout: 60000 }); return d;
}

const cutting = (axe) => async (s, BASE) => {
  for (const [w, h, scheme] of [[390, 844], [320, 640, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await upload(s, BASE, w, h, scheme), clip = d.locator('.pe-clip:not(.is-silence)'), sheet = d.locator('.pho-sheet');
    const [file] = await kept(d); assert.equal(file.name, 'Street music'); assert.equal(file.script.length, 2, 'the script of a sound from the phone'); assert.ok(Math.abs(file.duration - 4) < 0.1);
    await button(d, 'Edit the recording').tap(); await button(d, 'Trim').waitFor({ timeout: 30000 }); await wide(d, at); await fingers(d, '.pm-bar', `the bar ${at}`); await fingers(d, '.pe-tools', `the tools ${at}`); await axe(d, `Cutting a recording ${at}`); await pic(d, `cut-${w}`);
    // It plays, and a touch on the sound stops it.
    await button(d, 'Play').tap(); await button(d, 'Pause').waitFor(); await d.waitForTimeout(600); await button(d, 'Pause').tap(); assert.notEqual(await d.locator('.pe-time strong').innerText(), '0:00.0');
    // Split and a silence at the line, and the silence made longer. Undo goes back a step at a time.
    await d.waitForTimeout(600); await to(d, 0); await button(d, 'Split').tap({ force: true }); await said(d, /^The line is at the start of “.+”\. Move the line into the sound to split it\.$/);
    const n = await clip.count(); await to(d, .6); await button(d, 'Split').tap(); await said(d, /^Split at/); assert.equal(await clip.count(), n + 1);
    await button(d, 'Silence').tap(); await said(d, /^A silence of 2 seconds/); assert.ok(Math.abs((await total(d)) - 6) < 0.15); await d.locator('.pe-clip.is-silence').tap(); await axe(d, `A silence ${at}`); await button(d, 'Length: more').tap(); await said(d, 'The silence is 2.5 seconds long.'); await shut(d);
    await button(d, 'Undo').tap(); await until(d, `the silence isn’t as it was ${at}`, async () => Math.abs((await total(d)) - 6) < 0.15); await button(d, 'Undo').tap(); await until(d, `the silence is still there ${at}`, async () => !(await d.locator('.pe-clip.is-silence').count()));
    // A pause point with a question, an effect that is heard first, and another voice.
    await button(d, 'Add').tap(); await d.getByRole('button', { name: /^A pause point/ }).tap(); await sheet.getByLabel('Question for learners (optional)').fill('Where are they?'); await sheet.getByRole('switch', { name: /^Learners write an answer/ }).tap(); await d.waitForTimeout(400); await axe(d, `A pause point ${at}`); await shut(d); await d.getByRole('button', { name: /^Pause point, / }).waitFor();
    await to(d, .2); await button(d, 'Add').tap(); await d.getByRole('button', { name: /^A sound effect/ }).tap(); await d.getByRole('searchbox', { name: 'Search the sounds' }).fill('bell'); await button(d, 'Hear School bell').tap(); await button(d, 'Add School bell').tap(); await said(d, 'School bell is in the recording.'); await d.locator('.pe-track.is-sfx').waitFor();
    if (w === 390) { const tracks = await d.locator('.pe-track').count(); await button(d, 'Add').tap(); await d.getByRole('button', { name: /^Another voice/ }).tap(); await axe(d, 'Record another voice on a phone'); await button(d, 'Record').tap(); await button(d, 'Stop recording').waitFor({ timeout: 20000 }); await d.waitForTimeout(1500); await button(d, 'Stop recording').tap(); await said(d, 'The new voice is in the recording.'); assert.ok((await d.locator('.pe-track').count()) > tracks); }
    // A sound held is carried in time; held still, it opens its settings, as a tap does.
    const last = d.locator('.is-sfx .pe-clip'), when = await last.getAttribute('aria-label'); await last.scrollIntoViewIfNeeded(); await d.waitForTimeout(300); const b = await last.boundingBox(); await held(d, b.x + 12, b.x + 72, b.y + 30); await said(d, 'The sound is in its new place.'); assert.notEqual(await last.getAttribute('aria-label'), when);
    await d.locator('.pe-track.is-voice .pe-clip').first().tap(); await sheet.getByRole('radio', { name: 'On the phone' }).tap(); await said(d, 'The effect is on.'); await axe(d, `The settings of a sound ${at}`); await pic(d, `clip-${w}`); await button(d, 'Close').tap(); await sheet.waitFor({ state: 'detached' });
    await d.locator('.pe-name').first().tap(); await sheet.getByLabel('Name', { exact: true }).fill('Guide'); await axe(d, `The settings of a track ${at}`); await shut(d); await said(d, 'The track is called Guide.');
    // Trim: a handle is moved, and only the part between them stays.
    await button(d, 'More').tap(); await sheet.getByRole('button', { name: /^Sound quality/ }).tap(); await sheet.getByRole('radio', { name: 'Small', exact: true }).tap(); await said(d, 'The quality is small now.'); assert.equal(await d.evaluate(() => localStorage.getItem('ll.soundQuality')), 'small');
    const long = await total(d); await button(d, 'Trim').tap(); const hand = sheet.locator('.pt-h').last(); await sheet.getByRole('switch', { name: 'Play the part again and again' }).tap(); await sheet.getByRole('button', { name: 'Play the part', exact: true }).tap(); await d.waitForTimeout(((await total(d)) + 1) * 1000); await sheet.getByRole('button', { name: 'Stop', exact: true }).tap(); await hand.scrollIntoViewIfNeeded(); await d.waitForTimeout(400); const g = await hand.boundingBox(); await drag(d, [g.x + 22, g.x - 58], g.y + 20, g.y + 20, 250); await axe(d, `Trim ${at}`); await pic(d, `trim-${w}`); await button(d, 'Keep this part').tap(); await said(d, /^Only 0:00\.0 to .* is kept\.$/); const short = await total(d); assert.ok(short < long - 0.3, `${long} became ${short}`);
    // Back goes up one step, and My Files has what is on the screen, with its tracks.
    await button(d, 'Back to Recording').tap(); await button(d, 'Edit the recording').waitFor(); await until(d, `My Files has another sound ${at}`, async () => Math.abs((await kept(d))[0].duration - short) < 0.15, 30000); assert.ok((await kept(d))[0].tracks.length > 1); assert.equal((await kept(d)).length, 1);
    await d.context().close();
  }
};

const words = (axe) => async (s, BASE) => {
  const d = await upload(s, BASE, 360, 740), sheet = d.locator('.pho-sheet'), rows = d.locator('.pm-linemore');
  // The words of a line, and the line taken out with its sound.
  await rows.first().tap(); await axe(d, 'A line of the script on a phone'); await d.getByRole('button', { name: /^Change the words/ }).tap(); await sheet.getByLabel('Words').fill('Can you explain that, please?'); await button(d, 'Save').tap(); await rows.filter({ hasText: 'Can you explain that, please?' }).waitFor(); await until(d, 'the words aren’t in My Files', async () => (await kept(d))[0].script[0].text === 'Can you explain that, please?', 30000);
  await rows.first().tap(); await d.getByRole('button', { name: /^Take this line out/ }).tap(); await d.getByText('The line is out of the recording.').waitFor(); assert.equal(await rows.count(), 1); await button(d, 'Undo').tap(); await until(d, 'the line isn’t back', async () => (await rows.count()) === 2);
  // A slower version is a recording of its own. Back comes to this one.
  await button(d, 'Edit the recording').tap(); await button(d, 'More').tap(); await axe(d, 'The whole recording on a phone'); await d.getByRole('button', { name: /^Slower version/ }).tap(); await d.getByRole('radio', { name: '80%' }).tap(); await button(d, 'Make a slower version').tap();
  await until(d, 'there is no slower one', async () => (await kept(d)).length === 2, 40000); const slow = (await kept(d)).find((x) => x.name === 'Street music (slower, 80%)'); assert.ok(Math.abs(slow.duration - 5) < 0.2); await d.waitForURL(new RegExp(slow.id)); await d.getByRole('link', { name: 'Back to Street music' }).tap(); await d.waitForURL((u) => !u.pathname.includes(slow.id)); await button(d, 'Edit the recording').waitFor();
  // Read from a script: each line from when it was started, under its speaker.
  await clean(d); await d.goto(`${BASE}/media/recording/new`); await button(d, 'Read from a script').tap(); await sheet.locator('textarea').fill('Anna: A table for two, please.\nWaiter: Of course. Inside or outside?'); await button(d, 'Use this script').tap(); await button(d, 'Record').tap(); await d.locator('.sx-prompter .now', { hasText: 'A table for two' }).waitFor({ timeout: 20000 });
  await d.waitForTimeout(1500); await button(d, 'Next line').tap(); await axe(d, 'Reading from a script on a phone'); await fingers(d, '.pm', 'reading from a script'); await d.waitForTimeout(1200); await button(d, 'Next line').tap(); assert.equal(await button(d, 'Next line').count(), 0); await d.waitForTimeout(1200); await button(d, 'Stop').tap();
  await until(d, 'the script isn’t the one that was read', async () => JSON.stringify((await kept(d))[0]?.script?.map((l) => [l.who, l.text])) === JSON.stringify([['Anna', 'A table for two, please.'], ['Waiter', 'Of course.'], ['Waiter', 'Inside or outside?']]), 40000);
  const at = (await kept(d))[0].script.map((l) => l.t); assert.ok(at[0] === 0 && at[1] > 1 && at[2] > at[1] + 0.8, `the lines start at ${at}`);
  await d.context().close();
};

/** A sound from My Files, a listening and a song, each put into the recording that is open. */
const adding = (axe) => async (s, BASE) => {
  for (const [w, h] of [[390, 844], [320, 640]]) {
    const d = await upload(s, BASE, w, h), sheet = d.locator('.pho-sheet'), at = `at ${w} px`, lanes = () => d.locator('.pe-name').allInnerTexts().then((l) => l.map((x) => x.trim()));
    const add = async (way) => { await button(d, 'Add').tap(); await sheet.getByRole('button', { name: /^A sound From/ }).tap(); await sheet.getByRole('button', { name: way }).waitFor(); await d.waitForTimeout(400); await axe(d, `Add a sound ${at}`); await pic(d, `add-sound-${w}`); await wide(d, at); if (way) await sheet.getByRole('button', { name: way }).tap(); };
    // A link in My Files can't go in; the reason is said and the list stays.
    await d.evaluate(() => { const all = JSON.parse(localStorage.mockfs); all['users/teacher1/archive/alink'] = { kind: 'audio', name: 'A web page', folder: '', tags: [], size: 0, link: 'https://media.example/a.mp3', createdAt: 1 }; localStorage.mockfs = JSON.stringify(all); });
    await d.reload(); await button(d, 'Edit the recording').tap(); await button(d, 'Trim').waitFor({ timeout: 30000 }); await to(d, .5);
    const two = (await kept(d)).find((x) => x.name === 'Street music').script.length, long = await total(d);
    await add(/^My Files/); const win = d.getByRole('dialog', { name: 'Add a sound' }); await win.getByText('Street music').waitFor(); await d.waitForTimeout(400); await axe(d, `My Files, for a recording ${at}`); await wide(d, at); await pic(d, `add-files-${w}`);
    await win.getByText('A web page').tap(); await win.getByText(/^“A web page” is a link/).waitFor(); await win.getByText('Street music').tap(); await said(d, '“Street music” is in the recording.'); await win.waitFor({ state: 'detached' });
    assert.ok(Math.abs((await total(d)) - long * 1.5) < 0.4, 'the sound is not at the line'); const row = async () => (await kept(d)).find((x) => x.name === 'Street music'); await until(d, 'its script didn’t come with it', async () => (await row()).script.length === two * 2, 30000);
    await button(d, 'Undo').tap(); await until(d, 'Undo left the sound', async () => Math.abs((await total(d)) - long) < 0.15); assert.equal((await row()).name, 'Street music');
    // Back closes the list, then nothing else.
    await add(/^My Files/); await win.waitFor(); await d.waitForTimeout(400); await d.goBack(); await win.waitFor({ state: 'detached' }); await button(d, 'Trim').waitFor();
    // A listening made here: every person on a track of their own, at the end.
    await add(/^Make a listening/); const m = maker(d, 'Make a listening'); await ownScript(m, 'Anna: Where is the station?\nBen: It is next to the bank.'); await main(m, 'Make the voices').click(); await m.locator('.mp-play').waitFor({ timeout: 60000 });
    const more = m.getByRole('button', { name: 'Name, download and more', exact: true }); if (await more.count()) { await more.click(); const o = d.getByRole('dialog', { name: 'Settings', exact: true }); await o.getByText(/^At the line · /).waitFor(); await o.getByRole('radio', { name: 'At the end' }).check(); await pic(d, `add-where-${w}`); await main(o, 'Done').click(); }
    // Done was in the same place: a second tap there at once is a double tap, which the app leaves out on purpose (lib/leaving.ts). So this one is at the button's start.
    await main(m, 'Add to the recording').click({ position: { x: 20, y: 20 } }); await m.waitFor({ state: 'detached' }); await said(d, 'The listening is in the recording.'); const now = await lanes(); for (const x of ['Anna', 'Ben']) assert.ok(now.includes(x), `no track for ${x}: ${now}`);
    assert.ok((await total(d)) > long + 0.5); await until(d, 'the listening isn’t in My Files', async () => { const t = (await row()).script.map((l) => l.text).join(' '); return /Where is the station.*next to the bank/.test(t); }, 30000); await pic(d, `add-listening-${w}`);
    if (w === 390) {
      await add(/^Make a song/); const e = maker(d, 'Make a song'); await ownLyrics(e, 'Hello, hello, sing with me.'); await main(e, 'Make the song').click(); await e.locator('.mp-play').waitFor({ timeout: 60000 }); await e.locator('button:not(:disabled)', { hasText: 'Add to the recording' }).click({ timeout: 60000 }); await e.waitFor({ state: 'detached' });
      await d.locator('.pe-say', { hasText: / is in the recording\.$/ }).waitFor({ timeout: 30000 }); await until(d, 'the song isn’t in My Files', async () => (await row()).script.some((l) => /sing with me/.test(l.text)), 30000);
    }
    await wide(d, at); await fingers(d, '.pm-bar', `the bar ${at}`); assert.equal((await kept(d)).filter((x) => !x.link).length, 1, 'only this recording is in My Files'); await d.context().close();
  }
};

/** Left while a listening is still being made for it, a recording stays as it was and the listening goes in My Files by itself. */
const leaving = (axe) => async (s, BASE) => {
  const d = await upload(s, BASE, 390, 844), sheet = d.locator('.pho-sheet'), was = (await kept(d)).length, m = maker(d, 'Make a listening');
  await button(d, 'Edit the recording').tap(); await button(d, 'Trim').waitFor({ timeout: 30000 }); const script = (await kept(d)).find((x) => x.name === 'Street music').script.length;
  await button(d, 'Add').tap(); await sheet.getByRole('button', { name: /^A sound From/ }).tap(); await sheet.getByRole('button', { name: /^Make a listening/ }).tap();
  await ownScript(m, 'Anna: Where is the station?\nBen: It is next to the bank.'); await d.evaluate(() => localStorage.setItem('mockVoiceDelayMs', '4000')); await main(m, 'Make the voices').click(); await main(m, 'Carry on in the background').tap(); await m.waitFor({ state: 'hidden' });
  // Back to the recording, then to My Files, before the voices are ready.
  await button(d, 'Back to Recording').tap(); await button(d, 'Edit the recording').waitFor(); await d.goBack(); await button(d, 'Edit the recording').waitFor({ state: 'detached' }); assert.equal((await kept(d)).length, was, 'it was ready before the recording was left');
  await axe(d, 'A listening on its way, the recording closed'); await pic(d, 'leave-listening');
  await until(d, 'the listening isn’t in My Files', async () => (await kept(d)).length === was + 1, 60000); const all = await kept(d), made = all.find((x) => x.name !== 'Street music');
  await until(d, 'its words aren’t with it', async () => /Where is the station.*next to the bank/.test((await kept(d)).find((x) => x.name === made.name).script.map((l) => l.text).join(' ')), 30000);
  assert.equal(all.find((x) => x.name === 'Street music').script.length, script, 'the recording that was left changed'); await until(d, 'its window is still there', async () => !(await m.count()), 30000); await wide(d, 'after leaving'); await pic(d, 'leave-arrived'); await d.evaluate(() => localStorage.removeItem('mockVoiceDelayMs')); await d.context().close();
};

const together = (axe) => async (s, BASE) => {
  await clean(s.p); await s.p.evaluate(async () => (await import('/test/mock/colleagues.ts')).seedColleagues()); const d = await phone(s, 390, 844); await mic(d.context()); await d.goto(`${BASE}/media`); await button(d, 'Make something else').waitFor({ timeout: 90000 });
  // It starts in this tab, with the link in a chat.
  await button(d, 'Make something else').tap(); await d.getByRole('button', { name: /^Record together/ }).tap(); const win = d.locator('.ss-invite'); await win.getByRole('textbox').first().fill('Unit 4 dialogue'); await win.locator('.wpp-opt').first().tap(); await button(d, 'Start and send the link').tap(); await d.waitForURL(/\/media\/together\//); assert.equal(d.context().pages().length, 1);
  await button(d, 'Start recording').waitFor({ timeout: 30000 }); await wide(d, 'a session'); await fingers(d, '.rt', 'a session'); await axe(d, 'Record together on a phone'); await pic(d, 'together');
  // The other person opens the link on their own phone, and they hear each other.
  const other = await d.evaluate(async () => { const { load, persist } = await import('/test/mock/store.ts'), [, v] = Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => /^studios\/[^/]+$/.test(k)), uid = v.members.find((u) => u !== 'teacher1'); persist('mockauth', { ...load('mockauth', {}), [uid]: { uid, email: 'colleague@harbour.example', displayName: v.names[uid] } }); return uid; });
  // A page opened from another starts with what that one has in its session: here, who is signed in.
  const [e] = await Promise.all([d.context().waitForEvent('page'), d.evaluate((uid) => { const me = sessionStorage.mockuid; sessionStorage.mockuid = uid; window.open(location.href); if (me) sessionStorage.mockuid = me; else delete sessionStorage.mockuid; }, other)]); await e.getByText(/starts the recording$/).waitFor({ timeout: 60000 }); await until(d, 'the other person isn’t here', async () => !(await d.getByText('Not here yet').count()) && !(await d.getByText('Connecting…').count()), 30000);
  await button(d, 'Chat').tap(); await d.locator('.rt-chat-phone').getByText(/Join me in the recording studio/).waitFor({ timeout: 30000 }); await axe(d, 'The chat of a session on a phone'); await shut(d);
  await button(d, 'More').tap(); for (const x of ['Copy link', 'End the session']) await d.getByRole('menuitem', { name: x }).waitFor(); await d.goBack(); await d.getByRole('menuitem').first().waitFor({ state: 'detached' });
  // Back asks while a voice is being recorded.
  await button(d, 'Start recording').tap(); await d.locator('.rt-time[role=timer]').waitFor({ timeout: 20000 }); await until(d, 'nobody is recorded', async () => (await d.locator('.rt-clip').count()) === 2, 30000); await d.waitForTimeout(1500); await button(d, 'Back to Media Editor').tap(); await d.getByText(/^Leave while you’re recording\?/).waitFor(); await button(d, 'Cancel').tap();
  await button(d, 'Stop recording').tap(); await d.getByText('Everyone’s track is ready').waitFor({ timeout: 60000 }); await e.close();
  // The tracks are a recording in My Files, a voice on each, and Back comes to the session.
  await button(d, 'Open the tracks').tap(); await d.waitForURL(/\/media\/recording\//, { timeout: 60000 }); await button(d, 'Edit the recording').tap(); await until(d, 'there aren’t two tracks', async () => (await d.locator('.pe-track.is-voice').count()) === 2, 30000); assert.deepEqual((await kept(d)).map((x) => x.name), ['Unit 4 dialogue']);
  await button(d, 'Back to Recording').tap(); await d.getByRole('link', { name: 'Back to Unit 4 dialogue' }).tap(); await d.getByText('It’s in My Files').waitFor({ timeout: 30000 }); await button(d, 'End the session').waitFor(); await d.context().close();
};

export const phoneRecordingEditJourneys = (axe) => ({
  'A recording on a phone: split, silence, a pause point, effects, another voice, tracks, carry, Trim and Undo': cutting(axe),
  'A recording on a phone: a sound from the phone, the words of a line, a slower version and reading from a script': words(axe),
  'A recording on a phone: a sound from My Files, a listening and a song are added to it': adding(axe),
  'A recording on a phone: left while a listening is being made, the listening arrives in My Files': leaving(axe),
  'Record together from two phones: the call, the chat, the tracks in My Files and back to the session': together(axe),
});
