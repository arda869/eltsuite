// Quiet music under a game: eight bars of our own, written here as numbers and played by the browser. It has three layers.
// The first is there all the time, the second joins when a few answers in a row were right, and the third for the last
// questions. All of it is on one scale (C, D, E, G, A), so any two layers fit.

/** Steps of an eighth note: eight in a bar, and eight bars. */
export const STEPS = 64;
/** The lowest note of each two bars, as semitones from the C below the middle one. */
const ROOTS = [0, -3, 2, -5];
/** [step, semitones from the middle C] of the second layer: a small tune with rests in it. */
export const TUNE: [number, number][] = [[0, 7], [3, 4], [6, 9], [10, 7], [13, 4], [16, 9], [19, 7], [22, 4], [27, 2], [32, 14], [35, 9], [38, 7], [42, 9], [45, 4], [48, 7], [51, 9], [54, 12], [59, 7], [62, 2]];
/** Which notes are heard on this step, layer by layer. */
export function onStep(n: number): { bass?: number; mid?: number; tune?: number; tap?: 'low' | 'high' } {
  const s = ((n % STEPS) + STEPS) % STEPS, root = ROOTS[Math.floor(s / 16)], b = s % 8, tune = TUNE.find(([t]) => t === s)?.[1];
  return { ...(b === 0 || b === 5 ? { bass: root } : {}), ...(b === 2 || b === 6 ? { mid: root + (b === 2 ? 12 : 19) } : {}), ...(tune !== undefined ? { tune } : {}), ...(b === 0 || b === 4 ? { tap: 'low' as const } : b % 2 ? { tap: 'high' as const } : {}) };
}

export type MusicState = 'off' | 'play' | 'pause';
const hz = (semi: number) => 261.63 * 2 ** (semi / 12), LOUD = 0.1;

export class MiniMusic {
  private out: GainNode; private low: BiquadFilterNode; private layers: GainNode[]; private timer = 0; private next = 0; private n = 0; private state: MusicState = 'off'; private hushed = false; private long: number;
  constructor(private a: AudioContext, to: AudioNode, beats: number) {
    this.long = 30 / beats; this.out = a.createGain(); this.low = a.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 9000; this.out.gain.value = 0; this.low.connect(this.out); this.out.connect(to);
    this.layers = [1, 0, 0].map((v) => { const g = a.createGain(); g.gain.value = v; g.connect(this.low); return g; });
  }
  private level(quick = 0.12) { this.out.gain.cancelScheduledValues(this.a.currentTime); this.out.gain.setTargetAtTime(this.state === 'off' ? 0 : LOUD * (this.hushed ? 0.35 : 1) * (this.state === 'pause' ? 0.6 : 1), this.a.currentTime, quick); }
  set(state: MusicState) {
    if (state === this.state) return; const was = this.state; this.state = state;
    this.low.frequency.setTargetAtTime(state === 'pause' ? 600 : 9000, this.a.currentTime, 0.12); this.level(state === 'off' ? 0.15 : 0.12);
    if (was === 'off') { window.clearInterval(this.timer); this.n = 0; this.next = this.a.currentTime + 0.08; this.timer = window.setInterval(() => this.plan(), 120); }
    if (state === 'off') { const t = this.timer; window.setTimeout(() => { if (this.state === 'off') window.clearInterval(t); }, 700); }
  }
  /** joined: a few in a row were right. last: these are the last questions. */
  layer(joined: boolean, last: boolean) { [1, joined ? 1 : 0, last ? 1 : 0].forEach((v, i) => this.layers[i].gain.setTargetAtTime(v, this.a.currentTime, 0.4)); }
  hush(on: boolean) { this.hushed = on; this.level(on ? 0.03 : 0.14); }
  close() { window.clearInterval(this.timer); this.state = 'off'; }
  private plan() {
    if (this.a.state !== 'running') { this.next = Math.max(this.next, this.a.currentTime + 0.05); return; }
    // Behind after a long wait: it goes on from now, and doesn't play what was missed.
    if (this.next < this.a.currentTime) this.next = this.a.currentTime + 0.02;
    for (; this.next < this.a.currentTime + 0.3; this.next += this.long) {
      const s = onStep(this.n++), t = this.next;
      if (s.bass !== undefined) this.note(hz(s.bass - 12), t, 0.5, 0.9, 'sine', 0);
      if (s.mid !== undefined) this.note(hz(s.mid), t, 0.32, 0.34, 'triangle', 0);
      if (s.tune !== undefined) { this.note(hz(s.tune + 12), t, 0.5, 0.36, 'triangle', 1); this.note(hz(s.tune + 24), t, 0.2, 0.1, 'sine', 1); }
      if (s.tap) this.note(s.tap === 'low' ? 170 : 2400, t, s.tap === 'low' ? 0.09 : 0.025, s.tap === 'low' ? 0.7 : 0.1, s.tap === 'low' ? 'sine' : 'triangle', 2);
    }
  }
  private note(f: number, t: number, long: number, level: number, type: OscillatorType, to: number) {
    const o = this.a.createOscillator(), g = this.a.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g); g.connect(this.layers[to]); o.start(t); o.stop(t + long + 0.02);
  }
}
