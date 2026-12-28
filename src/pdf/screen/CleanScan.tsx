import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toStack, useSpread, getPdf } from '../PdfStack';
import type { PageSize } from '../pdfData';
import { Ic, Panel, Switch, apart, useStack } from './ui';
import type { Clean, Found, Pic } from './cleanScan';
import '../given/given.css';

// Clean up a scan: the page as it is and as it will be, side by side under a line you can move.
export const ALL_CLEAN: Clean = { straighten: true, light: true, cut: true };
const job = () => import('./cleanScan');
const pause = () => new Promise((r) => setTimeout(r, 0));
const canvasOf = (p: Pic) => { const c = document.createElement('canvas'); c.width = p.width; c.height = p.height; c.getContext('2d')!.putImageData(new ImageData(p.data, p.width, p.height), 0, 0); return c; };
const picOf = (c: HTMLCanvasElement): Pic => { const { data, width, height } = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return { data, width, height }; };
async function drawn(src: string, rev: number, page: number, wide: number): Promise<HTMLCanvasElement> {
  const pg = await (await getPdf(src, '', rev)).getPage(page + 1), vp = pg.getViewport({ scale: wide / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
  return c;
}
// A photo made ready before it becomes a page.
export async function cleanPicture(c: HTMLCanvasElement, what: Clean = ALL_CLEAN): Promise<HTMLCanvasElement> {
  const m = await job(), p = picOf(c);
  await pause();
  return canvasOf(m.cleaned(p, m.look(p), what));
}
// The finished page, sharp enough to print, as a PDF of one page as wide as the old one.
export async function cleanPage(src: string, rev: number, page: number, size: PageSize, what: Clean): Promise<{ bytes: Uint8Array; picture: HTMLCanvasElement }> {
  const picture = await cleanPicture(await drawn(src, rev, page, 2000), what);
  const { PDFDocument } = await import('pdf-lib/dist/pdf-lib.esm.js'), pdf = await PDFDocument.create();
  const blob = await new Promise<Blob | null>((r) => picture.toBlob(r, 'image/jpeg', 0.86));
  if (!blob) throw new Error('picture');
  const h = Math.round(((size.w * picture.height) / picture.width) * 100) / 100, img = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
  pdf.addPage([size.w, h]).drawImage(img, { x: 0, y: 0, width: size.w, height: h });
  return { bytes: await pdf.save(), picture };
}

export function useScan(src: string, rev: number, page: number, on: boolean) {
  const [what, setWhat] = useState<Clean>(ALL_CLEAN), [read, setRead] = useState(true), [found, setFound] = useState<Found | null>(null), [after, setAfter] = useState<HTMLCanvasElement | null>(null), [failed, setFailed] = useState(false);
  const from = useRef<{ key: string; pic: Pic; found: Found } | null>(null);
  useEffect(() => {
    if (!on) { from.current = null; setAfter(null); setFound(null); return; }
    let live = true;
    const key = `${src}#${rev}#${page}`;
    void (async () => {
      const m = await job();
      if (from.current?.key !== key) { setAfter(null); setFound(null); const pic = picOf(await drawn(src, rev, page, 1100)); from.current = { key, pic, found: m.look(pic) }; }
      await pause();
      if (!live || !from.current) return;
      setFound(from.current.found); setFailed(false);
      const c = canvasOf(m.cleaned(from.current.pic, from.current.found, what));
      if (live) setAfter(c);
    })().catch((e) => { console.error('clean up', e); if (live) setFailed(true); });
    return () => { live = false; };
  }, [src, rev, page, on, what]);
  return { what, setWhat, read, setRead, found, after, failed, page };
}
export type ScanState = ReturnType<typeof useScan>;

export function ScanLayer({ scan, pages }: { scan: ScanState; pages: PageSize[] }) {
  const stack = useStack(pages.length), ref = useRef<HTMLSpanElement>(null), [at, setAt] = useState(50);
  useSpread();
  useEffect(() => { const c = scan.after; if (c && ref.current) { c.setAttribute('aria-hidden', 'true'); ref.current.replaceChildren(c); } }, [scan.after, stack]);
  if (!stack || !scan.after || !pages[scan.page]) return null;
  const p = toStack(pages, scan.page, 0, 0);
  const drag = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.closest('.scan-layer')!.getBoundingClientRect(), to = (x: number) => setAt(Math.max(0, Math.min(100, Math.round(((x - box.left) / box.width) * 100)))), el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => to(ev.clientX), up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  return createPortal(
    <span className="scan-layer" {...apart} style={{ left: `${p.pageLeft}%`, top: `${p.top}%`, width: `${p.pageW}%`, height: `${p.pageH}%` }}>
      <span className="scan-after" ref={ref} style={{ clipPath: `inset(0 0 0 ${at}%)` }} />
      {at > 14 && <span className="scan-tag now">Now</span>}{at < 78 && <span className="scan-tag">Cleaned up</span>}
      <span className="scan-line" style={{ left: `${at}%` }}><button type="button" role="slider" aria-label="Where the cleaned page begins" aria-valuemin={0} aria-valuemax={100} aria-valuenow={at} aria-valuetext={`${at}% as it is now`} onPointerDown={drag} onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setAt((v) => Math.max(0, Math.min(100, v + d))); } }}><Ic n="prev" size={14} /><Ic n="next" size={14} /></button></span>
    </span>, stack);
}
export function ScanPanel({ scan, scanned, others, busy, clean, goScan, onClose }: { scan: ScanState; /** this page is a picture */ scanned: boolean; /** scanned pages in the PDF */ others: number[]; busy: boolean; clean: (pages: number[]) => void; goScan: () => void; onClose: () => void }) {
  const { found: f, what } = scan, set = (more: Partial<Clean>) => scan.setWhat({ ...what, ...more }), lean = f ? Math.abs(Math.round(f.lean)) : 0, none = !what.straighten && !what.light && !what.cut;
  if (!scanned) return <Panel icon="scan" title="Clean up a scan" onClose={onClose}><p className="pds-lead">This page isn’t a scan, so the page is already clean and sharp.</p>{others.length > 0 && <button type="button" className="btn small-btn" onClick={goScan}>Go to page {others[0] + 1}, which is a scan</button>}</Panel>;
  return (
    <Panel icon="scan" title="Clean up a scan" onClose={onClose} foot={<>
      <button type="button" className="btn primary pds-big" disabled={busy || !scan.after || none} onClick={() => clean([scan.page])}>{busy ? 'Cleaning up…' : 'Clean up this page'}</button>
      {others.length > 1 && <button type="button" className="btn pds-big" disabled={busy || none} onClick={() => clean(others)}>Clean up all {others.length} scanned pages</button>}
      <button type="button" className="btn pds-big" disabled={busy} onClick={onClose}>Leave the page as it is</button>
    </>}>
      <span className="scan-note"><b>This page is a photo</b><span>The words on this page are part of a picture. We can make the page clearer, and read the words for you.</span></span>
      {scan.failed && <p className="error" role="alert">We couldn’t look at this page just now. Close Clean up a scan and try again. Your PDF is unchanged.</p>}
      <h3>We’ll do these things</h3>
      <Switch label="Straighten the page" hint={!f ? 'Looking at the page…' : lean ? `The page leans ${lean} ${lean === 1 ? 'degree' : 'degrees'} to the ${f.lean > 0 ? 'right' : 'left'}` : 'The page is almost straight'} on={what.straighten} set={(straighten) => set({ straighten })} />
      <Switch label="Remove shadows and grey" hint="Prints clearly and saves ink" on={what.light} set={(light) => set({ light })} />
      <Switch label="Cut off the edges" hint={f && !f.edges ? 'We found no desk behind the page' : 'The desk behind the page goes'} on={what.cut} set={(cut) => set({ cut })} />
      <Switch label="Read the words" hint="So you can search, copy and hear the words" on={scan.read} set={scan.setRead} />
      <p className="scan-safe"><Ic n="lock" size={16} /><span>The cleaning happens on your computer. The page isn’t sent anywhere, and Undo brings the photo back until you close the PDF.</span></p>
    </Panel>
  );
}
