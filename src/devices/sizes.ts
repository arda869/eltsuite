// The devices, and how several share the space. Sizes are of the page inside, in CSS px, as on the real thing.
export type Kind = 'phone' | 'tablet' | 'laptop';
export type Shape = { kind: Kind; turned?: boolean };
export type Place = { x: number; y: number; w: number; h: number; scale: number };
const PAGE: Record<Kind, [number, number]> = { phone: [390, 844], tablet: [820, 1180], laptop: [1366, 768] };
/** The frame round the page, before it is made smaller. */
export const RIM: Record<Kind, number> = { phone: 7, tablet: 9, laptop: 8 };
/** A small screen is held near: it keeps more of its size than a laptop when room is short. */
const NEAR: Record<Kind, number> = { phone: 1.45, tablet: 1, laptop: 0.92 };
export const HEAD = 44, GAP = 24;

export const pageOf = (s: Shape): [number, number] => { const [w, h] = PAGE[s.kind]; return s.turned && s.kind !== 'laptop' ? [h, w] : [w, h]; };
const whole = (s: Shape): [number, number] => { const [w, h] = pageOf(s), r = RIM[s.kind] * 2; return [w + r, h + r]; };

function rowsOf(n: number, rows: number) {
  const out: number[][] = Array.from({ length: rows }, () => []);
  for (let i = 0; i < n; i++) out[Math.floor((i * rows) / n)].push(i);
  return out;
}
/** Where each device goes, as large as they can all be: side by side, in more rows when that shows them larger. */
export function layOut(shapes: Shape[], width: number, height: number): Place[] {
  let best: { least: number; places: Place[] } | null = null;
  for (let n = 1; n <= Math.min(3, shapes.length); n++) {
    const rows = rowsOf(shapes.length, n), tall = (height - GAP * (n - 1)) / n - HEAD, places: Place[] = [];
    if (tall < 80) continue;
    let least = Infinity;
    rows.forEach((row, r) => {
      const room = width - GAP * (row.length - 1), most = row.map((i) => Math.min(1, tall / whole(shapes[i])[1]));
      let lo = 0, hi = 2;
      const at = (s: number) => row.map((i, k) => Math.min(s * NEAR[shapes[i].kind], most[k]));
      for (let k = 0; k < 24; k++) { const s = (lo + hi) / 2; if (row.reduce((sum, i, j) => sum + whole(shapes[i])[0] * at(s)[j], 0) <= room) lo = s; else hi = s; }
      const scales = at(lo), widths = row.map((i, k) => whole(shapes[i])[0] * scales[k]);
      let x = (width - widths.reduce((a, b) => a + b, 0) - GAP * (row.length - 1)) / 2;
      const high = Math.max(...row.map((i, k) => whole(shapes[i])[1] * scales[k]));
      row.forEach((i, k) => {
        least = Math.min(least, scales[k] / NEAR[shapes[i].kind]);
        places[i] = { x, y: r * (tall + HEAD + GAP) + Math.min(24, Math.max(0, (tall - high) / 2)), w: widths[k], h: whole(shapes[i])[1] * scales[k], scale: scales[k] };
        x += widths[k] + GAP;
      });
    });
    if (!best || least > best.least * 1.08) best = { least, places };
  }
  return best?.places ?? shapes.map(() => ({ x: 0, y: 0, w: 0, h: 0, scale: 0.1 }));
}
