import type { PageSize } from '../pdfData';
import type { Stamp } from '../edit/types';

// A line for the name, the class, the unit and the page number on the pages: what is on, and where it
// goes. The same places are used on screen and in every copy. The file itself is never changed by it.
export type Header = { name?: boolean; cls?: string; unit?: string; number?: boolean; pages?: number[] | null }; // pages: null, all of them
export const NO_HEADER: Header = {};
export const hasHeader = (h: Header | undefined) => !!h && (!!h.name || !!h.cls?.trim() || !!h.unit?.trim() || !!h.number);
const SOFT = '#66615b', INK = '#262420', LINE = '#a9a49d', RED = '#a6463a';

let ctx: CanvasRenderingContext2D | null | undefined;
function wide(t: string, size: number) {
  ctx ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return t.length * size * 0.52;
  ctx.font = `100px Karla`;
  return (ctx.measureText(t).width * size) / 100;
}
// number: the page's place in the copy, which can leave pages out.
export function headerStamps(h: Header | undefined, sizes: PageSize[], keep: number[] = sizes.map((_, i) => i)): Stamp[] {
  if (!h || !hasHeader(h)) return [];
  return keep.flatMap((orig, page): Stamp[] => {
    const s = sizes[orig];
    if (!s || (h.pages && !h.pages.includes(orig))) return [];
    const k = Math.max(0.7, Math.min(1.4, s.w / 595)), m = 42 * k, top = 27 * k, foot = s.h - 19 * k, size = 8 * k, out: Stamp[] = [], cls = h.cls?.trim() ?? '', unit = h.unit?.trim() ?? '';
    const right = s.w - m, room = cls ? wide(cls, size) + 14 * k : 0;
    if (h.name) { const w = wide('Name', size) + 6 * k; out.push({ page, t: 'Name', x: m, y: top, size, c: SOFT }, { page, x: m + w, y: top + 1.5 * k, w: Math.max(20, Math.min(300 * k, right - m - w - room)), h: 0.6 * k, c: LINE }); }
    if (cls) out.push({ page, t: cls, x: right, y: top, size, c: INK, al: 'right' });
    if (unit) out.push({ page, t: unit, x: m, y: foot, size: 6.8 * k, c: SOFT });
    if (h.number) { const t = String(page + 1), w = Math.max(15 * k, wide(t, 7.5 * k) + 9 * k); out.push({ page, x: right - w, y: foot - 8.4 * k, w, h: 12 * k, r: 3 * k, c: RED }, { page, t, x: right - w / 2, y: foot, size: 7.5 * k, bold: true, c: '#ffffff', al: 'center' }); }
    return out;
  });
}
