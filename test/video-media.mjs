// Real video, sound and picture files for the video journeys, made in the page by its own recorder.
export async function film(p, seconds = 3, name = 'Market.webm') {
  await p.mouse.click(3, 400); // sound needs a click first
  return p.evaluate(async ({ seconds, name }) => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360;
    const c = canvas.getContext('2d'), audio = new AudioContext(); await audio.resume();
    const to = audio.createMediaStreamDestination(), gain = audio.createGain(), osc = audio.createOscillator();
    gain.gain.value = 0.2; osc.frequency.value = 330; osc.connect(gain); gain.connect(to); osc.start();
    const stream = canvas.captureStream(30); stream.addTrack(to.stream.getAudioTracks()[0]);
    const r = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' }), chunks = [];
    r.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((ok) => (r.onstop = ok));
    let t = 0;
    const paint = () => {
      const sky = c.createLinearGradient(0, 0, 0, 360); sky.addColorStop(0, '#9fc9d8'); sky.addColorStop(1, '#f3dcb8'); c.fillStyle = sky; c.fillRect(0, 0, 640, 360);
      c.fillStyle = '#7a5a3c'; c.fillRect(0, 270, 640, 90);
      ['#c0533e', '#e0a040', '#5b8c5a', '#35708a'].forEach((k, i) => { c.fillStyle = k; c.fillRect(30 + i * 150, 120, 130, 34); c.fillStyle = '#fff7'; for (let s = 0; s < 4; s++) c.fillRect(30 + i * 150 + s * 34, 120, 17, 34); c.fillStyle = '#5a4433'; c.fillRect(36 + i * 150, 154, 6, 120); c.fillRect(148 + i * 150, 154, 6, 120); c.fillStyle = k; for (let s = 0; s < 5; s++) { c.beginPath(); c.arc(56 + i * 150 + s * 20, 244, 11, 0, 7); c.fill(); } });
      c.fillStyle = '#2d3a45'; c.beginPath(); c.arc(90 + (t % 460), 214, 16, 0, 7); c.fill(); c.fillRect(74 + (t % 460), 230, 32, 58); t += 3;
    };
    paint(); const d = setInterval(paint, 33);
    r.start(500); await new Promise((ok) => setTimeout(ok, seconds * 1000 + 150)); r.stop(); await done; clearInterval(d); osc.stop(); void audio.close();
    const blob = new Blob(chunks, { type: 'video/webm' });
    const { saveAsset } = await import('/src/video/library.ts');
    const base = { owner: 'teacher1', ownerName: 'Arda', description: '', voice: '', org: '', readers: [] };
    const video = await saveAsset(blob, { ...base, name, kind: 'video', duration: seconds });
    const still = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    const image = await saveAsset(still, { ...base, name: 'Stalls.png', kind: 'image', duration: 5 });
    return { video, image, bytes: [...new Uint8Array(await blob.arrayBuffer())] };
  }, { seconds, name });
}
// A project as it was saved before SOW-018, with a clip on several tracks.
export const project = (p, made, { id = 'trip', title = 'Our market trip', seconds = 3 } = {}) => p.evaluate(async ({ made, id, title, seconds }) => {
  const { saveProject } = await import('/src/video/library.ts');
  const c = (id, asset, at, len, more = {}) => ({ id, asset, at, in: 0, out: len, gain: 1, speed: 1, opacity: 1, fit: 'contain', x: 0.5, y: 0.5, scale: 1, fadeIn: 0, fadeOut: 0, ...more });
  const track = (id, name, kind, clips) => ({ id, name, kind, mute: false, hidden: false, clips });
  const v = { version: 1, title, width: 1280, height: 720, background: '#ffffff', tracks: [
    track('t1', 'Captions', 'caption', [c('w1', '', 0.2, 1.3, { text: 'Can I have some oranges, please?', y: 0.85 }), c('w2', '', 1.6, seconds - 1.7, { text: 'Of course. How many?', y: 0.85 })]),
    track('t2', 'Video 1', 'video', [c('v1', made.video, 0, seconds)]),
    track('t3', 'Video 2', 'video', []),
    track('t4', 'Voice-over', 'audio', [c('a1', made.video, 0.5, 1.5, { gain: 0.6 })]),
    track('t5', 'Music', 'audio', []),
  ] };
  await saveProject('teacher1', id, v);
  return v;
}, { made, id, title, seconds });
