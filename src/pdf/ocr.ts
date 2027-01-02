import { newWordsIn } from './searchNote';
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { db } from '../lib/firebase';
import { pdfjs } from './pdfData';
import { getPdf } from './PdfStack';
import { liveEdits } from './edit/records';
import { scanEdits, wordsNow, wordsText, type Size } from './edit/scan';

// Reading a scanned PDF (OCR). A scan is a picture of text: no words to select, copy or search.
// The OCR engine and its English model are our own files (public/ocr), so the pages are
// read in the teacher's browser and never sent anywhere. The words found, with where each sits on
// its page, are kept with the file (sharedDocs/{id}/ocr/p{n}), so everyone it is shared with gets
// them and nobody reads the same page twice.

export type OcrWord = { t: string; x: number; y: number; w: number; h: number; c?: number }; // fractions of the page · c: how sure we are, out of 100, when that is under 80
export type OcrPage = { text: string; words: OcrWord[]; conf: number; turn?: number }; // turn: quarter turns the page has had since it was read
type Store = Record<number, OcrPage>;

const ocrCol = (fileId: string) => collection(db, 'sharedDocs', fileId, 'ocr');

// Kept by src so pages can find their words without passing them down.
const byFile = new Map<string, Store>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

export function useOcr(fileId: string | undefined, src: string): Store {
  const [store, setStore] = useState<Store>(() => byFile.get(src) ?? {});
  useEffect(() => {
    if (!fileId) return;
    return onSnapshot(ocrCol(fileId), (s) => {
      const next: Store = {};
      s.docs.forEach((d) => {
        const n = Number(d.id.replace(/^p/, ''));
        try { if (Number.isInteger(n)) next[n] = { text: String(d.get('text') ?? ''), words: JSON.parse(String(d.get('words') ?? '[]')), conf: Number(d.get('conf')) || 0, turn: Number(d.get('turn')) || 0 }; } catch { /* a damaged page is read again */ }
      });
      byFile.set(src, next);
      setStore(next);
      notify();
    }, () => {});
  }, [fileId, src]);
  return store;
}

// For a page: its OCR words, when the PDF has none of its own.
export function useOcrWords(src: string, n: number): OcrWord[] | null {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  return byFile.get(src)?.[n]?.words ?? null;
}
// What was read on a page as it is now: a line changed with Edit text says its new words.
export const ocrWordsOf = (src: string, n: number, size?: Size): OcrWord[] => { const words = byFile.get(src)?.[n]?.words ?? []; return size ? wordsNow(words, scanEdits(liveEdits(src), n), size) : words; };
export const ocrText = (src: string, n: number, size: Size) => { const p = byFile.get(src)?.[n]; return p ? (scanEdits(liveEdits(src), n).length ? wordsText(ocrWordsOf(src, n, size)) : p.text) : ''; };

// Does the page have real text? A scan has none, or only a few stray characters.
export async function pageHasText(pdf: PDFDocumentProxy, n: number): Promise<boolean> {
  const tc = await (await pdf.getPage(n + 1)).getTextContent();
  const chars = (tc.items as { str?: string }[]).reduce((k, i) => k + (i.str ?? '').trim().length, 0);
  return chars > 20;
}

/**
 * The pages whose words are a picture, so they can't be selected or searched until they are read (OCR). A page to write
 * on (our Writing page, ruled or squared paper) has no picture and next to no words: there is nothing on it to read.
 */
export async function scannedPages(pdf: PDFDocumentProxy, going: () => boolean = () => true): Promise<number[]> {
  const out: number[] = [], { OPS } = await pdfjs();
  const PICTURES = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObject, OPS.paintImageMaskXObjectGroup, OPS.paintImageMaskXObjectRepeat]);
  // Shapes filled in: the letters of a page whose words are drawn, not written. Ours has a few (Name, Date, Title).
  const FILLED = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]), FEW = 12;
  // Looking at what is drawn takes a while on a real scan, whose pages are large: only small files and the first few pages.
  const small = (await pdf.getDownloadInfo().catch(() => ({ length: Infinity }))).length / pdf.numPages < 30000;
  for (let i = 0, looked = 0; i < pdf.numPages && going(); i++) {
    if (await pageHasText(pdf, i).catch(() => true)) continue;
    if (small || looked++ < 3) {
      const ops = await pdf.getPage(i + 1).then((p) => p.getOperatorList()).then((l) => l.fnArray, () => null);
      if (ops && !ops.some((f) => PICTURES.has(f)) && ops.filter((f) => FILLED.has(f)).length <= FEW) continue;
    }
    out.push(i);
  }
  return out;
}

type Worker = { recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string; confidence: number; words?: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[] } }>; terminate: () => Promise<unknown> };
let worker: Promise<Worker> | null = null;
function getWorker(): Promise<Worker> {
  // The library's own browser build (an ES module), not its CommonJS entry.
  worker ??= import('tesseract.js/dist/tesseract.esm.min.js').then(async (m) => {
    const T = (m as unknown as { default?: typeof m }).default ?? m;
    return (await T.createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/', langPath: '/ocr/', gzip: true, workerBlobURL: false })) as unknown as Worker;
  }).catch((e) => { worker = null; throw e; });
  return worker;
}
// Closed once the page it is on is done: closing it in the middle leaves the library talking to nobody.
let job: Promise<unknown> = Promise.resolve();
export async function stopOcr() {
  const w = worker;
  worker = null;
  await job;
  if (w) await (await w.catch(() => null))?.terminate().catch(() => {});
}

// Read one page: drawn about 2,000 pixels wide (sharp enough for small print), then read.
export async function readPage(pdf: PDFDocumentProxy, n: number, stop?: AbortSignal): Promise<OcrPage> {
  const pg = await pdf.getPage(n + 1);
  const base = pg.getViewport({ scale: 1 });
  const vp = pg.getViewport({ scale: Math.min(4, 2000 / base.width) });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width);
  c.height = Math.round(vp.height);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: ctx, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
  return readPicture(c, stop);
}

// Read a picture of a page (a scanned PDF page drawn above, or a Resource Hub kit page): the words
// it shows and where each sits, as fractions of the picture.
export async function readPicture(c: HTMLCanvasElement, stop?: AbortSignal): Promise<OcrPage> {
  // A page being read can't be left halfway, but nobody has to wait for it.
  const left = new Promise<never>((_, no) => { const f = () => no(new DOMException('Stopped', 'AbortError')); if (stop?.aborted) f(); else stop?.addEventListener('abort', f, { once: true }); });
  left.catch(() => {});
  const read = getWorker().then((w) => w.recognize(c));
  job = read.catch(() => {});
  const { data } = await Promise.race([read, left]);
  const words = (data.words ?? [])
    // Specks read as a letter or two are left out. Whole words run together (“tothebeach”) are in no dictionary, so they
    // come with little confidence too, and those are kept: what is found in the page's text has its place on the page.
    .filter((w) => w.text.trim() && (w.confidence > 30 || /^\p{L}[\p{L}’'-]{3,}[.,;:?!]?$/u.test(w.text.trim())))
    .map((w) => ({ t: w.text, x: w.bbox.x0 / c.width, y: w.bbox.y0 / c.height, w: (w.bbox.x1 - w.bbox.x0) / c.width, h: (w.bbox.y1 - w.bbox.y0) / c.height, ...(w.confidence < 80 ? { c: Math.round(w.confidence) } : {}) }));
  const round = (v: number) => Math.round(v * 10000) / 10000;
  return { text: data.text.trim(), conf: Math.round(data.confidence), words: words.map((w) => ({ t: w.t, x: round(w.x), y: round(w.y), w: round(w.w), h: round(w.h), ...(w.c === undefined ? {} : { c: w.c }) })) };
}

export async function saveOcrPage(fileId: string, n: number, p: OcrPage) {
  await setDoc(doc(ocrCol(fileId), 'p' + n), { text: p.text.slice(0, 200_000), words: JSON.stringify(p.words).slice(0, 800_000), conf: p.conf, at: Date.now() });
  newWordsIn(fileId);
}

// The words a scanner put under the picture of a page, as if we had read them: a piece of text at a
// time, its words sharing out its length.
export async function hiddenWords(src: string, rev: number, n: number): Promise<OcrWord[]> {
  const pg = await (await getPdf(src, '', rev, true)).getPage(n + 1), vp = pg.getViewport({ scale: 1 }), out: OcrWord[] = [];
  for (const i of (await pg.getTextContent()).items as { str?: string; transform: number[]; width: number; height: number }[]) {
    if (!i.str?.trim()) continue;
    const [a, b, c, d, e, f] = i.transform, along = Math.hypot(a, b) || 1, up = Math.hypot(c, d) || i.height;
    for (const m of i.str.matchAll(/\S+/g)) {
      const at = [m.index!, m.index! + m[0].length].flatMap((k) => [-0.2, 0.75].map((v) => vp.convertToViewportPoint(e + (a / along) * (k / i.str!.length) * i.width + (c / up) * v * up, f + (b / along) * (k / i.str!.length) * i.width + (d / up) * v * up))), xs = at.map((p) => p[0] / vp.width), ys = at.map((p) => p[1] / vp.height);
      out.push({ t: m[0], x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
    }
  }
  return out;
}
