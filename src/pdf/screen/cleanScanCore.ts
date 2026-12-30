// A photo or scan of a page made ready to print: the desk cut off, the page straightened, shadows and
// grey taken away. Our own arithmetic on the picture's dots, in the browser; the page goes nowhere.
export type Pic = { data: Uint8ClampedArray; width: number; height: number; /** dots that were outside the photo */ blank?: number[] };
export type Clean = { straighten: boolean; light: boolean; cut: boolean };
type P = [number, number];
/** lean: degrees clockwise. corners: the page in the picture (parts of its size), from the top left, clockwise. */
export type Found = { lean: number; corners: [P, P, P, P]; edges: number; grey: boolean };

const lum = (d: Uint8ClampedArray, k: number) => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
const middle = (l: number[], at = 0.5) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * at))] ?? 0; };
// The picture small and grey, each dot the mean of those it stands for.
function small(p: Pic, wide: number) {
  const k = Math.max(1, p.width / wide), w = Math.floor(p.width / k), h = Math.floor(p.height / k), g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let yy = Math.floor(y * k); yy < Math.floor((y + 1) * k); yy++) for (let xx = Math.floor(x * k); xx < Math.floor((x + 1) * k); xx++) { s += lum(p.data, (yy * p.width + xx) * 4); n++; }
    g[y * w + x] = s / n;
  }
  return { g, w, h };
}
// How far the rows of ink lean: turned the right way, ink falls in the fewest rows.
function leanOf({ g, w, h }: { g: Float32Array; w: number; h: number }): number {
  const ink: [number, number, number][] = [], r = Math.max(4, Math.round(w / 50));
  for (let y = 2; y < h - 2; y++) for (let x = r; x < w - r; x++) {
    // Darker than what is around it, so a shadow isn't ink; and well inside, so the desk isn't either.
    if (x < w * 0.12 || x > w * 0.88 || y < h * 0.06 || y > h * 0.94) continue;
    const v = g[y * w + x], near = Math.max(g[y * w + x - r], g[y * w + x + r], g[Math.max(0, y - r) * w + x], g[Math.min(h - 1, y + r) * w + x]);
    if (near - v > 28) ink.push([x - w / 2, y - h / 2, near - v]);
  }
  if (ink.length < 200) return 0;
  const score = (deg: number) => { const s = Math.sin((deg * Math.PI) / 180), c = Math.cos((deg * Math.PI) / 180), rows = new Float32Array(h * 2 + 4); for (const [x, y, v] of ink) { const at = y * c - x * s + h, i = Math.floor(at); rows[i] += v * (1 - at + i); rows[i + 1] += v * (at - i); } let t = 0; for (let i = 1; i < rows.length; i++) t += (rows[i] - rows[i - 1]) ** 2; return t; };
  let best = 0, top = score(0) * 1.02;
  for (let a = -12; a <= 12; a += 0.5) { const v = score(a); if (v > top) { top = v; best = a; } }
  for (let a = best - 0.5; a <= best + 0.5; a += 0.1) { const v = score(a); if (v > top) { top = v; best = a; } }
  return Math.round(best * 10) / 10;
}
// One side of the page: where dark desk becomes paper, row by row, and the straight line through that.
type Line = { at: number; slope: number }; // across = at + slope * along
function edge(get: (across: number, along: number) => number, across: number, along: number): Line | null {
  const pts: P[] = [], far = Math.floor(across * 0.3), skip = Math.round(along * 0.03);
  for (let t = skip; t < along - skip; t += Math.max(1, Math.round(along / 160))) {
    const inside: number[] = [];
    for (let k = Math.floor(across * 0.1); k < across * 0.55; k++) inside.push(get(k, t));
    const paper = middle(inside, 0.8), desk = (get(0, t) + get(1, t) + get(2, t)) / 3;
    if (desk > paper * 0.8) continue;
    const half = (desk + paper) / 2;
    // An edge is a step. A shadow by the spine is a slope, and stays for the light to put right.
    for (let k = 2; k < far; k++) if (get(k, t) > half && get(k + 1, t) > half && get(k + 2, t) > half) { if (get(k + 2, t) - get(Math.max(0, k - 3), t) > (paper - desk) * 0.4) pts.push([t, k]); break; }
  }
  if (pts.length < 16) return null;
  let best: { line: Line; n: number } | null = null;
  for (let a = 0; a < pts.length; a += Math.max(1, Math.floor(pts.length / 24))) for (let b = a + Math.ceil(pts.length / 5); b < pts.length; b += Math.max(1, Math.floor(pts.length / 24))) {
    const slope = (pts[b][1] - pts[a][1]) / (pts[b][0] - pts[a][0]), at = pts[a][1] - slope * pts[a][0];
    if (Math.abs(slope) > 0.25) continue;
    const n = pts.reduce((s, [t, k]) => s + Number(Math.abs(k - at - slope * t) < 1.5), 0);
    if (!best || n > best.n) best = { line: { at, slope }, n };
  }
  // A real edge is straight: most of what was found lies on it. A picture or a box on the page doesn't.
  return best && best.n > pts.length * 0.6 && best.n >= 14 ? best.line : null;
}
export function look(p: Pic): Found {
  const s = small(p, 420), { g, w, h } = s, lean = leanOf(s), tilt = Math.tan((lean * Math.PI) / 180);
  const left = edge((k, t) => g[t * w + k], w, h), right = edge((k, t) => g[t * w + w - 1 - k], w, h), top = edge((k, t) => g[k * w + t], h, w), foot = edge((k, t) => g[(h - 1 - k) * w + t], h, w);
  // A side with no edge in the picture: the picture's own side, leaning with the words.
  const inset = 1.5, up = (l: Line | null, end: number, dir: 1 | -1) => (y: number) => (l ? (dir === 1 ? l.at + inset + l.slope * y : end - 1 - l.at - inset - l.slope * y) : (dir === 1 ? Math.max(0, h * tilt) : end - Math.max(0, -h * tilt)) - tilt * y);
  const over = (l: Line | null, end: number, dir: 1 | -1) => (x: number) => (l ? (dir === 1 ? l.at + inset + l.slope * x : end - 1 - l.at - inset - l.slope * x) : (dir === 1 ? Math.max(0, -w * tilt) : end - Math.max(0, w * tilt)) + tilt * x);
  const L = up(left, w, 1), R = up(right, w, -1), T = over(top, h, 1), F = over(foot, h, -1);
  const meet = (across: (y: number) => number, down: (x: number) => number): P => { let x = across(0), y = 0; for (let i = 0; i < 12; i++) { y = down(x); x = across(y); } return [x / w, y / h]; };
  const inside = Array.from(g).filter((_, i) => { const x = i % w, y = Math.floor(i / w); return x > w * 0.15 && x < w * 0.85 && y > h * 0.1 && y < h * 0.9; });
  return { lean, corners: [meet(L, T), meet(R, T), meet(R, F), meet(L, F)], edges: [left, right, top, foot].filter(Boolean).length, grey: middle(inside, 0.75) < 238 };
}
// Eight numbers that take a point of the new page to its place in the picture.
function carry(to: P[], from: P[]): number[] {
  const m = to.flatMap(([x, y], i) => { const [u, v] = from[i]; return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]; });
  for (let c = 0; c < 8; c++) {
    let r = c; for (let i = c + 1; i < 8; i++) if (Math.abs(m[i][c]) > Math.abs(m[r][c])) r = i;
    [m[c], m[r]] = [m[r], m[c]];
    for (let i = 0; i < 8; i++) if (i !== c) { const f = m[i][c] / m[c][c]; for (let j = c; j < 9; j++) m[i][j] -= f * m[c][j]; }
  }
  return m.map((row, i) => row[8] / row[i]);
}
// The size of the new page: its own shape, and exactly A4 or Letter when it is nearly that.
export function newSize(corners: P[], wide: number, high: number): { w: number; h: number } {
  const d = (a: P, b: P) => Math.hypot((a[0] - b[0]) * wide, (a[1] - b[1]) * high);
  const w = (d(corners[0], corners[1]) + d(corners[3], corners[2])) / 2, h = (d(corners[1], corners[2]) + d(corners[0], corners[3])) / 2;
  for (const r of [Math.SQRT2, 11 / 8.5]) for (const k of [r, 1 / r]) if (Math.abs(h / w / k - 1) < 0.045) return { w, h: w * k };
  return { w, h };
}
function warp(p: Pic, f: Found, o: Clean): Pic {
  const { width: W, height: H } = p, turn = (f.lean * Math.PI) / 180;
  let from: P[];
  if (o.cut && o.straighten) from = f.corners.map(([x, y]) => [x * W, y * H]);
  else if (o.cut) { const c = f.corners, x0 = Math.max(0, c[0][0], c[3][0]) * W, x1 = Math.min(1, c[1][0], c[2][0]) * W, y0 = Math.max(0, c[0][1], c[1][1]) * H, y1 = Math.min(1, c[2][1], c[3][1]) * H; from = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  else if (o.straighten && f.lean) from = ([[0, 0], [W, 0], [W, H], [0, H]] as P[]).map(([x, y]) => [W / 2 + (x - W / 2) * Math.cos(turn) - (y - H / 2) * Math.sin(turn), H / 2 + (x - W / 2) * Math.sin(turn) + (y - H / 2) * Math.cos(turn)]);
  else return { data: new Uint8ClampedArray(p.data), width: W, height: H };
  const s = o.cut ? newSize(from.map(([x, y]) => [x / W, y / H]), W, H) : { w: W, h: H }, w = Math.max(8, Math.round(s.w)), h = Math.max(8, Math.round(s.h)), m = carry([[0, 0], [w, 0], [w, h], [0, h]], from), out = new Uint8ClampedArray(w * h * 4).fill(255), blank: number[] = [], d = p.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = m[6] * (x + 0.5) + m[7] * (y + 0.5) + 1, u = (m[0] * (x + 0.5) + m[1] * (y + 0.5) + m[2]) / z - 0.5, v = (m[3] * (x + 0.5) + m[4] * (y + 0.5) + m[5]) / z - 0.5, x0 = Math.floor(u), y0 = Math.floor(v);
    // A corner that was outside the photo is blank; the light is judged better when it is as dark as what is next to it.
    if (x0 < -1 || y0 < -1 || x0 >= W || y0 >= H) { if (!o.light) continue; blank.push((y * w + x) * 4); }
    const near = (q: number, end: number) => Math.max(0, Math.min(end - 1, q)), a = near(x0, W), b = near(x0 + 1, W), c = near(y0, H) * W, e = near(y0 + 1, H) * W, fx = u - x0, fy = v - y0, k = (y * w + x) * 4;
    for (let j = 0; j < 3; j++) out[k + j] = (d[(c + a) * 4 + j] * (1 - fx) + d[(c + b) * 4 + j] * fx) * (1 - fy) + (d[(e + a) * 4 + j] * (1 - fx) + d[(e + b) * 4 + j] * fx) * fy;
  }
  return { data: out, width: w, height: h, blank };
}
// The light on the paper, without what is printed on it: a smooth surface through the brightest parts,
// so a shadow goes and a picture's own greys stay. Ink becomes black, paper white, colours keep.
function evenLight(p: Pic) {
  const { data: d, width: W, height: H } = p, n = 48, m = Math.max(8, Math.round((n * H) / W)), pts: { x: number; y: number; v: number }[] = [], tint: [number[], number[], number[]] = [[], [], []];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const vs: [number, number][] = [], x0 = Math.floor((i * W) / n), x1 = Math.floor(((i + 1) * W) / n), y0 = Math.floor((j * H) / m), y1 = Math.floor(((j + 1) * H) / m), st = Math.max(1, Math.floor((x1 - x0) / 10));
    for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const k = (y * W + x) * 4; vs.push([lum(d, k), k]); }
    vs.sort((a, b) => a[0] - b[0]);
    const [v, k] = vs[Math.floor(vs.length * 0.8)] ?? [255, 0];
    pts.push({ x: (2 * (i + 0.5)) / n - 1, y: (2 * (j + 0.5)) / m - 1, v });
    if (v > 60) for (let c = 0; c < 3; c++) tint[c].push(d[k + c] / v);
  }
  const DEG = 5, C = (x: number) => { const t = [1, x]; for (let i = 2; i <= DEG; i++) t.push(2 * x * t[i - 1] - t[i - 2]); return t; };
  const basis = (x: number, y: number) => { const a = C(x), b = C(y), o: number[] = []; for (let i = 0; i <= DEG; i++) for (let j = 0; i + j <= DEG; j++) o.push(a[i] * b[j]); return o; };
  const B = pts.map((q) => basis(q.x, q.y)), N = B[0].length;
  let fit = new Array<number>(N).fill(0); fit[0] = middle(pts.map((q) => q.v), 0.7);
  for (let round = 0; round < 9; round++) {
    const A = Array.from({ length: N }, () => new Array<number>(N + 1).fill(0));
    pts.forEach((q, i) => { const off = q.v - B[i].reduce((s, b, k) => s + b * fit[k], 0), wt = off < 0 ? Math.exp(-((off / 14) ** 2)) + 1e-4 : 1 / (1 + (off / 40) ** 2); for (let r = 0; r < N; r++) { for (let c = 0; c < N; c++) A[r][c] += wt * B[i][r] * B[i][c]; A[r][N] += wt * B[i][r] * q.v; } });
    for (let r = 0; r < N; r++) A[r][r] += 0.02;
    for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= N; k++) A[r][k] -= f * A[c][k]; }
    fit = A.map((row, i) => row[N] / row[i]);
  }
  const cast = tint.map((t) => Math.max(0.6, Math.min(1.4, middle(t) || 1))), cols = Array.from({ length: W }, (_, x) => C((2 * (x + 0.5)) / W - 1)), LO = 0.22, HI = 0.93;
  for (let y = 0; y < H; y++) {
    // One row at a time: the surface along it is a curve in x alone.
    const b = C((2 * (y + 0.5)) / H - 1), row = new Array<number>(DEG + 1).fill(0);
    for (let i = 0, k = 0; i <= DEG; i++) for (let j = 0; i + j <= DEG; j++, k++) row[i] += fit[k] * b[j];
    for (let x = 0; x < W; x++) {
      let paper = 0; for (let i = 0; i <= DEG; i++) paper += row[i] * cols[x][i];
      paper = Math.max(40, Math.min(255, paper));
      const k = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) d[k + c] = 255 * ((d[k + c] / (paper * cast[c]) - LO) / (HI - LO));
    }
  }
}
export function cleaned(p: Pic, f: Found, o: Clean): Pic { const out = warp(p, f, o); if (o.light) { evenLight(out); for (const k of out.blank ?? []) out.data.fill(255, k, k + 3); } return out; }
