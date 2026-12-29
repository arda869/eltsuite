import { peakIndex, rangePeak, type PeakIndex } from '../lib/sound';
import { clipLen, type Clip } from '../lib/mix';

// The highest and lowest points of each raw sound, worked out once. A long sound takes many short turns, so the
// page stays smooth while it opens.
const known = new WeakMap<Float32Array, PeakIndex>();
const TURN = 128 * 8000;
export function sourcePeaks(x: Float32Array, done: (idx: PeakIndex) => void): () => void {
  const had = known.get(x);
  if (had) return done(had), () => {};
  if (x.length <= TURN * 4) { const idx = peakIndex(x); known.set(x, idx); done(idx); return () => {}; }
  const n = Math.ceil(x.length / 128), idx: PeakIndex = { block: 128, max: new Float32Array(n), min: new Float32Array(n) };
  let at = 0, timer = 0;
  const turn = () => {
    const part = peakIndex(x.subarray(at, at + TURN));
    idx.max.set(part.max, at / 128);
    idx.min.set(part.min, at / 128);
    at += TURN;
    if (at < x.length) timer = window.setTimeout(turn, 0);
    else known.set(x, idx), done(idx);
  };
  timer = window.setTimeout(turn, 0);
  return () => window.clearTimeout(timer);
}

// How loud each step of it is: its highest point, up or down. What finds a voice in a sound goes by this.
const louds = new WeakMap<PeakIndex, Float32Array>();
export const loudOf = (idx: PeakIndex) => {
  let y = louds.get(idx);
  if (!y) louds.set(idx, (y = idx.max.map((v, i) => Math.max(v, -idx.min[i]))));
  return y;
};

// The wave of a clip. y is the raw sound, drawn with the clip’s own trims, fades and volume; or, when done, the clip
// as its voice effect left it, which has its fades in it already.
export function drawWave(g: CanvasRenderingContext2D, o: { width: number; height: number; from: number; pps: number; rate: number; clip: Clip; y: Float32Array; idx: PeakIndex; done?: boolean }) {
  const { clip: c, rate, y, idx, done } = o;
  const mid = o.height / 2, spp = rate / o.pps;
  const start = done ? 0 : Math.max(0, Math.round(c.a * rate)), n = done ? y.length : Math.min(y.length - start, Math.round(clipLen(c) * rate));
  const fi = done ? 0 : c.fadeIn * rate, fo = done ? 0 : c.fadeOut * rate;
  for (let x = 0; x < o.width; x++) {
    const a = (o.from + x) * spp, b = Math.min(n, a + Math.max(1, spp));
    if (a >= n) break;
    let [lo, hi] = rangePeak(y, idx, start + a, start + b);
    const k = c.gain * (b < fi ? (b / fi) ** 2 : 1) * (a > n - fo ? ((n - a) / fo) ** 2 : 1);
    lo *= k;
    hi *= k;
    const y0 = mid - Math.min(1, hi) * (mid - 2), y1 = mid - Math.max(-1, lo) * (mid - 2);
    g.fillRect(x, y0, 1, Math.max(1, y1 - y0));
  }
}
