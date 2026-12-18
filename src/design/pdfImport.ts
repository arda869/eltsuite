import type { El } from './model';

// Bringing PDF pages into a design (D09), with no drawing or saving: the words the PDF holds grouped
// into text boxes you can edit, where its pictures are, which fonts stand in for the PDF's own, and
// whether the part of the page under some words is plain enough to lift them off. Checked in Node.
// Everything else on the page (lines, tables' rules, drawings, scanned pages, words on pictures)
// stays as a picture of the page, behind, so the page still looks like the original.

// One run of words from the PDF, in page pixels: `x` its left, `base` its baseline, `size` its size.
export type Run = { str: string; x: number; base: number; w: number; size: number; font: string; bold?: boolean; italic?: boolean };
export type Line = { runs: Run[]; x: number; base: number; w: number; size: number; font: string; bold: boolean; italic: boolean; text: string };
export type Block = { lines: Line[]; x: number; top: number; w: number; h: number; size: number; font: string; bold: boolean; italic: boolean; text: string; lh: number };
export type Rect = { x: number; y: number; w: number; h: number };

// Our two typefaces stand in for the PDF's: serif faces become Fraunces, every other face Karla.
const SERIF = /serif|times|georgia|garamond|minion|cambria|palatino|book|baskerville|caslon|roman|merriweather|lora|playfair|fraunces/i;
export function fontFor(pdfFont: string): 'Fraunces' | 'Karla' {
  const f = pdfFont.replace(/^[A-Z]{6}\+/, '');
  if (/sans/i.test(f)) return 'Karla';
  return SERIF.test(f) ? 'Fraunces' : 'Karla';
}
export const isBold = (name: string) => /bold|black|heavy|semibold|demi/i.test(name);
export const isItalic = (name: string) => /italic|oblique/i.test(name);
// A font's name as a teacher would know it: "ABCDEF+Times-Bold" is "Times".
export const fontName = (name: string) => name.replace(/^[A-Z]{6}\+/, '').replace(/[-,](bold|italic|oblique|regular|roman|black|medium|semibold|light|mt|psmt|ps)+$/gi, '').replace(/(mt|psmt)$/i, '').replace(/-/g, ' ').trim() || 'Unnamed font';

// Runs on the same baseline, left to right, joined into lines. A wide gap starts a new line, so the
// columns of a table stay apart.
export function toLines(runs: Run[]): Line[] {
  const list = runs.filter((r) => r.str.trim() && r.size > 0).sort((a, b) => a.base - b.base || a.x - b.x);
  const rows: Run[][] = [];
  for (const r of list) {
    const row = rows.find((rw) => Math.abs(rw[0].base - r.base) < Math.max(rw[0].size, r.size) * 0.35);
    if (row) row.push(r);
    else rows.push([r]);
  }
  const out: Line[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let cur: Run[] = [];
    const flush = () => {
      if (!cur.length) return;
      const size = Math.max(...cur.map((r) => r.size));
      let text = '';
      cur.forEach((r, i) => {
        const prev = cur[i - 1];
        const gap = prev ? r.x - (prev.x + prev.w) : 0;
        text += prev && gap > size * 0.12 && !text.endsWith(' ') && !r.str.startsWith(' ') ? ' ' + r.str : r.str;
      });
      const x = cur[0].x;
      const last = cur[cur.length - 1];
      const main = [...cur].sort((a, b) => b.str.length - a.str.length)[0];
      out.push({ runs: cur, x, base: cur.reduce((s, r) => s + r.base, 0) / cur.length, w: last.x + last.w - x, size, font: main.font, bold: cur.every((r) => r.bold), italic: cur.every((r) => r.italic), text: text.replace(/\s+/g, ' ').trim() });
      cur = [];
    };
    for (const r of row) {
      const prev = cur[cur.length - 1];
      if (prev && r.x - (prev.x + prev.w) > Math.max(prev.size, r.size) * 1.6) flush();
      cur.push(r);
    }
    flush();
  }
  return out.sort((a, b) => a.base - b.base || a.x - b.x);
}

// Lines that read on from each other (the same left edge, size and face, close below) make one box.
export function toBlocks(lines: Line[]): Block[] {
  const blocks: { lines: Line[] }[] = [];
  for (const ln of lines) {
    const b = blocks.find((bk) => {
      const last = bk.lines[bk.lines.length - 1];
      const gap = ln.base - last.base;
      return (
        gap > last.size * 0.5 &&
        gap <= Math.max(last.size, ln.size) * 1.9 &&
        Math.abs(ln.x - bk.lines[0].x) <= Math.max(4, last.size * 0.6) &&
        Math.abs(ln.size - last.size) <= last.size * 0.12 &&
        fontFor(ln.font) === fontFor(last.font) &&
        ln.bold === last.bold
      );
    });
    if (b) b.lines.push(ln);
    else blocks.push({ lines: [ln] });
  }
  return blocks.map(({ lines: ls }) => {
    const size = Math.round((ls.reduce((s, l) => s + l.size, 0) / ls.length) * 10) / 10;
    const gaps = ls.slice(1).map((l, i) => l.base - ls[i].base);
    const lh = gaps.length ? Math.round((gaps.reduce((s, g) => s + g, 0) / gaps.length / size) * 100) / 100 : 1.25;
    const x = Math.min(...ls.map((l) => l.x));
    const w = Math.max(...ls.map((l) => l.x + l.w)) - x;
    // The renderer puts each line's middle at the middle of its line height; a printed line's
    // middle is about a third of its size above the baseline.
    const top = ls[0].base - size * 0.35 - (size * lh) / 2;
    return { lines: ls, x, top, w, h: ls.length * size * lh, size, font: ls[0].font, bold: ls[0].bold, italic: ls[0].italic, text: ls.map((l) => l.text).join('\n'), lh };
  });
}

// A text box you can edit for a block, in our fonts. A little wider than the PDF's words, so the
// stand-in font doesn't wrap them again.
export function blockEl(b: Block, color = '#262420'): Partial<El> {
  return { t: 'text', x: Math.round(b.x), y: Math.round(b.top), w: Math.ceil(b.w * 1.12 + b.size * 0.5), h: Math.ceil(b.h + 2), text: b.text, font: fontFor(b.font), size: b.size, bold: b.bold || undefined, italic: b.italic || undefined, lh: b.lh, color, align: 'left', valign: 'top' };
}

// The box a block's words cover on the page, with a little room, to lift them off the picture.
export const blockRect = (b: Block, pad = 2): Rect => {
  const top = Math.min(...b.lines.map((l) => l.base - l.size * 0.95));
  const bottom = Math.max(...b.lines.map((l) => l.base + l.size * 0.3));
  return { x: b.x - pad, y: top - pad, w: b.w + 2 * pad, h: bottom - top + 2 * pad };
};

// Whether the picture just around a box is one plain colour (so the words can be lifted off and the
// box filled with it), and that colour. Pixels are RGBA, row by row, `w` wide.
export function plainAround(px: Uint8ClampedArray | Uint8Array, w: number, h: number, r: Rect, tol = 14): { plain: boolean; colour: [number, number, number] } {
  const ring: number[] = [];
  const x0 = Math.max(0, Math.floor(r.x) - 2);
  const y0 = Math.max(0, Math.floor(r.y) - 2);
  const x1 = Math.min(w - 1, Math.ceil(r.x + r.w) + 2);
  const y1 = Math.min(h - 1, Math.ceil(r.y + r.h) + 2);
  const step = Math.max(1, Math.round(Math.max(x1 - x0, y1 - y0) / 120));
  for (let x = x0; x <= x1; x += step) ring.push((y0 * w + x) * 4, (y1 * w + x) * 4);
  for (let y = y0; y <= y1; y += step) ring.push((y * w + x0) * 4, (y * w + x1) * 4);
  if (!ring.length) return { plain: false, colour: [255, 255, 255] };
  const med = (o: number) => [...ring.map((i) => px[i + o])].sort((a, b) => a - b)[Math.floor(ring.length / 2)];
  const colour: [number, number, number] = [med(0), med(1), med(2)];
  const close = ring.filter((i) => Math.abs(px[i] - colour[0]) <= tol && Math.abs(px[i + 1] - colour[1]) <= tol && Math.abs(px[i + 2] - colour[2]) <= tol).length;
  return { plain: close / ring.length >= 0.92, colour };
}

// ------------------------------------------------------------------ pictures in the PDF

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const apply = (m: M, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// Where each picture in a page's drawing instructions lands (pdf.js's operator list), given the
// page's own transform to pixels. Pictures smaller than `min` pixels across are left in the page.
export function pictureBoxes(fns: number[], args: unknown[][], OPS: Record<string, number>, view: number[], min = 24): Rect[] {
  let m = view.slice(0, 6) as M;
  const stack: M[] = [];
  const out: Rect[] = [];
  const pics = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObject].filter((n) => n !== undefined));
  fns.forEach((fn, i) => {
    const a = args[i] ?? [];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = mul(m, a.slice(0, 6) as M);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(m);
      if (Array.isArray(a[0]) && a[0].length === 6) m = mul(m, a[0] as M);
    } else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (pics.has(fn)) {
      const pts = [apply(m, 0, 0), apply(m, 1, 0), apply(m, 0, 1), apply(m, 1, 1)];
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const r = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      if (r.w >= min && r.h >= min) out.push(r);
    }
  });
  return out;
}

// Whether a box sits inside another (with a little room).
export const inside = (a: Rect, b: Rect, slack = 2) => a.x >= b.x - slack && a.y >= b.y - slack && a.x + a.w <= b.x + b.w + slack && a.y + a.h <= b.y + b.h + slack;
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Page numbers typed as "1, 3–4" into a list, for the page picker.
export function pagesFromText(s: string, n: number): number[] {
  const out = new Set<number>();
  for (const part of s.split(/[,;]/)) {
    const m = part.trim().match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let k = Math.min(a, b); k <= Math.max(a, b); k++) if (k >= 1 && k <= n) out.add(k);
  }
  return [...out].sort((a, b) => a - b);
}
