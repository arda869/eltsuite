// A small class on our own tool: seven real pages (a teacher and six learners) in one lesson, their sound and
// pictures going through a stand-in for Cloudflare's SFU (test/sfu.mjs) with real WebRTC behind it, and the server's
// own code on the stand-in databases. Nothing leaves this computer.
// Run with: node test/own-rooms-ui.mjs (SHOTS_DIR keeps pictures, --only=words runs the parts with those words in their name, --list names them)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';
import { startRelay } from './relay.mjs';
import { startSfu } from './sfu.mjs';
import { joinVideo, learner, lesson, put, teach } from './rooms-journeys.mjs';
import { lightSenders } from './light-senders.mjs';
import { chosen, listing, report } from './calls-report.mjs';

const port = process.env.OWN_ROOMS_PORT || '6432', BASE = `http://127.0.0.1:${port}`, shots = process.env.SHOTS_DIR || '';
const up = () => fetch(BASE + '/dev.html').then((r) => r.ok, () => false);
let server = null;
// Started again if a busy computer ended it.
const serve = async () => { if (await up()) return; server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true }); for (let i = 0; i < 600 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500)); };
const relay = await startRelay(), net = relay.net, calm = () => Object.assign(net, { cut: false, loss: 0, delay: 0, most: 0 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OWNER = 'ardanurioglu@gmail.com';
let browser, other, sfu, failed = 0, ran = 0; const errors = [], again = [];
// GitHub keeps no file with a colon in its name.
const file = (name) => join(shots, name.replace(/[\\/:*?"<>|\r\n]+/g, '') + '.png');
const shot = (p, name) => shots && p.screenshot({ path: file(name) });
const state = (p) => p.evaluate(async () => { const { engineState } = await import('/src/lib/callEngine.ts'), s = engineState(); return { status: s.status, error: s.error, lost: !!s.lost, mic: s.mic, cam: s.cam, note: s.note, url: s.call?.url, speaker: s.speaker, hands: Object.keys(s.hands).length, tiles: s.tiles.map((t) => ({ id: t.id, name: t.name, local: t.local, owner: t.owner, audio: t.audio && (t.local || !!t.audioTrack), video: t.video && !!t.videoTrack, screen: t.screen && !!t.screenTrack, role: t.role, net: t.network })) }; });
const till = async (p, what, f, ms = 60000) => { const end = Date.now() + ms; let s; do { s = await state(p); if (f(s)) return s; await wait(250); } while (Date.now() < end); assert.fail(`${what}: ${JSON.stringify(s)}`); };
// What has come from each person so far: packets of sound, pictures and their height.
const heard = (p) => p.evaluate(async () => { const { engineState } = await import('/src/lib/callEngine.ts'), out = {}; const by = {}; for (const pc of window.__pcs) if (pc.connectionState !== 'closed') for (const r of (await pc.getStats()).values()) if (r.type === 'inbound-rtp') by[r.trackIdentifier] = r; for (const t of engineState().tiles) if (!t.local) out[t.name] = { sound: by[t.audioTrack?.id]?.packetsReceived ?? 0, pictures: by[t.videoTrack?.id]?.framesDecoded ?? 0, height: by[t.videoTrack?.id]?.frameHeight ?? 0, shown: by[t.screenTrack?.id]?.framesDecoded ?? 0 }; return out; });
const flows = async (p, names, k = 'sound', ms = 60000) => { const end = Date.now() + ms; let a = await heard(p), b; while (Date.now() < end) { await wait(900); b = await heard(p); if (names.every((n) => (b[n]?.[k] ?? 0) > (a[n]?.[k] ?? 0))) return b; a = b; } assert.fail(`No ${k} from everyone: ${JSON.stringify(b)}`); };
// The sizes a page makes of its camera: which are switched on, and what the browser says holds each back.
const sizesOf = async () => { const l = []; for (const pc of window.__pcs) if (pc.connectionState !== 'closed') { const all = [...(await pc.getStats()).values()]; for (const t of pc.getTransceivers()) if (t.sender.track?.kind === 'video') for (const e of t.sender.getParameters().encodings) { const r = all.find((x) => x.type === 'outbound-rtp' && x.rid === e.rid && x.mid === t.mid); l.push({ rid: e.rid, active: e.active, lines: r?.frameHeight, fps: r?.framesPerSecond, target: r?.targetBitrate, reason: r?.qualityLimitationReason, seconds: r?.qualityLimitationDurations }); } } return l; }, made = (l) => l.filter((e) => e.active).map((e) => e.rid);
const db = (p) => p.evaluate(() => ({ fs: JSON.parse(localStorage.mockfs), rt: JSON.parse(localStorage.mockrtdb || '{}') }));
const on = (p, f, arg) => p.evaluate(async ([f, arg]) => { const e = await import('/src/lib/callEngine.ts'), c = await import('/src/lib/calls.ts'), o = await import('/src/lib/ownCall.ts'); return new Function('e', 'c', 'o', 'arg', `return (${f})(e, c, o, arg)`)(e, c, o, arg); }, [f.toString(), arg]);

const LEARNERS = ['Mia', 'Leo', 'Sara', 'Ken', 'Ana', 'Tom'], MORE = ['Ada', 'Ben', 'Cem', 'Dora', 'Ege', 'Fay'], ALL = [...LEARNERS, ...MORE];
// An online lesson being taught, in a class a super admin chose; as many learners as asked for, each in the lesson.
async function classCall(names, { strict = [], chosen = true, wide = false, roster = 6 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  await ctx.addInitScript(() => { const P = window.RTCPeerConnection; window.__pcs = []; window.RTCPeerConnection = class extends P { constructor(c) { super(sessionStorage.strict ? { ...c, iceTransportPolicy: 'relay' } : c); window.__pcs.push(this); } }; });
  ctx.on('page', (p) => { p.setDefaultTimeout(60000); p.on('console', (m) => /made again/.test(m.text()) && again.push(m.text())); p.on('pageerror', (e) => errors.push('page: ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load|net::|Download the React|CallError|class call|track could not/.test(m.text()) && errors.push('console: ' + m.text().slice(0, 300))); });
  const p = await ctx.newPage(), s = { p, ctx };
  await p.goto(BASE + '/dev.html?seed'); await p.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const d = await lesson(s, BASE), LEARNERS = names.length > 6 ? ALL : ALL.slice(0, roster);
  for (const n of LEARNERS) d.ids[n] ??= 'more-' + n;
  await p.evaluate(([a, b]) => { localStorage.mockrelay = a; localStorage.mocksfu = b; }, [relay.address, sfu.address]);
  await put(p, Object.fromEntries(LEARNERS.flatMap((n) => [[`users/u-${n}`, { role: 'learner', displayName: n, learnerId: d.ids[n], classId: d.classId }], [`${d.C}/members/u-${n}`, { learnerId: d.ids[n] }], [`${d.C}/learners/${d.ids[n]}`, { uid: `u-${n}`, authUid: `u-${n}`, displayName: n }]])));
  await p.evaluate((names) => { const a = JSON.parse(localStorage.mockauth); for (const n of names) a[`u-${n}`] = { uid: `u-${n}`, email: '', displayName: n }; localStorage.mockauth = JSON.stringify(a); }, LEARNERS);
  await put(p, { [`${d.C}/live/state`]: { mics: 'on' }, [d.C]: { learnerCount: LEARNERS.length } });
  const choose = (on) => p.evaluate(async ([id, on]) => { const { adminDb, adminRtdb } = await import('/test/mock/quiz-admin.ts'), { chooseClass } = await import('/functions/calls/classCall.js'); return (await chooseClass({ db: adminDb, rtdb: adminRtdb, sfu: {}, data: { class: id, on } })).now; }, [d.classId, on]);
  if (chosen) assert.equal(await choose(true), 'own');
  if (strict.includes('teacher')) await p.evaluate(() => (sessionStorage.strict = '1'));
  await teach(p, s.at, 'Start teaching'); await p.locator('.rm-host .rm-pane').waitFor(); // themselves first, then the lesson and its video together
  if (chosen) { await till(p, 'The teacher is in', (x) => x.status === 'joined' && x.url === `own:class-${d.classId}`); await on(p, (e) => { if (e.engineState().cam) e.toggleCam(); }); }
  const l = {};
  const join1 = async (n, how) => {
    const [q] = await Promise.all([ctx.waitForEvent('page'), p.evaluate(() => void window.open('about:blank'))]);
    await q.evaluate(([n, strict]) => { sessionStorage.clear(); sessionStorage.mockuid = 'u-' + n; if (strict) sessionStorage.strict = '1'; }, [n, strict.includes(n)]);
    await q.setViewportSize(wide ? { width: 1280, height: 800 } : { width: 390, height: 844 }); await q.goto(`${BASE}/learn/${d.itemId}`);
    await joinVideo(q, how);
    // Learners come in with their microphones off while the teacher explains.
    const came = await till(q, `${n} is in`, (x) => x.status === 'joined'); assert.equal(came.cam, how?.cam ?? true, `${n}’s camera is as it was in the preview`); await on(q, (e) => { e.setMic(true); if (e.engineState().cam) e.toggleCam(); });
    return (l[n] = q);
  };
  for (const n of names) await join1(n);
  return { ctx, p, s, d, l, join: join1, choose, names };
}
const everyone = (x, n, ms = 60000) => Promise.all([x.p, ...Object.values(x.l)].map((q) => till(q, 'Everyone is there with sound', (s) => s.status === 'joined' && s.tiles.length === n && s.tiles.every((t) => t.local || t.audio), ms))).catch(async (e) => {
  // Who is missing, as each page has it and as the server has it.
  for (const [n, q] of [['Arda', x.p], ...Object.entries(x.l)]) { const s = await state(q); console.log(n, s.status, s.lost, s.mic, s.tiles.map((t) => `${t.name}${t.audio ? '+' : '-'}`).join(' ')); }
  for (const [id, c] of Object.entries((await db(x.p)).rt.ownCalls ?? {})) console.log(id, JSON.stringify({ here: Object.fromEntries(Object.entries(c.here ?? {}).map(([k, h]) => [k, [h.sid, h.mic]])), on: c.on }), again.join(' '));
  throw e;
});
// How hard this computer works, and how long each page takes to answer one question: a page that takes seconds is starved.
const strain = async (x, when) => { const a = os.cpus().map((c) => ({ ...c.times })); await wait(5000); const b = os.cpus().map((c) => c.times), sum = (t) => Object.values(t).reduce((n, v) => n + v, 0), idle = b.reduce((n, t, i) => n + t.idle - a[i].idle, 0) / b.reduce((n, t, i) => n + sum(t) - sum(a[i]), 0);
  const slow = await Promise.all([x.p, ...Object.values(x.l)].map(async (p) => { const t = Date.now(); await Promise.race([p.evaluate(() => 1), wait(60000)]).catch(() => {}); return ((Date.now() - t) / 1000).toFixed(1); }));
  console.log(`${when}: ${b.length} cores ${Math.round(100 * (1 - idle))}% busy, load ${os.loadavg()[0].toFixed(1)}, ${Math.round(os.freemem() / 1e6)} MB free; pages answer in ${slow.join(' ')} s; made again so far: ${again.length}; the stand-in’s slowest answer: ${(Math.max(0, ...sfu.asked.map((q) => q.ms)) / 1000).toFixed(1)} s`); };
const part = async (name, f) => {
  if (!chosen(name)) return; ran++; await serve();
  calm(); sfu.asked.length = again.length = 0; const t = Date.now();
  try { await f(); console.log('PASS', name, `(${Math.round((Date.now() - t) / 1000)} s)`); } catch (e) {
    failed++; console.log('FAIL', name, String(e.stack ?? e).slice(0, 1500), '\n', JSON.stringify(sfu.asked.filter((x) => x.error).slice(0, 6)));
    await report(name, browser.contexts().flatMap((c) => c.pages()), { asked: sfu.asked, notes: [...again, ...errors] });
    if (shots) for (const [i, p] of (browser.contexts()[0]?.pages() ?? []).entries()) await p.screenshot({ path: file(`failed ${name.slice(0, 20)} ${i}`) }).catch(() => {});
  } finally { for (const c of browser.contexts()) await c.close(); }
};
try {
  if (!listing) await serve();
  const args = ['--use-fake-device-for-media-stream=fps=8', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--auto-select-desktop-capture-source=Entire screen', '--disable-features=WebRtcHideLocalIpsWithMdns'], executablePath = process.env.SMOKE_BROWSER_PATH || undefined;
  if (!listing) { [browser, other] = await Promise.all([chromium.launch({ executablePath, args }), chromium.launch({ executablePath, args })]); sfu = await startSfu(other); }

  await part('seven people: everyone hears and sees everyone, each sending once, in the size each is drawn', async () => {
    const x = await classCall(LEARNERS), all = [x.p, ...Object.values(x.l)];
    await everyone(x, 7);
    const names = (q) => state(q).then((s) => s.tiles.filter((t) => !t.local).map((t) => t.name));
    for (const q of all) await flows(q, await names(q));
    // Cameras on for three; the rest are heard only.
    for (const n of ['Mia', 'Leo']) await on(x.l[n], (e) => { if (!e.engineState().cam) e.toggleCam(); });
    await on(x.p, (e) => { if (!e.engineState().cam) e.toggleCam(); });
    // On a phone the strip has one face; the whole class is one button away.
    for (const q of Object.values(x.l)) await q.getByRole('button', { name: 'See everyone' }).click();
    for (const [n, q] of Object.entries({ Arda: x.p, ...x.l })) await flows(q, ['Arda', 'Mia', 'Leo'].filter((k) => k !== n), 'pictures');
    await wait(4000); await shot(x.p, 'small class teacher'); await shot(x.l.Mia, 'small class learner');
    const h = await heard(x.p); assert.ok(h.Mia.height > 0 && h.Mia.height <= 190, 'A small tile gets a small picture: ' + h.Mia.height);
    const s = await state(x.p); assert.equal(s.tiles.find((t) => t.local).owner, true); assert.ok(s.tiles.filter((t) => !t.local).every((t) => !t.owner && t.role === 'learner'));
    // Each person sends on one connection, once, whoever watches.
    assert.equal(sfu.asked.filter((a) => a.path.endsWith('/sessions/new') || a.path.includes('/sessions/new')).length, 14 + again.length, 'Two connections for each of seven people: ' + again.join(' '));
    assert.ok(again.length < 4, again.join(' '));
    assert.deepEqual(sfu.asked.filter((a) => a.status >= 400), [], 'Every step is taken in its order');
    // Nothing of Cloudflare's names is anywhere a page can read.
    const { rt } = await db(x.p), live = Object.values(rt.ownCalls)[0]; for (const k of ['here', 'who', 'on', 'off']) assert.ok(!/audio-|video-|[0-9a-f]{8}-/.test(JSON.stringify(live[k] ?? {})), `${k} gives a name away`);
    // Hands go to everyone.
    await on(x.l.Ken, (e) => e.raiseHand(true)); await till(x.p, 'Ken’s hand', (v) => v.hands === 1); await till(x.l.Mia, 'Ken’s hand for Mia', (v) => v.hands === 1);
    // One leaves by closing the page.
    await x.l.Tom.close(); delete x.l.Tom; await till(x.p, 'Tom has gone', (v) => v.tiles.length === 6, 20000);
  });
  await part('thirteen people: everybody hears and sees everybody, in small faces, and what it costs', async () => {
    const x = await classCall(ALL, { wide: true }), all = Object.entries({ Arda: x.p, ...x.l }), names = ['Arda', ...ALL], rest = (n) => names.filter((k) => k !== n);
    await everyone(x, 13, 120000);
    for (const [n, q] of all) await flows(q, rest(n), 'sound', 90000);
    // The teacher explains: the learners’ microphones are off. Every camera is on.
    await Promise.all(ALL.map((n) => on(x.l[n], (e) => { e.setMic(false); if (!e.engineState().cam) e.toggleCam(); }))); await on(x.p, (e) => { if (!e.engineState().cam) e.toggleCam(); });
    for (const [n, q] of all) { assert.equal(await q.locator('.rm-tile[data-person]').evaluateAll((l) => new Set(l.filter((t) => t.checkVisibility()).map((t) => t.dataset.person)).size), 13, `${n} has everybody on the screen`); }
    // The last row can be under the fold of the teacher’s pane: a face out of sight isn’t sent until it is scrolled to.
    for (const [n, q] of all) await flows(q, n === 'Arda' ? ALL.slice(0, 8) : rest(n), 'pictures', 120000);
    await wait(5000);
    for (const [n, q] of all) { const h = await heard(q), big = Object.entries(h).filter(([k, v]) => v.height > (k === 'Arda' ? 370 : 190)); assert.deepEqual(big, [], `${n} is sent small faces`); }
    await shot(x.p, 'class of 13 teacher'); await shot(x.l.Mia, 'class of 13 learner');
    // What each person is sent in half a minute, and so in an hour.
    const from = await sfu.meter(); await wait(30000); const to = await sfu.meter(), time = to.seconds - from.seconds, gb = (id, k) => ((to.sent[id][k] - (from.sent[id]?.[k] ?? 0)) / time) * 3600 / 1e9;
    const each = Object.keys(to.sent).map((id) => ({ sound: gb(id, 'audio'), pictures: gb(id, 'video') })), sum = each.reduce((n, e) => n + e.sound + e.pictures, 0);
    console.log(`Sent to 13 people: ${sum.toFixed(2)} GB an hour (simple test pictures). Each: ${each.map((e) => (e.sound + e.pictures).toFixed(2)).sort().join(' ')}`);
    assert.equal(each.length, 13); assert.ok(sum > 0.2 && sum < 10, `${sum} GB an hour`);
    // One face made larger: only for that person, and only that one.
    const tile = x.l.Leo.locator('.rm-tile', { hasText: 'Sara' }).last(); await tile.hover(); await tile.getByRole('button', { name: 'Make Sara larger' }).click();
    const until = async (q, who, f) => { for (let i = 0; i < 80; i++) { if (f((await heard(q))[who].height)) return; await wait(500); } assert.fail(`${who} is ${(await heard(q))[who].height} high`); };
    await until(x.l.Leo, 'Sara', (h) => h > 370); assert.ok((await heard(x.l.Mia)).Sara.height <= 190, 'Mia still has the small one'); await shot(x.l.Leo, 'class of 13 one larger');
    await x.l.Leo.getByRole('button', { name: 'Make Sara smaller' }).click(); await until(x.l.Leo, 'Sara', (h) => h <= 190);
    // Pictures folded away: only voices go on coming.
    await x.l.Ken.getByRole('button', { name: 'Hide the pictures' }).click(); await wait(24000); const a = await heard(x.l.Ken); await wait(4000); const b = await heard(x.l.Ken);
    assert.ok(rest('Ken').every((n) => b[n].pictures === a[n].pictures || !b[n].pictures), 'No pictures for a folded strip'); assert.ok(b.Arda.sound > a.Arda.sound, 'The teacher is still heard');
    await x.l.Ken.getByRole('button', { name: 'Show the pictures' }).click(); await flows(x.l.Ken, rest('Ken'), 'pictures', 90000);
    assert.deepEqual(sfu.asked.filter((q) => q.status >= 400), [], 'Every step is taken in its order'); assert.ok(again.length < 7, again.join(' '));
  });
  // Whether a call breaks above some number of people, or this computer does: the figures say which.
  for (const n of [9, 11]) await part(`${n} whole pages: where this computer gives out`, async () => {
    const x = await classCall(ALL.slice(0, n - 1), { wide: true }), all = Object.entries({ Arda: x.p, ...x.l }), rest = (k) => ['Arda', ...ALL.slice(0, n - 1)].filter((y) => y !== k);
    await strain(x, `${n} joined`); await everyone(x, n, 120000); for (const [k, q] of all) await flows(q, rest(k), 'sound', 90000); await strain(x, `${n} with sound`);
    for (const [, q] of all) await on(q, (e) => { if (!e.engineState().cam) e.toggleCam(); }); await wait(15000); await strain(x, `${n} with sound and pictures`);
    for (const [k, q] of all) await flows(q, k === 'Arda' ? ALL.slice(0, Math.min(8, n - 1)) : rest(k), 'pictures', 120000);
  });
  // The same class on a small computer. The stand-in SFU makes every picture again for each page that is sent it: 13 pages are 156 at
  // once, 3 pages are 36 (seven people are 42). Cloudflare makes none. Everybody in a real page gets everybody's sound and picture.
  await part('a class of 13, three of them whole pages and ten who only send: everybody is heard and seen in each page', async () => {
    const x = await classCall(['Mia', 'Leo'], { wide: true, roster: 12 }), all = Object.entries({ Arda: x.p, ...x.l }), names = ['Arda', ...ALL], rest = (n) => names.filter((k) => k !== n);
    const light = await lightSenders(x.ctx, BASE, { classId: x.d.classId, names: ALL.slice(2) }); await x.p.bringToFront();
    await everyone(x, 13, 120000); console.log((await light.up()).join(', '));
    for (const [n, q] of all) await flows(q, rest(n), 'sound', 90000);
    for (const [, q] of all) await on(q, (e) => { if (!e.engineState().cam) e.toggleCam(); });
    for (const n of ['Mia', 'Leo']) await on(x.l[n], (e) => e.setMic(false)); await light.mics(false);
    for (const [n, q] of all) assert.equal(await q.locator('.rm-tile[data-person]').evaluateAll((l) => new Set(l.filter((t) => t.checkVisibility()).map((t) => t.dataset.person)).size), 13, `${n} has everybody on the screen`);
    // The last row can be under the fold of the teacher's pane: it is scrolled to, and comes too.
    await strain(x, '3 pages and 10 senders, with sound and pictures');
    for (const [n, q] of all) await flows(q, n === 'Arda' ? ALL.slice(0, 8) : rest(n), 'pictures', 120000);
    await x.p.locator('.rm-tile[data-person]').last().scrollIntoViewIfNeeded(); await flows(x.p, ALL.slice(-4), 'pictures', 60000);
    for (const [n, q] of all) { const big = Object.entries(await heard(q)).filter(([k, v]) => v.height > (k === 'Arda' ? 370 : 190)); assert.deepEqual(big, [], `${n} is sent small faces`); }
    await shot(x.p, '13 light teacher'); await shot(x.l.Mia, '13 light learner');
    const from = await sfu.meter(); await wait(30000); const to = await sfu.meter(), time = to.seconds - from.seconds;
    const each = Object.keys(to.sent).map((id) => ['audio', 'video'].reduce((n, k) => n + to.sent[id][k] - (from.sent[id]?.[k] ?? 0), 0) / time * 3600 / 1e9);
    console.log(`Sent to each of the three pages: ${each.map((e) => e.toFixed(2)).join(' ')} GB an hour (simple test pictures)`); assert.equal(each.length, 3); assert.ok(each.every((e) => e > 0.01 && e < 0.8), String(each));
    // One learner makes one face larger, and only they are sent it larger.
    const tile = x.l.Leo.locator('.rm-tile', { hasText: 'Mia' }).last(), until = async (f) => { for (let i = 0; i < 80; i++) { if (f((await heard(x.l.Leo)).Mia.height)) return; await wait(500); } assert.fail(`Mia is ${(await heard(x.l.Leo)).Mia.height} high`); };
    await tile.hover(); await tile.getByRole('button', { name: 'Make Mia larger' }).click(); await until((h) => h > 190); assert.ok((await heard(x.p)).Mia.height <= 190, 'The teacher still has the small one');
    await x.l.Leo.getByRole('button', { name: 'Make Mia smaller' }).click(); await until((h) => h <= 190);
    assert.deepEqual(sfu.asked.filter((q) => q.status >= 400), [], 'Every step is taken in its order'); assert.ok(again.length < 3, again.join(' '));
  });
  await part('the teacher turns off everyone’s microphone at the server, and removes one', async () => {
    const x = await classCall(['Mia', 'Leo']); await everyone(x, 3); await flows(x.p, ['Mia', 'Leo']);
    // Mia's page takes no notice of the teacher.
    await x.l.Mia.evaluate(async () => { const { OwnRoom } = await import('/src/lib/ownRoom.ts'), was = OwnRoom.prototype.setLocalAudio; OwnRoom.prototype.setLocalAudio = function (on) { if (on) was.call(this, on); }; });
    await on(x.p, (e) => e.host('mute')); await till(x.p, 'Both are silent', (s) => s.tiles.every((t) => t.local || !t.audio), 8000); await till(x.l.Leo, 'Leo’s own microphone is off', (s) => !s.mic, 8000);
    assert.ok(sfu.asked.filter((a) => a.path.endsWith('/tracks/close')).length >= 2, 'Their lines are closed at the server');
    await wait(3000); assert.ok(!(await state(x.l.Leo)).tiles.find((t) => t.name === 'Mia').audio, 'Leo doesn’t hear Mia either');
    await on(x.l.Leo, (e) => e.setMic(true)); await till(x.p, 'Leo is on again', (s) => s.tiles.find((t) => t.name === 'Leo').audio); await flows(x.p, ['Leo']);
    // A learner can do neither, and can't take part in another call with this one's pass.
    const id = Object.keys((await db(x.p)).rt.ownCalls)[0];
    for (const act of [{ do: 'off', in: 'class', who: 'teacher1', what: 'audio' }, { do: 'remove', in: 'class', who: 'teacher1' }]) assert.match(await on(x.l.Leo, (e, c, o, a) => o.ask(a).then(() => 'done', (y) => y.message), { ...act, call: id }), /Only the class’s teachers/);
    assert.match(await on(x.l.Leo, (e, c, o, a) => o.ask(a).then(() => 'done', (y) => y.message), { do: 'take', call: 'o-another', sid: 'x', fresh: true, want: [] }), /has ended/);
    const mia = (await state(x.p)).tiles.find((t) => t.name === 'Mia').id;
    await on(x.p, (e, c, o, id) => e.removeOther(id), mia); await till(x.p, 'Mia is out', (s) => s.tiles.length === 2, 12000); await till(x.l.Mia, 'on her page too', (s) => s.status === 'idle', 12000);
    await joinVideo(x.l.Mia); assert.match((await till(x.l.Mia, 'She can’t come back', (s) => s.status === 'error', 15000)).error, /can’t join this call again/);
  });
  await part('a camera that goes off before the microphone comes on: the same connection carries the sound', async () => {
    const x = await classCall(['Mia']); await flows(x.p, ['Mia']);
    for (let i = 0; i < 2; i++) { await on(x.l.Mia, (e) => { if (!e.engineState().cam) e.toggleCam(); }); await flows(x.p, ['Mia'], 'pictures'); await on(x.l.Mia, (e) => { if (e.engineState().cam) e.toggleCam(); }); await flows(x.p, ['Mia']); }
    await on(x.l.Mia, (e) => { if (!e.engineState().cam) e.toggleCam(); }); await flows(x.p, ['Mia'], 'pictures'); await wait(2500);
    // Only the small size is made, because nobody has asked for a larger one.
    assert.deepEqual(made(await x.l.Mia.evaluate(sizesOf)), ['q']);
    // The teacher makes Mia larger, and draws her large: that size is switched on at Mia's, asked for, and is what comes.
    await x.p.locator('.rm-tile', { hasText: 'Mia' }).last().hover(); await x.p.getByRole('button', { name: 'Make Mia larger' }).click();
    const tall = (h) => x.p.evaluate((h) => { for (const t of document.querySelectorAll('.rm-tile.large')) Object.assign(t.style, { height: h, maxHeight: h, aspectRatio: h ? 'auto' : '' }); }, h);
    await tall('520px'); const by = Date.now() + 40000; while (Date.now() < by && (await heard(x.p)).Mia.height <= 360) await wait(500);
    const now = await x.l.Mia.evaluate(sizesOf), f = now.find((e) => e.rid === 'f'); assert.deepEqual(made(now), ['q', 'h', 'f'], 'Mia sends the large size now');
    assert.ok(sfu.asked.some((a) => (a.tracks ?? []).some((t) => t.simulcast?.preferredRid === 'f')), 'and it was asked for');
    const high = (await heard(x.p)).Mia.height; assert.ok(high === 720 || ((f.reason !== 'none' || f.seconds.cpu + f.seconds.bandwidth + f.seconds.other > 0) && high >= 360 && Math.abs(high - f.lines) <= 2), `${high} lines come, and Mia’s browser sends ${JSON.stringify(f)}`);
    await tall(''); await x.p.getByRole('button', { name: 'Make Mia smaller' }).click(); for (let i = 0; i < 40 && made(await x.l.Mia.evaluate(sizesOf)).length > 1; i++) await wait(500);
    assert.deepEqual(made(await x.l.Mia.evaluate(sizesOf)), ['q'], 'Only the small one again');
    await on(x.l.Mia, (e) => { if (e.engineState().cam) e.toggleCam(); });
    await on(x.l.Mia, (e) => e.setMic(false)); await wait(15000); // nobody sends a sound or a picture, and nothing is wrong
    await on(x.l.Mia, (e) => e.setMic(true)); await flows(x.p, ['Mia'], 'sound', 5000);
    assert.deepEqual(again, [], 'No connection was made again');
    // Somebody who turned their camera off before joining comes in without a picture, and is heard.
    const q = await x.join('Leo', { cam: false }); assert.equal((await state(q)).cam, false);
    await flows(x.p, ['Leo']); assert.equal((await state(x.p)).tiles.find((t) => t.name === 'Leo').video, false);
  });
  await part('one learner’s network is cut, and the others go on: the words of today, and back by itself', async () => {
    const x = await classCall(['Mia', 'Leo'], { strict: ['Mia'] }); await everyone(x, 3); await flows(x.l.Mia, ['Leo']); await flows(x.p, ['Mia', 'Leo']);
    net.cut = true; await till(x.l.Mia, 'Mia is told', (s) => s.lost, 25000); await x.l.Mia.getByText('You’ve lost your connection. Wait here…').waitFor(); await shot(x.l.Mia, 'small class lost');
    await flows(x.p, ['Leo']); assert.equal((await state(x.p)).lost, false); assert.equal((await state(x.l.Leo)).lost, false);
    await wait(12000); net.cut = false; await till(x.l.Mia, 'Mia is back', (s) => !s.lost, 50000); await flows(x.l.Mia, ['Leo']); await flows(x.p, ['Mia', 'Leo']); await flows(x.l.Leo, ['Mia']);
    assert.equal((await state(x.p)).tiles.length, 3);
    // A slow and lossy network: heard, and shown as weak to nobody else.
    Object.assign(net, { most: 260_000, delay: 100, loss: 0.03 }); await wait(8000); await flows(x.p, ['Mia']); assert.equal((await state(x.l.Mia)).status, 'joined'); calm();
    // Opened again: in the same call, once.
    await x.l.Leo.reload(); await joinVideo(x.l.Leo); await till(x.l.Leo, 'Leo is in', (s) => s.status === 'joined'); await on(x.l.Leo, (e) => e.setMic(true)); await till(x.l.Leo, 'Leo is back', (s) => s.status === 'joined' && s.tiles.length === 3 && s.tiles.every((t) => t.local || t.audio)); await till(x.p, 'and there once', (s) => s.tiles.length === 3 && s.tiles.every((t) => t.local || t.audio)); await flows(x.p, ['Leo']);
  });
  await part('the class chat open beside the call: both write, and everyone is still heard and seen', async () => {
    const x = await classCall(['Mia', 'Leo']), { p, l: { Mia } } = x, asks = 'Which page is it?', says = 'Page 12, please.'; await everyone(x, 3);
    const write = async (q, box, words) => { await box.locator('.ProseMirror').first().click(); await q.keyboard.type(words); await box.locator('.chat-send').click(); await box.locator('.bub.mine').filter({ hasText: words }).waitFor(); };
    await Mia.bringToFront(); await Mia.getByRole('button', { name: /^Class chat/ }).click(); const sheet = Mia.locator('.lc-sheet'); await write(Mia, sheet, asks);
    await p.bringToFront(); await p.locator('.rm-tablist [aria-label="Chat, 1 new"]').click(); const pane = p.locator('.lc-chat'); await pane.getByText(asks).waitFor(); await write(p, pane, says); await sheet.getByText(says).waitFor();
    assert.equal(await p.locator('.rm-large').count(), 0, 'The chat has the room under the faces'); await shot(p, 'class chat teacher'); await shot(Mia, 'class chat learner');
    await everyone(x, 3); await flows(p, ['Mia', 'Leo']); await flows(Mia, ['Arda', 'Leo']);
    await on(Mia, (e) => { if (!e.engineState().cam) e.toggleCam(); }); await flows(p, ['Mia'], 'pictures');
    await Mia.locator('.pho-x').click(); await sheet.waitFor({ state: 'detached' }); assert.equal((await state(Mia)).status, 'joined');
  });
  await part('groups: each in a room of its own, back again, and a shared screen in the class', async () => {
    const x = await classCall(['Mia', 'Leo', 'Sara', 'Ken']); await everyone(x, 5);
    await on(x.p, (e) => e.toggleShare()); await flows(x.l.Mia, ['Arda'], 'shown'); await till(x.l.Ken, 'Ken sees the screen', (s) => s.tiles.some((t) => t.screen)); await shot(x.p, 'small class screen');
    await on(x.p, (e) => e.toggleShare()); await till(x.l.Mia, 'The screen is gone', (s) => s.tiles.every((t) => !t.screen));
    const rooms = await x.p.evaluate(async (id) => (await import('/src/lib/calls.ts')).takeRooms([`breakout:${id}:g1`, `breakout:${id}:g2`]), x.d.classId);
    assert.deepEqual(rooms.map((r) => r.url), ['g1', 'g2'].map((g) => `own:class-${x.d.classId}/${g}`));
    const sets = [['Mia', 'Leo'], ['Sara', 'Ken']];
    await put(x.p, Object.fromEntries(sets.flatMap((g, i) => g.map((n) => [`${x.d.C}/groupRooms/${x.d.ids[n]}`, { group: `g${i + 1}`, name: `Group ${i + 1}`, url: rooms[i].url, itemId: x.d.itemId, taskId: 'meet-a', sheet: 0, third: false, mates: g.filter((m) => m !== n).map((m) => ({ id: x.d.ids[m], name: m })), listening: null, at: Date.now() }]))));
    await put(x.p, { [`${x.d.C}/live/state`]: { groupsOn: { at: Date.now(), taskId: 'meet-a' } } });
    for (const [i, g] of sets.entries()) for (const n of g) await till(x.l[n], `${n} is in the group`, (s) => s.status === 'joined' && s.url === rooms[i].url && s.tiles.length === 2 && s.tiles.every((t) => t.local || t.audio));
    await flows(x.l.Mia, ['Leo']); await flows(x.l.Ken, ['Sara']); await till(x.p, 'The teacher is alone in the class', (s) => s.tiles.length === 1); await shot(x.l.Mia, 'small class group');
    await x.p.evaluate(async ([id, url]) => { (await import('/src/lib/calls.ts')).openCall({ url, title: 'Group 1', sub: '', kind: 'video', classId: id, group: 'g1' }); }, [x.d.classId, rooms[0].url]);
    await till(x.p, 'The teacher visits a group', (s) => s.status === 'joined' && s.tiles.length === 3); await flows(x.p, ['Mia', 'Leo']);
    // Everyone back.
    await x.p.evaluate(async ([C, ids]) => { const { doc, deleteDoc, setDoc } = await import('/test/mock/firestore.ts'); for (const i of ids) await deleteDoc(doc({}, `${C}/groupRooms/${i}`)); await setDoc(doc({}, `${C}/live/state`), { groupsOn: null }, { merge: true }); }, [x.d.C, Object.values(x.d.ids)]);
    for (const n of ['Mia', 'Leo', 'Sara', 'Ken']) await till(x.l[n], `${n} is back`, (s) => s.status === 'joined' && s.url === `own:class-${x.d.classId}` && s.tiles.length >= 4);
    assert.match(await on(x.l.Mia, (e, c, o, a) => o.ask(a).then(() => 'in', (y) => y.message), { do: 'join', call: `class-${x.d.classId}/g1` }), /another group/);
  });
  await part('the teacher moves the class to its Daily room, and the next lesson is on ours again', async () => {
    const x = await classCall(['Mia', 'Leo']); await everyone(x, 3);
    await x.p.locator('.rm-pane').getByRole('button', { name: 'More', exact: true }).last().click(); await shot(x.p, 'small class more');
    await x.p.getByRole('menuitem', { name: 'Move the class to its other room' }).click(); await x.p.getByRole('button', { name: 'Move the class', exact: true }).click();
    for (const q of [x.p, ...Object.values(x.l)]) await till(q, 'In the Daily room', (s) => s.url === 'mock:/class' && s.status === 'joined' && s.tiles.length === 3, 25000);
    assert.equal((await db(x.p)).fs[x.d.C].video.own, null);
    await x.join('Sara'); await till(x.l.Sara, 'A latecomer comes to the Daily room too', (s) => s.url === 'mock:/class' && s.status === 'joined');
    const tidy = (later) => x.p.evaluate(async (later) => { const { adminDb, adminRtdb } = await import('/test/mock/quiz-admin.ts'), { tidyClasses } = await import('/functions/calls/classCall.js'), { tidyOwnCalls } = await import('/functions/calls/own-core.js'); await tidyOwnCalls({ db: adminDb, rtdb: adminRtdb, now: Date.now() + later }); return tidyClasses({ db: adminDb, rtdb: adminRtdb, connected: true, now: Date.now() + later }); }, later);
    assert.equal(await tidy(60000), 0, 'Not while this lesson is on'); assert.equal(await tidy(4 * 3600e3), 1); assert.equal((await db(x.p)).fs[x.d.C].video.own, `own:class-${x.d.classId}`);
    const use = Object.entries((await db(x.p)).fs).find(([k]) => k.startsWith('ownCallUse/'))[1]; assert.ok(use.kinds.classes.minutes > 0 && use.kinds.classes.bytes > 10000, JSON.stringify(use));
  });
  await part('a class changes tool only when its room is empty, and without a key it is on Daily', async () => {
    const x = await classCall(['Mia'], { chosen: false }); await till(x.p, 'On Daily', (s) => s.url === 'mock:/class' && s.status === 'joined'); await till(x.l.Mia, 'Mia too', (s) => s.url === 'mock:/class' && s.status === 'joined');
    await put(x.p, { [`${x.d.C}/presence/u-Mia`]: { name: 'Mia', learnerId: x.d.ids.Mia, itemId: x.d.itemId, taskId: '', video: true, at: Date.now() } });
    assert.equal(await x.choose(true), 'later'); await wait(1500); assert.equal((await state(x.p)).url, 'mock:/class'); assert.equal((await state(x.l.Mia)).url, 'mock:/class');
    const later = await x.p.evaluate(async (id) => { const { adminDb, adminRtdb } = await import('/test/mock/quiz-admin.ts'), { joinClassCall } = await import('/functions/calls/classCall.js'), { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'classes', id), { 'video.own': 'own:class-' + id }); return joinClassCall({ db: adminDb, rtdb: adminRtdb, sfu: null, turn: null, uid: 'teacher1', data: { call: 'class-' + id } }); }, x.d.classId);
    assert.deepEqual(later, { moved: 'mock:/class' });
  });
  await part('Super Admin: choosing a class by its code, what is missing, and the check', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), t = await ctx.newPage(); t.setDefaultTimeout(60000);
    await t.goto(BASE + '/dev.html?seed'); await t.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
    const code = await t.evaluate((mail) => { const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), a = JSON.parse(localStorage.mockauth); a.teacher1.email = mail; localStorage.mockauth = JSON.stringify(a); Object.assign(fs['classes/' + d.classId], { video: { url: 'mock:/class', room: 'class', at: 1 } }); localStorage.mockfs = JSON.stringify(fs); return fs['classes/' + d.classId].classCode; }, OWNER);
    const open = async () => { await t.goto(BASE + '/admin?tab=apps'); await t.getByText('Small classes', { exact: true }).waitFor(); };
    await open(); await t.getByText(/CLOUDFLARE_SFU_APP_ID and CLOUDFLARE_SFU_APP_TOKEN/).waitFor(); assert.equal(await t.getByLabel('Class code').isDisabled(), true);
    await t.evaluate(([a, b]) => { localStorage.mockrelay = a; localStorage.mocksfu = b; }, [relay.address, sfu.address]); await open();
    await t.getByLabel('Class code').fill('NOTHING-1'); await t.getByRole('button', { name: 'Add the class' }).click(); await t.getByText('We couldn’t find that class.').waitFor();
    await t.getByLabel('Class code').fill(code.toLowerCase()); await t.getByRole('button', { name: 'Add the class' }).click(); await t.getByText(/On our own tool$/).waitFor(); await t.getByText('Saved. This class’s next lesson starts on our own tool.').waitFor();
    await t.getByRole('button', { name: 'Check class calls' }).click(); await t.getByText('It works. Sound went to Cloudflare as in a class call, and came back.').waitFor(); await t.getByText('What runs calls').scrollIntoViewIfNeeded(); await shot(t, 'switch and classes');
    await t.evaluate(() => (localStorage.mocksfudown = '1')); await t.getByRole('button', { name: 'Check class calls' }).click(); await t.getByText(/Cloudflare refused the app/).waitFor();
    await t.getByRole('button', { name: /back to Daily$/ }).click(); await t.getByText('Saved. This class is back on Daily.').waitFor();
  });
  assert.deepEqual(errors, []); assert.equal(failed, 0, 'parts failed');
  if (!listing) { assert.ok(ran, 'No part has that name.'); console.log('Small classes on our own tool: every part passed.'); }
} catch (e) { console.error(e, errors); process.exitCode = 1; } finally {
  await sfu?.close(); await browser?.close(); await other?.close(); relay.close();
  if (server) try { process.kill(-server.pid); } catch { /* gone */ }
}
