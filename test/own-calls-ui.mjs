// Calls between two people on our own tool, with real sound and pictures between two real pages: the server's
// own code on the stand-in databases (test/mock/own-calls.ts), and a relay of our own in place of Cloudflare's
// (test/relay.mjs), whose network the test cuts, slows and spoils. Nothing leaves this computer.
// Run with: node test/own-calls-ui.mjs (SHOTS_DIR keeps pictures, --only=words runs the parts with those words in their name, --list names them)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { seedPeople } from './people-seed.mjs';
import { startRelay } from './relay.mjs';
import { chosen, listing, report } from './calls-report.mjs';

const port = process.env.OWN_CALLS_PORT || '6431', base = `http://127.0.0.1:${port}`, shots = process.env.SHOTS_DIR || '';
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
let server = null;
// Started again if a busy computer ended it.
const serve = async () => { if (await up()) return; server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true }); for (let i = 0; i < 600 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500)); };
const relay = await startRelay(), net = relay.net, calm = () => Object.assign(net, { cut: false, loss: 0, delay: 0, most: 0 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser, failed = 0, ran = 0; const errors = [];
const shot = (p, name) => shots && p.screenshot({ path: join(shots, name + '.png') });
const state = (p) => p.evaluate(async () => { const { engineState } = await import('/src/lib/callEngine.ts'), s = engineState(); return { status: s.status, error: s.error, lost: !!s.lost, mic: s.mic, cam: s.cam, note: s.note, url: s.call?.url, hands: Object.keys(s.hands).length, tiles: s.tiles.map((t) => ({ id: t.id, name: t.name, local: t.local, owner: t.owner, audio: t.audio, video: t.video, screen: t.screen, role: t.role, net: t.network })) }; });
// Until this is true of the call on that page.
const till = async (p, what, f, ms = 45000) => { const end = Date.now() + ms; let s; do { s = await state(p); if (f(s)) return s; await wait(200); } while (Date.now() < end); assert.fail(`${what}: ${JSON.stringify(s)}`); };
const other = (s) => s.tiles.find((t) => !t.local);
// How much sound and how many pictures have come from the other person, on the connection in use.
const heard = (p) => p.evaluate(async () => { const pc = window.__pcs.filter((x) => x.connectionState !== 'closed').at(-1); if (!pc) return { sound: 0, pictures: 0 }; const all = [...(await pc.getStats()).values()], sum = (k, f) => all.filter((x) => x.type === 'inbound-rtp' && x.kind === k).reduce((n, x) => n + (x[f] || 0), 0); return { sound: sum('audio', 'packetsReceived'), pictures: sum('video', 'framesDecoded'), height: Math.max(0, ...all.filter((x) => x.type === 'inbound-rtp' && x.kind === 'video').map((x) => x.frameHeight || 0)), n: window.__pcs.length }; });
const flows = async (p, k = 'sound') => { const end = Date.now() + 40000; while (Date.now() < end) { const a = (await heard(p))[k]; await wait(700); const b = (await heard(p))[k]; if (b > a) return; } const now = await Promise.all(p.context().pages().map((p) => p.evaluate(async () => { const { engineState } = await import('/src/lib/callEngine.ts'), e = engineState(), pc = window.__pcs?.at(-1), here = [e.status, e.lost, e.error, e.tiles.map((t) => [t.name, t.audio, !!t.audioTrack]), window.__pcs?.length, JSON.stringify(JSON.parse(localStorage.mockrtdb || '{}').ownCalls ?? {}).slice(0, 900)]; if (!pc) return here; return [here, pc.connectionState, pc.iceGatheringState, pc.getConfiguration().iceServers.length, window.__told.length, pc.getTransceivers().map((t) => [t.receiver.track.kind, t.currentDirection, t.sender.track?.readyState, t.sender.track?.muted]), [...(await pc.getStats()).values()].filter((x) => /bound-rtp$/.test(x.type)).map((x) => [x.type, x.kind, x.packetsReceived ?? x.packetsSent])]; }))); assert.fail(`No ${k} comes through: ${JSON.stringify(now)}`); };
const db = (p) => p.evaluate(() => ({ fs: JSON.parse(localStorage.mockfs), rt: JSON.parse(localStorage.mockrtdb || '{}') }));
const put = (p, patch) => p.evaluate(async (patch) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); for (const [k, v] of Object.entries(patch)) await setDoc(doc({}, k), v, { merge: true }); }, patch);

const part = async (name, f) => { if (!chosen(name)) return; ran++; await serve(); calm(); const t = Date.now(); try { await f(); } catch (e) { failed++; console.log('FAIL', name, String(e.stack ?? e).slice(0, 900)); await report(name, browser.contexts().flatMap((c) => c.pages()), { notes: errors }); if (shots) for (const [i, p] of (browser.contexts()[0]?.pages() ?? []).entries()) await p.screenshot({ path: join(shots, `failed ${name.slice(0, 20)} ${i}.png`) }).catch(() => {}); return; } finally { for (const c of browser.contexts()) await c.close(); } console.log('PASS', name, `(${Math.round((Date.now() - t) / 1000)} s)`); };
try {
  if (!listing) await serve();
  if (!listing) browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--auto-select-desktop-capture-source=Entire screen', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  // A new pair of people for each part: the teacher's page, and the learner's opened from it (one process, one database).
  const pair = async (setup = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['microphone', 'camera'] });
    await ctx.addInitScript(() => { const P = window.RTCPeerConnection; window.__pcs = []; window.__told = []; window.RTCPeerConnection = class extends P { constructor(c) { super(sessionStorage.strict ? { ...c, iceTransportPolicy: 'relay' } : c); /* a network that lets nothing through directly */ window.__pcs.push(this); this.addEventListener('icecandidate', (e) => e.candidate && window.__told.push(e.candidate.type)); } }; });
    const watch = (p) => { p.setDefaultTimeout(40000); p.on('pageerror', (e) => errors.push('page: ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|Download the React|CallError|A pass for a call/.test(m.text()) && errors.push('console: ' + m.text().slice(0, 300))); };
    const t = await ctx.newPage(); watch(t);
    const demo = await seedPeople(t, base);
    await t.evaluate(([a]) => localStorage.setItem('mockrelay', a), [relay.address]);
    await put(t, { 'admin/calls': { oneToOne: 'own', together: 'own' }, 'callRooms/r-1': { name: 'r-1', url: 'mock:/r-1', state: 'free', at: Date.now() }, ...setup });
    const [l] = await Promise.all([ctx.waitForEvent('page'), t.evaluate(() => void window.open('about:blank'))]); watch(l);
    await l.evaluate(() => sessionStorage.clear()); await l.goto(base + '/dev.html?as=Mia');
    await l.waitForFunction(() => { const u = sessionStorage.getItem('mockuid'); return u && u !== 'teacher1'; });
    return { ctx, t, l, demo };
  };
  const call = async ({ t, l, demo }, kind = 'Video call') => {
    await t.goto(`${base}/people?c=${demo.miaChat}`);
    await t.getByRole('button', { name: kind, exact: true }).first().click();
    await l.getByRole('button', { name: 'Answer', exact: true }).dispatchEvent('click'); // it moves while it rings
    await till(t, 'The teacher sees Mia', (s) => s.status === 'joined' && other(s)?.audio); await till(l, 'Mia sees the teacher', (s) => s.status === 'joined' && other(s)?.audio);
  };
  const people = pair;

  await part('a call: ringing, answering, sound and pictures both ways, only through the relay, and leaving', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await Promise.all([flows(t), flows(l), flows(l, 'pictures')]);
    const s = await state(t); assert.match(s.url, /^own:o-/); assert.equal(s.tiles.length, 2); assert.equal(other(s).role, 'learner'); assert.equal(s.tiles[0].owner, true); assert.equal(other(s).owner, false);
    assert.equal(s.error, undefined);
    for (const p of [t, l]) assert.deepEqual([...new Set(await p.evaluate(() => window.__told))], ['relay'], 'No address of either device leaves it');
    await shot(t, 'own call teacher'); await shot(l, 'own call learner');
    // The same menus, without backgrounds.
    // Microphone, camera, hand.
    await l.evaluate(async () => { const e = await import('/src/lib/callEngine.ts'); e.setMic(false); e.toggleCam(); e.raiseHand(true); });
    await till(t, 'The teacher sees Mia’s microphone and camera off, and her hand', (v) => !other(v).audio && !other(v).video && v.hands === 1);
    await l.evaluate(async () => { const e = await import('/src/lib/callEngine.ts'); e.setMic(true); e.toggleCam(); e.raiseHand(false); });
    await till(t, 'and on again', (v) => other(v).audio && other(v).video && !v.hands); await flows(t, 'pictures');
    await l.evaluate(async () => (await import('/src/lib/calls.ts')).leaveCall());
    await till(t, 'The teacher is alone', (v) => v.tiles.length === 1, 8000);
    await wait(9000); // the next note of how long and how much
    await t.evaluate(async () => (await import('/src/lib/calls.ts')).leaveCall()); await wait(1500);
    const { fs, rt } = await db(t), use = Object.entries(fs).find(([k]) => k.startsWith('ownCallUse/'))[1], rec = Object.entries(fs).find(([k]) => k.startsWith('ownCalls/'))[1];
    assert.equal(use.calls, 1); assert.ok(use.minutes > use.length && use.length > 0.1, JSON.stringify(use)); assert.ok(use.bytes > 50000 && use.bytes < relay.bytes(), `${use.bytes} of ${relay.bytes()}`);
    assert.equal(rec.state, 'over'); assert.ok(!JSON.stringify(rec).includes('Mia'), 'No names are kept'); assert.deepEqual(rt.ownCalls ?? {}, {}); assert.ok(fs['chats/' + x.demo.miaChat].call.ended);
    const log = Object.entries(fs).find(([k]) => k.startsWith('callLogs/')); assert.equal(Object.keys(log[1].people).length, 2, 'The call is in the history with both people'); assert.ok(log[1].endedAt);
  });
  await part('somebody who hides their room isn’t seen before they know that they will be', async () => {
    const x = await people(), { t, l } = x;
    await t.evaluate(() => localStorage.setItem('ll.callBg', 'blur')); // one browser's storage here, so both of them
    await call(x); await Promise.all([flows(t), flows(l)]);
    for (const p of [t, l]) { const s = await till(p, 'Told', (v) => v.error); assert.match(s.error, /Backgrounds don’t work in this call\. Your camera is off/); assert.equal(s.cam, false); assert.equal(other(s).video, false); await p.getByText('Backgrounds don’t work in this call.').first().waitFor(); }
    await t.evaluate(async () => (await import('/src/lib/callEngine.ts')).toggleCam()); await till(l, 'Mia sees the teacher', (s) => other(s).video); await flows(l, 'pictures');
  });
  await part('a cut in the network: the words of today, the sound back by itself, and the microphone as it was', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await Promise.all([flows(t), flows(l)]);
    const before = (await heard(t)).n;
    net.cut = true; await till(t, 'The teacher is told', (s) => s.lost, 25000); await shot(t, 'own call lost'); await till(l, 'and Mia', (s) => s.lost, 25000);
    net.cut = false; await Promise.all([till(t, 'It is back', (s) => !s.lost && other(s)?.video, 40000), till(l, 'It is back for Mia', (s) => !s.lost && other(s)?.video, 40000)]); await Promise.all([flows(t), flows(l)]);
    // Long enough for the browser to give the connection up.
    net.cut = true; await wait(40000); const s = await state(t); assert.equal(s.status, 'joined'); assert.equal(s.tiles.length, 2, 'Nobody is thrown out while the network is away');
    net.cut = false; await Promise.all([till(t, 'Back after a long cut', (v) => !v.lost && other(v)?.video, 45000), till(l, 'Back for Mia', (v) => !v.lost && other(v)?.video, 45000)]); await Promise.all([flows(t), flows(l), flows(t, 'pictures')]);
    assert.ok((await heard(t)).n > before, 'After a long cut a new connection was made');
  });
  await part('another network, a page opened again, and a device that slept', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await Promise.all([flows(t), flows(l)]);
    const n = relay.asked.length;
    await l.evaluate(() => dispatchEvent(new Event('online'))); await wait(4000); await flows(l); assert.equal((await state(l)).lost, false); assert.equal(relay.asked.length, n, 'One more look for a way through needs no new pass');
    await l.reload(); await till(t, 'Mia’s page closed', (s) => s.tiles.length === 1, 20000);
    await t.getByText('has left the call.').waitFor(); await t.getByRole('button', { name: 'Stay', exact: true }).click(); // it closes by itself soon after
    await l.waitForFunction(() => window.__mockDone);
    await l.evaluate(async (c) => { const { readCallLink } = await import('/src/lib/calls.ts'); const k = JSON.parse(localStorage.mockfs)['chats/' + c].call; (await import('/src/lib/calls.ts')).openCall({ url: k.url, title: 'Call', kind: k.kind, chatId: c, code: k.code }); void readCallLink; }, x.demo.miaChat);
    await till(t, 'and she is back', (s) => other(s)?.audio); await flows(t); await flows(l);
  });
  await part('a slow and a lossy network: the voice stays, and a weak connection is shown', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await Promise.all([flows(t), flows(l)]);
    Object.assign(net, { most: 220_000, delay: 120 }); await wait(9000); const a = (await heard(t)).sound; await wait(5000); const b = (await heard(t)).sound; assert.ok(b - a > 120, `The voice nearly whole on 220 kbit/s: ${b - a} of about 250`);
    Object.assign(net, { most: 0, delay: 40, loss: 0.2 }); await till(t, 'A weak connection', (s) => other(s).net === 'bad', 20000); assert.equal((await state(t)).status, 'joined'); await flows(t);
    calm(); await till(t, 'and a good one again', (s) => other(s).net === 'good', 20000);
  });
  await part('the picture is sent at the size it is drawn', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await flows(t, 'pictures');
    const size = async (h) => { await t.evaluate(async (h) => { document.querySelectorAll('.ks-tile').forEach((v) => Object.assign(v.style, { height: h ? h + 'px' : '', minHeight: h ? 0 : '', maxHeight: h ? h + 'px' : '' })); }, h); };
    // The other's tile is what is measured: its picture fills it.
    for (const by = Date.now() + 20000; Date.now() < by && (await heard(t)).height <= 200; ) await wait(500); assert.ok((await heard(t)).height > 200, 'large at first: ' + (await heard(t)).height);
    await size(90); let end = Date.now() + 20000; while (Date.now() < end && (await heard(t)).height > 200) await wait(500); assert.ok((await heard(t)).height <= 200, 'small: ' + (await heard(t)).height);
    await size(0); end = Date.now() + 20000; while (Date.now() < end && (await heard(t)).height <= 200) await wait(500); assert.ok((await heard(t)).height > 200, 'large again: ' + (await heard(t)).height);
    void l;
  });
  await part('the teacher turns off a microphone and removes someone, and the server holds both', async () => {
    const x = await people(), { t, l } = x;
    await call(x); await Promise.all([flows(t), flows(l)]);
    // A learner's page that takes no notice: its answer to the teacher's word is taken out.
    const mia = other(await state(t)).id;
    await l.evaluate(async () => { const { OwnCall } = await import('/src/lib/ownCall.ts'), was = OwnCall.prototype.setLocalAudio; OwnCall.prototype.setLocalAudio = function (on) { if (on) was.call(this, on); }; });
    await t.evaluate(async (id) => (await import('/src/lib/callEngine.ts')).host('mute', id), mia);
    await till(t, 'Mia is silent for the teacher', (s) => !other(s).audio, 5000); await wait(7000); assert.equal(other(await state(t)).audio, false, 'and stays so');
    const who = await db(t).then(({ rt }) => Object.entries(Object.values(rt.ownCalls)[0].who).find(([, w]) => w.role === 'learner')[0]);
    // A learner can't do either to the teacher.
    for (const act of [{ do: 'off', what: 'audio' }, { do: 'remove' }]) assert.match(await l.evaluate(async ([act]) => { const { ask } = await import('/src/lib/ownCall.ts'), id = (await import('/src/lib/callEngine.ts')).engineState().call.url.slice(4), who = Object.keys(JSON.parse(localStorage.mockrtdb).ownCalls[id].who).find((k) => k !== sessionStorage.mockuid); return ask({ ...act, call: id, who }).then(() => 'done', (e) => e.message); }, [act]), /Only the teacher/);
    const url = (await state(t)).url, taken = relay.taken.length;
    await t.evaluate(async (id) => (await import('/src/lib/callEngine.ts')).removeOther(id), mia);
    await till(t, 'Mia is out for the teacher', (s) => s.tiles.length === 1, 10000); await till(l, 'and on her page', (s) => s.status === 'idle', 10000); assert.ok(relay.taken.length > taken, 'Her pass was taken back'); void who;
    await l.evaluate(async (url) => (await import('/src/lib/calls.ts')).openCall({ url, title: 'Call', kind: 'audio' }), url);
    assert.match((await till(l, 'She can’t come back', (s) => s.status === 'error', 10000)).error, /can’t join this call again/); assert.equal((await state(t)).tiles.length, 1);
  });
  await part('sharing a screen', async () => {
    const x = await people(), { t, l } = x;
    await call(x, 'Audio call'); await flows(l);
    await t.evaluate(async () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'); setInterval(() => { g.fillStyle = `hsl(${Date.now() % 360} 50% 50%)`; g.fillRect(0, 0, 1280, 720); }, 200); navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(8); (await import('/src/lib/callEngine.ts')).toggleShare(); });
    await till(l, 'Mia sees the screen', (s) => other(s).screen); await flows(l, 'pictures'); await shot(l, 'own call screen');
    await t.evaluate(async () => (await import('/src/lib/callEngine.ts')).toggleShare()); await till(l, 'and no longer', (s) => !other(s).screen);
  });
  await part('a third person with the link: everyone goes on in a Daily room, by themselves', async () => {
    const x = await people(), { t, l, demo } = x;
    await call(x); await Promise.all([flows(t), flows(l)]);
    const code = (await db(t)).fs['chats/' + demo.miaChat].call.code;
    const [g] = await Promise.all([x.ctx.waitForEvent('page'), t.evaluate(() => void window.open('about:blank'))]);
    await g.evaluate(() => sessionStorage.setItem('mockuid', 't-lena')); await g.goto(`${base}/dev.html`); await g.waitForFunction(() => window.__mockDone); await g.evaluate(async (code) => { const { readCallLink, openCall } = await import('/src/lib/calls.ts'), k = await readCallLink(code); openCall({ url: k.url, title: 'Guest', kind: 'video', code }); }, code);
    for (const p of [t, l, g]) await till(p, 'In the Daily room', (s) => s.url === 'mock:/r-1' && s.status === 'joined' && s.tiles.length === 3, 20000);
    const { fs } = await db(t); assert.equal(fs['callLinks/' + code].url, 'mock:/r-1'); assert.equal(fs['chats/' + demo.miaChat].call.url, 'mock:/r-1');
  });
  await part('no key, a refused key, or the switch off: Daily, as today', async () => {
    const x = await people(), { t, l, demo } = x;
    const url = (p) => p.evaluate(async (c) => { const { startChatCall } = await import('/src/lib/calls.ts'); const chat = { id: c, ...JSON.parse(localStorage.mockfs)['chats/' + c] }; return (await startChatCall(chat, { key: 'teacher1', name: 'T' }, 'audio')).url; }, demo.miaChat);
    const over = async () => { await put(t, { ['chats/' + demo.miaChat]: { call: null }, 'callRooms/r-1': { state: 'free' } }); };
    await put(t, { 'admin/calls': { oneToOne: 'daily' } }); assert.equal(await url(t), 'mock:/r-1'); await over();
    await put(t, { 'admin/calls': { oneToOne: 'own' } }); await t.evaluate(() => localStorage.removeItem('mockrelay')); assert.equal(await url(t), 'mock:/r-1'); await over();
    await t.evaluate((a) => { localStorage.mockrelay = a; localStorage.mockrelaydown = '1'; }, relay.address);
    await t.goto(`${base}/people?c=${demo.miaChat}`);
    await t.getByRole('button', { name: 'Audio call', exact: true }).first().click(); await till(t, 'The refused key sends the call to Daily', (s) => s.url === 'mock:/r-1' && s.status === 'joined', 15000); void l;
  });
  await part('Record together on a network that blocks direct calls: heard with the relay, and again after a cut', async () => {
    const { t, l } = await pair({ 'users/t-lena': { role: 'teacher', displayName: 'Lena Park' }, ...Object.fromEntries(['s1', 's2'].map((k) => ['studios/' + k, { host: 'teacher1', hostName: 'Arda', title: 'Dialogue', members: ['teacher1', 't-lena'], names: { teacher1: 'Arda', 't-lena': 'Lena' }, state: 'waiting', round: 0, createdAt: Date.now() }])), 'admin/calls': { together: 'daily' } });
    await l.evaluate(() => { localStorage.mockauth = JSON.stringify({ ...JSON.parse(localStorage.mockauth), 't-lena': { uid: 't-lena', email: 'lena@example.com', displayName: 'Lena Park' } }); sessionStorage.mockuid = 't-lena'; });
    for (const p of [t, l]) { await p.evaluate(() => (sessionStorage.strict = '1')); await p.goto(base + '/dev.html'); await p.waitForFunction(() => window.__mockDone); }
    let st = 's1'; const both = async () => { for (const [p, me, you] of [[t, 'teacher1', 't-lena'], [l, 't-lena', 'teacher1']]) await p.evaluate(async ([me, you, st]) => { window.__a?.stop(); const { connectAudio } = await import('/src/lib/studio.ts'); window.__a = connectAudio(st, me, () => [you], await navigator.mediaDevices.getUserMedia({ audio: true }), () => {}); }, [me, you, st]); };
    await both(); await wait(9000); assert.equal((await heard(t)).sound, 0, 'Without the relay nothing gets through this network');
    await put(t, { 'admin/calls': { together: 'own' } }); st = 's2'; await both(); await Promise.all([flows(t), flows(l)]);
    net.cut = true; await wait(25000); net.cut = false; await Promise.all([flows(t), flows(l)]);
    // It is counted every half minute, and later on a busy machine.
    let came = 0; for (const end = Date.now() + 100000; came <= 10000 && Date.now() < end; await wait(1000)) came = Object.entries((await db(t)).fs).find(([k]) => k.startsWith('ownCallUse/'))?.[1].kinds?.together?.bytes ?? 0;
    assert.ok(came > 10000, `What came through is counted: ${came}`);
    for (const p of [t, l]) await p.evaluate(() => window.__a.stop());
  });
  await part('Super Admin: the switch, what is missing, the check and this month’s data', async () => {
    const x = await people({ ['ownCallUse/' + new Date().toISOString().slice(0, 7)]: { calls: 40, minutes: 3200, bytes: 812e9 }, 'admin/calls': { oneToOne: 'daily', together: 'daily' } }), { t } = x;
    await t.evaluate(() => { localStorage.removeItem('mockrelay'); const a = JSON.parse(localStorage.mockauth ?? '{}'); a.teacher1 = { ...a.teacher1, email: 'ardanurioglu@gmail.com', emailVerified: true }; localStorage.mockauth = JSON.stringify(a); });
    const open = async () => { await t.goto(base + '/admin?tab=apps'); await t.getByText('What runs calls').waitFor(); };
    await open(); const one = t.getByRole('switch', { name: 'Calls between two people: use our own tool' });
    await t.getByText(/CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_KEY_TOKEN/).waitFor(); assert.equal(await one.isDisabled(), true); await one.scrollIntoViewIfNeeded(); await shot(t, 'switch without keys');
    await t.evaluate((a) => (localStorage.mockrelay = a), relay.address); await open(); await t.getByRole('button', { name: 'Check now' }).click(); await t.getByText('It works. Sound went through the relay and came back.').waitFor(); await t.getByText(/used 812 of this month’s 1,000 free GB/).waitFor();
    await one.click(); await t.waitForFunction(() => JSON.parse(localStorage.mockfs)['admin/calls'].oneToOne === 'own'); await one.scrollIntoViewIfNeeded(); await shot(t, 'switch with keys');
  });
  assert.deepEqual(errors, []); assert.equal(failed, 0, 'parts failed');
  if (!listing) { assert.ok(ran, 'No part has that name.'); console.log('Our own calls: every part passed.'); }
} catch (e) {
  if (shots) for (const c of browser?.contexts() ?? []) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: join(shots, `failed ${i}.png`) }).catch(() => {});
  console.error(e, errors); process.exitCode = 1;
} finally {
  await browser?.close(); relay.close();
  if (server) try { process.kill(-server.pid); } catch { /* gone */ }
}
