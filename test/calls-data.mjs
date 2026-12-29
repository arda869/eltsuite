// How much a class call on our own tool sends, and how the small faces look: a moving picture of a person goes through
// the browser's own encoder and decoder with the very settings the class call uses (src/lib/ownCallPlan.ts).
//   node test/calls-data.mjs                      FACE=face.png uses a photograph; SHOTS_DIR keeps the pictures
// Prints kbit/s for each size and codec, how close the picture stays (PSNR, dB), the work it takes, sound, and what
// that comes to in GB an hour for a class of 13. Not run at a release: it is for decisions.
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
const { build } = createRequire(createRequire(import.meta.url).resolve('vite/package.json'))('esbuild');
const plan = (await build({ entryPoints: ['src/lib/ownCallPlan.ts'], bundle: true, format: 'iife', globalName: 'plan', write: false })).outputFiles[0].text;
const face = process.env.FACE && existsSync(process.env.FACE) ? 'data:image/png;base64,' + readFileSync(process.env.FACE).toString('base64') : '';
const web = http.createServer((_, a) => a.writeHead(200, { 'content-type': 'text/html' }).end('<body style="margin:0;background:#fff">')); await new Promise((f) => web.listen(0, '127.0.0.1', f));
const b = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const page = await (await b.newContext({ deviceScaleFactor: 2, viewport: { width: 1100, height: 700 } })).newPage();
await page.goto(`http://127.0.0.1:${web.address().port}/`); await page.addScriptTag({ content: plan });
const seconds = Number(process.env.SECONDS_EACH || 20);
const prepared = await page.evaluate(async (face) => {
  const img = face ? await new Promise((y) => { const i = new Image(); i.onload = () => y(i); i.src = face; }) : null, W = 1280, H = 720;
  const grain = new OffscreenCanvas(640, 360); { const g = grain.getContext('2d'), d = g.createImageData(640, 360); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 14; } g.putImageData(d, 0, 0); }
  // Frame n of somebody at a desk: they sway, nod and talk, with a camera's grain. The dark squares are the number of the frame.
  window.draw = (g, n) => {
    const t = n / 24, sway = Math.sin(t * 0.9) * 26 + Math.sin(t * 2.3) * 9, nod = Math.sin(t * 1.7) * 14, z = 1 + 0.03 * Math.sin(t * 0.6);
    g.save(); g.fillStyle = '#8d9aa0'; g.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { g.fillStyle = ['#6d5f52', '#b9a88f', '#7d8c78'][i % 3]; g.fillRect(i * 220 + 20, 60, 150, 300); }
    g.translate(W / 2 + sway, H / 2 + nod); g.scale(z, z); g.rotate(Math.sin(t * 1.1) * 0.03);
    if (img) g.drawImage(img, 60, 0, 330, 330, -360, -360, 720, 720);
    else { g.fillStyle = '#3b4d63'; g.fillRect(-260, 190, 520, 300); g.fillStyle = '#c99b7a'; g.beginPath(); g.ellipse(0, 0, 150, 200, 0, 0, 7); g.fill(); g.fillStyle = '#2d211a'; g.fillRect(-160, -210, 320, 90); g.fillRect(-75, -40, 34, 16); g.fillRect(41, -40, 34, 16); }
    g.fillStyle = '#5b1f22'; g.beginPath(); g.ellipse(img ? -10 : 0, img ? 62 : 95, 34, 4 + 12 * Math.abs(Math.sin(t * 7)), 0, 0, 7); g.fill(); g.restore();
    g.drawImage(grain, -((n * 37) % 200), -((n * 53) % 100), W + 200, H + 100);
    for (let i = 0; i < 10; i++) { g.fillStyle = (n >> i) & 1 ? '#fff' : '#000'; g.fillRect(i * 64, H - 64, 64, 64); }
  };
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'); let n = 0;
  setInterval(() => window.draw(g, (n = (n + 1) % 1024)), 1000 / 24);
  window.cam = c.captureStream(24).getVideoTracks()[0];
  return RTCRtpSender.getCapabilities('video').codecs.map((x) => x.mimeType + ' ' + (x.sdpFmtpLine ?? ''));
}, face);
const run = (o) => page.evaluate(async (o) => {
  const a = new RTCPeerConnection(), z = new RTCPeerConnection(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  a.onicecandidate = (e) => e.candidate && z.addIceCandidate(e.candidate); z.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate);
  const v = Object.assign(document.createElement('video'), { muted: true, autoplay: true, playsInline: true }); z.ontrack = (e) => { v.srcObject = new MediaStream([e.track]); void v.play(); };
  const size = plan.classSizes({ talking: !!o.talking, most: o.layer, short: 720 })[o.layer], e = { maxBitrate: o.bits ?? size.maxBitrate, maxFramerate: o.fps ?? size.maxFramerate, scaleResolutionDownBy: size.scaleResolutionDownBy };
  const tr = a.addTransceiver(window.cam.clone(), { direction: 'sendonly', sendEncodings: [e] }), all = RTCRtpSender.getCapabilities('video').codecs, want = all.filter((c) => c.mimeType.toLowerCase() === 'video/' + o.codec);
  if (!want.length) return null;
  tr.setCodecPreferences([...want, ...all.filter((c) => /rtx|red|ulpfec/i.test(c.mimeType))]);
  await a.setLocalDescription(); await z.setRemoteDescription(a.localDescription); await z.setLocalDescription(); await a.setRemoteDescription(z.localDescription);
  const st = async () => { const x = [...(await a.getStats()).values()], y = [...(await z.getStats()).values()], s = x.find((r) => r.type === 'outbound-rtp'), d = y.find((r) => r.type === 'inbound-rtp'); return { bytes: s.bytesSent + s.headerBytesSent + 28 * s.packetsSent, frames: s.framesEncoded, enc: s.totalEncodeTime, dec: d?.totalDecodeTime ?? 0, got: d?.framesDecoded ?? 0, high: s.frameHeight, codec: x.find((r) => r.id === s.codecId)?.mimeType, how: s.encoderImplementation }; };
  await wait(6000); const s1 = await st(), t1 = performance.now();
  // How close: each decoded frame says its number, so the same frame is drawn again and compared, without its number.
  const w = v.videoWidth, h = v.videoHeight, k = h / 720, c1 = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }), big = new OffscreenCanvas(1280, 720), c2 = big.getContext('2d'), c3 = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c3.imageSmoothingQuality = 'high';
  const db = [];
  while (performance.now() - t1 < o.seconds * 1000) {
    c1.drawImage(v, 0, 0, w, h); let n = 0; for (let i = 0; i < 10; i++) if (c1.getImageData((i * 64 + 32) * k, h - 32 * k, 1, 1).data[1] > 127) n |= 1 << i;
    window.draw(c2, n); c3.drawImage(big, 0, 0, w, h); const top = Math.floor(h - 72 * k), p = c1.getImageData(0, 0, w, top).data, q = c3.getImageData(0, 0, w, top).data; let e2 = 0; for (let i = 1; i < p.length; i += 4) e2 += (p[i] - q[i]) ** 2; db.push(10 * Math.log10(65025 / (e2 / (p.length / 4)))); await wait(400);
  }
  const s2 = await st(), t = (performance.now() - t1) / 1000, f = Math.max(1, s2.frames - s1.frames); db.sort((x, y) => x - y);
  if (o.keep) { const im = Object.assign(document.createElement('canvas'), { width: w, height: h }); im.getContext('2d').drawImage(v, 0, 0, w, h); window[o.keep] = im; }
  a.close(); z.close();
  return { ...o, codec: s2.codec, how: s2.how, high: s2.high, kbits: Math.round(((s2.bytes - s1.bytes) * 8) / t / 1000), fps: +(f / t).toFixed(1), db: +db[db.length >> 1].toFixed(1), encode: +(((s2.enc - s1.enc) / f) * 1000).toFixed(2), decode: +(((s2.dec - s1.dec) / Math.max(1, s2.got - s1.got)) * 1000).toFixed(2) };
}, { seconds, ...o });
const sound = (o) => page.evaluate(async (o) => {
  const ac = new AudioContext(), out = ac.createMediaStreamDestination(), len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  // Something like a voice: harmonics that glide, in syllables, with short breaths.
  let ph = 0; for (let i = 0; i < len; i++) { const t = i / ac.sampleRate, f = 140 + 30 * Math.sin(t * 5); ph += f / ac.sampleRate; const env = Math.max(0, Math.sin(t * 25)) * (t % 2 < 1.7 ? 1 : 0); let x = 0; for (let k = 1; k < 18; k++) x += Math.sin(2 * Math.PI * k * ph) / k; d[i] = env * (0.12 * x + 0.05 * (Math.random() - 0.5)); }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(out); src.start(); const track = out.stream.getAudioTracks()[0]; track.enabled = o.on;
  const a = new RTCPeerConnection(), z = new RTCPeerConnection(); a.onicecandidate = (e) => e.candidate && z.addIceCandidate(e.candidate); z.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate);
  const tr = a.addTransceiver(track, { direction: 'sendonly', sendEncodings: [{ maxBitrate: plan.VOICE_BITS }] }); await a.setLocalDescription(); await z.setRemoteDescription(a.localDescription); await z.setLocalDescription(); await a.setRemoteDescription({ type: 'answer', sdp: o.dtx ? plan.quietWhenSilent(z.localDescription.sdp, tr.mid) : z.localDescription.sdp });
  const st = async () => { const s = [...(await a.getStats()).values()].find((r) => r.type === 'outbound-rtp'); return s.bytesSent + s.headerBytesSent + 28 * s.packetsSent; };
  await new Promise((r) => setTimeout(r, 3000)); const s1 = await st(); await new Promise((r) => setTimeout(r, 10000)); const n = ((await st()) - s1) * 8 / 10000; a.close(); z.close(); await ac.close(); return +n.toFixed(1);
}, o);
try {
  console.log('Codecs here:', [...new Set(prepared.map((x) => x.split(' ')[0]))].join(' '));
  const out = {};
  for (const [name, o] of Object.entries({
    'today, small (180 lines, 15 a second, 180 kbit/s)': { codec: 'vp8', layer: 0, talking: true, keep: 'today' },
    'calm (180 lines, 9 a second, 85 kbit/s)': { codec: 'vp8', layer: 0, keep: 'calm' },
    'middle (360 lines)': { codec: 'vp8', layer: 1 }, 'large (720 lines)': { codec: 'vp8', layer: 2 },
    'calm in VP8, 60': { codec: 'vp8', layer: 0, bits: 60000 }, 'calm in VP9, 60': { codec: 'vp9', layer: 0, bits: 60000 }, 'calm in AV1, 60': { codec: 'av1', layer: 0, bits: 60000 },
  })) { const r = await run(o).catch((e) => { console.log(name + ': stopped,', e.message); return null; }); out[name] = r; console.log(name + ':', r ? `${r.kbits} kbit/s, ${r.fps} a second, ${r.high} lines, ${r.db} dB, encode ${r.encode} ms, decode ${r.decode} ms a picture (${r.how})` : 'not here'); }
  if (page.isClosed()) throw Error('The browser stopped.');
  const v = { talking: await sound({ on: true, dtx: true }), talkingBefore: await sound({ on: true }), muted: await sound({ on: false, dtx: true }), mutedBefore: await sound({ on: false }) };
  console.log('Sound, kbit/s:', JSON.stringify(v));
  const k = (n) => out[Object.keys(out).find((x) => x.startsWith(n))].kbits, gb = (kbit) => (kbit * 3600) / 8e6;
  // 12 learners and a teacher. One person speaks at a time. Everybody's camera is on and everybody sees everybody.
  const hour = (calm, smooth, teacher, speaking, silent) => { const face = (n) => n * calm; const learner = teacher + face(10) + smooth + speaking + 11 * silent, t = face(11) + smooth + speaking + 11 * silent; return { learner: gb(learner), teacher: gb(t), class: 12 * gb(learner) + gb(t) }; };
  const say = (n, x) => console.log(`${n}: a learner ${x.learner.toFixed(2)} GB, the teacher ${x.teacher.toFixed(2)} GB, the class of 13 ${x.class.toFixed(2)} GB an hour`);
  say('A lesson with the teacher small (a task or a screen is shown)', hour(k('calm ('), k('today'), k('calm ('), v.talking, v.muted));
  say('The teacher at the middle size the whole hour', hour(k('calm ('), k('today'), k('middle'), v.talking, v.muted));
  say('Without calm faces and silent sound', hour(k('today'), k('today'), k('middle'), v.talkingBefore, v.mutedBefore));
  if (process.env.SHOTS_DIR) {
    await page.evaluate(() => {
      document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:24px;background:#f4f1ec;font:14px Karla,sans-serif;color:#262420';
      const row = (title, im, n, w, h) => { if (!im) return; const t = document.createElement('p'); t.textContent = title; t.style.margin = '14px 0 6px'; const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:6px'; for (let i = 0; i < n; i++) { const c = document.createElement('canvas'), k = Math.max(w / im.width, h / im.height); c.width = w * 2; c.height = h * 2; c.style.cssText = `width:${w}px;height:${h}px;border-radius:11px`; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, w - im.width * k, h - im.height * k, im.width * k * 2, im.height * k * 2); r.append(c); } document.body.append(t, r); };
      row('As now: a small face (180 kbit/s), as large as in a learner’s strip', window.today, 3, 104, 72); row('Calm: a quiet face (85 kbit/s), the same size', window.calm, 3, 104, 72);
      row('As now, twice as large', window.today, 2, 208, 144); row('Calm, twice as large', window.calm, 2, 208, 144);
    });
    await page.screenshot({ path: join(process.env.SHOTS_DIR, 'small faces side by side.png'), fullPage: true });
  }
} finally { await b.close(); web.close(); }
