// A video made on a phone, with real touches: clips in a row, words, a voice, a question, and Finish. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';
import { film } from './video-media.mjs';

const mic = (d) => d.addInitScript(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain(), to = ctx.createMediaStreamDestination();
    void ctx.resume(); osc.frequency.value = 300; gain.gain.value = 0.3; osc.connect(gain).connect(to); osc.start(); return to.stream;
  };
});
const button = (d, name) => d.getByRole('button', { name, exact: true });
const said = (d, words) => d.locator('.pe-say', { hasText: words }).waitFor({ timeout: 30000 });
const row = async (d) => (await d.locator('.pe-track.is-video .pe-clip').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')))).map((x) => { const m = /^(.*), (\d+):([\d.]+) to (\d+):([\d.]+)$/.exec(x); return { name: m[1], at: m[2] * 60 + +m[3], end: m[4] * 60 + +m[5] }; });
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.25, `${why}: ${a}, not ${b}`);
const together = (r, why) => r.forEach((c, i) => near(c.at, i ? r[i - 1].end : 0, `${why}, clip ${i + 1} starts`));
const saved = (d) => d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => /^users\/teacher1\/videoProjects\/[^/]+$/.test(k)).map(([k, v]) => ({ id: k.split('/').pop(), ...v.project })));
const files = (d) => d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^users\/teacher1\/archive\/[^/]+$/.test(k) && v.kind === 'video' && !v.deletedAt).map(([, v]) => v));
const to = async (d, seconds) => { const [m, s] = (await d.locator('.phv-time').innerText()).split(' of ')[1].split(':'), all = m * 60 + +s; await d.locator('.pe-scroll').evaluate((b, part) => { b.scrollLeft = (b.firstElementChild.offsetWidth - b.clientWidth) * part; }, seconds / all); await d.waitForTimeout(300); };
/** A finger that rests on a clip, then takes it along the row. */
const held = async (d, from, to, y) => { const cdp = await d.context().newCDPSession(d), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); await send('touchStart', [{ x: from, y }]); await d.waitForTimeout(520); for (let i = 1; i <= 12; i++) { await send('touchMove', [{ x: from + ((to - from) * i) / 12, y }]); await d.waitForTimeout(16); } await d.waitForTimeout(700); await send('touchEnd', []); }; // at the edge, the row comes along
const shut = async (d) => { await d.waitForTimeout(350); await d.goBack(); await d.locator('.pho-sheet').waitFor({ state: 'detached' }); };

const making = (axe) => async (s, BASE) => {
  await s.p.goto(`${BASE}/media/video/new`); await s.p.getByRole('button', { name: 'Upload a video, picture or sound' }).waitFor({ timeout: 60000 });
  const made = await film(s.p, 3), video = Buffer.from(made.bytes);
  const still = Buffer.from(await s.p.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }), g = c.getContext('2d'); g.fillStyle = '#35708a'; g.fillRect(0, 0, 400, 300); return [...new Uint8Array(await (await new Promise((ok) => c.toBlob(ok))).arrayBuffer())]; }));
  for (const [w, h, scheme] of [[390, 844], [320, 640, 'dark'], [844, 390]]) {
    const at = `at ${w} px`, d = await phone(s, w, h, scheme), sheet = d.locator('.pho-sheet'); await mic(d);
    await d.goto(`${BASE}/media`); await button(d, 'Make something else').waitFor({ timeout: 90000 }); await button(d, 'Make something else').tap(); await d.getByRole('button', { name: /^Blank video/ }).tap();
    await button(d, 'Choose from this phone').waitFor({ timeout: 60000 }); await wide(d, at); await fingers(d, '.phv-start', `the start ${at}`); await axe(d, `A new video on a phone ${at}`);
    const [pick] = await Promise.all([d.waitForEvent('filechooser'), button(d, 'Choose from this phone').tap()]);
    await pick.setFiles([{ name: 'Market.webm', mimeType: 'video/webm', buffer: video }, { name: 'Bus stop.png', mimeType: 'image/png', buffer: still }]);
    await d.locator('.pe-clip').nth(1).waitFor({ timeout: 60000 }); await wide(d, at); await fingers(d, '.pm-bar', `the bar ${at}`); await fingers(d, '.pe-play', `the player ${at}`); await fingers(d, '.pe-tools', `the tools ${at}`); await axe(d, `The video editor on a phone ${at}`); await pic(d, `video-${w}`);
    let r = await row(d); assert.deepEqual(r.map((c) => c.name), ['Market', 'Bus stop']); together(r, 'two clips'); assert.equal(await d.locator('.pm-names h1').innerText(), 'Market', 'named after its first clip');
    // It plays, and it keeps itself.
    await button(d, 'Play').tap(); await button(d, 'Pause').waitFor(); await d.waitForTimeout(700); await button(d, 'Pause').tap(); assert.doesNotMatch(await d.locator('.phv-time').innerText(), /^0:00\.0/);
    await d.waitForURL(/\/media\/video\/(?!new)/, { timeout: 30000 }); await until(d, `the video isn’t kept ${at}`, async () => (await saved(d)).some((x) => x.title === 'Market' && x.tracks.flatMap((t) => t.clips).length === 2));
    // A clip carried to another place, back with Undo, and the same from its sheet.
    await to(d, 0); let b = await d.locator('.is-video .pe-clip').first().boundingBox(); await held(d, b.x + 20, w - 24, b.y + 30); await said(d, 'The clip is in its new place.'); r = await row(d); assert.deepEqual(r.map((c) => c.name), ['Bus stop', 'Market']); together(r, 'carried');
    await button(d, 'Undo').tap(); await until(d, `the clip isn’t back ${at}`, async () => (await row(d))[0].name === 'Market');
    await to(d, 0); await d.locator('.is-video .pe-clip').first().tap(); await button(d, 'Move later').tap(); assert.equal((await row(d))[0].name, 'Bus stop'); await button(d, 'Move earlier').tap(); assert.equal((await row(d))[0].name, 'Market');
    // Its end is moved with a finger: what comes after moves up. The video stays in sight above an upright sheet.
    const hand = sheet.getByRole('slider', { name: 'End' }); await hand.scrollIntoViewIfNeeded(); await d.waitForTimeout(400); await axe(d, `The settings of a clip ${at}`); await pic(d, `video-clip-${w}`);
    if (h > w) assert.ok((await sheet.boundingBox()).y >= (await d.locator('.phv-screen canvas').boundingBox()).y + (await d.locator('.phv-screen canvas').boundingBox()).height, 'the sheet is over the video');
    const g = await hand.boundingBox(), was = (await row(d))[0].end; await drag(d, [g.x + 22, g.x - 60], g.y + 30, g.y + 30); r = await row(d); assert.ok(r[0].end < was - 0.4, `the end is still ${r[0].end}`); together(r, 'trimmed');
    await sheet.getByRole('radio', { name: '0.5×' }).tap(); r = await row(d); together(r, 'slower'); await sheet.getByRole('button', { name: 'Size and place' }).tap(); await sheet.getByRole('slider', { name: 'Size' }).fill('0.6'); await axe(d, `Size and place ${at}`); await d.waitForTimeout(350); await d.goBack(); await sheet.getByRole('button', { name: 'Size and place' }).waitFor(); await button(d, 'Close').tap(); await sheet.waitFor({ state: 'detached' });
    // Words, split, a question and a voice.
    await to(d, 1); await button(d, 'Words').tap(); await sheet.getByLabel('Words').fill('Where are they?'); await axe(d, `Words on the video ${at}`); await button(d, 'Add the words').tap(); await said(d, 'The words are on the video.'); await d.locator('.is-caption .pe-clip', { hasText: 'Where are they?' }).waitFor();
    await d.waitForTimeout(600); await to(d, 0); await button(d, 'Split').tap({ force: true }); await said(d, /^The line is at the start of “.+”\. Move the line into the clip to split it\.$/);
    await to(d, 1); const n = (await row(d)).length; await button(d, 'Split').tap(); await said(d, /^Split at/); assert.equal((await row(d)).length, n + 1);
    await button(d, 'Add').tap(); await axe(d, `Add to the video ${at}`); await d.getByRole('button', { name: /^Pause for a question/ }).tap(); await sheet.getByLabel('Words').fill('What do they buy?'); await shut(d); r = await row(d); assert.ok(r.some((c) => c.name === 'Pause frame')); together(r, 'with a question');
    if (w === 390) { await to(d, 0); await button(d, 'Voice').tap(); await button(d, 'Stop').waitFor({ timeout: 20000 }); await d.waitForTimeout(1500); await button(d, 'Stop').tap(); await said(d, 'Your voice is in the video.'); await d.locator('.is-audio .pe-clip').waitFor(); }
    // The whole video: a name, a shape, and a part cut out.
    await button(d, 'More').tap(); await axe(d, `The whole video ${at}`); await sheet.getByLabel('Name', { exact: true }).fill(`Market day ${w}`); await sheet.getByRole('radio', { name: 'Square' }).tap(); await sheet.getByRole('button', { name: /^Keep or cut out a part/ }).tap();
    await sheet.getByRole('button', { name: 'Start: more' }).tap(); await sheet.getByRole('button', { name: 'Start: more' }).tap(); await axe(d, `Keep or cut out a part ${at}`); await button(d, 'Keep this part').tap(); await said(d, /^Only 0:00\.2/); assert.equal(await d.locator('.pm-names h1').innerText(), `Market day ${w}`);
    await until(d, `the changes aren’t kept ${at}`, async () => (await saved(d)).some((x) => x.title === `Market day ${w}` && x.width === 720 && x.height === 720), 30000);
    // Finish puts one file in My Files; Back is the start page, with the video in its list.
    if (w === 390) {
      await button(d, 'Finish').tap(); await d.locator('.wn').getByText('Add to My Files and lessons').waitFor(); await axe(d, 'Finish the video on a phone'); await button(d, 'Make the video').tap(); await sheet.getByRole('heading', { name: 'Your video is ready' }).waitFor({ timeout: 90000 }); assert.equal((await files(d)).filter((f) => f.name === 'Market day 390').length, 1); await sheet.getByRole('button', { name: 'Carry on with the video' }).tap(); await sheet.waitFor({ state: 'detached' });
    }
    await button(d, 'Back to Media Editor').tap(); await d.locator('.pm-rows li', { hasText: `Market day ${w}` }).waitFor({ timeout: 30000 }); await axe(d, `Recordings and videos ${at}`); await d.locator('.pm-rows li a', { hasText: `Market day ${w}` }).tap(); await d.locator('.pe-clip').first().waitFor({ timeout: 60000 });
    await d.context().close();
  }
};
export const phoneVideoJourneys = (axe) => ({ 'A video on a phone: clips in a row, trimmed and carried, words, a question, a voice, and Finish': making(axe) });
