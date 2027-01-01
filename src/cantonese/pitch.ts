// The height of a voice, a hundred times a second, worked out on the device. Free of browser code, so test/cantonese tests it
// with made-up voices. Samples are numbers from -1 to 1, one channel.

export const HOP = 0.01;
const LOW = 50, HIGH = 480, WINDOW = 0.034;
/** hz: 0 where there is no pitch to hear. loud: in decibels. rough: there is a voice, but no steady pitch in it (a creaky one). */
export type Track = { hz: Float32Array; loud: Float32Array; rough: Uint8Array };

type Guess = { lag: number; fit: number };

/** Normalised correlation finds how far apart the waves are; the path through all the guesses keeps the voice from jumping an
 *  octave, as a single moment often seems to. */
export function pitchOf(given: Float32Array, rate: number): Track {
  // An open “aa” rings so high above a low voice that its waves stop looking alike while the pitch moves. Softer highs keep the
  // voice itself; how loud it is comes from the sound as it was.
  const x = new Float32Array(given.length), soft = 1 - Math.exp((-2 * Math.PI * 500) / rate);
  for (let i = 0, a = 0, b = 0; i < x.length; i++) { a += soft * (given[i] - a); b += soft * (a - b); x[i] = b; }
  const hop = Math.round(rate * HOP), win = Math.round(rate * WINDOW), from = Math.floor(rate / HIGH), to = Math.ceil(rate / LOW);
  const n = Math.max(0, Math.floor((x.length - win - to) / hop)), hz = new Float32Array(n), loud = new Float32Array(n), rough = new Uint8Array(n);
  const guesses: Guess[][] = [], r = new Float32Array(to + 2);
  let top = -120;
  for (let f = 0; f < n; f++) {
    const at = f * hop;
    let mean = 0, e0 = 0;
    for (let i = 0; i < win; i++) mean += x[at + i];
    mean /= win;
    for (let i = 0; i < win; i++) e0 += (x[at + i] - mean) ** 2;
    let whole = 0, power = 0;
    for (let i = 0; i < win; i++) whole += given[at + i];
    whole /= win;
    for (let i = 0; i < win; i++) power += (given[at + i] - whole) ** 2;
    loud[f] = 10 * Math.log10(power / win + 1e-12);
    top = Math.max(top, loud[f]);
    guesses.push([]);
    if (loud[f] < -62) continue;
    let e1 = 0;
    for (let i = 0; i < win; i++) e1 += (x[at + from + i] - mean) ** 2;
    for (let lag = from; lag <= to; lag++) {
      let s = 0;
      for (let i = 0; i < win; i++) s += (x[at + i] - mean) * (x[at + lag + i] - mean);
      r[lag] = s / Math.sqrt(e0 * e1 + 1e-12);
      e1 += ((x[at + lag + win] ?? 0) - mean) ** 2 - (x[at + lag] - mean) ** 2;
    }
    const all: Guess[] = [];
    for (let lag = from + 1; lag < to; lag++) if (r[lag] > 0.45 && r[lag] >= r[lag - 1] && r[lag] > r[lag + 1]) {
      const a = r[lag - 1], b = r[lag], c = r[lag + 1], off = (a - c) / (2 * (a - 2 * b + c) || 1);
      all.push({ lag: lag + off, fit: b });
    }
    // Twice as far apart fits as well for any steady wave, so the shorter one is a little likelier.
    guesses[f] = all.map((g) => ({ ...g, fit: g.fit - 0.06 * Math.log2(g.lag / from) })).sort((a, b) => b.fit - a.fit).slice(0, 6);
  }
  // The likeliest path. Place 0 is “no pitch”.
  const NONE = 0.52, CHANGE = 0.16;
  let cost = [0];
  const back: number[][] = [];
  for (let f = 0; f < n; f++) {
    const now = guesses[f], was = f ? guesses[f - 1] : [], quiet = loud[f] < top - 34, next: number[] = [], prev: number[] = [];
    for (let k = 0; k <= now.length; k++) {
      let best = Infinity, by = 0;
      for (let j = 0; j < cost.length; j++) {
        const step = k && j ? Math.abs(Math.log2(now[k - 1].lag / was[j - 1].lag)) * 2.2 : k || j ? CHANGE : 0;
        if (cost[j] + step < best) { best = cost[j] + step; by = j; }
      }
      next.push(best + (k ? 1 - now[k - 1].fit + (quiet ? 0.5 : 0) : NONE)); prev.push(by);
    }
    cost = next; back.push(prev);
  }
  let k = cost.indexOf(Math.min(...cost));
  for (let f = n - 1; f >= 0; f--) { if (k) hz[f] = rate / guesses[f][k - 1].lag; else if (loud[f] > Math.max(top - 28, -55)) rough[f] = 1; k = back[f][k]; }
  return { hz, loud, rough };
}

// ------------------------------------------------------------------ the sound of each moment, to line two recordings up

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) for (let j = 0, cr = 1, ci = 0; j < len / 2; j++) {
      const p = i + j, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
    }
  }
}
const BANDS = 18;
/** What each moment sounds like: how strong the voice is in eighteen bands, against its own average, and how that is changing.
 *  Two people saying the same syllable are near each other in this, whatever the height of their voices. */
export function soundOf(x: Float32Array, rate: number): Float32Array[] {
  const size = 512, hop = Math.round(rate * HOP), n = Math.max(0, Math.floor((x.length - size) / hop));
  const mel = (h: number) => 2595 * Math.log10(1 + h / 700), hz = (m: number) => 700 * (10 ** (m / 2595) - 1), low = mel(150), high = mel(Math.min(6500, rate / 2));
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => (hz(low + ((high - low) * i) / (BANDS + 1)) * size) / rate);
  const rows: Float32Array[] = [], re = new Float32Array(size), im = new Float32Array(size);
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < size; i++) { re[i] = (x[f * hop + i] - 0.95 * (x[f * hop + i - 1] ?? 0)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)); im[i] = 0; }
    fft(re, im);
    const row = new Float32Array(BANDS);
    for (let b = 0; b < BANDS; b++) {
      const l = edges[b], c = edges[b + 1], h = edges[b + 2];
      let s = 1e-7;
      for (let k = Math.max(1, Math.floor(l)); k <= Math.min(size / 2, Math.ceil(h)); k++) { const w = k < c ? (k - l) / (c - l) : (h - k) / (h - c); if (w > 0) s += w * (re[k] ** 2 + im[k] ** 2); }
      row[b] = Math.log(s);
    }
    rows.push(row);
  }
  let most = -Infinity;
  for (const r of rows) most = Math.max(most, r.reduce((s, v) => s + v, 0) / BANDS);
  const mean = new Float32Array(BANDS);
  // Silence is level with the floor, so a noisy room and a quiet one look alike.
  for (const r of rows) for (let b = 0; b < BANDS; b++) { r[b] = Math.max(r[b], most - 7); mean[b] += r[b] / rows.length; }
  const plain = rows.map((r) => r.map((v, b) => v - mean[b]));
  return plain.map((r, f) => {
    const out = new Float32Array(BANDS * 2), a = plain[Math.max(0, f - 3)], c = plain[Math.min(rows.length - 1, f + 3)];
    for (let b = 0; b < BANDS; b++) { out[b] = r[b]; out[BANDS + b] = (c[b] - a[b]) * 0.7; }
    return out;
  });
}

/** Dynamic time warping: for each moment of `a`, the moment of `b` where the same thing is said. */
export function lineUp(a: Float32Array[], b: Float32Array[]): Float32Array {
  const n = a.length, m = b.length, map = new Float32Array(n);
  if (!n || !m) return map;
  const cost = new Float32Array(n * m), way = new Uint8Array(n * m);
  const far = (p: Float32Array, q: Float32Array) => { let s = 0; for (let i = 0; i < p.length; i++) s += (p[i] - q[i]) ** 2; return Math.sqrt(s); };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const d = far(a[i], b[j]), at = i * m + j;
    if (!i && !j) { cost[at] = d; continue; }
    const diag = i && j ? cost[at - m - 1] : Infinity, up = i ? cost[at - m] + d * 0.25 : Infinity, left = j ? cost[at - 1] + d * 0.25 : Infinity;
    const best = Math.min(diag, up, left);
    cost[at] = best + d; way[at] = best === diag ? 0 : best === up ? 1 : 2;
  }
  const sum = new Float32Array(n), count = new Float32Array(n);
  for (let i = n - 1, j = m - 1; ;) { sum[i] += j; count[i]++; if (!i && !j) break; const w = way[i * m + j]; if (w === 0) { i--; j--; } else if (w === 1) i--; else j--; }
  for (let i = 0; i < n; i++) map[i] = sum[i] / count[i];
  return map;
}
