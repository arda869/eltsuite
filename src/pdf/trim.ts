import { useEffect, useRef, useState } from 'react';
import { PAGE_DRAWN } from './PdfStack';
import { both, emptyTop, marksOn, shownFor, WHOLE, type Sides } from './trimMarks';
export { WHOLE, type Sides } from './trimMarks';

// On a phone a PDF opens with its words as wide as the screen: the white at both sides of its pages is past the edges.
// Where the words, lines and pictures are is read from the pages as they are drawn, before anybody sees them, and from
// everything put on them. One size for the whole PDF, so it never jumps from page to page. A page with a mark near its
// edge keeps its edge.

const LOOK = 420;
const small = typeof document === 'undefined' ? null : document.createElement('canvas');
function look(c: HTMLCanvasElement, first: boolean): Sides | null {
  if (!small || !c.width) return WHOLE;
  small.width = Math.min(LOOK, c.width); small.height = Math.max(1, Math.round((c.height * small.width) / c.width));
  const g = small.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, small.width, small.height);
  try { const page = g.getImageData(0, 0, small.width, small.height), at = marksOn(page); return first && at ? { ...at, t: emptyTop(page) } : at; } catch { return WHOLE; }
}
/** Boxes, highlights, lines, comments and the header: everything put on the pages. */
function added(stack: HTMLElement): Sides | null {
  const s = stack.getBoundingClientRect();
  let out: Sides | null = null;
  // The marks of comments stand over the window, not in the pages.
  if (s.width) for (const el of [...stack.querySelectorAll('.pdf-box, .pdf-ans-n, .pdf-mark, svg:not(.pdf-box svg) :is(path, line, rect, ellipse, circle, text, image)'), ...(stack.closest('.pdff-page') ? document.querySelectorAll('.cx-lit') : [])]) {
    const b = el.getBoundingClientRect();
    if (b.width || b.height) out = both(out, { l: Math.max(0, (b.left - s.left) / s.width), r: Math.min(1, (b.right - s.left) / s.width), t: Math.max(0, (b.top - s.top) / s.width) });
  }
  return out;
}

const known = new Map<string, Sides>();
/** The sides of the PDF inside `host` to show at a width of `screen`; null until its first page is drawn. */
export function useTrim(host: HTMLElement | null, on: boolean, screen: number, name = ''): Sides | null {
  const [shown, setShown] = useState<Sides | null>(null), marks = useRef<Sides | null>(null), now = useRef({ shown, screen });
  now.current = { shown, screen };
  useEffect(() => {
    marks.current = known.get(name) ?? null;
    setShown(on && marks.current && now.current.screen ? shownFor(marks.current, now.current.screen) : null);
    if (!on || !host) return;
    let timer = 0, down = false;
    const first = (c: HTMLCanvasElement) => c === host.querySelector('canvas.pdf-page');
    const settle = (more: Sides | null) => {
      const stack = host.querySelector<HTMLElement>('.pdf-stack');
      if (!stack || stack.classList.contains('spread')) return setShown(WHOLE);
      const drawnTop = marks.current?.t ?? more?.t, put = added(stack);
      // The top is only known once the first page is drawn: what is put on the pages says nothing before.
      if (put && drawnTop === undefined) delete put.t;
      marks.current = both(marks.current, both(more, put));
      if (name && marks.current) known.set(name, marks.current);
      const { shown: had, screen: w } = now.current, next = shownFor(marks.current, w);
      // It only ever shows more, and only when something would be out of sight.
      if (!had || next.l < had.l - 0.002 || next.r > had.r + 0.002 || (next.t !== undefined && (had.t === undefined || next.t < had.t - 0.002))) { const all = had ? both(had, next)! : next; now.current.shown = all; setShown(all); }
    };
    const drawn = (e: Event) => { const c = (e as CustomEvent<{ canvas: HTMLCanvasElement | null }>).detail.canvas; if (c && host.contains(c)) settle(look(c, first(c))); };
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (!down && host.querySelector('canvas.pdf-page[data-drawn="1"]')) settle(null); }, 400); };
    const press = () => { down = true; }, lift = () => { down = false; later(); };
    const seen = new MutationObserver((l) => { if (l.some((m) => !(m.target as Element).closest?.('.pdf-pages'))) later(); });
    for (const c of host.querySelectorAll<HTMLCanvasElement>('canvas.pdf-page[data-drawn="1"]')) settle(look(c, first(c)));
    seen.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'd'] });
    window.addEventListener(PAGE_DRAWN, drawn); window.addEventListener('pointerdown', press, true); window.addEventListener('pointerup', lift, true); window.addEventListener('pointercancel', lift, true);
    return () => { window.clearTimeout(timer); seen.disconnect(); window.removeEventListener(PAGE_DRAWN, drawn); window.removeEventListener('pointerdown', press, true); window.removeEventListener('pointerup', lift, true); window.removeEventListener('pointercancel', lift, true); };
  }, [host, on, name]);
  // The phone was turned: the air at the sides is another share of the page.
  useEffect(() => { if (on && screen && marks.current) setShown(shownFor(marks.current, screen)); }, [on, screen]);
  return on ? shown : WHOLE;
}
