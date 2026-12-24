// The minigames' sounds, made in the browser: nothing is downloaded. Off is off for the whole game.
export type Sound = 'tap' | 'place' | 'wrong' | 'word' | 'lost' | 'pop' | 'burst' | 'coin' | 'hop' | 'caught' | 'go' | 'end' | 'tick' | 'tok' | 'boom' | 'tock' | 'splat' | 'shutter' | 'card' | 'splash';

export class Sounds {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private step = 0;
  constructor(public on: boolean) {}
  /** From a press, so the browser lets sound start. */
  warm() {
    if (!this.on || typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) { this.ctx = new AudioContext(); this.out = this.ctx.createGain(); this.out.gain.value = 0.34; this.out.connect(this.ctx.destination); }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { this.ctx = null; }
  }
  close() { void this.ctx?.close().catch(() => {}); this.ctx = null; }
  private note(hz: number, at: number, long: number, level: number, type: OscillatorType = 'sine', to = hz) {
    const a = this.ctx!, s = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, s); if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, s + long);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(level, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + long);
    o.connect(g); g.connect(this.out!); o.start(s); o.stop(s + long + 0.03);
  }
  private bell(hz: number, at: number, long: number, level: number) { this.note(hz, at, long, level); this.note(hz * 2, at, long * 0.5, level * 0.3, 'triangle'); this.note(hz * 4, at, long * 0.25, level * 0.1); }
  /** A short rush of air: a balloon bursting. */
  private puff(long: number, level: number) {
    const a = this.ctx!, b = a.createBuffer(1, Math.ceil(a.sampleRate * long), a.sampleRate), d = b.getChannelData(0), s = a.createBufferSource(), g = a.createGain();
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    g.gain.value = level; s.buffer = b; s.connect(g); g.connect(this.out!); s.start();
  }
  play(name: Sound) {
    if (!this.on) return;
    this.warm();
    if (!this.ctx || !this.out) return;
    // Each letter in place is a step higher, on a scale with no sour notes.
    const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319];
    switch (name) {
      case 'tap': this.note(420, 0, 0.07, 0.25, 'triangle', 560); break;
      case 'place': this.bell(scale[Math.min(this.step++, scale.length - 1)], 0, 0.4, 0.5); this.note(170, 0, 0.12, 0.5, 'sine', 90); break;
      case 'wrong': this.step = 0; this.note(240, 0, 0.16, 0.35, 'triangle', 190); this.note(185, 0.12, 0.24, 0.35, 'triangle', 130); break;
      case 'word': this.step = 0; [523, 659, 784, 1047].forEach((f, i) => this.bell(f, i * 0.08, 0.6, 0.45)); break;
      case 'lost': this.step = 0; [392, 349, 294].forEach((f, i) => this.note(f, i * 0.16, 0.32, 0.35, 'triangle')); break;
      case 'pop': this.note(260, 0, 0.12, 0.35, 'sine', 620); break;
      case 'burst': this.puff(0.09, 0.9); this.note(190, 0, 0.09, 0.6, 'sine', 60); this.bell(1319, 0.05, 0.3, 0.12); break;
      case 'coin': this.bell(1175, 0, 0.18, 0.16); break;
      case 'hop': this.note(330, 0, 0.12, 0.14, 'sine', 480); break;
      case 'caught': this.step = 0; this.note(520, 0, 0.4, 0.2, 'sawtooth', 110); break;
      case 'go': this.bell(659, 0, 0.3, 0.4); this.bell(880, 0.12, 0.5, 0.4); break;
      case 'end': [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(f, i * 0.11, 0.9, 0.4)); break;
      // Two drums: a small light one, and a big one that is felt.
      case 'tok': this.note(430, 0, 0.13, 0.55, 'sine', 260); this.note(1300, 0, 0.03, 0.16, 'triangle', 700); break;
      case 'boom': this.note(150, 0, 0.42, 1.25, 'sine', 58); this.note(300, 0, 0.09, 0.4, 'triangle', 120); break;
      case 'tock': this.note(620, 0, 0.045, 0.1, 'triangle', 480); break;
      case 'splat': this.note(190, 0, 0.35, 0.9, 'sine', 45); this.note(420, 0.02, 0.22, 0.25, 'sawtooth', 70); [523, 392, 659].forEach((f, i) => this.note(f, 0.3 + i * 0.11, 0.18, 0.28, 'triangle', f * 1.4)); break;
      case 'shutter': this.note(2100, 0, 0.03, 0.2, 'square', 900); this.note(1500, 0.07, 0.04, 0.2, 'square', 600); break;
      // A card sliding over the table.
      case 'card': this.note(1500, 0, 0.09, 0.05, 'sawtooth', 420); this.note(300, 0.05, 0.07, 0.16, 'triangle', 170); break;
      // Something falling in water: down, then drops coming back up.
      case 'splash': this.note(520, 0, 0.2, 0.3, 'triangle', 90); this.note(130, 0.03, 0.26, 0.5, 'sine', 60); [760, 980, 860].forEach((f, i) => this.note(f, 0.13 + i * 0.07, 0.07, 0.09, 'sine', f * 1.5)); break;
      case 'tick': this.note(980, 0, 0.05, 0.12, 'square'); break;
    }
  }
}
