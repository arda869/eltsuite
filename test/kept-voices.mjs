// A voice somebody has recorded is never thrown away, and a player plays at the speed it shows.
import assert from 'node:assert/strict';
import { choose } from './recording-editor.mjs';
import { openSaved } from './recording-everyday.mjs';
import { film, project } from './video-media.mjs';

const btn = (p, name) => p.getByRole('button', { name, exact: true });
const faults = (p, list) => p.evaluate((l) => sessionStorage.setItem('mockfs-faults', JSON.stringify(l)), list);
const kept = (p) => p.locator('.kept-take');
const names = (p) => p.locator('.sx-clip').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
// A microphone that hears a steady tone.
const microphone = (p) => p.addInitScript(() => {
  navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), to = c.createMediaStreamDestination(); o.connect(to); o.start(); void c.resume(); return to.stream; };
});
// The page's own question before it closes.
const asksToClose = async (p, go) => { let asked = false; const h = (d) => { asked ||= d.type() === 'beforeunload'; }; p.on('dialog', h); await go(); p.off('dialog', h); return asked; };

export async function voiceOverKept(s, base) {
  const { p } = s;
  await microphone(p); p.on('dialog', (d) => void d.accept().catch(() => {}));
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`${base}/media/video/new`); await btn(p, 'Upload a video, picture or sound').waitFor({ timeout: 60000 });
  await project(p, await film(p, 3));
  await p.goto(`${base}/media`); await p.locator('.af-open', { hasText: 'Our market trip' }).dblclick(); await p.waitForURL('**/media/video/trip'); await p.locator('.sx-tl').waitFor({ timeout: 60000 });
  await p.waitForFunction(() => !document.querySelector('.sx-tools .primary')?.disabled, null, { timeout: 60000 });
  const before = (await names(p)).length;
  await p.locator('.vx-preview').click(); await p.keyboard.press('r'); await btn(p, 'Stop recording').first().waitFor(); await p.waitForTimeout(1200);
  // Leaving asks, and staying goes on recording.
  await p.goBack(); const ask = p.locator('.ask-scrim'); await ask.waitFor(); await btn(ask, 'Cancel').click(); await ask.waitFor({ state: 'detached' });
  assert.match(p.url(), /\/media\/video\/trip/); await btn(p, 'Stop recording').first().waitFor();
  // Refused: it waits here, also after a reload, and goes in when asked again.
  await faults(p, [{ op: 'set', path: 'videoAssets/', count: 1, code: 'unavailable' }]);
  await p.keyboard.press('Space'); await kept(p).waitFor({ timeout: 30000 }); assert.equal((await names(p)).length, before);
  await p.reload(); await kept(p).waitFor({ timeout: 60000 });
  const [file] = await Promise.all([p.waitForEvent('download'), btn(kept(p), 'Download').click()]); assert.match(file.suggestedFilename(), /\.(webm|mp4|m4a|ogg)$/);
  await btn(kept(p), 'Add it').click(); await kept(p).waitFor({ state: 'detached', timeout: 30000 });
  // It goes from there as soon as it is asked for, and is on the timeline once it has been sent.
  for (let i = 0; i < 100 && (await names(p)).length === before; i++) await p.waitForTimeout(200);
  assert.equal((await names(p)).length, before + 1); assert.equal(await kept(p).count(), 0);
}

export async function togetherKept(s, base) {
  const { p } = s;
  await microphone(p); p.on('dialog', (d) => void d.accept().catch(() => {}));
  const id = await p.evaluate(async () => (await import('/src/lib/studio.ts')).createSession({ uid: 'teacher1', name: 'Arda Hoca' }, [], 'At the hotel'));
  const takes = () => p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.startsWith(`studios/${id}/takes/`) && v.duration).length, id);
  await p.goto(`${base}/media/together/${id}`); await btn(p, 'Start recording').click();
  // Stopped before the count ends: the number goes, and it can start again.
  await btn(p, 'Stop recording').click(); await btn(p, 'Start recording').waitFor();
  await p.locator('.rt-say', { hasText: 'Press record when everyone is here' }).waitFor();
  await btn(p, 'Start recording').click(); await p.waitForTimeout(5000);
  await faults(p, [{ op: 'set', path: `studios/${id}/takes`, count: 1, code: 'unavailable' }]);
  assert.equal(await asksToClose(p, async () => { await btn(p, 'Stop recording').click(); await kept(p).waitFor({ timeout: 30000 }); }), false); assert.equal(await takes(), 0);
  // Opened again, it is sent by itself.
  await faults(p, []); await p.reload(); await p.waitForFunction((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`studios/${id}/takes/`) && v.duration), id, { timeout: 30000 });
  await kept(p).waitFor({ state: 'detached' });
  // A second go asks first, and reloading while it records asks too.
  await btn(p, 'Record again').click(); const ask = p.locator('.ask-scrim'); await ask.waitFor(); await btn(ask, 'Record again').click(); await p.waitForTimeout(4500);
  assert.equal(await asksToClose(p, () => p.reload()), true, 'reloading while recording asks first');
}

// The host's own microphone can be slow to start. Until it records there is nothing to stop, and whoever has no track is named.
export async function togetherMissing(s, base) {
  const { p } = s;
  await microphone(p); p.on('dialog', (d) => void d.accept().catch(() => {}));
  await p.addInitScript(() => { const Real = window.MediaRecorder; window.MediaRecorder = class extends Real { start(ms) { setTimeout(() => super.start(ms), window.slowMic ?? 0); } }; window.slowMic = 4000; });
  const id = await p.evaluate(async () => (await import('/src/lib/studio.ts')).createSession({ uid: 'teacher1', name: 'Arda Hoca' }, [{ uid: 'teacher2', name: 'Tomás Rivera' }], 'At the hotel'));
  await p.goto(`${base}/media/together/${id}`); await btn(p, 'Start recording').click();
  await p.locator('.rt-say', { hasText: 'Your microphone is starting.' }).waitFor({ timeout: 20000 });
  assert.equal(await btn(p, 'Stop recording').isDisabled(), true, 'stop is offered before the host’s microphone records');
  await p.waitForFunction(() => !document.querySelector('.rt-rec').disabled, null, { timeout: 20000 });
  assert.match(await p.locator('.rt-lane').first().innerText(), /Recording/); await p.waitForTimeout(1500);
  await btn(p, 'Stop recording').click();
  const says = p.locator('.rt-say b'); await p.locator('.rt-say b', { hasText: 'Tomás Rivera isn’t in this recording' }).waitFor({ timeout: 30000 });
  assert.equal(await p.locator('.rt-lane').first().locator('.rt-who').innerText().then((t) => /Ready/.test(t)), true, 'the host has no track');
  assert.equal(await btn(p, 'Open the tracks').isEnabled(), true);
  // The other way round: only the colleague has a track.
  await p.evaluate(async (id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(fs)) if (k.startsWith(`studios/${id}/takes/`) || k.startsWith(`studios/${id}/live/`)) delete fs[k]; localStorage.setItem('mockfs', JSON.stringify(fs)); const { setDoc, doc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'studios', id, 'takes', '1_teacher2'), { uid: 'teacher2', name: 'Tomás Rivera', round: 1, parts: 0, type: 'audio/webm', start: 0, duration: 3 }); }, id);
  await p.reload(); await says.first().waitFor({ timeout: 60000 }); await p.locator('.rt-say b', { hasText: 'You aren’t in this recording' }).waitFor({ timeout: 20000 });
}

export async function undoWhileRecording(s, base) {
  const { p, demo } = s;
  await microphone(p); await p.setViewportSize({ width: 1440, height: 900 });
  await openSaved(p, base, demo);
  await choose(p, 'Add', 'Recording on a new track'); await p.locator('.sx-start-take').waitFor();
  const script = p.getByRole('switch', { name: 'Write a script from my voice with AI' }); if (await script.count() && await script.isChecked()) await script.click();
  await p.locator('.sx-start-take').click(); await btn(p, 'Stop recording').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
  const before = (await names(p)).length;
  await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('Control+z'); await p.locator('.ed-note', { hasText: 'Stop first' }).waitFor();
  await p.keyboard.press('Delete'); await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('r');
  await p.waitForFunction((n) => document.querySelectorAll('.sx-clip').length === n, before + 1, { timeout: 30000 });
}

// The speeds open inside the screen, and the speed shown is the speed played, also when chosen before the sound came.
export async function speedPlayed(s, base) {
  const { p, demo } = s;
  const media = await p.evaluate(async (c) => { const { saveSound } = await import('/src/lib/archive.ts'), { encodeMp3 } = await import('/src/lib/audioEncode.ts'); return (await saveSound(c, await encodeMp3(Float32Array.from({ length: 16000 * 8 }, (_, i) => Math.sin(i / 12) * 0.3), 16000, 'small'), { title: 'Slowly', script: [], duration: 8 })).mediaId; }, demo.classId);
  await p.evaluate(async ({ demo, media }) => { const { setDoc, doc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'slowly'), { kind: 'task', hidden: false, locked: false, order: 91, title: 'Slowly', content: { type: 'doc', content: [{ type: 'media', attrs: { media, kind: 'audio', title: 'Slowly', scriptMode: 'none', plays: 0 } }] } }); }, { demo, media });
  await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); sessionStorage.setItem('mockuid', Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]); });
  await p.addInitScript(() => { const play = HTMLMediaElement.prototype.play; window.heard = []; HTMLMediaElement.prototype.play = function () { window.heard.push(this); return play.call(this); }; });
  for (const [width, height] of [[1280, 720], [390, 797]]) {
    await p.setViewportSize({ width, height });
    await faults(p, [{ op: 'get', path: `classes/${demo.classId}/media/${media}_p`, count: 1, delay: 4000 }]);
    await p.goto(`${base}/learn/${demo.itemId}?task=slowly`); await p.locator('.mp-play').click(); const more = p.locator('.mp-more-b'); await more.click();
    const speeds = p.getByRole('group', { name: 'Speed' }).getByRole('button'), half = speeds.filter({ hasText: '0.5×' }); await half.waitFor();
    const out = await speeds.evaluateAll((l) => l.filter((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !b.contains(e); }).map((b) => b.innerText)); assert.deepEqual(out, [], `speeds that can’t be pressed at ${width}`);
    await half.click(); await p.locator('.mp-row .wv-c').first().waitFor({ timeout: 30000 }); await p.waitForFunction(() => window.heard.length);
    assert.equal(await half.getAttribute('aria-pressed'), 'true'); assert.equal(await p.evaluate(() => window.heard.at(-1).playbackRate), 0.5);
  }
}
