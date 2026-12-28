import { useEffect, useRef, type ReactNode } from 'react';
import { usePhone } from '../../components/phone';
import { doubleTap, glide, pinch } from '../../lib/touch';
import { closeUp, MOST, READ, SPACE } from './closeUp';
import { within } from '../../lib/buzz';

// The pages of a learner's PDF on a phone. They open as wide as the screen, so no line has to be pulled sideways.
// Pressing an answer box moves in on it: its words are 16 px or more and it stays in view above the keyboard. When the
// learner has finished with the box, the page goes back to where it was. Two fingers and a double tap zoom as in the
// rest of the app. On a larger screen this does nothing.

export function PhonePages({ drawing, label, children }: { /** A pen is in the hand: a finger draws, and two still move the page. */ drawing: boolean; /** Named, it can be scrolled with the keyboard. */ label?: string; children: ReactNode }) {
  const phone = usePhone(), view = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), pen = useRef(drawing);
  pen.current = drawing;
  useEffect(() => {
    const v = view.current, page = inner.current;
    if (!phone || !v || !page) return;
    let zoom = 1, box: HTMLElement | null = null, since = 0, before: { zoom: number; left: number; top: number } | null = null, timer = 0;
    const set = (z: number, left: number, top: number, smooth = false) => {
      const was = page.getBoundingClientRect();
      zoom = z; page.style.width = `${z * 100}%`; v.toggleAttribute('data-larger', z > 1.01);
      v.scrollLeft = left; v.scrollTop = top;
      const is = page.getBoundingClientRect();
      if (smooth && is.width) glide(page, { from: { transform: `translate(${was.left - is.left}px, ${was.top - is.top}px) scale(${was.width / is.width})` }, to: { transform: 'translate(0px, 0px) scale(1)' } });
    };
    /** Zoom about the place under the fingers, which may have moved too. */
    const about = (to: number, x: number, y: number, dx = 0, dy = 0, smooth = false) => {
      const z = within(zoom, to, 1, MOST), r = v.getBoundingClientRect(), k = z / zoom;
      set(z, (v.scrollLeft + x - dx - r.left) * k - (x - r.left), (v.scrollTop + y - dy - r.top) * k - (y - r.top), smooth);
    };
    const field = (b: HTMLElement) => b.querySelector<HTMLElement>('.pdf-ans-in, .pdf-ans-said') ?? b;
    const plain = () => page.querySelectorAll('[data-grown]').forEach((b) => b.removeAttribute('data-grown'));
    /** Something is drawn on the box, such as the teacher's tick: words that grew would leave it behind. */
    const drawnOn = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return [...page.querySelectorAll('.gv-ink path')].some((p) => { const q = p.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }); };
    /** The box in view, and as much as there is room for of its sentence before it. */
    const bring = (b: HTMLElement, z: number, smooth: boolean) => {
      const at = b.getBoundingClientRect(), p = page.getBoundingClientRect(), k = (v.clientWidth * z) / p.width, w = at.width * k, h = at.height * k, x = (at.left - p.left) * k, y = (at.top - p.top) * k;
      set(z, Math.max(0, Math.min(x - SPACE, x + w + 2 * SPACE - v.clientWidth)), h > v.clientHeight - 2 * SPACE ? y - SPACE : y + h / 2 - v.clientHeight / 2, smooth);
    };
    const goIn = (b: HTMLElement) => {
      if (b === box) return;
      before ??= { zoom, left: v.scrollLeft, top: v.scrollTop };
      box = b; since = Date.now();
      plain();
      const to = closeUp(parseFloat(getComputedStyle(field(b)).fontSize) || READ, b.getBoundingClientRect().width / page.getBoundingClientRect().width, v.clientWidth, zoom);
      b.toggleAttribute('data-grown', to.grow && (!!b.querySelector('.pdf-ans-in:enabled') || !drawnOn(b)));
      bring(b, to.zoom, true);
    };
    const goOut = () => {
      if (!box) return;
      const to = before;
      box = null; before = null;
      plain();
      if (to) set(to.zoom, to.left, to.top, true);
    };
    const boxOf = (t: EventTarget | null) => { const b = (t as Element | null)?.closest?.<HTMLElement>('.pdf-box[data-qid]'); return b && page.contains(b) ? b : null; };
    const focused = (e: FocusEvent) => { const b = boxOf(e.target); if (b) goIn(b); };
    // The keyboard's own Done, or the next box: a moment says which.
    const left = (e: FocusEvent) => { if (!(e.target as Element).matches('input, textarea, .pdf-ans-said')) return; window.clearTimeout(timer); timer = window.setTimeout(() => { if (!boxOf(document.activeElement)) goOut(); }, 120); };
    const pressed = (e: MouseEvent) => {
      const b = boxOf(e.target);
      if (b) return goIn(b);
      if (pen.current || Date.now() - since < 500) return; // the page moved under the finger that pressed the box
      if (boxOf(document.activeElement)) (document.activeElement as HTMLElement).blur();
      goOut();
    };
    v.addEventListener('focusin', focused); v.addEventListener('focusout', left); v.addEventListener('click', pressed);
    // The keyboard opened, or the phone was turned: the box is still in view.
    const ro = new ResizeObserver(() => { if (box) bring(box, zoom, false); });
    ro.observe(v);
    const offs = [
      pinch(v, { move: (p) => { before = null; about(zoom * p.scale, p.x, p.y, p.dx, p.dy); }, end: () => { if (zoom < 1.05) set(1, 0, v.scrollTop); } }),
      doubleTap(v, (x, y) => { if (!pen.current && !box && !boxOf(document.elementFromPoint(x, y))) about(zoom > 1.05 ? 1 : 2.2, x, y, 0, 0, true); }),
    ];
    return () => {
      window.clearTimeout(timer); ro.disconnect(); offs.forEach((f) => f()); plain();
      v.removeEventListener('focusin', focused); v.removeEventListener('focusout', left); v.removeEventListener('click', pressed);
      page.style.width = ''; v.removeAttribute('data-larger');
    };
  }, [phone]);
  return <div ref={view} className="gv-page" {...(label ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}><div ref={inner} className="gv-zoom">{children}</div></div>;
}
