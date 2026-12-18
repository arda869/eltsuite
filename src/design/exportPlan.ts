import type { DPage, El } from './model';
import { visible, type View } from './geometry';
import { paperMm } from './units';

// What a download holds (D03) and how a print PDF is laid out (D02). Pure: tools.ts draws and saves.

// "1, 3" or "2-4" (or "2–4"): page numbers, counted from 1, in the design's order, each once.
export function parseRange(text: string, count: number): number[] {
  const picks = new Set<number>();
  const parts = text.split(',');
  for (const raw of parts) {
    const m = raw.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/u);
    if (!m) throw Error('Invalid range');
    const a = Number(m[1]);
    const b = Number(m[2] ?? a);
    if (a < 1 || b < a || b > count) throw Error('Invalid page');
    for (let n = a; n <= b; n++) picks.add(n - 1);
  }
  return [...picks].sort((x, y) => x - y);
}

// The shortest way to write a set of pages: "1, 3–5".
export function rangeText(indices: number[]): string {
  const s = [...new Set(indices)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i] + 1}–${s[j] + 1}` : String(s[i] + 1));
    i = j;
  }
  return out.join(', ');
}

// Only the pages chosen, and on them only what this copy shows: nothing from another page (a key on
// page 2) and nothing hidden or meant for the other learner can reach the file. Copies, so drawing
// them can't change the design.
export type Picked = { page: DPage; els: El[]; n: number };
export function pickPages(pages: DPage[], els: El[], indices: number[], view: View = 'all'): Picked[] {
  return structuredClone(
    [...new Set(indices)]
      .filter((i) => i >= 0 && i < pages.length)
      .sort((a, b) => a - b)
      .map((i) => ({ page: pages[i], els: els.filter((e) => e.page === pages[i].id && visible(e, view)), n: i + 1 })),
  );
}

// ------------------------------------------------------------------ printing

// A printed page: its trim size (the page itself), the bleed around it, and room for crop marks.
// All in mm. Where the trimmed page starts on the PDF page is `offsetMm`.
export const MARK_GAP = 2; // mm between the bleed and a crop mark
export const MARK_LENGTH = 5; // mm
export const MARK_SLUG = MARK_GAP + MARK_LENGTH + 2; // room outside the bleed for the marks
export type PrintBox = { trimMm: [number, number]; bleedMm: [number, number]; mediaMm: [number, number]; offsetMm: number; bleed: number; marks: boolean };
export function printBox(width: number, height: number, bleed = 0, marks = false): PrintBox {
  if (![width, height, bleed].every(Number.isFinite) || width <= 0 || height <= 0 || bleed < 0) throw Error('Invalid paper size');
  const offset = bleed + (marks ? MARK_SLUG : 0);
  return { trimMm: [width, height], bleedMm: [width + 2 * bleed, height + 2 * bleed], mediaMm: [width + 2 * offset, height + 2 * offset], offsetMm: offset, bleed, marks };
}
export const pagePrintBox = (page: { w: number; h: number }, bleed = 0, marks = false) => printBox(...paperMm(page), bleed, marks);

// Crop marks: two short lines at each corner of the trim, outside the bleed, in mm on the PDF page.
export function cropMarks(b: PrintBox): [number, number, number, number][] {
  if (!b.marks) return [];
  const [w, h] = b.trimMm;
  const o = b.offsetMm;
  const start = b.bleed + MARK_GAP;
  const end = start + MARK_LENGTH;
  const out: [number, number, number, number][] = [];
  for (const [x, sx] of [[o, -1], [o + w, 1]] as const)
    for (const [y, sy] of [[o, -1], [o + h, 1]] as const) {
      out.push([x + sx * start, y, x + sx * end, y]); // across, level with the trim edge
      out.push([x, y + sy * start, x, y + sy * end]); // down, in line with the trim edge
    }
  return out;
}

// ------------------------------------------------------------------ sizes and names

export type Format = 'png' | 'jpg' | 'pdf';
export const PRINT_SCALE = 300 / 96; // 300 dots to the inch
export const SCREEN_PDF_SCALE = 2;
export const MAX_PIXELS = 36e6; // the most a browser canvas safely holds

// The pixels a page is drawn at, kept within what a canvas can hold.
export function pixelSize(page: { w: number; h: number }, scale: number, extra = 0) {
  let s = scale;
  const w = page.w + 2 * extra;
  const h = page.h + 2 * extra;
  if (w * s * h * s > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (w * h));
  return { w: Math.round(w * s), h: Math.round(h * s), scale: s };
}

// "1.4 MB", "820 KB": a size to show a teacher.
export function sizeText(bytes: number): string {
  if (bytes >= 1e6) return `${(Math.round(bytes / 1e5) / 10).toLocaleString('en-GB')} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

// A safe file name: no characters a computer refuses, not too long.
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Design';

// The name of each picture in a ZIP: its page number, then its name if it has one ("03 Practice.png").
export function pictureName(p: Picked, total: number, ext: 'png' | 'jpg') {
  const n = String(p.n).padStart(String(total).length < 2 ? 2 : String(total).length, '0');
  return safeName(`${n}${p.page.name ? ' ' + p.page.name : ''}`) + '.' + ext;
}
