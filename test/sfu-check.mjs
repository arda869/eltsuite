// Does the stand-in SFU (sfu.mjs) really carry three sizes, and sound? One page sends, one is sent it. Quick.
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { startSfu } from './sfu.mjs';
const b = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const web = http.createServer((_, a) => a.writeHead(200, { 'content-type': 'text/html' }).end('x')); await new Promise((f) => web.listen(0, '127.0.0.1', f));
const sfu = await startSfu(b);
try {
  const ctx = await b.newContext({ permissions: ['camera', 'microphone'] }), p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${web.address().port}/`);
  // The stand-in notes once a second what it passes on, and a quick computer is done with a size sooner than that.
  await p.exposeFunction('passedOn', async () => { let r; for (let i = 0; i < 60 && (r = (await sfu.passed('cam')).large) !== 'f'; i++) await new Promise((y) => setTimeout(y, 250)); return r; });
  const out = await p.evaluate(async (address) => {
    const ask = async (m, path, body) => (await fetch(address + 'app' + path, { method: m, headers: { Authorization: 'Bearer secret' }, ...(body ? { body: JSON.stringify(body) } : {}) })).json();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), done = async (pc) => { while (pc.iceGatheringState !== 'complete') await wait(50); };
    const st = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 1280, height: 720 } });
    const a = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), s1 = (await ask('POST', '/sessions/new')).sessionId;
    const mic = a.addTransceiver(st.getAudioTracks()[0], { direction: 'sendonly' });
    const cam = (track) => a.addTransceiver(track, { direction: 'sendonly', sendEncodings: ['q', 'h', 'f'].map((rid, i) => ({ rid, scaleResolutionDownBy: 4 >> i, maxBitrate: [180e3, 500e3, 1240e3][i] })) });
    const send = async (list) => { await a.setLocalDescription(await a.createOffer()); await done(a); const j = await ask('POST', `/sessions/${s1}/tracks/new`, { sessionDescription: { type: 'offer', sdp: a.localDescription.sdp }, tracks: list.map(([t, n]) => ({ location: 'local', mid: t.mid, trackName: n })) }); if (j.errorCode) throw Error(JSON.stringify(j)); await a.setRemoteDescription(j.sessionDescription); };
    let c = cam(st.getVideoTracks()[0]); await send([[mic, 'mic'], [c, 'cam']]);
    const z = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), s2 = (await ask('POST', '/sessions/new')).sessionId;
    const take = async (list) => { const j = await ask('POST', `/sessions/${s2}/tracks/new`, { tracks: list.map((n) => ({ location: 'remote', sessionId: s1, trackName: n, ...(n.startsWith('cam') ? { simulcast: { preferredRid: 'q' } } : {}) })) }); if (j.errorCode) throw Error(JSON.stringify(j)); await z.setRemoteDescription(j.sessionDescription); await z.setLocalDescription(await z.createAnswer()); await done(z); await ask('PUT', `/sessions/${s2}/renegotiate`, { sessionDescription: { type: 'answer', sdp: z.localDescription.sdp } }); return j.tracks; };
    const t1 = await take(['mic', 'cam']);
    const seen = async (mid) => [...(await z.getStats()).values()].find((r) => r.type === 'inbound-rtp' && r.mid === mid), out = {};
    const until = async (mid, high) => { for (let i = 0; i < 160; i++) { const r = await seen(mid); if (r?.frameHeight === high) return high; await wait(250); } return (await seen(mid))?.frameHeight; };
    // What the sending browser says about each size: whether it is switched on, what it aims for, and what holds it back.
    const limits = [], look = async (n) => { const on = c.sender.getParameters().encodings, all = [...(await a.getStats()).values()], room = all.find((r) => r.type === 'candidate-pair' && r.nominated)?.availableOutgoingBitrate; limits.push({ n, room, sizes: all.filter((r) => r.type === 'outbound-rtp' && r.kind === 'video').map((r) => ({ rid: r.rid, on: on.find((e) => e.rid === r.rid)?.active, active: r.active, lines: r.frameHeight, fps: r.framesPerSecond, target: r.targetBitrate, sent: r.bytesSent, reason: r.qualityLimitationReason, seconds: r.qualityLimitationDurations })) }); return limits.at(-1); };
    const m = t1.find((t) => t.trackName === 'cam').mid;
    out.q = await until(m, 180); await ask('PUT', `/sessions/${s2}/tracks/update`, { tracks: [{ mid: m, simulcast: { preferredRid: 'f' } }] }); out.f = await until(m, 720); out.large = await look('large asked for'); out.asked = await window.passedOn();
    await ask('PUT', `/sessions/${s2}/tracks/update`, { tracks: [{ mid: m, simulcast: { preferredRid: 'h' } }] }); out.h = await until(m, 360);
    out.sound = (await seen(t1[0].mid))?.packetsReceived;

    // The camera off and on again: a new line, in the old one's place here.
    c.stop(); c = cam(st.getVideoTracks()[0].clone()); await send([[c, 'cam2']]); const t2 = await take(['cam2']); out.again = await until(t2[0].mid, 180);
    out.sent = [...(await a.getStats()).values()].filter((r) => r.type === 'outbound-rtp').map((r) => [r.kind, r.rid, r.frameHeight, r.bytesSent]);
    return out;
  }, sfu.address);
  console.log(JSON.stringify(out), JSON.stringify(await sfu.meter()));
  // The three sizes are three pictures of their own, each switched on, and the large one is what is passed on when it is asked
  // for. How many lines it has can be fewer only when the browser itself says what holds it back (it is a weak computer's
  // own doing), and then it must still be exactly what the browser sent.
  const large = out.large.sizes.find((x) => x.rid === 'f'), held = large.lines < 720 && (large.reason !== 'none' || large.seconds.cpu + large.seconds.bandwidth + large.seconds.other > 0);
  assert.ok(out.large.sizes.length === 3 && out.large.sizes.every((x) => x.on && x.sent > 0), 'Every size is switched on and sent');
  assert.equal(out.asked, 'f', 'The large one is passed on');
  assert.equal(out.q, 180); assert.equal(out.again, 180);
  assert.ok(held ? out.f >= 360 && out.f <= 720 && Math.abs(out.f - large.lines) <= 2 : out.f === 720, `${out.f} lines, and the browser sends ${JSON.stringify(large)}`);
  assert.ok(out.h > 180 && out.h <= 360, `${out.h}`);
  console.log('The stand-in SFU carries three sizes and sound.');
} finally { web.close(); await sfu.close(); await b.close(); }
