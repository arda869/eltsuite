import type { PageSize } from '../pdfData';
import type { Stamp } from '../edit/types';

// A line for the name, the class, the unit and the page number on the pages: what is on, and where it
// goes. The same places are used on screen and in every copy. The file itself is never changed by it.
export type Header = { name?: boolean; cls?: string; unit?: string; number?: boolean; pages?: number[] | null; over?: boolean }; // pages: null, all of them · over: also where the page has words of its own
export type Rect = { x: number; y: number; w: number; h: number }; // points, from the top left of the page as shown
export type Edges = Record<number, Rect[]>; // the words each page has at its top and foot
export type Part = 'name' | 'cls' | 'unit' | 'number';
export const NO_HEADER: Header = {};
export const hasHeader = (h: Header | undefined) => !!h && (!!h.name || !!h.cls?.trim() || !!h.unit?.trim() || !!h.number);
const SOFT = '#66615b', INK = '#262420', LINE = '#a9a49d', RED = '#a6463a';

let ctx: CanvasRenderingContext2D | null | undefined;
export function wide(t: string, size: number) {
  ctx ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return t.length * size * 0.52;
  ctx.font = `100px Karla`;
  return (ctx.measureText(t).width * size) / 100;
}
// Does any of the page's own words come this close to a part of ours?
const meets = (r: Rect, words: Rect[]) => words.some((w) => w.x < r.x + r.w + 6 && w.x + w.w > r.x - 6 && w.y < r.y + r.h + 5 && w.y + w.h > r.y - 5);
function parts(h: Header, s: PageSize, page: number): { part: Part; at: Rect; stamps: Stamp[] }[] {
  const k = Math.max(0.7, Math.min(1.4, s.w / 595)), m = 42 * k, top = 27 * k, foot = s.h - 19 * k, size = 8 * k, cls = h.cls?.trim() ?? '', unit = h.unit?.trim() ?? '';
  const out: { part: Part; at: Rect; stamps: Stamp[] }[] = [], right = s.w - m, room = cls ? wide(cls, size) + 14 * k : 0;
  if (h.name) { const w = wide('Name', size) + 6 * k, long = Math.max(20, Math.min(300 * k, right - m - w - room)); out.push({ part: 'name', at: { x: m, y: top - size, w: w + long, h: size * 1.3 }, stamps: [{ page, t: 'Name', x: m, y: top, size, c: SOFT }, { page, x: m + w, y: top + 1.5 * k, w: long, h: 0.6 * k, c: LINE }] }); }
  if (cls) { const w = wide(cls, size); out.push({ part: 'cls', at: { x: right - w, y: top - size, w, h: size * 1.3 }, stamps: [{ page, t: cls, x: right, y: top, size, c: INK, al: 'right' }] }); }
  if (unit) out.push({ part: 'unit', at: { x: m, y: foot - 6.8 * k, w: wide(unit, 6.8 * k), h: 9 * k }, stamps: [{ page, t: unit, x: m, y: foot, size: 6.8 * k, c: SOFT }] });
  if (h.number) { const t = String(page + 1), w = Math.max(15 * k, wide(t, 7.5 * k) + 9 * k); out.push({ part: 'number', at: { x: right - w, y: foot - 8.4 * k, w, h: 12 * k }, stamps: [{ page, x: right - w, y: foot - 8.4 * k, w, h: 12 * k, r: 3 * k, c: RED }, { page, t, x: right - w / 2, y: foot, size: 7.5 * k, bold: true, c: '#ffffff', al: 'center' }] }); }
  return out;
}
// The page's own words come first: a part that would print over them, or against them, is left off that
// page. `edges` are those words. number: the page's place in the copy, which can leave pages out.
export function headerStamps(h: Header | undefined, sizes: PageSize[], keep: number[] = sizes.map((_, i) => i), edges?: Edges | null): Stamp[] {
  if (!h || !hasHeader(h)) return [];
  return keep.flatMap((orig, page): Stamp[] => (!sizes[orig] || (h.pages && !h.pages.includes(orig)) ? [] : parts(h, sizes[orig], page).filter((p) => h.over || !meets(p.at, edges?.[orig] ?? [])).flatMap((p) => p.stamps)));
}
// Which parts have no room, and on which pages.
export function noRoom(h: Header | undefined, sizes: PageSize[], edges: Edges | null): Partial<Record<Part, number[]>> {
  const out: Partial<Record<Part, number[]>> = {};
  if (h && edges) sizes.forEach((s, i) => { if (!h.pages || h.pages.includes(i)) for (const p of parts(h, s, i)) if (meets(p.at, edges[i] ?? [])) (out[p.part] ??= []).push(i); });
  return out;
}
// A short line at the top (“Teacher’s copy”): on the left, in the middle or on the right, where there is room.
export function topLine(t: string, sizes: PageSize[], edges: Edges | null | undefined, ours: Stamp[]): Stamp[] {
  return sizes.map((s, page) => {
    const k = s.w / 595, size = 8.5 * k, w = wide(t, size) * 1.06, taken = [...(edges?.[page] ?? []), ...ours.filter((o) => o.page === page).map((o): Rect => ('t' in o ? { x: o.x - (o.al === 'right' ? wide(o.t, o.size) : o.al === 'center' ? wide(o.t, o.size) / 2 : 0), y: o.y - o.size, w: wide(o.t, o.size), h: o.size * 1.3 } : o))];
    const spots = [27, 16].flatMap((y) => [42 * k, (s.w - w) / 2, s.w - 42 * k - w].map((x) => ({ x, y: y * k }))), at = spots.find((q) => !meets({ x: q.x, y: q.y - size, w, h: size * 1.3 }, taken)) ?? { x: 42 * k, y: 12 * k };
    return { page, t, x: at.x, y: at.y, size, bold: true, c: RED };
  });
}
