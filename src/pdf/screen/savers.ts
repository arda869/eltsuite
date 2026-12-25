import type { PDFPage } from 'pdf-lib';
import { openPdf } from '../pdfData';
import { openPages, stillPictures } from '../protected';
import { sidesOf, type Layout } from './impose';

// Save paper and ink: two pages on a sheet, a booklet, and black and white without grey backgrounds.
const lib = () => import('pdf-lib/dist/pdf-lib.esm.js');
export const PAPER = { a4: [595.28, 841.89], a3: [841.89, 1190.55] } as const;
export type PaperSize = keyof typeof PAPER;

/** Where a page goes to fill a place on the sheet, the way up it is read. */
export async function placed(out: Awaited<ReturnType<(typeof import('pdf-lib'))['PDFDocument']['create']>>, page: PDFPage) {
  const { degrees } = await lib(), b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, em = await out.embedPage(page, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height });
  const w = r % 180 ? b.height : b.width, h = r % 180 ? b.width : b.height;
  return { w, h, draw: (to: PDFPage, x: number, y: number, k: number) => to.drawPage(em, { x: x + (r === 180 ? b.width : r === 270 ? b.height : 0) * k, y: y + (r === 90 ? b.width : r === 180 ? b.height : 0) * k, xScale: k, yScale: k, rotate: degrees(-r) }) };
}
export async function impose(bytes: Uint8Array, how: Layout, paper: PaperSize): Promise<Uint8Array> {
  const { PDFDocument } = await lib(), from = await openPages(bytes), out = await PDFDocument.create(), pages = await Promise.all(from.getPages().map((p) => placed(out, p)));
  const [short, long] = PAPER[paper], wide = pages[0].w > pages[0].h;
  for (const side of sidesOf(pages.length, how)) {
    // Upright pages lie side by side on a sheet on its side; wide ones go one above the other.
    const [W, H] = how === 'one' ? (wide ? [long, short] : [short, long]) : wide ? [short, long] : [long, short], sheet = out.addPage([W, H]), across = how !== 'one' && !wide, cw = across ? W / 2 : W, ch = how !== 'one' && wide ? H / 2 : H;
    side.forEach((n, i) => {
      if (n === null) return;
      const p = pages[n], k = Math.min(cw / p.w, ch / p.h);
      p.draw(sheet, (across ? i * cw : 0) + (cw - p.w * k) / 2, (ch < H ? (1 - i) * ch : 0) + (ch - p.h * k) / 2, k);
    });
  }
  return stillPictures(bytes, await out.save());
}

// How dark a grey prints. Paper, tints and pale panels print as nothing; words print darker than they were.
export const ink = (v: number) => (v >= 0.8 ? 1 : v <= 0.45 ? v * 0.75 : 0.3375 + ((v - 0.45) / 0.35) * 0.6625);
export async function blackAndWhite(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument } = await lib(), pdf = await openPdf(bytes.slice()), out = await PDFDocument.create(), map = new Uint8ClampedArray(256).map((_, i) => Math.round(ink(i / 255) * 255));
  for (let n = 1; n <= pdf.numPages; n++) {
    const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 300 / 72 }), size = pg.getViewport({ scale: 1 }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = map[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])];
    g.putImageData(img, 0, 0);
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.88));
    out.addPage([size.width, size.height]).drawImage(await out.embedJpg(new Uint8Array(await blob.arrayBuffer())), { x: 0, y: 0, width: size.width, height: size.height });
    c.width = c.height = 0;
  }
  void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy();
  return out.save();
}
