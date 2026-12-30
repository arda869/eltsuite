import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf } from '../pdfData';
import { clearerPage, finishPdf } from '../edit/client';
import type { PdfEdit, Stamp } from '../edit/types';
import { learnersCopy, type CopyOf } from './copiesCore';
import { scaleOf } from './explain';
import { WELL, largerPlan, partsOf, withoutFoot, type Mask } from './largerPlan';
import { impose, placed } from './savers';

export type Large = { paper: 'a4' | 'a3'; k: number; clear: boolean };
export type LargeMade = { bytes: Uint8Array; poor: number[]; from: number; to: number; left: number }; // poor: pages that couldn’t be made larger well · from, to: the size of most words, in points · left: parts that kept their font

/** The learner’s copy in larger print, on more A4 pages or on A3. The PDF itself isn’t changed. */
export async function largerCopy(of: CopyOf, keep: number[], o: Large): Promise<LargeMade> {
  let edits = of.edits, left = 0;
  if (o.clear) {
    const other = edits.filter((e) => !keep.includes(e.page)), all: PdfEdit[] = [];
    for (const n of keep) { const r = await clearerPage(of.file, n, edits.filter((e) => e.page === n)); all.push(...r.edits); left += r.left; }
    edits = [...other, ...all];
  }
  const copy = await learnersCopy({ ...of, edits }, keep), pdf = await openPdf(copy.slice());
  try {
    const from = await usualSize(pdf);
    if (o.paper === 'a3') {
      const sizes = await Promise.all(keep.map(async (_, i) => (await pdf.getPage(i + 1)).getViewport({ scale: 1 }))), grow = sizes.map((s) => Math.min(1190.55 / Math.max(s.width, s.height), 841.89 / Math.min(s.width, s.height)));
      return { bytes: await impose(copy, 'one', 'a3'), poor: grow.flatMap((k, i) => (k < WELL ? [keep[i]] : [])), from, to: from * Math.min(...grow), left };
    }
    const { PDFDocument, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = await import('pdf-lib/dist/pdf-lib.esm.js');
    const parts = [];
    for (let i = 0; i < keep.length; i++) { const m = await maskOf(pdf, i), s = of.pages[keep[i]]; if (of.words?.end === null && of.words.foot[keep[i]]) m.on.fill(0, m.w * Math.floor(s.h - 33 * scaleOf(s))); parts.push(partsOf(of.words && (of.words.end === keep[i] || of.words.foot[keep[i]]) ? m : withoutFoot(m))); }
    const plan = largerPlan(parts, o.k), doc = await PDFDocument.load(copy), out = await PDFDocument.create(), stamps: Stamp[] = [];
    let n = 0;
    for (const [i, sheets] of plan.pages.entries()) {
      const src = await placed(out, doc.getPage(i)), pages = Array.from({ length: sheets.pages }, () => out.addPage([plan.W, plan.H]));
      for (const s of sheets.sets) {
        // The mask counts whole points, so there is white round each piece.
        const p = pages[s.page], y = plan.H - s.y - s.from.h * s.k;
        p.pushOperators(pushGraphicsState(), rectangle(s.x - s.k, y - s.k * 0.6, (s.from.w + 2) * s.k, (s.from.h + 1.2) * s.k), clip(), endPath());
        src.draw(p, s.x - s.from.x * s.k, plan.H - s.y - (src.h - s.from.y) * s.k, s.k);
        p.pushOperators(popGraphicsState());
      }
      pages.forEach(() => { n++; stamps.push({ page: n - 1, t: String(n), x: plan.W - 28, y: plan.H - 20, size: 13, c: '#262420', al: 'right' }); });
    }
    return { bytes: await finishPdf(await out.save(), null, stamps), poor: plan.pages.flatMap((s, i) => (s.least < WELL ? [keep[i]] : [])), from, to: from * Math.min(o.k, ...plan.pages.filter((s) => s.least >= WELL).map((s) => s.least)), left };
  } finally { void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy(); }
}
// Where there is something on the page: anything that isn’t the paper’s own colour.
export async function maskOf(pdf: PDFDocumentProxy, i: number): Promise<Mask> {
  const pg = await pdf.getPage(i + 1), S = 3, vp = pg.getViewport({ scale: S }), c = document.createElement('canvas'), w = Math.ceil(vp.width / S), h = Math.ceil(vp.height / S);
  c.width = w * S; c.height = h * S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
  const d = g.getImageData(0, 0, c.width, c.height).data, tone = (p: number) => (d[p] * 3 + d[p + 1] * 6 + d[p + 2]) / 10, count = new Uint32Array(256), on = new Uint8Array(w * h);
  for (let p = 0; p < d.length; p += 4 * 13) count[Math.round(tone(p))]++;
  const paper = count.indexOf(Math.max(...count)), far = paper > 250 ? 6 : 28;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (Math.abs(tone((y * c.width + x) * 4) - paper) > far) on[Math.floor(y / S) * w + Math.floor(x / S)] = 1;
  c.width = c.height = 0;
  return { w, h, on };
}
// The size most of the words are, in points.
async function usualSize(pdf: PDFDocumentProxy): Promise<number> {
  const by = new Map<number, number>();
  for (let n = 1; n <= Math.min(pdf.numPages, 12); n++) for (const i of (await (await pdf.getPage(n)).getTextContent()).items as { str?: string; transform: number[] }[]) if (i.str?.trim()) { const s = Math.round(Math.hypot(i.transform[2], i.transform[3]) * 2) / 2; by.set(s, (by.get(s) ?? 0) + i.str.length); }
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
