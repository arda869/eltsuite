import { useEffect, useRef, useState } from 'react';
import { Chevron } from './Chevron';
import { UiIcon } from './UiIcon';

// The pages as they will print, beside the print settings. It draws the very page the printer gets
// (lib/worksheetHtml.ts), laid out off screen first and then swapped in, so nothing blinks while a
// setting changes and the page you were looking at stays where it was.
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const EDGE = 24, GAP = 20;

export function PrintPreview({ draw, on, onPage, none = 'Choose a version to see its pages.' }: { /** Told which page is showing. */ onPage?: (page: number) => void; /** What it says when nothing prints. */ none?: string; draw: () => Promise<string>; /** Changes when the pages do; '' when nothing prints. */ on: string }) {
  const desk = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const tops = useRef<number[]>([]);
  const [pages, setPages] = useState(0);
  const [at, setAt] = useState(1);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // null: a whole page fits.
  const [zoom, setZoom] = useState<number | null>(null);
  const [shown, setShown] = useState(1);
  const scale = useRef(0);
  // The page someone has asked for, until it is reached: pages drawn again on the way don't stop them getting there.
  const going = useRef(0);
  const drawing = useRef(draw);
  drawing.current = draw;

  const topOf = (n: number) => Math.max(0, (tops.current[n - 1] ?? 0) - EDGE);
  const glide = (n: number) => {
    const box = desk.current;
    if (!box) return;
    const top = Math.min(topOf(n), box.scrollHeight - box.clientHeight);
    if (Math.abs(box.scrollTop - top) < 2) going.current = 0;
    box.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const place = () => {
    const f = frame.current, d = f?.contentDocument, box = desk.current;
    if (!f || !d || !box) return;
    // What is at the top stays there when the pages are drawn larger or smaller.
    const seen = Math.max(0, tops.current.filter((t) => t <= box.scrollTop + 1).length - 1);
    const down = scale.current && tops.current.length ? (box.scrollTop - tops.current[seen]) / scale.current : 0;
    const all = [...d.querySelectorAll<HTMLElement>('.page')];
    if (!all.length) return;
    all.forEach((p) => { p.style.zoom = '1'; });
    const real = all.map((p) => { const r = p.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    const wide = Math.max(...real.map((r) => r.w)), first = real[0];
    const fit = Math.max(0.2, Math.min((box.clientWidth - EDGE * 2) / wide, (box.clientHeight - EDGE * 2) / first.h));
    const k = zoom ?? fit, width = Math.max(box.clientWidth, wide * k + EDGE * 2);
    f.style.width = `${width}px`;
    let y = EDGE;
    tops.current = [];
    all.forEach((p, i) => {
      // Zoomed lengths are in the page's own measure.
      p.style.zoom = String(k);
      p.style.setProperty('position', 'absolute', 'important');
      p.style.left = `${Math.max(EDGE, (width - real[i].w * k) / 2) / k}px`;
      p.style.top = `${y / k}px`;
      tops.current.push(y);
      y += real[i].h * k + GAP;
    });
    f.style.height = `${y - GAP + EDGE}px`;
    if (scale.current && scale.current !== k) {
      box.scrollTop = down < 0 ? 0 : (tops.current[Math.min(seen, tops.current.length - 1)] ?? 0) + down * k;
      box.scrollLeft = (width - box.clientWidth) / 2;
    }
    // Asked for again, not set: a glide already under way carries on past a place that is only set.
    if (going.current) glide(Math.min(going.current, all.length));
    scale.current = k;
    setShown(k);
  };
  const placing = useRef(place);
  placing.current = place;

  useEffect(() => {
    if (!on) { frame.current?.remove(); frame.current = null; setPages(0); setBusy(false); return; }
    let off = false;
    let next: HTMLIFrameElement | null = null;
    setBusy(true);
    setFailed(false);
    const wait = window.setTimeout(async () => {
      try {
        const html = await drawing.current();
        if (off || !host.current) return;
        next = document.createElement('iframe');
        next.title = 'The pages';
        next.tabIndex = -1;
        next.setAttribute('aria-hidden', 'true');
        next.className = 'prv-frame getting-ready';
        host.current.append(next);
        const d = next.contentDocument!;
        d.open(); d.write(html); d.close();
        const w = next.contentWindow as unknown as { __laidOut?: boolean }, since = Date.now();
        while (!off && !w.__laidOut && Date.now() - since < 20000) await new Promise((r) => setTimeout(r, 60));
        if (off) return;
        if (!w.__laidOut) throw new Error('The pages didn’t finish loading.');
        const css = d.createElement('style');
        css.textContent = 'html, body { background: transparent !important; overflow: hidden !important; } body { padding: 0 !important; } .toolbar { display: none !important; } .page { margin: 0 !important; box-shadow: 0 0 0 1px rgba(38,36,32,.08), 0 6px 20px rgba(38,36,32,.14) !important; }';
        d.head.append(css);
        const box = desk.current!, keep = box.scrollTop;
        frame.current?.remove();
        frame.current = next;
        next.classList.remove('getting-ready');
        next = null;
        placing.current();
        if (!going.current) box.scrollTop = keep;
        const n = tops.current.length;
        setPages(n);
        setAt((a) => Math.max(1, Math.min(a, n)));
        setBusy(false);
      } catch (e) {
        if (off) return;
        console.error(e);
        next?.remove();
        next = null;
        setBusy(false);
        setFailed(true);
      }
    }, 200);
    return () => { off = true; window.clearTimeout(wait); next?.remove(); };
  }, [on, attempt]);

  useEffect(() => {
    placing.current();
    const box = desk.current;
    if (!box) return;
    const seen = new ResizeObserver(() => placing.current());
    seen.observe(box);
    return () => seen.disconnect();
  }, [zoom]);

  useEffect(() => onPage?.(at), [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (n: number) => { going.current = Math.max(1, Math.min(pages, n)); glide(going.current); };
  // The page on its way counts, so pressing Next three times quickly goes three pages on.
  const turn = (by: number) => go((going.current || at) + by);
  const scrolled = () => {
    const box = desk.current;
    if (!box) return;
    const end = box.scrollHeight - box.clientHeight;
    if (going.current && Math.abs(box.scrollTop - Math.min(topOf(going.current), end)) < 2) going.current = 0;
    const middle = box.scrollTop + box.clientHeight / 2;
    setAt(Math.max(1, tops.current.filter((t) => t <= middle).length));
  };
  const smaller = ZOOMS.filter((z) => z < shown - 0.01).at(-1), larger = ZOOMS.find((z) => z > shown + 0.01);
  return (
    <section className="prv" aria-label="Preview">
      <div className="prv-desk" ref={desk} tabIndex={0} role="group" aria-label={pages ? `The printed pages, ${pages} in all` : 'The printed pages'} aria-busy={busy} onScroll={scrolled} onWheel={() => { going.current = 0; }} onPointerDown={() => { going.current = 0; }} onKeyDown={() => { going.current = 0; }}>
        <div ref={host} className="prv-host" />
        {!on && <p className="prv-say">{none}</p>}
      </div>
      {busy && <span className="prv-busy" role="status">{pages ? 'Updating the pages…' : 'Getting the pages ready…'}</span>}
      {failed && (
        <div className="prv-fail" role="alert">
          <span>We couldn’t show the pages. You can still print them.</span>
          <button type="button" className="btn" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
        </div>
      )}
      <div className="prv-bar">
        <button type="button" className="icon-btn" aria-label="Previous page" data-tip="Previous page" disabled={at <= 1} onClick={() => turn(-1)}><Chevron side size={14} className="prv-back" /></button>
        <span className="prv-at">{pages ? `Page ${at} of ${pages}` : ''}</span>
        <button type="button" className="icon-btn" aria-label="Next page" data-tip="Next page" disabled={at >= pages} onClick={() => turn(1)}><Chevron side size={14} /></button>
        <span className="prv-gap" />
        <button type="button" className="icon-btn" aria-label="Zoom out" data-tip="Zoom out" disabled={!pages || !smaller} onClick={() => smaller && setZoom(smaller)}><UiIcon name="zoomOut" /></button>
        <span className="prv-z">{pages ? `${Math.round(shown * 100)}%` : ''}</span>
        <button type="button" className="icon-btn" aria-label="Zoom in" data-tip="Zoom in" disabled={!pages || !larger} onClick={() => larger && setZoom(larger)}><UiIcon name="zoomIn" /></button>
        <button type="button" className="btn small-btn" aria-pressed={zoom === null} disabled={!pages} onClick={() => setZoom(null)}>Whole page</button>
      </div>
    </section>
  );
}
