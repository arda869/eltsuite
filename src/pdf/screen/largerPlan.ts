// Larger print on A4: a page is cut only where it is white, its columns are read one after the other,
// and the pieces are set again on more pages. Only numbers here, in points; larger.ts reads and draws.
export type Mask = { w: number; h: number; on: Uint8Array }; // one place for each point of the page
export type Row = { y: number; h: number; gap: number }; // a line, a picture or a box that is never cut · gap: the white above it
export type Part = { x: number; w: number; rows: Row[] }; // a column, or something across the page
export type Set1 = { page: number; x: number; y: number; k: number; from: { x: number; y: number; w: number; h: number } };
export type Sheets = { sets: Set1[]; pages: number; least: number }; // least: the smallest any piece came out, against the page
const GUTTER = 9, TALL = 160, EDGE = 28, FOOT = 16, BETWEEN = 22;

export function partsOf(m: Mask): Part[] {
  const sum = new Uint32Array((m.w + 1) * (m.h + 1));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) sum[(y + 1) * (m.w + 1) + x + 1] = m.on[y * m.w + x] + sum[y * (m.w + 1) + x + 1] + sum[(y + 1) * (m.w + 1) + x] - sum[y * (m.w + 1) + x];
  const ink = (x0: number, y0: number, x1: number, y1: number) => sum[y1 * (m.w + 1) + x1] - sum[y0 * (m.w + 1) + x1] - sum[y1 * (m.w + 1) + x0] + sum[y0 * (m.w + 1) + x0];
  const trim = (x0: number, x1: number, y0: number, y1: number): [number, number] => { while (x0 < x1 && !ink(x0, y0, x0 + 1, y1)) x0++; while (x1 > x0 && !ink(x1 - 1, y0, x1, y1)) x1--; return [x0, x1]; };
  const rows = (x0: number, x1: number, y0: number, y1: number) => {
    const out: [number, number][] = [];
    for (let y = y0; y < y1; y++) if (ink(x0, y, x1, y + 1)) { const l = out[out.length - 1]; if (l && y - l[1] < 2) l[1] = y + 1; else out.push([y, y + 1]); }
    return out;
  };
  const gutter = (x0: number, x1: number, y0: number, y1: number): [number, number] | null => {
    [x0, x1] = trim(x0, x1, y0, y1);
    let best: [number, number] | null = null, from = -1;
    for (let x = x0; x <= x1; x++) {
      if (x < x1 && !ink(x, y0, x + 1, y1)) { if (from < 0) from = x; continue; }
      if (from >= 0 && x - from >= GUTTER && from - x0 >= 0.25 * (x1 - x0) && x1 - x >= 0.25 * (x1 - x0) && (!best || x - from > best[1] - best[0])) best = [from, x];
      from = -1;
    }
    return best;
  };
  const out: Part[] = [];
  const cut = (ax: number, bx: number, y0: number, y1: number, deep: number) => {
    const [x0, x1] = trim(ax, bx, y0, y1), all = rows(x0, x1, y0, y1);
    let held: Row[] = [], end = y0;
    const flush = () => { if (held.length) out.push({ x: x0, w: x1 - x0, rows: held }); held = []; };
    for (let i = 0; i < all.length; i++) {
      let j = deep < 2 ? all.length - 1 : -1, g: [number, number] | null = null;
      for (; j >= i && all[j][1] - all[i][0] >= TALL; j--) if ((g = gutter(x0, x1, all[i][0], all[j][1]))) break;
      if (g) { flush(); cut(x0, g[0], all[i][0], all[j][1], deep + 1); cut(g[1], x1, all[i][0], all[j][1], deep + 1); end = all[j][1]; i = j; continue; }
      held.push({ y: all[i][0], h: all[i][1] - all[i][0], gap: all[i][0] - end }); end = all[i][1];
    }
    flush();
  };
  cut(0, m.w, 0, m.h, 0);
  return out;
}
/** The page's own foot (a page number, the unit): the new pages are numbered again. */
export function withoutFoot(m: Mask): Mask {
  const full = (y: number) => { for (let x = 0; x < m.w; x++) if (m.on[y * m.w + x]) return true; return false; };
  let b = m.h; while (b > 0 && !full(b - 1)) b--;
  let a = b; while (a > 0 && full(a - 1)) a--;
  let c = a; while (c > 0 && !full(c - 1)) c--;
  if (b - a > 14 || a < m.h - 64 || a - c < 20 || !c) return m;
  const on = m.on.slice(); on.fill(0, a * m.w);
  return { ...m, on };
}

// How good a place this is to go on to the next column: a wide white, but not just under a heading.
// A heading is one row with more white over it than under it, or with wide white on both sides.
const worth = (rows: Row[], i: number) => {
  const over = rows[i - 1].gap, here = rows[i].gap, under = rows[i + 1]?.gap ?? here;
  return i > 1 && (over >= 1.25 * here || (over >= 0.6 * here && here >= 1.3 * under)) ? 0 : here;
};
export function layOut(parts: Part[], k: number, W: number, H: number): Sheets {
  const right = W - 2 * EDGE, foot = H - EDGE - FOOT, half = (right - BETWEEN) / 2, sets: Set1[] = [];
  let page = 0, top = EDGE, c = 0, y = EDGE, low = EDGE, least = k, cols = false;
  const fresh = () => { page++; top = y = low = EDGE; c = 0; };
  for (const p of parts) {
    const narrow = p.w * k <= half, s = Math.min(k, right / p.w);
    if (!narrow || !cols) { if (cols || sets.length) { y = low + (low > EDGE ? 18 : 0); } top = y; c = 0; cols = narrow; } else if (y > top) y += 16 * k;
    least = Math.min(least, s);
    for (let i = 0; i < p.rows.length;) {
      const start = y, at = (r: Row, first: boolean) => (first ? 0 : Math.min(r.gap, 40) * s) + r.h * s;
      let n = i, used = 0;
      while (n < p.rows.length && start + used + at(p.rows[n], n === i) <= foot + 0.5) { used += at(p.rows[n], n === i); n++; }
      const next = () => { if (narrow && c === 0) { c = 1; y = top; } else fresh(); };
      if (n === i) {
        if (y > EDGE) { next(); continue; }
        // Taller than a whole page even alone: as large as it can be.
        const r = p.rows[i], f = Math.min(s, (foot - y) / r.h);
        least = Math.min(least, f);
        sets.push({ page, x: EDGE + (c ? half + BETWEEN : 0), y, k: f, from: { x: p.x, y: r.y, w: p.w, h: r.h } });
        y += r.h * f; low = Math.max(low, y); i++;
        continue;
      }
      if (n < p.rows.length) {
        // The widest white near the end of the column is the best place to go on: it is where an exercise ends.
        let b = n, sofar = 0, wide = -1;
        for (let j = i; j < n; j++) { sofar += at(p.rows[j], j === i); if (sofar < 0.3 * used) continue; const here = worth(p.rows, j + 1); if (here >= wide * 1.05) { wide = Math.max(1, here); b = j + 1; } }
        n = b;
      }
      // Whites wider than 40 points close up, so rows go down in runs.
      let run = i, yy = y;
      for (let j = i; j < n; j++) if (j === n - 1 || p.rows[j + 1].gap > 40) { const a = p.rows[run], z = p.rows[j]; sets.push({ page, x: EDGE + (narrow && c ? half + BETWEEN : 0), y: yy, k: s, from: { x: p.x, y: a.y, w: p.w, h: z.y + z.h - a.y } }); yy += (z.y + z.h - a.y) * s + 40 * s; run = j + 1; }
      y = yy - 40 * s; low = Math.max(low, y);
      i = n;
      if (i < p.rows.length) next();
    }
  }
  return { sets, pages: page + 1, least };
}
export const WELL = 1.15; // less than this isn’t larger print
/** Every page of the PDF, all the sheets one way up: whichever makes the words larger. */
export function largerPlan(pages: Part[][], k: number, short = 595.28, long = 841.89): { W: number; H: number; pages: Sheets[] } {
  const up = pages.map((p) => layOut(p, k, short, long)), side = pages.map((p) => layOut(p, k, long, short)), worst = (l: Sheets[]) => Math.min(...l.map((s) => s.least));
  return worst(side) > worst(up) + 0.05 ? { W: long, H: short, pages: side } : { W: short, H: long, pages: up };
}
