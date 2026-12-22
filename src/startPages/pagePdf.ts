import type { PageSize } from '../pdf/pdfData';
import { PAGE_WORDS } from './pageWords';
import { INK, WEIGHT, DASH } from './pageLook';
import { A4, type PageDrawing } from './types';

/** A page to write on, as a real one-page PDF. The preview (PageArt) draws the same shapes. */
export async function pagePdf(d: PageDrawing): Promise<{ bytes: Uint8Array; pages: PageSize[] }> {
  const { PDFDocument, LineCapStyle, rgb } = await import('pdf-lib/dist/pdf-lib.esm.js');
  const ink = (hex: string) => rgb(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]));
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([A4.w, A4.h]);
  for (const l of d.lines) {
    page.drawLine({
      start: { x: l.x1, y: A4.h - l.y1 }, end: { x: l.x2, y: A4.h - l.y2 }, thickness: l.weight ?? WEIGHT, color: ink(INK[l.ink ?? 'line']),
      ...(l.dash ? { dashArray: DASH } : {}), ...(l.dots ? { dashArray: [0, l.dots], lineCap: LineCapStyle.Round } : {}),
    });
  }
  for (const w of d.words ?? []) page.drawSvgPath(PAGE_WORDS[w.word], { x: w.x, y: A4.h - w.y, color: ink(INK.word) });
  return { bytes: await pdf.save(), pages: [{ w: A4.w, h: A4.h }] };
}
