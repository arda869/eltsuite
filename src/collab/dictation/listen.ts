import { shouldSend } from './words';

// Listens to the microphone and gives back what was said in pieces, each one ending at a pause where it can. The
// sound is only ever in this tab's memory: a piece is dropped as soon as its words are back.
export type Listening = { stop: () => Promise<void>; cancel: () => void };
const KIND = () => ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));

export async function listen(o: { onPiece: (samples: Float32Array, rate: number) => void; onLevel: (level: number, quiet: number) => void }): Promise<Listening> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), wave = new Float32Array(1024);
  ear.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(ear);
  let on = true, floor = 0.01, spoken = 0, quiet = 0, began = performance.now(), last = began, waiting: Promise<void>[] = [];
  let rec: { r: MediaRecorder; parts: Blob[] } | null = null;
  const start = () => {
    const mimeType = KIND(), r = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48000 }), parts: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.start();
    return { r, parts };
  };
  const finish = (one: { r: MediaRecorder; parts: Blob[] }, keep: boolean) => new Promise<void>((done) => {
    one.r.onstop = () => {
      if (!keep) { done(); return; }
      new Blob(one.parts, { type: one.r.mimeType }).arrayBuffer().then((b) => ctx.decodeAudioData(b)).then((b) => { if (b.duration > 0.3) o.onPiece(b.getChannelData(0), b.sampleRate); }).catch(() => undefined).finally(done);
    };
    if (one.r.state === 'inactive') done(); else one.r.stop();
  });
  rec = start();
  const timer = window.setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    ear.getFloatTimeDomainData(wave);
    const level = Math.sqrt(wave.reduce((t, x) => t + x * x, 0) / wave.length);
    // The room's own noise is learnt from the quietest it has been.
    floor = level < floor ? floor * 0.7 + level * 0.3 : Math.min(0.03, floor * (1 + 0.05 * dt));
    if (level > Math.max(0.008, floor * 3)) { spoken += dt; quiet = 0; } else quiet += dt;
    o.onLevel(Math.min(1, level * 9), quiet);
    const length = (now - began) / 1000;
    if (rec && shouldSend({ length, spoken, quiet })) {
      // The next one starts before this one stops, so no word falls between them.
      const old = rec;
      rec = start(); began = now; spoken = 0;
      waiting.push(finish(old, true));
    } else if (rec && !spoken && length > 20) { const old = rec; rec = start(); began = now; void finish(old, false); } // nothing said: thrown away
  }, 60);
  const off = () => { on = false; window.clearInterval(timer); };
  const close = () => { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => undefined); };
  // The microphone was unplugged, or taken back by the browser.
  stream.getAudioTracks()[0].addEventListener('ended', () => { if (on) o.onLevel(0, Infinity); });
  return {
    stop: async () => { if (!on) return; off(); const one = rec; rec = null; if (one) waiting.push(finish(one, spoken > 0.3)); stream.getTracks().forEach((t) => t.stop()); await Promise.all(waiting); waiting = []; close(); },
    cancel: () => { if (!on) return; off(); if (rec) void finish(rec, false); rec = null; close(); },
  };
}
