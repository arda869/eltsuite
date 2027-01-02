import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { loadOriginalPdf, loadPdf, openPdf, pdfjs, type PageSize } from './pdfData';
import { editsVersion, isLive, useEditsKnown, usePageEdits } from './edit/records';
import type { PdfEdit } from './edit/types';
import { scanEdits, wordsNow } from './edit/scan';
import { SeesAnswers } from './seesAnswers';
import { NotesOver } from './PageNotes';
import { useOcrWords, type OcrWord } from './ocr';
import { BOX_W } from './fitWords';
import './stack.css';

// The pages of a PDF, one under the other at the same width, drawn when they come into view.
// Anything placed on the pages goes in `children`, positioned in % of the whole stack.

// Two pages side by side (the "Two pages" view): pages go in pairs, each pair on one row as tall as
// its taller page, with a small gap between the columns. Everything placed on the pages follows,
// because it is all positioned through toStack and fromStack.
let SPREAD = false;
export const isPdfSpread = () => SPREAD;
export function setPdfSpread(on: boolean) {
  if (SPREAD === on) return;
  SPREAD = on;
  window.dispatchEvent(new CustomEvent('ll:pdf-spread'));
}
// Redraws whatever is positioned on the pages when the view changes.
export function useSpread() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    window.addEventListener('ll:pdf-spread', f);
    return () => window.removeEventListener('ll:pdf-spread', f);
  }, []);
  return SPREAD;
}
const GAP = 0.02, COL = (1 - GAP) / 2;
const ratioOf = (p?: PageSize) => (p ? p.h / p.w : 1.414);
function spreadRows(pages: PageSize[]) {
  const rows: { top: number; h: number }[] = [];
  let top = 0;
  for (let i = 0; i < pages.length; i += 2) {
    const h = Math.max(ratioOf(pages[i]), pages[i + 1] ? ratioOf(pages[i + 1]) : 0) * COL;
    rows.push({ top, h });
    top += h + (i + 2 < pages.length ? GAP : 0); // the same gap between rows as between columns
  }
  return { rows, total: top || 1.414 * COL };
}

export const stackTotal = (pages: PageSize[]) => (SPREAD ? spreadRows(pages).total : pages.reduce((n, p) => n + p.h / p.w, 0) || 1.414);
// From a point on a page (fractions of its width and height) to % of the whole stack, and back.
// pageLeft and pageW say where the page's column is (all of the width, when pages are one under another).
export function toStack(pages: PageSize[], page: number, x: number, y: number) {
  if (SPREAD) {
    const { rows, total } = spreadRows(pages);
    const row = rows[Math.floor(page / 2)] ?? { top: 0, h: 0 };
    const left = (page % 2) * (COL + GAP);
    const ph = ratioOf(pages[page]) * COL;
    return { left: (left + x * COL) * 100, top: ((row.top + y * ph) / total) * 100, pageH: (ph / total) * 100, pageW: COL * 100, pageLeft: left * 100 };
  }
  const tot = stackTotal(pages);
  let before = 0;
  for (let i = 0; i < Math.min(page, pages.length); i++) before += pages[i].h / pages[i].w;
  const ph = pages[page] ? pages[page].h / pages[page].w : 1.414;
  return { left: x * 100, top: ((before + y * ph) / tot) * 100, pageH: (ph / tot) * 100, pageW: 100, pageLeft: 0 };
}
export function fromStack(pages: PageSize[], fx: number, fy: number) {
  if (SPREAD) {
    const { rows, total } = spreadRows(pages);
    const at = fy * total;
    const k = Math.max(0, rows.findIndex((r, i) => at < r.top + r.h || i === rows.length - 1));
    const col = fx > COL + GAP / 2 && pages[k * 2 + 1] ? 1 : 0;
    const page = Math.min(pages.length - 1, k * 2 + col);
    const ph = ratioOf(pages[page]) * COL;
    return { page, x: Math.max(0, Math.min(1, (fx - col * (COL + GAP)) / COL)), y: Math.max(0, Math.min(1, (at - (rows[k]?.top ?? 0)) / ph)) };
  }
  const tot = stackTotal(pages);
  let at = fy * tot;
  for (let i = 0; i < pages.length; i++) {
    const ph = pages[i].h / pages[i].w;
    if (at <= ph || i === pages.length - 1) return { page: i, x: Math.max(0, Math.min(1, fx)), y: Math.max(0, Math.min(1, at / ph)) };
    at -= ph;
  }
  return { page: 0, x: fx, y: fy };
}

const docs = new Map<string, Promise<PDFDocumentProxy>>();
function usePdf(src: string, classId: string, rev = 0) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!src) return;
    const key = classId + '|' + src + '#' + rev + (isLive(src) ? '' : '!');
    // Open in its editor, a PDF is drawn from the upload, and each changed page on its own (useChanged).
    if (!docs.has(key)) docs.set(key, (isLive(src) ? loadOriginalPdf : loadPdf)(src, classId, rev).then(openPdf));
    let live = true;
    docs
      .get(key)!
      .then((d) => live && setPdf(d))
      .catch(() => {
        docs.delete(key);
        if (live) setError('We couldn’t open the PDF.');
      });
    return () => {
      live = false;
    };
  }, [src, classId, rev]);
  return { pdf, error };
}

// A page whose own words were changed: that page alone, with the changes in; null as uploaded. `wait`: not known or not
// ready yet, so nothing is drawn: the page as it was uploaded may hold answers somebody took out. `bad`: it couldn't be made.
function useChanged(src: string, classId: string, rev: number, n: number, wanted: boolean): { pdf: PDFDocumentProxy | null; sig: string; bad?: boolean; wait: boolean } {
  const sig = usePageEdits(src, n), known = useEditsKnown(src, rev);
  const [now, setNow] = useState<{ pdf: PDFDocumentProxy | null; sig: string; bad?: boolean }>({ pdf: null, sig: '' });
  useEffect(() => {
    if (!wanted && !sig) return;
    if (!sig) return setNow({ pdf: null, sig });
    if (!wanted) return;
    let live = true;
    void import('./edit/client').then((m) => m.editedPage({ src, classId, rev }, n, JSON.parse(sig) as PdfEdit[])).then(openPdf).then((pdf) => { if (live) setNow({ pdf, sig }); else void pdf.destroy(); }).catch((e) => { console.error('changed page', e); if (live) setNow((had) => ({ pdf: had.pdf, sig, bad: !had.pdf })); });
    return () => { live = false; };
  }, [src, classId, rev, n, sig, wanted]);
  const { pdf } = now;
  useEffect(() => () => { if (pdf) window.setTimeout(() => void pdf.destroy(), 4000); }, [pdf]); // after its last drawing
  return { ...now, wait: !known || (!!sig && now.sig !== sig) };
}
export const PAGE_DRAWN = 'll:pdf-page-drawn';

// The opened PDF, shared with the pages already drawn. With `original`, as it was uploaded.
export function getPdf(src: string, classId = '', rev = 0, original = false): Promise<PDFDocumentProxy> {
  const plain = isLive(src) && (original || !editsVersion(src));
  const key = classId + '|' + src + '#' + rev + (plain ? '' : isLive(src) ? '~' + editsVersion(src) : '!');
  if (!docs.has(key)) docs.set(key, (plain ? loadOriginalPdf : loadPdf)(src, classId, rev).then(openPdf));
  return docs.get(key)!;
}
// The words on a page, for reading it aloud. A scanned page has none (it is a picture of text).
export async function pageText(src: string, classId: string, n: number, rev = 0): Promise<string> {
  const pdf = await getPdf(src, classId, rev);
  const pg = await pdf.getPage(n + 1);
  const tc = await pg.getTextContent();
  return (tc.items as { str?: string; hasEOL?: boolean }[]).map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim();
}

function Page({ pdf: whole, n, begins, size, words, src, classId, rev }: { pdf: PDFDocumentProxy; n: number; begins: number; size: PageSize; words?: boolean; src: string; classId: string; rev: number }) {
  const ocrWords = useOcrWords(src, n);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [w, setW] = useState(0), [drawn, setDrawn] = useState(false), sees = useContext(SeesAnswers);
  const changed = useChanged(src, classId, rev, n, seen);
  const pdf = changed.pdf ?? whole, at = changed.pdf ? 1 : n + 1, shut = !!changed.bad && !sees, wait = shut || (changed.wait && !drawn);
  const busy = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    // On a phone the page is zoomed with two fingers: it is drawn again when they rest, and only what is near the screen.
    let near = false, timer = 0;
    const measure = () => { window.clearTimeout(timer); if (ref.current?.dataset.drawn !== '1' || !document.documentElement.hasAttribute('data-phone')) return setW(el.clientWidth); timer = window.setTimeout(() => near && setW(el.clientWidth), 160); };
    const io = new IntersectionObserver((es) => { near = es[es.length - 1].isIntersecting; if (near) { setSeen(true); measure(); } }, { rootMargin: '600px' });
    io.observe(el);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => (window.clearTimeout(timer), io.disconnect(), ro.disconnect());
  }, []);
  useEffect(() => {
    if (!seen || !w || wait || !ref.current) return;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let live = true;
    // One drawing at a time on a canvas: wait for the one before (pdf.js refuses two at once).
    const run = busy.current
      .then(() => (live ? pdf.getPage(at) : null))
      .then((pg) => {
      if (!pg || !live || !ref.current) return;
      const scale = (w / pg.getViewport({ scale: 1 }).width) * Math.min(2, window.devicePixelRatio || 1);
      const vp = pg.getViewport({ scale });
      // A page drawn again (its words were changed) is drawn aside first, so it never goes blank.
      const c = ref.current, again = c.dataset.drawn === '1', to = again ? document.createElement('canvas') : c;
      to.width = Math.round(vp.width);
      to.height = Math.round(vp.height);
      task = pg.render({ canvasContext: to.getContext('2d')!, viewport: vp }) as unknown as typeof task;
      task?.promise.then(() => {
        if (!live) return;
        if (again) { c.width = to.width; c.height = to.height; c.getContext('2d')!.drawImage(to, 0, 0); }
        c.dataset.drawn = '1';
        setDrawn(true);
        window.dispatchEvent(new CustomEvent(PAGE_DRAWN, { detail: { page: n, sig: changed.sig, canvas: ref.current } }));
      }).catch(() => {});
      // The words, invisible over the picture of the page, so they can be tapped.
      const host = textRef.current;
      if (host) {
        host.replaceChildren();
        const tvp = pg.getViewport({ scale: w / pg.getViewport({ scale: 1 }).width });
        host.style.setProperty('--scale-factor', String(tvp.scale));
        void Promise.all([pdfjs(), pg.getTextContent()]).then(([lib, tc]) => {
          if (!live) return;
          // A scanned page: the words OCR found, invisible over the picture, so they can be selected.
          if (ocrWords?.length) return void drawOcrWords(host, changed.sig ? wordsNow(ocrWords, scanEdits(JSON.parse(changed.sig) as PdfEdit[], n), size) : ocrWords, w, w * (size.h / size.w));
          const tl = new lib.TextLayer({ textContentSource: tc, container: host, viewport: tvp });
          void tl.render().catch(() => {});
        });
      }
      return task?.promise;
    });
    busy.current = run.catch(() => {});
    return () => {
      live = false;
      task?.cancel();
    };
  }, [seen, w, wait, pdf, at, n, ocrWords]); // eslint-disable-line react-hooks/exhaustive-deps
  // Always the same elements, so changing tool never throws away the drawn page.
  return (
    <span ref={wrapRef} className={'pdf-pagewrap' + (drawn || shut ? '' : ' wait')} style={{ aspectRatio: `${size.w} / ${size.h}` }}>
      <canvas ref={ref} className="pdf-page" aria-label={`Page ${n + begins + 1}`} />
      <div ref={textRef} className={'textLayer pdf-words' + (words ? '' : ' off')} />
      {!drawn && <span className="pdf-wait-say" role={n < 1 || shut ? 'status' : undefined}>{shut ? 'We couldn’t open this page. Open the PDF again.' : 'Opening the page…'}</span>}
    </span>
  );
}

// Boxes are laid out as on a page this wide, then drawn at the size the page is shown at: zooming never
// moves a line of their text. Boxes from before keep the look they had at this width.
export { BOX_W };
export function PdfStack({ src, pics, classId = '', pages, children, onDown, onPress, tool, first = 0, begins = 0, rev = 0 }: { /** Pages of the PDF these were taken from that came before them: for their numbers only. */ begins?: number; src: string; /** The pages as pictures, where the PDF itself isn’t at hand (a downloaded lesson). */ pics?: string[]; classId?: string; pages: PageSize[]; children?: ReactNode; onDown?: (e: React.PointerEvent<HTMLDivElement>) => void; /** Select, in the PDF app: the pages take the press, and their words are chosen. */ onPress?: (e: React.MouseEvent<HTMLDivElement>) => void; tool?: string; first?: number; rev?: number }) {
  const { pdf, error } = usePdf(src, classId, rev);
  const spread = useSpread();
  // How wide the pages are drawn, for boxes that keep their size on the page (PdfNodes, BOX_W).
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => el.style.setProperty('--pdf-k', String(el.clientWidth / BOX_W));
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Keep the text layer for selection and annotation, without opening a dictionary on click.
  const words = !tool || tool === 'select';
  return (
    <div ref={ref} className={'pdf-stack' + (tool ? ' tool-' + tool : '') + (words ? ' with-words' : '') + (spread ? ' spread' : '')} onPointerDown={onDown} onMouseDown={onPress}>
      <div className="pdf-pages" tabIndex={onPress ? -1 : undefined} contentEditable={false} suppressContentEditableWarning>
        {pages.map((p, i) => (pics ? <img key={i} className="pdf-page" src={pics[i]} alt={`Page ${i + first + begins + 1}`} style={{ aspectRatio: `${p.w} / ${p.h}` }} /> : pdf ? <Page key={i} pdf={pdf} n={i + first} begins={begins} size={p} words={words} src={src} classId={classId} rev={rev} /> : <span key={i} className="pdf-page pdf-wait" style={{ aspectRatio: `${p.w} / ${p.h}` }}>{!error && <span className="pdf-wait-say">Opening the page…</span>}</span>))}
        {error && <span className="pdf-err">{error}</span>}
      </div>
      {children}
    </div>
  );
}

// A small picture of one page, for the list of pages.
export function PdfThumb({ src, classId = '', n, size, rev = 0, wide = 120, over }: { /** The page's place in the open PDF, to show what was added to it (PageNotes). */ over?: number; src: string; classId?: string; n: number; size: PageSize; rev?: number; wide?: number }) {
  const { pdf: whole } = usePdf(src, classId, rev);
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  const changed = useChanged(src, classId, rev, n, seen);
  const [drawn, setDrawn] = useState(false), sees = useContext(SeesAnswers), wait = (changed.bad && !sees) || (changed.wait && !drawn);
  const pdf = changed.pdf ?? whole, page = changed.pdf ? 1 : n + 1;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!pdf || !seen || wait || !ref.current) return;
    let live = true;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    void pdf.getPage(page).then((pg) => {
      if (!live || !ref.current) return;
      const vp = pg.getViewport({ scale: (wide / pg.getViewport({ scale: 1 }).width) * Math.min(2, window.devicePixelRatio || 1) });
      // Drawn aside, so a page whose words changed keeps its old picture until the new one is ready.
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      task = pg.render({ canvasContext: c.getContext('2d')!, viewport: vp }) as unknown as typeof task;
      task?.promise.then(() => { const to = ref.current; if (!live || !to) return; to.width = c.width; to.height = c.height; to.getContext('2d')!.drawImage(c, 0, 0); setDrawn(true); }).catch(() => {});
    });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [pdf, seen, wait, page, wide]);
  const pic = <canvas ref={ref} className="pdf-thumb" style={{ aspectRatio: `${size.w} / ${size.h}` }} aria-hidden="true" />;
  return over === undefined ? pic : <span className="pdf-thumb-w">{pic}{drawn && <NotesOver page={over} size={size} />}</span>;
}

// OCR words as a text layer: each word in its place, stretched to its width, transparent.
function drawOcrWords(host: HTMLElement, words: OcrWord[], width: number, height: number) {
  host.replaceChildren();
  const ctx = document.createElement('canvas').getContext('2d');
  const frag = document.createDocumentFragment();
  for (const wd of words) {
    const span = document.createElement('span');
    const fs = Math.max(4, wd.h * height * 0.92);
    span.textContent = wd.t + ' ';
    span.className = 'ocr-word';
    span.style.cssText = `left:${wd.x * 100}%;top:${wd.y * 100}%;font-size:${fs}px;line-height:1;`;
    if (ctx) {
      ctx.font = `${fs}px sans-serif`;
      const natural = ctx.measureText(wd.t).width || 1;
      span.style.transform = `scaleX(${(wd.w * width) / natural})`;
    }
    frag.append(span);
  }
  host.append(frag);
}
