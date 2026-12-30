// The devices, and how several share the space. Sizes are of the page inside, in CSS px, as on the real thing.
export type Kind = 'phone' | 'tablet' | 'laptop';
export type Shape = { kind: Kind; turned?: boolean };
export type Place = { x: number; y: number; w: number; h: number; scale: number };
const PAGE: Record<Kind, [number, number]> = { phone: [390, 844], tablet: [820, 1180], laptop: [1366, 768] };
/** The frame round the page, before it is made smaller. */
export const RIM: Record<Kind, number> = { phone: 7, tablet: 9, laptop: 8 };
/** The least size at which the words on each can still be read. They share the space by it, and past it the row scrolls. */
const LEAST: Record<Kind, number> = { phone: 0.6, tablet: 0.5, laptop: 0.5 };
export const HEAD = 40, GAP = 24;

export const pageOf = (s: Shape): [number, number] => { const [w, h] = PAGE[s.kind]; return s.turned && s.kind !== 'laptop' ? [h, w] : [w, h]; };
const whole = (s: Shape): [number, number] => { const [w, h] = pageOf(s), r = RIM[s.kind] * 2; return [w + r, h + r]; };

function rowsOf(n: number, rows: number) {
  const out: number[][] = Array.from({ length: rows }, () => []);
  for (let i = 0; i < n; i++) out[Math.floor((i * rows) / n)].push(i);
  return out;
}
/** Where each device goes, as large as they can all be: side by side, in more rows when that shows them larger. When
 *  they would be too small to read, they stand in one row that is wider than the space, and scrolls. */
export function layOut(shapes: Shape[], width: number, height: number): { places: Place[]; wide: number } {
  let best: { least: number; places: Place[] } | null = null;
  for (let n = 1; n <= Math.min(3, shapes.length); n++) {
    const tall = (height - GAP * (n - 1)) / n - HEAD - 6, places: Place[] = [];
    if (tall < 80) continue;
    let least = Infinity;
    rowsOf(shapes.length, n).forEach((row, r) => {
      const room = width - GAP * (row.length - 1), most = row.map((i) => Math.min(1, tall / whole(shapes[i])[1]));
      const at = (s: number) => row.map((i, k) => Math.min(s * LEAST[shapes[i].kind], most[k]));
      let lo = 0, hi = 2;
      for (let k = 0; k < 24; k++) { const s = (lo + hi) / 2; if (row.reduce((sum, i, j) => sum + whole(shapes[i])[0] * at(s)[j], 0) <= room) lo = s; else hi = s; }
      const scales = at(lo), left = (width - row.reduce((sum, i, k) => sum + whole(shapes[i])[0] * scales[k], GAP * (row.length - 1))) / 2;
      put(places, shapes, row, scales, left, r * (tall + HEAD + GAP));
      row.forEach((i, k) => { least = Math.min(least, scales[k] / LEAST[shapes[i].kind]); });
    });
    if (!best || least > best.least * 1.08) best = { least, places };
  }
  if (best && (best.least >= 0.94 || shapes.length === 1)) return { places: best.places, wide: width };
  const places: Place[] = [], tall = height - HEAD - 18; // the bar to scroll with
  const wide = put(places, shapes, shapes.map((_, i) => i), shapes.map((s) => Math.max(0.2, Math.min(1.1 * LEAST[s.kind], tall / whole(s)[1]))), 0, 0);
  return { places, wide };
}
function put(places: Place[], shapes: Shape[], row: number[], scales: number[], x: number, y: number) {
  row.forEach((i, k) => { const [w, h] = whole(shapes[i]); places[i] = { x, y, w: w * scales[k], h: h * scales[k], scale: scales[k] }; x += w * scales[k] + GAP; });
  return x - GAP;
}
