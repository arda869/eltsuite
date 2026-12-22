// How loud a voice sounds, measured the standard way (ITU-R BS.1770): the sound is weighted as the ear hears it,
// taken in 400 ms blocks every 100 ms, and the quiet blocks are left out. The answer is in LUFS.

export const SPEECH_LUFS = -16; // where “Even out voices” brings each voice
const MOST_DB = 24; // a very quiet track is not lifted further than this: it would be mostly noise

export class LoudnessMeter {
  private s = new Float64Array(8);
  private k: number[];
  private step: number;
  private at = 0;
  private sum = 0;
  private quarters: number[] = [];
  constructor(rate: number) {
    let K = Math.tan((Math.PI * 1681.974450955533) / rate);
    const Q = 0.7071752369554196, V = 10 ** (3.999843853973347 / 20), Vb = V ** 0.4996667741545416;
    let a0 = 1 + K / Q + K * K;
    const shelf = [(V + (Vb * K) / Q + K * K) / a0, (2 * (K * K - V)) / a0, (V - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
    K = Math.tan((Math.PI * 38.13547087602444) / rate);
    const q = 0.5003270373238773;
    a0 = 1 + K / q + K * K;
    this.k = [...shelf, (2 * (K * K - 1)) / a0, (1 - K / q + K * K) / a0];
    this.step = Math.round(rate / 10);
  }
  push(x: Float32Array) {
    const [b0, b1, b2, a1, a2, c1, c2] = this.k;
    let [x1, x2, y1, y2, u1, u2, v1, v2] = this.s;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      const z = y - 2 * u1 + u2 - c1 * v1 - c2 * v2;
      u2 = u1; u1 = y; v2 = v1; v1 = z;
      this.sum += z * z;
      if (++this.at === this.step) this.quarters.push(this.sum), (this.at = 0), (this.sum = 0);
    }
    this.s.set([x1, x2, y1, y2, u1, u2, v1, v2]);
  }
  // null: too short or too quiet to say.
  value(): number | null {
    const q = this.quarters, blocks: number[] = [];
    for (let i = 3; i < q.length; i++) blocks.push((q[i - 3] + q[i - 2] + q[i - 1] + q[i]) / (4 * this.step));
    const lufs = (m: number) => -0.691 + 10 * Math.log10(m);
    const mean = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length;
    const heard = blocks.filter((m) => m > 0 && lufs(m) > -70);
    if (!heard.length) return null;
    const gate = lufs(mean(heard)) - 10;
    return lufs(mean(heard.filter((m) => lufs(m) > gate)));
  }
}

export function loudness(x: Float32Array, rate: number): number | null {
  const m = new LoudnessMeter(rate);
  m.push(x);
  return m.value();
}
// The level that brings a voice measured at this loudness to where voices sit.
export const evenGain = (lufs: number | null) => (lufs === null ? 1 : 10 ** (Math.max(-MOST_DB, Math.min(MOST_DB, SPEECH_LUFS - lufs)) / 20));
