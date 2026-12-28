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
    const until = async (mid, high) => { for (let i = 0; i < 30; i++) { const r = await seen(mid); if (r?.frameHeight === high) return high; await wait(250); } return (await seen(mid))?.frameHeight; };
    const m = t1.find((t) => t.trackName === 'cam').mid;
    out.q = await until(m, 180); await ask('PUT', `/sessions/${s2}/tracks/update`, { tracks: [{ mid: m, simulcast: { preferredRid: 'f' } }] }); out.f = await until(m, 720);
    await ask('PUT', `/sessions/${s2}/tracks/update`, { tracks: [{ mid: m, simulcast: { preferredRid: 'h' } }] }); out.h = await until(m, 360);
    out.sound = (await seen(t1[0].mid))?.packetsReceived;
    out.busy = [...(await a.getStats()).values()].some((r) => r.type === 'outbound-rtp' && (r.qualityLimitationReason === 'cpu' || r.qualityLimitationDurations?.cpu > 0)); // the browser says it is short of processor
    // The camera off and on again: a new line, in the old one's place here.
    c.stop(); c = cam(st.getVideoTracks()[0].clone()); await send([[c, 'cam2']]); const t2 = await take(['cam2']); out.again = await until(t2[0].mid, 180);
    out.sent = [...(await a.getStats()).values()].filter((r) => r.type === 'outbound-rtp').map((r) => [r.kind, r.rid, r.frameHeight, r.bytesSent]);
    return out;
  }, sfu.address);
  console.log(JSON.stringify(out), JSON.stringify(await sfu.meter()));
  // The three sizes are three different pictures. A larger one may be a step smaller only when the browser itself says
  // that this computer is too busy for it (that is its own doing, not the stand-in's).
  assert.equal(out.q, 180); assert.equal(out.again, 180);
  if (out.busy) assert.ok(out.h > 180 && out.h <= 360 && out.f > 360 && out.f <= 720, `${out.h} and ${out.f} on a busy computer`); else assert.deepEqual([out.h, out.f], [360, 720]); assert.ok(out.sound > 20);
  console.log('The stand-in SFU carries three sizes and sound.');
} finally { web.close(); await sfu.close(); await b.close(); }
