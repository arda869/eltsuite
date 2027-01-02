import type { PDFDocument } from 'pdf-lib';
import { openPdf } from './pdfData';

// A protected PDF: whoever made it lets people read it, but its pages are kept in code that can't be written into.
// Written into all the same, it no longer opens. So its pages are never changed or copied here (ProtectedPdf says
// why, in its message), and a download or print with notes has each page as a picture, just as the screen shows it. A PDF that
// opens only with a password never gets this far: it can't be uploaded.
const lib = () => import('pdf-lib/dist/pdf-lib.esm.js');
export class ProtectedPdf extends Error {}
export const PROTECTED_PAGES = 'This PDF is protected, so you can’t change or copy its pages. You can still write on it, highlight and add comments.';
export const PROTECTED_OTHER = 'The PDF you chose is protected, so we can’t copy its pages. Choose another PDF.';
export const PROTECTED_COPY = 'This PDF is protected, so each page in this copy is a picture. The copy looks the same and has your notes, but you can’t select or search the words.';

/** The PDF, to read or change its pages. A protected one is refused, never half-read. */
export async function openPages(bytes: Uint8Array, why = PROTECTED_PAGES): Promise<PDFDocument> {
  const pdf = await (await lib()).PDFDocument.load(bytes, { ignoreEncryption: true });
  if (pdf.isEncrypted) throw new ProtectedPdf(why);
  return pdf;
}

const SHARP = 216 / 72;
/** A new PDF with each page as a picture, the way up and the size it shows; only some of them with `pick` (from 0). */
export async function asPictures(bytes: Uint8Array, pick?: number[]): Promise<PDFDocument> {
  const out = await (await lib()).PDFDocument.create(), pdf = await openPdf(bytes);
  try {
    for (const n of pick?.map((k) => k + 1) ?? Array.from({ length: pdf.numPages }, (_, k) => k + 1)) {
      const pg = await pdf.getPage(n), size = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(SHARP, 5000 / Math.max(size.width, size.height)) }), c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.92));
      out.addPage([size.width, size.height]).drawImage(await out.embedJpg(new Uint8Array(await blob.arrayBuffer())), { x: 0, y: 0, width: size.width, height: size.height });
      c.width = c.height = 0;
    }
  } finally { void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy(); }
  return out;
}

// Copies whose pages are pictures, so a download can say so.
const pictures = new WeakSet<Uint8Array>();
export const arePictures = (bytes: Uint8Array) => pictures.has(bytes);
export const notePictures = (bytes: Uint8Array) => { pictures.add(bytes); return bytes; };
/** `to` was made from `from`. */
export const stillPictures = (from: Uint8Array, to: Uint8Array) => (pictures.has(from) ? notePictures(to) : to);
