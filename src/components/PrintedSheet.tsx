import { useCallback, useEffect, useRef, useState } from 'react';

const SCREEN = `.toolbar { display: none !important; } html { background: transparent; } body { padding: 0 !important; background: transparent !important; overflow: hidden; } .page { margin: 0 0 24px !important; box-shadow: 0 1px 2px rgba(38,36,32,.12), 0 6px 18px rgba(38,36,32,.12) !important; } .page:last-child { margin-bottom: 0 !important; } html.reader .page { margin: 0 !important; box-shadow: none !important; }`;
const PAGE_PX = 794; // an A4 page at 100%
const READER_PX = 560; // narrower than this, the pages run on at a size you can read

/** Printed pages on screen: the print document itself in a frame, only scaled, so what is read here is what
 *  prints, and its words can be selected and read aloud. On a phone the same pages run on in one column. */
export function PrintedSheet({ html, width, title }: { html: string; width: number; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const reader = width < READER_PX;
  const fit = useCallback(() => {
    const f = frame.current, d = f?.contentDocument;
    if (!f || !d?.body || !(f.contentWindow as unknown as { __laidOut?: boolean }).__laidOut) return false;
    const root = d.documentElement;
    if (!d.getElementById('on-screen')) { const style = d.createElement('style'); style.id = 'on-screen'; style.textContent = SCREEN; d.head.append(style); }
    root.classList.toggle('reader', reader);
    root.style.zoom = reader ? '' : String(width / PAGE_PX);
    setHeight(Math.ceil(d.getElementById('pages')!.getBoundingClientRect().height * (reader ? 1 : zoomed(d, width / PAGE_PX))));
    return true;
  }, [reader, width]);
  useEffect(() => {
    let timer = 0;
    // The pages are laid out once their fonts have loaded.
    const wait = () => { if (!fit()) timer = window.setTimeout(wait, 80); };
    wait();
    return () => window.clearTimeout(timer);
  }, [fit, html]);
  return <div className={'printed-sheet' + (reader ? ' is-reader' : '')} style={{ width, minHeight: height ? undefined : width * 1.4 }} aria-busy={!height}>
    <iframe ref={frame} title={title} srcDoc={html} sandbox="allow-scripts allow-same-origin" scrolling="no" style={{ height: height || width * 1.4, visibility: height ? 'visible' : 'hidden' }} />
  </div>;
}

// Whether the browser already counts the zoom in what it measures (newer ones do).
function zoomed(d: Document, zoom: number) {
  const page = d.querySelector('.page');
  if (!page) return 1;
  const measured = page.getBoundingClientRect().width;
  return Math.abs(measured - PAGE_PX) < 2 && Math.abs(zoom - 1) > .01 ? zoom : 1;
}
