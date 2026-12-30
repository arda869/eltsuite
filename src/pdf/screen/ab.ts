import type { PDFDocumentProxy } from 'pdfjs-dist';
import { latin } from '../../lib/pdfText';
import type { PageSize } from '../pdfData';
import { openPdf } from '../pdfData';
import { stillPictures } from '../protected';
import { finishPdf } from '../edit/client';
import { edgesOf } from './edges';
import { headerStamps, topLine, type Rect } from './header';
import { learnerName, shareOf, type Ab, type Who } from './abPlan';
import { learnersCopy, type CopyOf } from './copiesCore';

// The copies themselves. What each learner gets is in abPlan.ts.
const DPI = 300;
const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
type Item = { str?: string; transform: number[]; width: number; height: number };
// A page with parts taken out, as a picture. What was under them is in no layer of it: not the letters,
// not a drawing, not words read from a scan. The words outside them stay searchable.
async function picture(pdf: PDFDocumentProxy, n: number, size: PageSize, hide: Rect[]): Promise<{ png: Uint8Array; words: { t: string; x: number; y: number; h: number }[] }> {
  const pg = await pdf.getPage(n + 1), vp = pg.getViewport({ scale: DPI / 72 }), k = vp.width / size.w, c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
  for (const r of hide) {
    const x = Math.floor(r.x * k) - 1, y = Math.floor(r.y * k) - 1, w = Math.ceil(r.w * k) + 2, h = Math.ceil(r.h * k) + 2;
    g.fillStyle = round(g, x, y, w, h);
    g.fillRect(x, y, w, h);
  }
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/png'));
  const flat = pg.getViewport({ scale: size.w / pg.getViewport({ scale: 1 }).width }), words = ((await pg.getTextContent()).items as Item[]).flatMap((i) => {
    if (!i.str?.trim()) return [];
    const [a, b, cc, d, e, f] = i.transform, up = Math.hypot(cc, d) || i.height, l = Math.hypot(a, b) || 1;
    const ps = [[0, 0.05], [i.width, 0.05], [0, 0.65], [i.width, 0.65]].map(([s, t]) => flat.convertToViewportPoint(e + (a / l) * s + (cc / (up || 1)) * t * up, f + (b / l) * s + (d / (up || 1)) * t * up)), xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    return hide.some((r) => meets(box, r)) ? [] : [{ t: i.str, x: box.x, y: box.y + box.h, h: up }];
  });
  return { png: new Uint8Array(await blob.arrayBuffer()), words };
}
// The colour round a part, so the empty place looks like the paper: white, a tinted box or a grey photocopy.
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): string {
  const seen: number[][] = [], line = (lx: number, ly: number, lw: number, lh: number) => { if (lx < 0 || ly < 0 || lx + lw > g.canvas.width || ly + lh > g.canvas.height) return; const d = g.getImageData(lx, ly, lw, lh).data; for (let i = 0; i < d.length; i += 4 * 7) seen.push([d[i], d[i + 1], d[i + 2]]); };
  w = Math.max(1, Math.min(w, g.canvas.width - Math.max(0, x))); h = Math.max(1, Math.min(h, g.canvas.height - Math.max(0, y)));
  line(Math.max(0, x), y - 3, w, 1); line(Math.max(0, x), y + h + 3, w, 1); line(x - 3, Math.max(0, y), 1, h); line(x + w + 3, Math.max(0, y), 1, h);
  if (!seen.length) return '#fff';
  const mid = [0, 1, 2].map((i) => seen.map((s) => s[i]).sort((a, b) => a - b)[Math.floor(seen.length / 2)]);
  return `rgb(${mid.join()})`;
}

/** One learner's copy: a file of its own, without the other's pages and parts. */
export async function abCopy(of: CopyOf, who: Who, ab: Ab | undefined, titles: Record<number, string>, pages: number[]): Promise<Uint8Array> {
  const { keep, hide } = shareOf(who, ab, titles, pages);
  if (!keep.length) throw new Error(`${learnerName(who)} has no pages.`);
  // The meaning of a word that only the other learner sees would give it away.
  const w = of.words, words = w && { ...w, list: w.list.filter((x) => keep.includes(x.page) && !(hide[x.page] ?? []).some((p) => (x.x ?? -1) >= p.x - 0.005 && (x.x ?? -1) < p.x + p.w && (x.y ?? -1) >= p.y - 0.005 && (x.y ?? -1) < p.y + p.h)) };
  const first = await learnersCopy({ ...of, words }, keep);
  let bytes = first;
  const sizes = keep.map((n) => of.pages[n]), cut = keep.flatMap((n, i) => (hide[n] ? [i] : []));
  if (cut.length) {
    const { PDFDocument, StandardFonts } = await import('pdf-lib/dist/pdf-lib.esm.js'), pdf = await openPdf(bytes.slice()), from = await PDFDocument.load(bytes), out = await PDFDocument.create(), whole = keep.map((_, i) => i).filter((i) => !cut.includes(i)), took = await out.copyPages(from, whole);
    const font = await out.embedFont(StandardFonts.Helvetica);
    for (const i of keep.keys()) {
      if (!cut.includes(i)) { out.addPage(took.shift()!); continue; }
      const s = sizes[i], { png, words } = await picture(pdf, i, s, hide[keep[i]].map((p) => ({ x: p.x * s.w, y: p.y * s.h, w: p.w * s.w, h: p.h * s.h }))), page = out.addPage([s.w, s.h]);
      page.drawImage(await out.embedPng(png), { x: 0, y: 0, width: s.w, height: s.h });
      for (const w of words) { const t = latin(w.t); if (t) try { page.drawText(t, { x: w.x, y: s.h - w.y, size: Math.max(2, w.h * 0.8), font, opacity: 0 }); } catch { /* a letter the font can't show */ } }
    }
    void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy();
    bytes = await out.save();
  }
  const all = await edgesOf(of.file, of.pages, of.edits), edges = Object.fromEntries(keep.map((n, i) => [i, all[n] ?? []]));
  return stillPictures(first, await finishPdf(bytes, keep.map((_, i) => i), topLine(learnerName(who), sizes, edges, headerStamps(of.header, of.pages, keep, all))));
}
