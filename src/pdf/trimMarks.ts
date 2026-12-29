// Which part of a PDF page's width has something on it (trim.ts uses it on a phone).

/** How much of the page's width is shown, from `l` to `r` (0 to 1). `t`: how much of the top of the first page is empty, in
 *  widths of the page; not there until that page is drawn. */
export type Sides = { l: number; r: number; t?: number };
export const WHOLE: Sides = { l: 0, r: 1 };
const NEAR = 14, LEAST = 0.6, AIR = 12;

type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };
/** The marks on a page nearest to its two sides, or null for an empty one. A flat band of colour that runs off the page
 *  (a heading's, a coloured page) is paper too; a thin line that does so is a mark. */
export function marksOn({ data, width: w, height: h }: Pixels): Sides | null {
  let l = w, r = 0;
  const same = (a: number, b: number) => Math.abs(data[a] - data[b]) <= NEAR && Math.abs(data[a + 1] - data[b + 1]) <= NEAR && Math.abs(data[a + 2] - data[b + 2]) <= NEAR;
  const at = (x: number, y: number) => (y * w + x) * 4, white = (i: number) => data[i] >= 255 - NEAR && data[i + 1] >= 255 - NEAR && data[i + 2] >= 255 - NEAR;
  for (let y = 0; y < h; y++) {
    const a = at(1, y), b = at(w - 2, y);
    let x = 1;
    while (x < l && same(at(x, y), a)) x++;
    if (x < l) l = x;
    x = w - 2;
    while (x > r && same(at(x, y), b)) x--;
    if (x > r) r = x;
  }
  // Down each edge: a colour only a few rows high is a line that touches it. One row between two colours is where they blend.
  const thin = Math.max(6, Math.round(h * 0.015));
  for (const x of [1, w - 2]) for (let y = 0; y < h;) {
    let end = y + 1;
    while (end < h && same(at(x, end), at(x, end - 1))) end++;
    const blend = end - y <= 1 && y > 0 && end < h && !same(at(x, y - 1), at(x, end));
    if (end - y < thin && !blend && !white(at(x, y))) { if (x === 1) l = 0; else r = w; }
    y = end;
  }
  return l >= r ? null : { l: l / w, r: Math.min(1, (r + 1) / w) };
}
/** The empty top of a white page, in widths of the page: down to the first row with anything on it. A page that begins with
 *  a colour has no empty top. */
export function emptyTop({ data, width: w, height: h }: Pixels): number {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i] < 255 - NEAR || data[i + 1] < 255 - NEAR || data[i + 2] < 255 - NEAR) return y / w; }
  return 0;
}
const least = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
export const both = (a: Sides | null, b: Sides | null): Sides | null => {
  if (!a || !b) return a ?? b;
  const t = least(a.t, b.t);
  return { l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), ...(t === undefined ? {} : { t }) };
};
/** What to show of the width for these marks on a screen this wide: a little air at both sides, and never so little of the
 *  page that a short list fills the screen. */
export function shownFor(marks: Sides | null, screen: number): Sides {
  if (!marks || !screen) return WHOLE;
  let l = marks.l - AIR / screen, r = marks.r + AIR / screen;
  if (r - l < LEAST) { const mid = (l + r) / 2; l = mid - LEAST / 2; r = mid + LEAST / 2; if (l < 0) { r -= l; l = 0; } if (r > 1) { l -= r - 1; r = 1; } }
  l = Math.max(0, l); r = Math.min(1, r);
  const side = r - l > 0.95 ? WHOLE : { l, r };
  return marks.t === undefined ? side : { ...side, t: Math.max(0, marks.t - (AIR / screen) * (side.r - side.l)) };
}
