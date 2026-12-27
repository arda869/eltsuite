import type { MiniKind } from './model';
import { MiniMusic } from './music';

// The minigames' sounds, all made in the browser: nothing is downloaded. Off is off for the whole game.
//
// A sound is a few layers (a click, a body and a little of the room round it) and is never quite the same twice. Everything
// goes through one soft limiter, so many at once are never loud, and all of it steps back while a word is being said.
export type Sound = 'three' | 'two' | 'one' | 'end3' | 'end1' | 'end0' | 'land' | 'heart' | 'breath' | 'throw' | 'catch' | 'tap' | 'place' | 'wrong' | 'word' | 'lost' | 'pop' | 'burst' | 'coin' | 'hop' | 'caught' | 'go' | 'end' | 'tick' | 'tok' | 'boom' | 'tock' | 'splat' | 'shutter' | 'card' | 'splash';

/** C, D, E, G, A: a scale with no sour notes. n 0 is the C above the middle of a piano; it goes on up and down from there. */
export const step5 = (n: number) => 523.25 * 2 ** (Math.floor(n / 5) + [0, 2, 4, 7, 9][((n % 5) + 5) % 5] / 12);
type Wave = OscillatorType;
/** What a right answer is made of in each game: its own thing first, and then the two notes that say “right” everywhere.
 * wood, bell, pluck: notes of that kind (step, when). air: a rush of air, from and to how high. knock: something set down. */
export type Voice = { wood?: [number, number][]; bell?: [number, number][]; pluck?: [number, number][]; air?: [from: number, to: number, long: number, at?: number]; knock?: [hz: number, at: number][]; /** When the two notes come. */ sign: number };
export const RIGHT: Record<MiniKind, Voice> = {
  bridge: { wood: [[0, 0], [1, 0.05], [2, 0.1]], knock: [[150, 0]], sign: 0.17 },
  popup: { knock: [[210, 0], [120, 0.02]], pluck: [[-3, 0.03]], sign: 0.11 },
  maze: { bell: [[-1, 0], [1, 0.07]], air: [300, 900, 0.16], sign: 0.15 },
  balloon: { air: [2600, 700, 0.07], knock: [[190, 0]], pluck: [[2, 0.05]], sign: 0.12 },
  fruit: { knock: [[170, 0]], air: [500, 1500, 0.12, 0.02], pluck: [[0, 0.04], [2, 0.09]], sign: 0.16 },
  sort: { knock: [[110, 0], [160, 0.07]], wood: [[-2, 0.02]], sign: 0.15 },
  track: { air: [400, 2600, 0.24], pluck: [[0, 0], [2, 0.06]], sign: 0.14 },
  noughts: { knock: [[320, 0]], air: [1800, 2400, 0.05], wood: [[0, 0.02]], sign: 0.1 },
  odd: { wood: [[0, 0], [0, 0.06], [0, 0.12]], bell: [[3, 0.18]], sign: 0.27 },
  missing: { air: [900, 2200, 0.2], bell: [[1, 0.06]], sign: 0.17 },
  train: { bell: [[-2, 0], [-1, 0]], air: [1200, 1500, 0.18], sign: 0.2 },
  bugs: { pluck: [[5, 0], [3, 0.04], [1, 0.08]], air: [3000, 900, 0.1], sign: 0.16 },
  echo: { bell: [[0, 0], [0, 0.16], [0, 0.32]], sign: 0.4 },
  safari: { knock: [[900, 0], [600, 0.05]], air: [3200, 1800, 0.05], pluck: [[2, 0.08]], sign: 0.15 },
  drums: { knock: [[140, 0], [210, 0.09], [140, 0.18]], sign: 0.26 },
  potato: { knock: [[180, 0]], pluck: [[1, 0.03]], sign: 0.09 },
  ladder: { bell: [[-3, 0], [-1, 0.09], [0, 0.18]], sign: 0.27 },
  double: { pluck: [[0, 0], [2, 0.05], [4, 0.1]], bell: [[2, 0.1]], sign: 0.18 },
};
const MUSIC_KEY = 'mini-music';
/** Whether this person wants music in the games, on this device. */
export const musicWanted = () => { try { return localStorage.getItem(MUSIC_KEY) !== 'off'; } catch { return true; } };
export const wantMusic = (on: boolean) => { try { if (on) localStorage.removeItem(MUSIC_KEY); else localStorage.setItem(MUSIC_KEY, 'off'); } catch { /* It is only remembered while the page is open. */ } };

export class Sounds {
  private ctx: AudioContext | null = null;
  private fx: GainNode | null = null;
  private wet: GainNode | null = null;
  private hiss: AudioBuffer | null = null;
  private step = 0;
  private side = 0;
  private pops = 0;
  /** How many in a row were right: the right answer's notes go up with it. */
  streak = 0;
  music: MiniMusic | null = null;
  constructor(public on: boolean, private game: MiniKind | null = null, private slow = false) {}
  /** From a press, so the browser lets sound start. */
  warm() {
    if (!this.on || typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) this.build(new AudioContext());
      if (this.ctx!.state === 'suspended') void this.ctx!.resume();
    } catch { this.ctx = null; }
  }
  private build(a: AudioContext) {
    this.ctx = a;
    const all = a.createDynamicsCompressor(), room = a.createConvolver(), wet = a.createGain(), fx = a.createGain();
    all.threshold.value = -18; all.ratio.value = 3; all.attack.value = 0.005; all.release.value = 0.12; all.connect(a.destination);
    // A small room, a third of a second long.
    const n = Math.ceil(a.sampleRate * 0.35), echo = a.createBuffer(2, n, a.sampleRate); for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    room.buffer = echo; wet.gain.value = 0.3; wet.connect(room); room.connect(all); fx.gain.value = 0.42; fx.connect(all);
    this.hiss = a.createBuffer(1, a.sampleRate, a.sampleRate); { const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    this.fx = fx; this.wet = a.createGain(); this.wet.gain.value = 0.42; this.wet.connect(wet);
    this.music = new MiniMusic(a, all, this.slow ? 88 : 100);
  }
  close() { this.music?.close(); this.music = null; void this.ctx?.close().catch(() => {}); this.ctx = null; }
  /** The page can't be seen: nothing goes on playing. */
  away(gone: boolean) { if (!this.ctx) return; if (gone) void this.ctx.suspend(); else if (this.on) void this.ctx.resume(); }
  /** Something is being said: everything else steps back until it is over. */
  hush(on: boolean) {
    this.music?.hush(on); const a = this.ctx; if (!a || !this.fx) return;
    this.fx.gain.cancelScheduledValues(a.currentTime); this.fx.gain.setTargetAtTime(on ? 0.26 : 0.42, a.currentTime, on ? 0.03 : 0.13);
  }
  private out(level: GainNode, dry: number) {
    const a = this.ctx!, p = a.createStereoPanner?.(), end: AudioNode = p ?? level; if (p) { p.pan.value = this.side; level.connect(p); }
    end.connect(this.fx!); if (dry < 1) end.connect(this.wet!);
  }
  private near = 1;
  private note(hz: number, at: number, long: number, level: number, type: Wave = 'sine', to = hz, rise = 0.006, low = 0) {
    const a = this.ctx!, s = a.currentTime + at, o = a.createOscillator(), g = a.createGain(), v = level * (0.9 + Math.random() * 0.2);
    o.type = type; o.frequency.setValueAtTime(hz * this.near, s); if (to !== hz) o.frequency.exponentialRampToValueAtTime(to * this.near, s + long);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + rise); g.gain.exponentialRampToValueAtTime(0.0001, s + long);
    if (low) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; o.connect(f); f.connect(g); } else o.connect(g);
    this.out(g, 0); o.start(s); o.stop(s + long + 0.03);
  }
  /** Air: a click when it is short, a rush when it is longer. */
  private air(from: number, to: number, long: number, level: number, at = 0, narrow = 1.2) {
    const a = this.ctx!, s = a.currentTime + at, n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    n.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = narrow; f.frequency.setValueAtTime(from * this.near, s); f.frequency.exponentialRampToValueAtTime(to * this.near, s + long);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(level, s + Math.min(0.004, long / 4)); g.gain.exponentialRampToValueAtTime(0.0001, s + long);
    n.connect(f); f.connect(g); this.out(g, 0); n.start(s, Math.random() * 0.6, long + 0.05);
  }
  private bell(hz: number, at: number, long: number, level: number) { this.note(hz, at, long, level); this.note(hz * 2.01, at, long * 0.5, level * 0.28, 'triangle'); this.note(hz * 4.02, at, long * 0.2, level * 0.1); }
  private wood(hz: number, at: number, level: number) { this.note(hz, at, 0.2, level, 'sine', hz, 0.003); this.note(hz * 3.9, at, 0.05, level * 0.35, 'triangle', hz * 3.8, 0.002); this.air(1800, 1200, 0.02, level * 0.6, at); }
  private pluck(hz: number, at: number, level: number) { this.note(hz, at, 0.28, level, 'triangle', hz, 0.003, 2600); this.note(hz * 2, at, 0.12, level * 0.3, 'sine', hz * 2, 0.003); }
  private knock(hz: number, at: number, level: number) { this.note(hz, at, 0.14, level, 'sine', hz * 0.55, 0.003); this.air(hz * 6, hz * 3, 0.025, level * 0.7, at); }
  /** A star that has reached the score: each a step higher. */
  star(k: number) { if (!this.ready()) return; this.side = 0.3; this.bell(step5(5 + k), 0, 0.24, 0.15); this.air(6000, 7000, 0.03, 0.06); }
  private ready() { if (!this.on) return false; this.warm(); this.near = 1; this.side = 0; return !!this.ctx && !!this.fx; }
  /** side: where it happened, -1 left to 1 right. */
  play(name: Sound, side = 0) {
    if (!this.ready()) return;
    this.near = 1 + (Math.random() - 0.5) * 0.05; this.side = Math.max(-0.5, Math.min(0.5, side));
    const up = Math.min(4, Math.max(0, this.streak - 1));
    switch (name) {
      case 'tap': this.note(420, 0, 0.07, 0.22, 'triangle', 560); this.air(2400, 1800, 0.015, 0.16); break;
      case 'place': if (this.game === 'echo') { const n = step5(Math.min(this.step++, 7)); [0, 0.22, 0.44].forEach((at, i) => this.wood(n, at, 0.42 * [1, 0.45, 0.2][i])); break; } this.wood(step5(Math.min(this.step++, 7)), 0, 0.42); this.knock(170, 0, 0.4); break;
      // Soft wood, lower and quieter than what is right.
      case 'wrong': this.step = 0; this.note(220, 0, 0.16, 0.34, 'triangle', 205, 0.004, 900); this.note(165, 0.12, 0.26, 0.34, 'triangle', 150, 0.004, 800); this.knock(120, 0, 0.3); this.air(500, 260, 0.05, 0.2); break;
      case 'word': {
        this.step = 0; this.near = 1; const v = this.game ? RIGHT[this.game] : { bell: [[0, 0], [1, 0.07]] as [number, number][], sign: 0.14 };
        v.knock?.forEach(([hz, at]) => this.knock(hz, at, 0.5)); if (v.air) this.air(v.air[0], v.air[1], v.air[2], 0.3, v.air[3]);
        v.wood?.forEach(([n, at]) => this.wood(step5(n + up), at, 0.34)); v.bell?.forEach(([n, at], i) => this.bell(step5(n + up), at, 0.4, this.game === 'echo' ? 0.32 * 0.6 ** i : 0.28)); v.pluck?.forEach(([n, at]) => this.pluck(step5(n + up), at, 0.32));
        this.bell(step5(3 + up), v.sign, 0.4, 0.34); this.bell(step5(5 + up), v.sign + 0.09, 0.8, 0.38); break;
      }
      case 'lost': this.step = 0; [392, 349, 294].forEach((f, i) => this.note(f, i * 0.16, 0.34, 0.3, 'triangle', f, 0.01, 1400)); break;
      // Several in a row are never on the same note.
      case 'pop': { const k = [1, 1.19, 1.41][this.pops++ % 3]; this.note(260 * k, 0, 0.12, 0.3, 'sine', 620 * k); } this.air(900, 1600, 0.05, 0.12); break;
      case 'burst': this.air(2800, 900, 0.09, 0.8); this.note(190, 0, 0.09, 0.6, 'sine', 60); break;
      case 'coin': this.bell(1175, 0, 0.18, 0.16); this.bell(1568, 0.05, 0.2, 0.1); break;
      case 'hop': this.note(330, 0, 0.12, 0.14, 'sine', 480); this.air(700, 1300, 0.08, 0.08); break;
      case 'throw': this.air(500, 1700, 0.2, 0.22); break;
      case 'catch': this.knock(200, 0, 0.34); this.air(1200, 700, 0.03, 0.2); break;
      case 'land': this.knock(130, 0, 0.5); break;
      // Held breath: two soft beats.
      case 'heart': this.note(62, 0, 0.16, 0.9, 'sine', 46); this.note(58, 0.18, 0.2, 0.7, 'sine', 42); break;
      case 'breath': this.air(500, 1500, 0.2, 0.16, 0, 0.8); break;
      case 'caught': this.step = 0; this.note(520, 0, 0.4, 0.16, 'sawtooth', 110, 0.01, 1800); this.knock(110, 0.3, 0.3); break;
      case 'three': this.near = 1; this.wood(step5(0), 0, 0.36); break;
      case 'two': this.near = 1; this.wood(step5(2), 0, 0.36); break;
      case 'one': this.near = 1; this.wood(step5(3), 0, 0.36); break;
      case 'go': this.near = 1; this.bell(step5(5), 0, 0.5, 0.36); this.bell(step5(2), 0, 0.5, 0.2); break;
      // How it ends: all of it for three stars, a short warm phrase for one or two, and two soft notes when there is none.
      case 'end3': this.near = 1; [0, 2, 3, 5, 3, 5, 7].forEach((n, i) => { this.bell(step5(n), i * 0.13, i === 6 ? 1.4 : 0.6, 0.32); if (i % 2 === 0) this.pluck(step5(n - 5), i * 0.13, 0.26); }); [0, 2, 3].forEach((n) => this.bell(step5(n), 0.8, 1.4, 0.16)); break;
      case 'end1': this.near = 1; [0, 2, 3].forEach((n, i) => { this.bell(step5(n), i * 0.17, 0.9, 0.3); }); this.pluck(step5(-5), 0, 0.3); break;
      case 'end0': this.near = 1; [-1, 0].forEach((n, i) => this.pluck(step5(n), i * 0.32, 0.26)); break;
      case 'end': this.near = 1; [0, 2, 3, 5, 7].forEach((n, i) => this.bell(step5(n), i * 0.11, 0.9, 0.34)); break;
      // Two drums: a small light one, and a big one that is felt.
      case 'tok': this.note(430, 0, 0.13, 0.55, 'sine', 260); this.air(2600, 1400, 0.02, 0.4); break;
      case 'boom': this.note(150, 0, 0.42, 1.25, 'sine', 58); this.air(700, 200, 0.05, 0.5); break;
      case 'tock': this.note(620, 0, 0.045, 0.1, 'triangle', 480); this.air(2200, 1800, 0.012, 0.12); break;
      case 'splat': this.note(190, 0, 0.35, 0.9, 'sine', 45); this.air(1400, 260, 0.22, 0.8); [900, 700, 1100].forEach((f, i) => this.air(f, f * 0.6, 0.05, 0.2, 0.2 + i * 0.09, 4)); break;
      case 'shutter': this.air(4200, 3000, 0.02, 0.5); this.air(3000, 2200, 0.03, 0.4, 0.07); break;
      // A card sliding over the table.
      case 'card': this.air(2600, 900, 0.09, 0.22); this.knock(240, 0.06, 0.14); break;
      // Something falling in water: down, then drops coming back up.
      case 'splash': this.air(1600, 400, 0.24, 0.5); this.note(130, 0.03, 0.26, 0.5, 'sine', 60); [760, 980, 860].forEach((f, i) => this.note(f, 0.13 + i * 0.07, 0.07, 0.09, 'sine', f * 1.5)); break;
      case 'tick': this.wood(980, 0, 0.12); break;
    }
  }
}
