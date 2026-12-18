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

// Where things go on a print PDF page, in points (what jsPDF and the PDF's boxes use). The trim and
// bleed boxes are counted from the bottom left, as PDF does; the picture of the page is placed from
// the top left, as jsPDF does.
export const PT_PER_MM = 72 / 25.4;
type PdfBox = { bottomLeftX: number; bottomLeftY: number; topRightX: number; topRightY: number };
const r3 = (n: number) => Math.round(n * 1000) / 1000;
export function pdfLayout(b: PrintBox) {
  const k = PT_PER_MM;
  const [mw, mh] = b.mediaMm;
  const box = (inset: number, [w, h]: [number, number]): PdfBox => ({ bottomLeftX: r3(inset * k), bottomLeftY: r3((mh - inset - h) * k), topRightX: r3((inset + w) * k), topRightY: r3((mh - inset) * k) });
  const bleedAt = b.offsetMm - b.bleed;
  return {
    media: [r3(mw * k), r3(mh * k)] as [number, number],
    trimBox: box(b.offsetMm, b.trimMm),
    bleedBox: box(bleedAt, b.bleedMm),
    picture: { x: r3(bleedAt * k), y: r3(bleedAt * k), w: r3(b.bleedMm[0] * k), h: r3(b.bleedMm[1] * k) },
    marks: cropMarks(b).map((l) => l.map((v) => r3(v * k)) as [number, number, number, number]),
  };
}

// The bleed in page pixels for a page printed at its paper size: what is drawn around the page.
export const bleedPx = (page: { w: number; h: number }, bleedMm: number) => (bleedMm > 0 ? (bleedMm * page.w) / paperMm(page)[0] : 0);

// For a print PDF, things that touch an edge of the page carry on into the bleed, so no white sliver
// is left when the page is trimmed. Plain bands grow; a picture shows more of itself where it has more,
// and otherwise grows just enough, keeping its shape. Turned things, outlines and rounded corners stay
// as they are: they are meant to stop at the edge.
export function bleedEls(page: { w: number; h: number }, els: El[], bleed: number): El[] {
  if (!(bleed > 0)) return els;
  const near = 0.5;
  return els.map((e) => {
    if (e.rot || e.radius) return e;
    const band = e.t === 'shape' && (e.shape ?? 'rect') === 'rect' && !(e.text ?? '').trim() && !(e.sw && e.sw > 0) && !!e.fill && e.fill !== 'none';
    const pic = e.t === 'image' && !!e.img && !e.border && !e.shadow;
    if (!band && !pic) return e;
    const l = e.x <= near ? Math.max(0, bleed + e.x) : 0;
    const t = e.y <= near ? Math.max(0, bleed + e.y) : 0;
    const r = e.x + e.w >= page.w - near ? Math.max(0, page.w + bleed - e.x - e.w) : 0;
    const b = e.y + e.h >= page.h - near ? Math.max(0, page.h + bleed - e.y - e.h) : 0;
    if (!(l || t || r || b)) return e;
    const out: El = { ...e, x: e.x - l, y: e.y - t, w: e.w + l + r, h: e.h + t + b };
    if (pic) {
      // The same picture at the same size, seen through a bigger window. Where the picture runs out,
      // it zooms in just enough, about its middle, so it keeps its shape and stays centred.
      const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const sx = c.w / e.w, sy = c.h / e.h; // picture per page pixel
      const ux = c.x + c.w / 2, uy = c.y + c.h / 2;
      const [x0, x1, y0, y1] = [e.w / 2 + l, e.w / 2 + r, e.h / 2 + t, e.h / 2 + b];
      const room = (need: number, have: number) => (have > 1e-9 ? need / have : Infinity);
      const z = Math.max(1, room(x0 * sx, ux), room(x1 * sx, 1 - ux), room(y0 * sy, uy), room(y1 * sy, 1 - uy));
      if (!Number.isFinite(z)) return e;
      out.crop = { x: ux - (x0 * sx) / z, y: uy - (y0 * sy) / z, w: ((x0 + x1) * sx) / z, h: ((y0 + y1) * sy) / z };
    }
    return out;
  });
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
