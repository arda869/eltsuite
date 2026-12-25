// Dense, worked out before anything is placed: which pages do better with one column wider than the other (as
// coursebooks do), and whether lines a little closer save a page. The print and the Paper view both ask here, with
// the heights they measure, so they always agree. planPages must stay self-contained, in plain browser JavaScript,
// because the print runs its source (as activityFit.ts).

/** How a page's columns share its width: even, the left one wider, the right one wider. */
export type Split = 0 | 1 | 2;
/** The wider column's part of the two. */
export const WIDE_SHARE = 0.58;
/** The three column widths a task is measured at, as parts of the two columns: even, wider, narrower. */
export const SHARES = [0.5, WIDE_SHARE, 1 - WIDE_SHARE];
/** How close things are: as usual, a little closer, and as close as it goes. The space after a task, times this. */
export const TIGHT = [1, 0.82, 0.67];
export type PlanUnit = {
  /** Its height at the three widths, and across the page. Infinity: it doesn't fit that width. */
  h: number[];
  gap: number;
  /** A section heading: it stays with the task after it. */
  head?: boolean;
  /** It goes across the page. */
  wide?: boolean;
  /** It is never split. */
  solid?: boolean;
  brk?: 'column' | 'page' | null;
};
export type PlanSize = { cols: 1 | 2; first: number; later: number; part: number };
export type PagePlan = { splits: Split[]; pages: number; end: number };

/** The best split for each page. size: the columns on a page, their height on the first page and the others, and
 *  part: the least room worth using above or under a wide task. */
export function planPages(units: PlanUnit[], size: PlanSize): PagePlan {
  // An uneven page has to earn it: a page fewer, or a tenth of a page.
  const UNEVEN = 0.1;
  type End = { i: number; f: number; end: number };
  // One page: what goes on it, from task i on (f of it is on the page before), and how full it gets.
  const fill = function (start: number, from: number, split: Split, H: number): End {
    let i = start, f = from, top = 0, wide = false, part = false, c = 0, tall = 0, empty = true;
    let y = 0, filled = false;
    const width = function () { return wide ? 3 : split === 0 ? 0 : (c === 0) === (split === 1) ? 1 : 2; };
    const full = function () { return (top * 2 + (wide || size.cols === 1 ? (y - top) * 2 : c * (H - top) + (y - top))) / (2 * H); };
    const column = function () { tall = Math.max(tall, y); c++; y = top; filled = false; return wide || c >= size.cols; };
    while (i < units.length) {
      const u = units[i], next = units[i + 1];
      if (u.brk && !f && !empty) {
        if (u.brk === 'page' || wide) return { i, f, end: 1 };
        if (y > top && column()) return { i, f, end: 1 };
      }
      const across = !!u.wide || (!!u.head && !!next && !!next.wide);
      if (across !== wide) {
        if (!empty) {
          tall = Math.max(tall, y);
          if (H - tall < size.part) return { i, f, end: 1 };
          top = tall; part = true;
        }
        wide = across; c = 0; y = top; tall = top; filled = false;
      }
      const h = u.h[width()] * (1 - f);
      const need = h + (u.head && next ? u.gap + next.h[width()] : 0);
      if (y + need <= H + 1) {
        y += h + u.gap; empty = false; f = 0; i++;
        if (!u.head) filled = true;
        continue;
      }
      if (filled) { if (column()) return { i, f, end: 1 }; continue; }
      if (part) return { i, f, end: 1 };
      if (u.head || u.solid) { y += h + u.gap; empty = false; f = 0; i++; if (!u.head) filled = true; continue; }
      // Longer than a column: it goes on in the next one.
      if (h === Infinity) return { i: units.length, f: 0, end: Infinity };
      f += ((H - y) / h) * (1 - f); empty = false; y = H;
      if (column()) return { i, f, end: 1 };
    }
    return { i, f: 0, end: full() };
  };
  type Best = { cost: number; pages: number; end: number; splits: Split[] };
  const known: Record<string, Best> = {};
  const best = function (i: number, f: number, H: number, depth: number): Best {
    const key = i + '|' + f.toFixed(3) + '|' + H;
    if (known[key]) return known[key];
    let out: Best | null = null;
    // Even first, so it wins when nothing is better. Past thirty pages, even is good enough.
    for (let s = 0; s < (depth > 30 || size.cols === 1 ? 1 : 3); s++) {
      const p = fill(i, f, s as Split, H);
      const done = p.i >= units.length;
      const stuck = !done && p.i === i && p.f <= f;
      if (stuck || (p.end === Infinity && s > 0)) continue;
      const rest = done ? { cost: 0, pages: 0, end: p.end, splits: [] as Split[] } : best(p.i, p.f, size.later, depth + 1);
      const b = { cost: rest.cost + 1000 + (done ? p.end : 0) + (s ? UNEVEN : 0), pages: rest.pages + 1, end: rest.end, splits: [s as Split].concat(rest.splits) };
      if (!out || b.cost < out.cost - 0.001) out = b;
      // It all fits on this page as it is: nothing to gain from uneven columns.
      if (done && !s) break;
    }
    return (known[key] = out || { cost: 1e9, pages: 1, end: 1, splits: [0] });
  };
  if (!units.length) return { splits: [], pages: 0, end: 0 };
  const b = best(0, 0, size.first, 0);
  return { splits: b.splits, pages: b.pages, end: b.end };
}

/** Closer lines only when they save a page, and only as close as that needs. measure gives the tasks' heights at each closeness. */
export function planDense(measure: (tight: number) => PlanUnit[], size: PlanSize, plan: typeof planPages): PagePlan & { tight: number } {
  const usual = plan(measure(0), size);
  if (usual.pages < 2) return { splits: usual.splits, pages: usual.pages, end: usual.end, tight: 0 };
  let out = { splits: usual.splits, pages: usual.pages, end: usual.end, tight: 0 };
  for (let t = 1; t <= 2; t++) {
    const p = plan(measure(t), size);
    if (p.pages < out.pages) out = { splits: p.splits, pages: p.pages, end: p.end, tight: t };
  }
  return out;
}
