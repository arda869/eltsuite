import { useEffect, useRef } from 'react';
import { openMenuAt, type MenuItem } from '../../components/ContextMenu';
import { doubleTap, pinch } from '../../lib/touch';
import { TWO_FINGERS } from '../PdfNodes';
import { Ic } from './ui';
import type { useZoom } from './useZoom';
import { within } from '../../lib/buzz';
import './phone-pdf.css';

// A PDF on a phone: it opens to be read. Two fingers make the pages larger (and only the pages), two taps go close and
// back, and where you are is on the page, with the next page and the search behind it.
const MAX = 5; // times the width of the screen

export function usePhoneTouch(on: boolean, stage: HTMLElement | null, zoom: ReturnType<typeof useZoom>, reading: boolean) {
  const now = useRef({ zoom, reading });
  now.current = { zoom, reading };
  useEffect(() => {
    if (!on || !stage) return;
    const block = () => stage.querySelector<HTMLElement>('.pdf-block');
    let by = 1, at = { x: 0, y: 0 }, went = { x: 0, y: 0 };
    // While the fingers move, the drawn pages are stretched; let go, and they are drawn again at that size, sharp.
    const show = () => { const b = block(); if (b) b.style.transform = `translate(${went.x}px, ${went.y}px) scale(${by})`; };
    const to = (width: number, x: number, y: number, from: { x: number; y: number }) => {
      const b = block(), z = now.current.zoom;
      if (!b) return;
      const r = b.getBoundingClientRect(), fit = stage.clientWidth - 24, next = Math.max(fit, Math.min(fit * MAX, width));
      z.hold({ x: (from.x - r.left) / r.width, y: (from.y - r.top) / r.height, sx: x, sy: y });
      if (next <= fit + 1) z.set('width'); else z.set((z.percent * next) / z.width);
    };
    const offs = [
      pinch(stage, {
        // A line or a highlight the first finger began is not kept: it was two fingers all along.
        start: () => { window.dispatchEvent(new CustomEvent(TWO_FINGERS)); by = 1; went = { x: 0, y: 0 }; const b = block(); if (b) { b.style.transformOrigin = '0 0'; b.style.willChange = 'transform'; } },
        move: (s) => {
          const b = block();
          if (!b) return;
          const fit = stage.clientWidth - 24, full = now.current.zoom.width, next = within(by, by * s.scale, fit / full, (fit * MAX) / full), k = next / by, r = b.getBoundingClientRect();
          // The point between the fingers stays under them.
          went = { x: went.x + (s.x - r.left) * (1 - k) + s.dx, y: went.y + (s.y - r.top) * (1 - k) + s.dy };
          by = next; at = { x: s.x, y: s.y };
          show();
        },
        end: () => {
          const b = block(), z = now.current.zoom;
          if (!b) return;
          if (Math.abs(by - 1) < 0.02) { stage.scrollBy(-went.x, -went.y); b.style.transform = ''; b.style.willChange = ''; return; }
          to(z.width * by, at.x, at.y, at);
          b.style.transform = ''; b.style.willChange = '';
        },
      }),
      doubleTap(stage, (x, y) => {
        if (!now.current.reading || document.elementFromPoint(x, y)?.closest('button, a, input, textarea, .pdf-box')) return;
        const z = now.current.zoom, fit = stage.clientWidth - 24;
        window.getSelection()?.removeAllRanges();
        to(z.width > fit * 1.1 ? fit : fit * 2.2, x, y, { x, y });
      }),
    ];
    return () => offs.forEach((f) => f());
  }, [on, stage]);
}

/** Where you are, on the page. Pressed: the pages before and after, all of them, and the search. */
export function PageChip({ cur, count, go, find, pages }: { cur: number; count: number; go: (i: number) => void; find: () => void; pages: () => void }) {
  if (!count) return null;
  const items: MenuItem[] = [
    { label: 'Next page', icon: 'moveDown', disabled: cur >= count - 1, onClick: () => go(cur + 1) }, { label: 'Previous page', icon: 'moveUp', disabled: cur <= 0, onClick: () => go(cur - 1) },
    { label: 'All the pages', drawn: <Ic n="pages" size={18} />, onClick: pages }, { label: 'Search the PDF', drawn: <Ic n="search" size={18} />, onClick: find },
  ];
  return <button type="button" className="ppdf-chip" aria-haspopup="menu" aria-label={`Page ${cur + 1} of ${count}. Go to a page or search`} onClick={(e) => openMenuAt(e.currentTarget, items)}><span>{cur + 1} of {count}</span></button>;
}
