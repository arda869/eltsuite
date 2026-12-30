import { useEffect, useRef } from 'react';

// The real sound of a voice, as numbers from 0 to 1, for whatever moves with it. Nothing here is recorded or sent.

let ctx: AudioContext | null = null;
/** A meter on a voice. Read once a frame. `real` is false when the sound can't be measured (then nothing pretends to be a voice). */
export class Meter {
  real = false; level = 0; bands: Float32Array;
  private node: AnalyserNode | null = null; private from: MediaStreamAudioSourceNode | null = null; private wave = new Float32Array(512); private freq = new Uint8Array(256); private peak = 0.08;
  constructor(readonly many = 8) { this.bands = new Float32Array(many); }
  listen(stream: MediaStream | null | undefined) {
    this.stop(); if (!stream) return;
    try {
      ctx ??= new AudioContext(); void ctx.resume().catch(() => {});
      this.from = ctx.createMediaStreamSource(stream); this.node = ctx.createAnalyser(); this.node.fftSize = 512; this.node.smoothingTimeConstant = 0.55; this.from.connect(this.node); this.real = true;
    } catch { this.real = false; }
  }
  /** A phone only plays and measures sound after a press. */
  wake() { try { ctx ??= new AudioContext(); void ctx.resume().catch(() => {}); } catch { /* no sound here */ } }
  stop() { this.from?.disconnect(); this.from = this.node = null; this.real = false; this.level = 0; this.bands.fill(0); }
  read() {
    const n = this.node; if (!n) return;
    n.getFloatTimeDomainData(this.wave); let sum = 0; for (const v of this.wave) sum += v * v;
    const rms = Math.sqrt(sum / this.wave.length);
    // A quiet voice moves as much as a loud one: the loudest of the last seconds is the measure.
    this.peak = Math.max(0.045, rms, this.peak * 0.9985);
    this.level = Math.min(1, Math.max(0, (rms - 0.004) / this.peak) * 1.05);
    n.getByteFrequencyData(this.freq);
    for (let i = 0; i < this.many; i++) {
      const a = Math.floor(2 * 28 ** (i / this.many)), b = Math.max(a + 1, Math.floor(2 * 28 ** ((i + 1) / this.many))); let m = 0;
      for (let k = a; k < b; k++) m += this.freq[k]; this.bands[i] = Math.min(1, Math.max(0, m / (b - a) / 255 - 0.12) * 1.35);
    }
  }
}

/** Runs once a frame while the part is on the page. */
export function useFrame(draw: (now: number, dt: number) => void) {
  const f = useRef(draw); f.current = draw;
  useEffect(() => { let id = 0, last = performance.now(); const go = (t: number) => { f.current(t, Math.min(0.05, (t - last) / 1000)); last = t; id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []);
}
/** Goes towards a place and settles there: quick at first, never past it. `t`: seconds to get most of the way. */
export const toward = (from: number, to: number, dt: number, t: number) => from + (to - from) * (1 - Math.exp(-dt * 3 / t));
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
