import type { El } from './model';
import { isLine, labelBox, textBox, type Box } from './geometry';

// Whether words fit where they are drawn. The measuring is passed in: in the browser it is the
// renderer's own layout with the real fonts (render.ts layoutText), in tests a simple stand-in.

export type Measure = (e: Partial<El>, width: number) => { lines: string[]; lh: number };

// Things with words in them.
export const hasWords = (e: El) => (e.t === 'text' || e.t === 'label' || (e.t === 'shape' && !isLine(e.shape) && !!e.text)) && !!(e.text ?? '').trim();

// Where a thing's words go, on the page. A text box grows with its words, so only the page stops it.
export function wordsArea(e: El): Box | null {
  if (e.t === 'text') return { x: e.x, y: e.y, w: e.w, h: e.h };
  if (e.t === 'label') return labelBox(e);
  if (e.t === 'shape' && !isLine(e.shape)) {
    const b = textBox(e);
    return { x: e.x + b.x, y: e.y + b.y, w: b.w, h: b.h };
  }
  return null;
}

// The height a text box needs for its words, as the editor works it out (render.ts textHeight).
export const wordsHeight = (e: Partial<El>, w: number, measure: Measure) => {
  const { lines, lh } = measure(e, w);
  return Math.ceil(Math.max(1, lines.length) * lh + 2);
};

// The lines of a thing's words that would be cut off: outside its box (a bubble, a label) or off the
// page. A line counts when more than a quarter of it is outside.
export function clippedLines(e: El, page: { w: number; h: number }, measure: Measure): string[] {
  if (!hasWords(e)) return [];
  const area = wordsArea(e);
  if (!area) return [];
  const { lines, lh } = measure(e, area.w);
  const height = Math.max(1, lines.length) * lh;
  const valign = e.t === 'label' ? 'middle' : e.valign;
  const top = area.y + (valign === 'middle' ? (area.h - height) / 2 : valign === 'bottom' ? area.h - height : 0);
  const slack = lh * 0.25;
  const turned = !!e.rot && e.t !== 'label';
  const out: string[] = [];
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const y0 = top + i * lh;
    const y1 = y0 + lh;
    // A text box grows to fit, so only the page can cut it; a bubble or a label cuts at its own edge.
    const inBox = e.t === 'text' || (y0 >= area.y - slack && y1 <= area.y + area.h + slack);
    // Turned text is judged as a whole by the page checks, not line by line.
    const onPage = turned || (y0 >= -slack && y1 <= page.h + slack && area.x >= -slack && area.x + area.w <= page.w + slack);
    if (!inBox || !onPage) out.push(line);
  });
  return out;
}
