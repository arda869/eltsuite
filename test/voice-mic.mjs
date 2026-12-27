// A microphone for journeys: a made-up voice that rises and falls like speech, with pauses between words.
// `mode` can be changed on the page (window.__mic = 'blocked' | 'missing' | 'busy'); window.__micOpen counts the open ones.
export const speakingMic = () => {
  window.__micOpen = 0;
  const no = { blocked: 'NotAllowedError', missing: 'NotFoundError', busy: 'NotReadableError' };
  navigator.mediaDevices.getUserMedia = async () => {
    if (no[window.__mic]) throw new DOMException('no', no[window.__mic]);
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination(), v = ctx.createOscillator(), low = ctx.createBiquadFilter(), g = ctx.createGain();
    v.type = 'sawtooth'; v.frequency.value = 150; low.frequency.value = 900; g.gain.value = 0;
    v.connect(low).connect(g).connect(out); v.start(); await ctx.resume();
    let t = ctx.currentTime, seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++) { const long = 0.12 + next() * 0.25, loud = 0.12 + next() * 0.45; g.gain.setTargetAtTime(loud, t, 0.03); g.gain.setTargetAtTime(0.004, t + long, 0.04); v.frequency.setTargetAtTime(120 + next() * 70, t, 0.05); t += long + 0.06 + next() * (next() > 0.8 ? 0.5 : 0.08); }
    window.__micOpen++;
    const track = out.stream.getAudioTracks()[0], stop = track.stop.bind(track);
    track.stop = () => { if (track.readyState === 'live') window.__micOpen--; stop(); void ctx.close(); };
    return out.stream;
  };
};
