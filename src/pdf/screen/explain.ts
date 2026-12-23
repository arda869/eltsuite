import type { PageSize } from '../pdfData';
import type { Step } from '../pagePlan';
import type { Stamp } from '../edit/types';
import { wide } from './header';
import type { Mask } from './largerPlan';

// Explain words: short meanings the teacher writes. They stand at the foot of the page their words are
// on, where it is white, or together on a page at the end. The place was found when the teacher put them
// there, so what is on the screen is what every copy has.
export type Word = { id: string; page: number; word: string; meaning: string; x?: number; y?: number }; // x, y: where the word is on its page, from 0 to 1
export type Place = { x: number; y: number; w: number; h: number; cols: number; size: number };
export type Words = { list: Word[]; end: number | null; foot: Record<number, Place> }; // end: the page that holds them all, or null for the foot of each page
const INK = '#262420', SOFT = '#66615b', LINE = '#d6d3cd', RED = '#a6463a';
export const scaleOf = (s: PageSize) => Math.max(0.7, Math.min(1.4, s.w / 595));
// In the order the teacher chose them.
const inOrder = (l: Word[]) => [...l].sort((a, b) => a.page - b.page);

export function wrap(t: string, size: number, w: number, first = w): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of t.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (wide(next, size) <= (out.length ? w : first) || (!line && (out.length || first === w))) line = next;
    else { out.push(line); line = word; }
  }
  return [...out, line];
}
const boldWide = (t: string, size: number) => wide(t, size) * 1.07;
// The words one after another in columns filled evenly: each a bold word, then its meaning.
function columns(list: Word[], w: number, cols: number, size: number) {
  const gap = 2.2 * size, cw = (w - gap * (cols - 1)) / cols, lead = size * 1.35, items = list.map((x) => { const word = wrap(x.word, size, cw / 1.07), last = boldWide(word[word.length - 1], size) + 0.7 * size, lines = wrap(x.meaning, size, cw - size, Math.max(0, cw - last)); return { word, last, lines, h: (word.length - 1 + lines.length) * lead + 0.25 * size }; });
  const all = items.reduce((n, i) => n + i.h, 0), out: { col: number; y: number }[] = [];
  let best = Infinity;
  for (let high = Math.max(all / cols, ...items.map((i) => i.h)); high <= all + 1; high += lead / 2) {
    let c = 0, y = 0; const at = items.map((i) => { if (y && y + i.h > high + 0.01) { c++; y = 0; } const p = { col: c, y }; y += i.h; return p; });
    if (c < cols) { out.push(...at); best = high; break; }
  }
  return { items, at: out, cw, gap, lead, h: best };
}
// How they fit in a space this wide and high, or null. Two columns read best from three words on.
export function fit(list: Word[], w: number, h: number, k: number): { cols: number; size: number; h: number } | null {
  for (const size of [9 * k, 8 * k]) for (const cols of list.length > 2 && w > 340 * k ? [2, 1, 3] : [1, 2]) { const c = columns(list, w, cols, size); if (c.h + 0.8 * size <= h) return { cols, size, h: c.h + 0.8 * size }; }
  return null;
}
// The white at the foot of a page, above its own page number and the line ours goes on. Empty places count from side to side.
export function footRoom(m: Mask, s: PageSize): { x: number; y: number; w: number; h: number } | null {
  const k = scaleOf(s), low = Math.min(m.h, Math.floor(s.h - 34 * k)), full = (y: number) => { for (let x = 0; x < m.w; x++) if (m.on[y * m.w + x]) return true; return false; };
  let best: { a: number; b: number } | null = null;
  for (let y = low, b = low; y >= 0; y--) if (y === 0 || full(y - 1)) { if (b - y > (best ? best.b - best.a : 0)) best = { a: y, b }; if (y < s.h - 90 * k) break; b = y - 1; }
  if (!best) return null;
  let l = m.w, r = 0;
  for (let y = 0; y < best.a; y++) for (let x = 0; x < m.w; x++) if (m.on[y * m.w + x]) { if (x < l) l = x; if (x > r) r = x; }
  // The page's own last line keeps its distance.
  let own = best.b; while (own < m.h && !full(own)) own++;
  const x = l < r ? Math.max(28 * k, Math.min(l, 0.25 * s.w)) : 42 * k, right = l < r ? Math.min(s.w - 28 * k, Math.max(r, 0.7 * s.w)) : s.w - 42 * k, top = best.a + (best.a ? 10 * k : 28 * k), bottom = own < m.h ? Math.min(best.b, own - 15 * k) : best.b;
  return bottom - top > 12 * k ? { x, y: top, w: right - x, h: bottom - top } : null;
}
export function placeAt(list: Word[], room: { x: number; y: number; w: number; h: number } | null, s: PageSize): Place | null {
  const f = room && fit(list, room.w, room.h, scaleOf(s));
  return f ? { x: room.x, y: room.y + room.h - f.h, w: room.w, ...f } : null;
}
// A page of its own: the word on the left, its meaning on the right.
const rowsAt = (list: Word[], s: PageSize, size: number) => {
  const k = scaleOf(s), m = 42 * k, w = s.w - 2 * m, left = Math.min(0.36 * w, Math.max(60 * k, ...list.map((x) => boldWide(x.word, size))) + 2), at = m + left + 14 * k, lead = size * 1.4, pad = size * 0.55;
  let y = 84 * k;
  const rows = list.map((x) => { const a = wrap(x.word, size, left / 1.07), b = wrap(x.meaning, size, m + w - at), h = Math.max(a.length, b.length) * lead + 2 * pad, r = { a, b, y, h }; y += h; return r; });
  return { rows, m, w, at, lead, pad, k, size, bottom: y };
};
const endSize = (list: Word[], s: PageSize) => [11, 10, 9, 8].map((n) => n * scaleOf(s)).find((n) => rowsAt(list, s, n).bottom <= s.h - 40 * scaleOf(s));
export const fitsOnPage = (list: Word[], s: PageSize) => !!endSize(list, s);

export function wordStamps(words: Words | undefined, sizes: PageSize[], keep: number[] = sizes.map((_, i) => i)): Stamp[] {
  if (!words?.list.length) return [];
  const all = inOrder(words.list);
  return keep.flatMap((orig, page): Stamp[] => {
    const s = sizes[orig];
    if (!s) return [];
    if (words.end === orig) {
      const { rows, m, w, at, lead, pad, k, size } = rowsAt(all, s, endSize(all, s) ?? 8 * scaleOf(s));
      return [{ page, t: 'Words', x: m, y: 64 * k, size: 16 * k, bold: true, c: RED }, ...rows.flatMap((r): Stamp[] => [{ page, x: m, y: r.y, w, h: 0.5 * k, c: LINE }, ...r.a.map((t, i): Stamp => ({ page, t, x: m, y: r.y + pad + size + i * lead, size, bold: true, c: INK })), ...r.b.map((t, i): Stamp => ({ page, t, x: at, y: r.y + pad + size + i * lead, size, c: INK }))])];
    }
    const p = words.end === null ? words.foot[orig] : undefined, mine = all.filter((x) => x.page === orig);
    if (!p || !mine.length) return [];
    const c = columns(mine, p.w, p.cols, p.size), top = p.y + 0.8 * p.size;
    return [{ page, x: p.x, y: p.y, w: p.w, h: 0.5, c: '#a9a49d' }, ...c.items.flatMap((it, i): Stamp[] => {
      const x = p.x + (c.at[i]?.col ?? 0) * (c.cw + c.gap), y = top + (c.at[i]?.y ?? 0) + p.size, n = it.word.length - 1;
      return [...it.word.map((t, j): Stamp => ({ page, t, x, y: y + j * c.lead, size: p.size, bold: true, c: INK })), ...it.lines.flatMap((t, j): Stamp[] => (t ? [{ page, t, x: x + (j ? p.size : it.last), y: y + (n + j) * c.lead, size: p.size, c: SOFT }] : []))];
    })];
  });
}
// After a change to the pages: words go with their page, and with its copy. On a turned page the foot is somewhere else, so they are put there again.
export function moveWords(w: Words, step: Step, twins: { from: number; to: number }[]): Words | undefined {
  const end = w.end === null ? null : step.map[w.end];
  if (end === undefined || (w.end !== null && end === null)) return undefined;
  const to = (n: number) => [...(typeof step.map[n] === 'number' ? [step.map[n] as number] : []), ...(w.end === null ? twins.filter((t) => t.from === n).map((t) => t.to) : [])];
  const list = w.list.flatMap((x) => to(x.page).map((page, i) => ({ ...x, page, ...(i ? { id: `${x.id}-${page}` } : {}) })));
  return list.length ? { list, end, foot: Object.fromEntries(Object.entries(w.foot).flatMap(([n, p]) => (step.turn?.[+n] ? [] : to(+n).map((page) => [page, p])))) } : undefined;
}
// Words on the screen that aren't on the paper yet.
export const notPlaced = (w: Words | undefined) => (w && w.end === null ? [...new Set(w.list.map((x) => x.page))].filter((n) => !w.foot[n]).sort((a, b) => a - b) : []);
