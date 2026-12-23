import { useEffect, useMemo, useState } from 'react';
import { getPdf } from '../PdfStack';
import { ocrWordsOf } from '../ocr';
import { listWords, type PdfRef } from '../edit/client';
import type { PdfEdit } from '../edit/types';
import type { PageSize } from '../pdfData';
import type { Edges, Rect } from './header';

// The words a page already has at its top and foot, so nothing of ours is put over them: from the page
// itself, from changed words as they are now, and from what was read on a scan.
const BAND = 64;
const kept = new Map<string, Promise<Edges>>();
export function edgesOf(file: PdfRef, pages: PageSize[], edits: PdfEdit[]): Promise<Edges> {
  const key = JSON.stringify([file.src, file.rev, pages.length, edits.map((e) => [e.id, e.at]), pages.map((_, n) => ocrWordsOf(file.src, n).length)]);
  if (!kept.has(key)) {
    const p = read(file, pages, edits);
    p.catch(() => kept.delete(key));
    kept.set(key, p);
    for (const k of [...kept.keys()].slice(0, -4)) kept.delete(k);
  }
  return kept.get(key)!;
}
async function read(file: PdfRef, pages: PageSize[], edits: PdfEdit[]): Promise<Edges> {
  const pdf = await getPdf(file.src, '', file.rev, true), out: Edges = {}, near = (h: number) => (r: Rect) => r.w > 0 && (r.y < BAND || r.y + r.h > h - BAND);
  for (const [n, size] of pages.entries()) {
    if (n >= pdf.numPages) break;
    const mine = edits.filter((e) => e.page === n && e.k === 'text');
    let rects: Rect[];
    if (mine.length) rects = (await listWords(file, n, edits.filter((e) => e.page === n))).blocks.map((b) => ({ x: b.view.x * size.w, y: b.view.y * size.h, w: b.view.w * size.w, h: b.view.h * size.h }));
    else {
      const page = await pdf.getPage(n + 1), vp = page.getViewport({ scale: size.w / page.getViewport({ scale: 1 }).width });
      rects = ((await page.getTextContent()).items as { str?: string; transform: number[]; width: number; height: number }[]).filter((i) => i.str?.trim()).map((i) => {
        const [a, b, c, d, e, f] = i.transform, k = Math.hypot(a, b) || 1, up = Math.hypot(c, d) || i.height, u = [a / k, b / k], v = [c / (Math.hypot(c, d) || 1), d / (Math.hypot(c, d) || 1)];
        const p = [[0, -0.2 * up], [i.width, -0.2 * up], [0, 0.8 * up], [i.width, 0.8 * up]].map(([s, t]) => vp.convertToViewportPoint(e + u[0] * s + v[0] * t, f + u[1] * s + v[1] * t)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      });
      if (!rects.length || ocrWordsOf(file.src, n).length) rects = ocrWordsOf(file.src, n, size).map((w) => ({ x: w.x * size.w, y: w.y * size.h, w: w.w * size.w, h: w.h * size.h }));
    }
    out[n] = rects.filter(near(size.h));
  }
  return out;
}
// null until they are known.
export function useEdges(file: PdfRef, pages: PageSize[], edits: PdfEdit[], ocr: unknown, on: boolean): Edges | null {
  const [edges, setEdges] = useState<Edges | null>(null);
  const sig = useMemo(() => edits.map((e) => `${e.id}@${e.at}`).join(), [edits]);
  useEffect(() => {
    if (!on || !file.src || !pages.length) return;
    let live = true;
    void edgesOf(file, pages, edits).then((e) => live && setEdges(e), (e) => { console.error('pdf edges', e); if (live) setEdges({}); });
    return () => { live = false; };
  }, [on, file, pages.length, sig, ocr]); // eslint-disable-line react-hooks/exhaustive-deps
  return edges;
}
