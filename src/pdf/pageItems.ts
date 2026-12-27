import type { Node as PMNode } from '@tiptap/pm/model';
import { toStack } from './PdfStack';
import type { PageSize } from './pdfData';

// What was drawn on a PDF's pages, and where: the highlight, pen line or shape at a place. They lie over the page's
// words and never take a press from them, so a press finds them here.
type Rect = { left: number; top: number; width: number; height: number };
export type Item = { /** Its place in the PDF, counted from the start of the block's content. */ off: number; size: number; node: PMNode };
const toLine = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1, dy = y2 - y1, k = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - x1 - k * dx, y - y1 - k * dy);
};
/** The item nearest this place of the screen, the one on top first. `r`: where the pages are. `lines`: pen lines and shapes only. */
export function itemAt(block: PMNode, pages: PageSize[], r: Rect, x: number, y: number, lines = false, reach = 10): Item | null {
  let best: (Item & { d: number }) | null = null;
  block.forEach((node, off) => {
    const a = node.attrs, at = toStack(pages, Number(a.page) || 0, 0, 0);
    const X = (v: number) => r.left + ((at.pageLeft + v * at.pageW) / 100) * r.width, Y = (v: number) => r.top + ((at.top + v * at.pageH) / 100) * r.height;
    let d = Infinity;
    if (node.type.name === 'pdfInk') {
      const p = (a.pts ?? []) as [number, number][];
      for (let i = 0; i < p.length; i++) d = Math.min(d, toLine(x, y, X(p[Math.max(0, i - 1)][0]), Y(p[Math.max(0, i - 1)][1]), X(p[i][0]), Y(p[i][1])));
    } else if (node.type.name === 'pdfShape') {
      const l = Math.min(X(a.x1), X(a.x2)), z = Math.max(X(a.x1), X(a.x2)), t = Math.min(Y(a.y1), Y(a.y2)), b = Math.max(Y(a.y1), Y(a.y2));
      if (a.kind === 'line' || a.kind === 'arrow') d = toLine(x, y, X(a.x1), Y(a.y1), X(a.x2), Y(a.y2));
      // A box or a circle is its line: a press in the middle of it is for what it goes round. The eraser takes it from inside too.
      else if (!lines && (a.kind === 'rect' || a.kind === 'ellipse') && x > l + reach && x < z - reach && y > t + reach && y < b - reach) d = Infinity;
      else d = Math.hypot(Math.max(l - x, 0, x - z), Math.max(t - y, 0, y - b));
    } else if (!lines && node.type.name === 'pdfMark') {
      if (x >= X(a.x) && x <= X(a.x + a.w) && y >= Y(a.y) && y <= Y(a.y + a.h)) d = reach - 0.5; // a line drawn over a highlight comes first
    }
    if (d < reach && (!best || d <= best.d)) best = { off, size: node.nodeSize, node, d };
  });
  return best;
}
/** Every part of the same highlight (one drag over several lines), as places in the block's content. */
export function partsOfMark(block: PMNode, off: number): number[] {
  const g = String(block.maybeChild(indexAt(block, off))?.attrs.g || ''), out: number[] = [];
  if (!g) return [off];
  block.forEach((n, o) => { if (n.type.name === 'pdfMark' && n.attrs.g === g) out.push(o); });
  return out;
}
const indexAt = (block: PMNode, off: number) => { let i = -1; block.forEach((_, o, k) => { if (o === off) i = k; }); return i; };
