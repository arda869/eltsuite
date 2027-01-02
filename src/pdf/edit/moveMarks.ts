import type { ViewBox, WordBox } from './types';

// Highlights go with their words when the words of a paragraph are changed. Only places, no screen.

type Rect = { x: number; y: number; w: number; h: number };
type Word = Pick<WordBox, 't' | 'views'>;
const on = (m: Rect, v: ViewBox) => { const mx = v.x + v.w / 2, my = v.y + v.h / 2; return mx > m.x && mx < m.x + m.w && my > m.y - v.h * 0.2 && my < m.y + m.h + v.h * 0.2; };

/** Where the rows of one highlight go. null: leave it as it is. None at all: its words are gone. */
export function followWords(before: Word[], after: Word[], marks: Rect[]): Rect[] | null {
  if (!marks.length || [...before, ...after].some((w) => w.views.some((v) => v.turn))) return null;
  const held = before.flatMap((w, i) => (w.views.some((v) => marks.some((m) => on(m, v))) ? [i] : []));
  // All of it has to be in this paragraph: a highlight across two of them keeps its place.
  if (!held.length || !marks.every((m) => before.some((w) => w.views.some((v) => on(m, v))))) return null;
  // The words that are the same at the start and at the end; what is between them was changed.
  let a = 0, z = 0;
  while (a < before.length && a < after.length && before[a].t === after[a].t) a++;
  while (z < before.length - a && z < after.length - a && before[before.length - 1 - z].t === after[after.length - 1 - z].t) z++;
  const shift = after.length - before.length, start = held[0], end = held[held.length - 1] + 1;
  const from = start < a ? start : start >= before.length - z ? start + shift : a, to = end <= a ? end : end > before.length - z ? end + shift : after.length - z;
  const rows: Rect[] = [];
  for (const v of after.slice(from, to).flatMap((w) => w.views)) {
    const l = rows[rows.length - 1];
    if (l && Math.abs(l.y + l.h / 2 - v.y - v.h / 2) < v.h * 0.45 && v.x >= l.x - 0.002) { const y = Math.min(l.y, v.y); l.h = Math.max(l.y + l.h, v.y + v.h) - y; l.y = y; l.w = Math.max(l.x + l.w, v.x + v.w) - l.x; }
    else rows.push({ x: v.x, y: v.y, w: v.w, h: v.h });
  }
  const was = before.slice(start, end).flatMap((w) => w.views), now = after.slice(from, to).flatMap((w) => w.views);
  if (was.length === now.length && was.every((v, i) => Math.abs(v.x - now[i].x) + Math.abs(v.y - now[i].y) + Math.abs(v.w - now[i].w) < 0.002)) return null;
  return rows;
}
