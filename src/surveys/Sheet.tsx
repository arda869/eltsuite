import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { LookParts, PageProps } from './look';

// One page of a survey on the maker's own page: drawn with the same parts and styles people answer it with, a little smaller,
// and as high as what is written on it.

/** The page is laid out this wide and then drawn to fit; a narrow place gets the page a phone gets. */
const WIDE = 1080, NARROW = 620, LEAST = { wide: { cover: 640, step: 732, end: 560 }, thin: { cover: 620, step: 480, end: 520 } };

export function Sheet({ look, parts, page, layout, words, title, quiet, foot, children }: {
  look: string; parts: LookParts; page: PageProps; layout: string; words?: string; title?: string; /** Several questions on it: no picture under them. */ quiet?: boolean;
  /** Under the page, as people see it: Back, how far, Next. */ foot?: ReactNode; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [h, setH] = useState(0), [near, setNear] = useState(false);
  const wide = w >= NARROW, k = wide ? Math.min(1, w / WIDE) : 1, least = quiet ? 0 : LEAST[wide ? 'wide' : 'thin'][page.at];
  useLayoutEffect(() => {
    const el = box.current!, o = new ResizeObserver(([e]) => setW(e.contentRect.width)), see = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '900px 0px' });
    o.observe(el); see.observe(el); setW(el.clientWidth);
    return () => { o.disconnect(); see.disconnect(); };
  }, []);
  // As high as its words, at least a page: it is set low, and what doesn't fit is added.
  useLayoutEffect(() => {
    const frame = inner.current;
    if (!frame || !w) return;
    const fit = () => { const p = frame.querySelector<HTMLElement>('.svy-page')!; frame.style.height = least + 'px'; const next = least + Math.max(0, p.scrollHeight - p.clientHeight); frame.style.height = Math.ceil(next) + 1 + 'px'; setH(next); };
    fit();
    let held = 0; const o = new ResizeObserver(() => { cancelAnimationFrame(held); held = requestAnimationFrame(fit); });
    frame.querySelectorAll('[data-fit]').forEach((x) => o.observe(x)); void document.fonts?.ready.then(fit);
    return () => { cancelAnimationFrame(held); o.disconnect(); };
  }, [w, least, look, page.at, near]);
  const { Page, Strip } = parts;
  return (
    <div className="svc-sheet" ref={box} style={{ height: Math.floor(h * k) || undefined }}>
      <div className="svc-scale" ref={inner} style={{ width: wide ? w / k : '100%', transform: k < 1 ? `scale(${k})` : undefined }}>
        <div className="svy-frame" data-sv-look={look}><div className="svy" data-light-ok="" data-at={page.at} data-layout={layout} data-words={words} data-title={title} data-left={page.at === 'step' ? Math.min(3, page.n - 1 - page.i) : undefined} data-quiet={quiet || undefined} style={{ ['--svy' as string]: page.tone } as CSSProperties}>
          {near && Page && <Page {...page} />}
          <div className="svy-page">{children}{!quiet && page.at === 'step' && Strip && (near ? <Strip {...page} /> : null)}</div>
          {foot}
        </div></div>
      </div>
    </div>
  );
}
