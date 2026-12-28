// Recording on a phone: Record, Pause, Stop, and it is in My Files; a question before one is thrown away; and one that is
// cut short is kept. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';

const SIZES = [[390, 844], [360, 740, 'dark'], [844, 390]].filter(([w]) => !process.env.PHONE_W || w === Number(process.env.PHONE_W));
// A microphone that hums, there again after a reload. mic.now is the track in use.
const mic = (d) => d.addInitScript(() => {
  window.mic = { all: [], now: null };
  navigator.mediaDevices.getUserMedia = async () => {
    if (window.mic.blocked) throw new DOMException('no', 'NotAllowedError');
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain(), to = ctx.createMediaStreamDestination();
    void ctx.resume(); osc.frequency.value = 300; gain.gain.value = 0.4; osc.connect(gain).connect(to); osc.start();
    window.mic.all.push((window.mic.now = to.stream.getAudioTracks()[0])); return to.stream;
  };
});
const live = (d) => d.evaluate(() => window.mic.all.filter((t) => t.readyState === 'live').length);
const kept = (d) => d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => k.startsWith('users/teacher1/archive/') && v.kind === 'audio' && !v.deletedAt).map(([k, v]) => ({ id: k.split('/').pop(), ...v })));
const takes = (d) => d.evaluate(() => new Promise((ok) => { const r = indexedDB.open('elt-drafts', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((k) => String(k).startsWith('take|')).length); }; }; }));
// Back, once a window that was closed has left the browser's history too: a moment, shorter than a person takes.
const back = async (d) => { await d.waitForFunction(() => !history.state?.over); await d.goBack(); };
const button = (d, name) => d.getByRole('button', { name, exact: true });
const secs = async (d) => { const [m, s] = (await d.locator('.pm-time').innerText()).split(':'); return m * 60 + +s; };
const today = () => `Recording, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
async function open(s, BASE, w, h, scheme) {
  await s.p.evaluate(() => { const all = JSON.parse(localStorage.mockfs); for (const k of Object.keys(all)) if (/^users\/teacher1\/(archive|media)\//.test(k)) delete all[k]; localStorage.mockfs = JSON.stringify(all); });
  const d = await phone(s, w, h, scheme); await mic(d); await d.goto(`${BASE}/media`); await button(d, 'Record').waitFor({ timeout: 90000 }); return d;
}
async function say(d, n) { await until(d, `it never reached ${n} seconds`, async () => (await secs(d)) >= n, 30000); }

async function record(s, BASE, axe) {
  for (const [w, h, scheme] of SIZES) {
    const at = `at ${w} px`, d = await open(s, BASE, w, h, scheme), ask = d.getByRole('dialog', { name: 'Delete this recording?' });
    await d.getByText('No recordings yet.').waitFor(); await wide(d, at); await axe(d, `Media Editor's start page ${at}`);
    // Record starts at once: the time, the sound, and three buttons.
    await button(d, 'Record').tap(); await button(d, 'Stop').waitFor(); await d.getByText('Keep this page open while you talk.').waitFor(); await say(d, 2);
    await fingers(d, '.pm', `recording ${at}`); await wide(d, at); await axe(d, `Recording on a phone ${at}`); await pic(d, `rec-${w}`);
    // Pause waits, and its button goes on.
    await button(d, 'Pause').tap(); await d.getByText('Paused.', { exact: true }).waitFor(); const was = await secs(d); await d.waitForTimeout(1500); assert.equal(await secs(d), was, `the time goes on while it is paused ${at}`); await pic(d, `paused-${w}`);
    await button(d, 'Carry on').tap(); await say(d, was + 1);
    // Cancel, the arrow and Back ask first, and it waits. Keep recording, Close and Back again go on.
    await button(d, 'Cancel').tap(); await ask.getByText(/^The \d+ seconds? you’ve recorded will go\. You can’t undo this\.$/).waitFor(); await d.waitForTimeout(400); await fingers(d, '.pho-sheet', `the question ${at}`); await axe(d, `Delete this recording ${at}`); await pic(d, `ask-${w}`);
    await button(d, 'Keep recording').tap(); await ask.waitFor({ state: 'detached' }); await say(d, (await secs(d)) + 1);
    await button(d, 'Back to Media Editor').tap(); await ask.waitFor(); await button(d, 'Close').tap(); await ask.waitFor({ state: 'detached' });
    await back(d); await ask.waitFor(); assert.match(d.url(), /\/media\/recording\/new/); await button(d, 'Keep recording').tap(); await ask.waitFor({ state: 'detached' }); await say(d, (await secs(d)) + 1);
    assert.equal((await kept(d)).length, 0);
    // Stop: it can be heard, it is in My Files under the day's name, and its script comes.
    await button(d, 'Stop').tap(); const name = d.getByRole('textbox', { name: 'Name' }); await name.waitFor({ timeout: 30000 }); assert.equal(await name.inputValue(), today()); assert.equal(await live(d), 0, 'the microphone is still on');
    await until(d, `it isn’t in My Files ${at}`, async () => (await kept(d)).length === 1, 30000); await d.getByText('Could you explain that?').waitFor(); await until(d, 'the script isn’t kept', async () => (await kept(d))[0].script?.length === 2);
    assert.equal((await kept(d))[0].kept, true); assert.match(d.url(), new RegExp(`/media/recording/${(await kept(d))[0].id}`)); await until(d, 'the copy in this browser stays', async () => !(await takes(d)));
    await d.getByText('This recording is in My Files.').waitFor(); await wide(d, at); await fingers(d, '.pm-bar', `the bar ${at}`); await axe(d, `A recording on a phone ${at}`); await pic(d, `listen-${w}`);
    assert.doesNotMatch(await d.locator('.pm').innerText(), /\bsav(e|ed|ing)\b/i);
    // Its own name, and 5 seconds on and back.
    await name.fill('At the café: ordering lunch'); await name.press('Enter'); await until(d, 'the name isn’t kept', async () => (await kept(d))[0].name === 'At the café: ordering lunch'); assert.equal((await kept(d)).length, 1);
    const place = d.getByRole('slider', { name: 'Place in the recording' }); await button(d, 'Play').tap(); await button(d, 'Pause').tap(); await button(d, 'On 5 seconds').tap(); assert.ok(+(await place.inputValue()) > 3); await button(d, 'Back 5 seconds').tap(); assert.ok(+(await place.inputValue()) < 2);
    // Into a lesson, at its end.
    if (w === 390) {
      await button(d, 'Add to a lesson').tap(); const add = d.getByRole('dialog', { name: 'Add to a lesson' }); await add.waitFor(); await pick(d, 'Class', 1); await pick(d, 'Lesson', 1); await axe(d, 'Add a recording to a lesson'); await pic(d, 'add-390'); await button(d, 'Add to the lesson').tap(); await add.waitFor({ state: 'detached' });
      assert.ok(await d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => /\/tasks\//.test(k) && v.title === 'At the café: ordering lunch' && v.content.includes?.('"media"') || v.content?.content?.[0]?.type === 'media')), 'the task isn’t in the lesson');
    }
    // Another one, thrown away: nothing of it is left.
    await button(d, 'Record another').tap(); await button(d, 'Stop').waitFor(); await say(d, 3); await button(d, 'Cancel').tap(); await button(d, 'Delete recording').tap(); await d.waitForURL(/\/media$/); await until(d, 'what was thrown away is kept', async () => !(await takes(d))); assert.equal((await kept(d)).length, 1); assert.equal(await live(d), 0);
    // Your recordings: tap one and it plays; a swipe has Share and Delete, with Undo.
    const row = d.locator('.pm-rows li', { hasText: 'At the café' }); await row.waitFor(); await fingers(d, '.pm-rows', `the rows ${at}`); await axe(d, `Your recordings ${at}`); await pic(d, `home-${w}`);
    await row.locator('a').tap(); await name.waitFor(); await button(d, 'Pause').waitFor(); await d.getByText('Of course.').waitFor(); await d.getByRole('link', { name: 'Back to Media Editor' }).tap(); await row.waitFor();
    await row.scrollIntoViewIfNeeded(); const b = await row.boundingBox(); await drag(d, [w - 70, w - 250], b.y + b.height / 2, b.y + b.height / 2); await d.waitForTimeout(250); await d.locator('.row-swipe').getByRole('button', { name: 'Delete' }).tap(); if (w === 390) { await d.getByText('A lesson uses the recording:').waitFor(); await button(d, 'Delete recording').tap(); } await row.waitFor({ state: 'detached' }); await d.getByRole('button', { name: 'Undo' }).tap(); await row.waitFor();
    // See all: the whole list, and the other ways to make a sound or a video.
    await button(d, 'See all').tap(); await d.locator('.af-row', { hasText: 'At the café' }).waitFor(); await button(d, 'Make').tap(); await d.getByRole('button', { name: /^Make a listening/ }).waitFor(); await wide(d, at); await d.waitForTimeout(400); await axe(d, `Ways to make a recording ${at}`); await pic(d, `ways-${w}`); await button(d, 'Close').tap(); await back(d); await button(d, 'Record').waitFor();
    // From My Files, a tap plays it too, and the arrow goes back there.
    if (w === 390) { await d.goto(`${BASE}/my-files`); await d.getByText('At the café: ordering lunch').first().tap(); await name.waitFor(); await button(d, 'Pause').waitFor(); await d.getByRole('link', { name: 'Back to My Files' }).tap(); await d.waitForURL(/\/my-files/); }
    await d.context().close();
  }
}
async function pick(d, label, n) { await d.locator('.pm-add .field', { hasText: label }).getByRole('button', { name: label, exact: true }).tap(); await d.getByRole('option').nth(n).tap(); await d.waitForTimeout(500); }

async function cutShort(s, BASE) {
  const d = await open(s, BASE, 390, 844), name = d.getByRole('textbox', { name: 'Name' }), start = async () => { await button(d, 'Record').tap(); await button(d, 'Stop').waitFor(); await say(d, 2); };
  // The microphone blocked: it says so, and Record is still there.
  await d.evaluate(() => { window.mic.blocked = true; }); await button(d, 'Record').tap(); await d.getByRole('alert').getByText(/microphone is blocked/).waitFor(); await d.evaluate(() => { window.mic.blocked = false; }); await button(d, 'Record').tap(); await button(d, 'Stop').waitFor(); await say(d, 2);
  // A call takes the microphone for a while: it waits, says why, and goes on.
  await d.evaluate(() => window.mic.now.dispatchEvent(new Event('mute'))); await d.getByText('Paused. Something else needed the microphone. What you’ve said is kept.').waitFor(); assert.equal(await takes(d), 1); await pic(d, 'call'); await button(d, 'Carry on').tap(); await say(d, (await secs(d)) + 1);
  // It is taken for good: what there is becomes the recording.
  await d.evaluate(() => window.mic.now.dispatchEvent(new Event('ended'))); await name.waitFor({ timeout: 30000 }); await until(d, 'one cut short isn’t in My Files', async () => (await kept(d)).length === 1, 30000);
  // The page closed in the middle: the next time, it is put in My Files by itself, once.
  await d.getByRole('link', { name: 'Back to Media Editor' }).tap(); await start(); await say(d, 4); await d.goto(`${BASE}/collab`); await d.goto(`${BASE}/media`); await d.getByText(/^“Recording, .*” is in My Files\.$/).waitFor({ timeout: 60000 }); assert.equal((await kept(d)).length, 2); assert.ok((await kept(d)).every((x) => x.duration > 1.5)); await until(d, 'it would be offered again', async () => !(await takes(d)));
  await d.reload(); await button(d, 'Record').waitFor(); await d.waitForTimeout(1500); assert.equal((await kept(d)).length, 2);
  // Offline: it can be heard, it says where it is, and it goes up when the connection is back.
  await start(); await d.context().setOffline(true); await button(d, 'Stop').tap(); await name.waitFor({ timeout: 30000 }); await d.getByText(/^You’re offline\. Your work is in this browser for now/).waitFor(); assert.equal(await takes(d), 1); assert.equal((await kept(d)).length, 2); await pic(d, 'offline');
  await d.context().setOffline(false); await until(d, 'it never went up', async () => (await kept(d)).length === 3, 30000); await until(d, 'its copy stays', async () => !(await takes(d)));
  await d.context().close();
}

export const phoneRecordJourneys = (axe) => ({
  'Recording on a phone: Record, Pause, a question before it is thrown away, Stop, and it is in My Files': (s, BASE) => record(s, BASE, axe),
  'Recording on a phone cut short by a call, a closed page or no connection is kept': cutShort,
});
