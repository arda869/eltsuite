// The same sound at another speed, with its pitch kept (WSOLA). It is laid out again in short overlapping pieces;
// each piece is taken from the place nearby that carries on best from the one before, so the wave stays whole.
export async function stretch(x: Float32Array, rate: number, speed: number, onProgress?: (p: number) => void): Promise<Float32Array> {
  const total = Math.round(x.length / speed);
  if (speed === 1 || !x.length) return x.slice();
  const H = Math.round(rate * 0.016) * 2, seek = Math.round(rate * 0.012); // pieces of 64 ms every 32 ms, looked for 12 ms each way
  const win = new Float32Array(H * 2).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / (H * 2)));
  const y = new Float32Array(total);
  const at = (i: number) => (i >= 0 && i < x.length ? x[i] : 0);
  // How alike the sound at p is to the sound at q, over one overlap.
  const alike = (p: number, q: number, by: number) => {
    let xy = 0, xx = 0;
    for (let i = 0; i < H; i += by) { const a = at(p + i), b = at(q + i); xy += a * b; xx += a * a; }
    return xx > 1e-9 ? xy / Math.sqrt(xx) : 0;
  };
  let from = -H;
  for (let o = -H, n = 0; o < total; o += H, n++) {
    if (n) {
      const want = Math.round(o * speed), on = from + H; // on: where the last piece would carry on by itself
      let best = want, score = -Infinity;
      for (let p = want - seek; p <= want + seek; p += 6) { const s = alike(p, on, 8); if (s > score) (score = s), (best = p); }
      const mid = best;
      score = -Infinity;
      for (let p = mid - 6; p <= mid + 6; p++) { const s = alike(p, on, 3); if (s > score) (score = s), (best = p); }
      from = best;
    }
    for (let i = Math.max(0, -o), e = Math.min(H * 2, total - o); i < e; i++) y[o + i] += at(from + i) * win[i];
    if (n % 200 === 199) { onProgress?.(Math.min(1, o / total)); await new Promise((r) => setTimeout(r, 0)); }
  }
  onProgress?.(1);
  return y;
}
