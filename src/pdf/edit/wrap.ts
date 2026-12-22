// Putting a paragraph's letters back into lines. Only numbers here: the width of each letter comes
// from the font that will draw it.
import type { Align } from './blocks';

export type Cell = { ch: string; w: number; hyphen?: number }; // hyphen: the width of a soft hyphen when a line ends with it
export type Laid = { from: number; to: number; x: number; width: number; stretch: number; last: boolean };
const space = (c: string) => c === ' ' || c === '\t';

export function wrap(cells: Cell[], width: number, o: { align: Align; indent?: number; openEnd?: boolean }): Laid[] {
  const out: Laid[] = [];
  const slack = 0.02 * width * 0.02 + 0.05;
  let i = 0, firstOfPara = true;
  const push = (from: number, to: number, last: boolean, ind: number) => {
    let end = to;
    while (end > from && space(cells[end - 1].ch)) end--;
    let w = 0, gaps = 0;
    if (!last && end > from) w += cells[end - 1].hyphen ?? 0;
    for (let k = from; k < end; k++) { w += cells[k].w; if (space(cells[k].ch)) gaps++; }
    const room = width - ind - w;
    const stretch = o.align === 'justify' && !last && gaps && room > 0 ? room / gaps : 0;
    out.push({ from, to: end, width: w + stretch * gaps, stretch, last, x: o.align === 'center' ? (width - w) / 2 : o.align === 'right' ? width - w : ind });
  };
  while (i <= cells.length) {
    const ind = firstOfPara && (o.align === 'left' || o.align === 'justify') ? o.indent ?? 0 : 0;
    let w = 0, k = i, brk = -1;
    let forced = false;
    for (; k < cells.length; k++) {
      const c = cells[k];
      if (c.ch === '\n') { forced = true; break; }
      if (!space(c.ch) && w + c.w > width - ind + slack && k > i) break;
      w += c.w;
      if (space(c.ch) || (c.hyphen !== undefined && w + c.hyphen <= width - ind + slack)) brk = k + 1;
      else if (/[-–—/]/.test(c.ch) && k + 1 < cells.length && !space(cells[k + 1].ch) && k > i && /\p{L}/u.test(cells[k - 1].ch) && /\p{L}/u.test(cells[k + 1].ch)) brk = k + 1;
    }
    if (k >= cells.length) { push(i, k, !o.openEnd, ind); break; }
    if (forced) { push(i, k, true, ind); i = k + 1; firstOfPara = true; if (i === cells.length) { push(i, i, true, 0); break; } continue; }
    const cut = brk > i ? brk : Math.max(k, i + 1); // a word longer than the line is cut
    push(i, cut, false, ind);
    i = cut;
    firstOfPara = false;
  }
  return out;
}

// The biggest size (as a share of the present one) at which `ok` says the paragraph fits.
export function fitScale(ok: (scale: number) => boolean, min = 0.6): number | null {
  for (let s = 1; s >= min - 1e-9; s -= 0.02) if (ok(+s.toFixed(2))) return +s.toFixed(2);
  return null;
}
