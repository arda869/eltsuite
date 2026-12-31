import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePhone } from '../../lib/useMedia';
import { doubleTap, glide, pinch, stretch, stretched, unstretch } from '../../lib/touch';
import { BOX_W, closeUp, MOST, READ, SPACE } from './closeUp';
import { within } from '../../lib/buzz';
import { useTrim, WHOLE, type Sides } from '../trim';
import { keepPhonePlace, phonePlace } from '../phonePlace';
import { SizeButton } from '../SizeButton';
import { useAway } from '../useAway';
import './phone-pages.css';

// The pages of a PDF that is written on, on a phone: a learner's PDF, a learner's copy the teacher reads, and a PDF in a
// lesson. They open with their words as wide as the screen, or as the task, so no line has to be pulled sideways.
// Pressing an answer box moves in on it: its words are 16 px or more and it stays in view above the keyboard. When the
// learner has finished with the box, the page goes back to where it was. Two fingers, a double tap and the round button
// zoom as in the rest of the app; an exam has only the button. On a larger screen this does nothing.

/** An exam: a finger only scrolls and presses. */
export const NoGestures = createContext(false);
const Inside = createContext(false);
const NEXT = 24; // a finger this near a small box means the box

export function PhonePages({ drawing = false, label, lesson = false, name = '', children }: { /** A pen is in the hand: a finger draws, and two still move the page. */ drawing?: boolean; /** Named, it can be scrolled with the keyboard. */ label?: string; /** In a task of a lesson, which moves up and down by itself. */ lesson?: boolean; /** What the place is kept under. */ name?: string; children: ReactNode }) {
  const phone = usePhone(), still = useContext(NoGestures), inside = useContext(Inside), on = phone && !(lesson && inside);
  const [view, setView] = useState<HTMLDivElement | null>(null), inner = useRef<HTMLDivElement>(null), pen = useRef(drawing), [screen, setScreen] = useState(0), [larger, setLarger] = useState(false);
  pen.current = drawing;
  const trim = useTrim(view, on, screen, name), shown = useRef<Sides>(WHOLE), fitted = useRef(() => {}), press = useRef(() => {}), away = useAway(view, on && !lesson);
  // In a lesson the white at the sides of the card is left out too: the page goes from one side of the card to the other.
  useLayoutEffect(() => {
    const hold = view?.parentElement;
    if (!on || !lesson || !hold) return;
    const wide = () => {
      hold.style.marginInline = '';
      const body = hold.closest<HTMLElement>('.task-body'), card = body && parseFloat(getComputedStyle(body).borderTopLeftRadius) ? body : hold.closest<HTMLElement>('.frame-body') ?? body;
      if (!card) return;
      const c = card.getBoundingClientRect(), h = hold.getBoundingClientRect(), left = h.left - c.left - card.clientLeft, right = c.left + card.clientLeft + card.clientWidth - h.right;
      if (left >= 0 && right >= 0 && left <= 48 && right <= 48) hold.style.marginInline = `${-left}px ${-right}px`; // not in a column of its own
    };
    wide(); window.addEventListener('resize', wide);
    return () => { window.removeEventListener('resize', wide); hold.style.marginInline = ''; };
  }, [view, on, lesson]);
  useEffect(() => {
    const v = view, page = inner.current;
    if (!on || !v || !page) return;
    setScreen(v.clientWidth);
    /** How it opens: the words from side to side. */
    const rest = () => { const s = shown.current, z = 1 / (s.r - s.l); return { z, left: s.l * z * v.clientWidth }; };
    let zoom = 1, atRest = true, box: HTMLElement | null = null, since = 0, before: { zoom: number; left: number; top: number; rest: boolean } | null = null, timer = 0, wide = v.clientWidth, mid: { x: number; y: number } | null = null, kept = !name;
    // In a lesson the task goes up and down, not the pages in it.
    const up = (): Element => { if (!lesson) return v; for (let n = v.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return document.scrollingElement ?? document.documentElement; };
    /** What can be seen of the pages, above the keyboard. */
    const sight = () => { const s = up(), r = s === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : s.getBoundingClientRect(), kb = parseFloat(document.documentElement.style.getPropertyValue('--kb')) || 0; return { top: Math.max(0, r.top), bottom: Math.min(r.bottom, window.innerHeight - kb) }; };
    const grow = (z: number) => { zoom = z; page.style.width = `${z * 100}%`; const more = z > rest().z + 0.01; v.toggleAttribute('data-larger', more); setLarger(more); };
    const smoothly = (was: DOMRect) => { const is = page.getBoundingClientRect(); if (is.width) glide(page, { from: { transform: `translate(${was.left - is.left}px, ${was.top - is.top}px) scale(${was.width / is.width})` }, to: { transform: 'translate(0px, 0px) scale(1)' } }); };
    /** This size, with one place of the page (0 to 1) at (x, y) of the screen. */
    const put = (z: number, fx: number, fy: number, x: number, y: number, smooth = false) => {
      const was = page.getBoundingClientRect(), s = up();
      grow(z); atRest = Math.abs(z - rest().z) < 0.001;
      const is = page.getBoundingClientRect();
      v.scrollLeft = atRest ? rest().left : v.scrollLeft + is.left + fx * is.width - x;
      s.scrollTop += is.top + fy * is.height - y;
      if (smooth) smoothly(was);
    };
    const about = (to: number, x: number, y: number, dx = 0, dy = 0, smooth = false) => { const r = page.getBoundingClientRect(); if (r.width) put(within(zoom, to, 1, MOST), (x - dx - r.left) / r.width, (y - dy - r.top) / r.height, x, y, smooth); };
    const field = (b: HTMLElement) => b.querySelector<HTMLElement>('.pdf-ans-in, .pdf-ans-said') ?? b;
    const plain = () => page.querySelectorAll('[data-grown]').forEach((b) => b.removeAttribute('data-grown'));
    /** Something is drawn on the box, such as the teacher's tick: words that grew would leave it behind. */
    const drawnOn = (b: HTMLElement) => { const r = b.getBoundingClientRect(); return [...page.querySelectorAll('.gv-ink path')].some((p) => { const q = p.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }); };
    /** The box in view, and as much as there is room for of its sentence before it. */
    const bring = (b: HTMLElement, z: number, smooth: boolean) => {
      const was = page.getBoundingClientRect(), kb = parseFloat(document.documentElement.style.getPropertyValue('--kb')) || 0;
      grow(z); atRest = false;
      if (lesson) v.style.marginBottom = kb ? `${kb}px` : ''; // the last box of a task has room to come up too
      const p = page.getBoundingClientRect(), at = b.getBoundingClientRect(), x = at.left - p.left, s = sight(), room = s.bottom - s.top;
      // The box takes the new size a moment after the page: how large it will be comes from its own layout.
      const w = (b.offsetWidth / BOX_W) * p.width, h = (b.offsetHeight / BOX_W) * p.width;
      v.scrollLeft = Math.max(0, Math.min(x - SPACE, x + w + 2 * SPACE - v.clientWidth));
      up().scrollTop += h > room - 2 * SPACE ? at.top - s.top - Math.max(0, (room - h) / 2) /* little room: less air, before any of it is under the keyboard */ : at.top + h / 2 - (s.top + room / 2);
      if (smooth) smoothly(was);
    };
    const writing = (is: boolean) => v.parentElement?.toggleAttribute('data-writing', is);
    const goIn = (b: HTMLElement) => {
      if (b === box) return;
      before ??= { zoom, left: v.scrollLeft, top: up().scrollTop, rest: atRest };
      box = b; since = Date.now(); writing(true);
      plain();
      const to = closeUp(parseFloat(getComputedStyle(field(b)).fontSize) || READ, b.getBoundingClientRect().width / page.getBoundingClientRect().width, v.clientWidth, zoom);
      b.toggleAttribute('data-grown', to.grow && (!!b.querySelector('.pdf-ans-in:enabled') || !drawnOn(b)));
      bring(b, to.zoom, true);
    };
    const goOut = () => {
      if (!box) return;
      const to = before;
      box = null; before = null; writing(false);
      plain(); v.style.marginBottom = '';
      if (!to) return;
      const was = page.getBoundingClientRect(), now = to.rest ? rest() : { z: to.zoom, left: to.left };
      grow(now.z); atRest = to.rest; v.scrollLeft = now.left; up().scrollTop = to.top; smoothly(was);
    };
    const boxOf = (t: EventTarget | null) => { const b = (t as Element | null)?.closest?.<HTMLElement>('.pdf-box[data-qid]'); return b && page.contains(b) ? b : null; };
    /** Boxes are small before the page comes closer: a finger beside one is meant for it. */
    const beside = (x: number, y: number) => {
      let best: HTMLElement | null = null, least = NEXT;
      for (const b of page.querySelectorAll<HTMLElement>('.pdf-box[data-qid]')) { const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < least) { least = d; best = b; } }
      return best;
    };
    const focused = (e: FocusEvent) => { const b = boxOf(e.target); if (b) goIn(b); };
    // The keyboard's own Done, or the next box: a moment says which.
    const left = (e: FocusEvent) => { if (!(e.target as Element).matches('input, textarea, .pdf-ans-said')) return; window.clearTimeout(timer); timer = window.setTimeout(() => { if (!boxOf(document.activeElement)) goOut(); }, 120); };
    const pressed = (e: MouseEvent) => {
      const b = boxOf(e.target);
      if (b) return goIn(b);
      if (pen.current || Date.now() - since < 500) return; // the page moved under the finger that pressed the box
      const near = box || !page.contains(e.target as Node) || (e.target as Element).closest('button, a') ? null : beside(e.clientX, e.clientY), to = near?.querySelector<HTMLElement>('.pdf-ans-in:enabled, .pdf-ans-said');
      if (near && to) return to.focus({ preventScroll: true });
      if (boxOf(document.activeElement)) (document.activeElement as HTMLElement).blur();
      goOut();
    };
    v.addEventListener('focusin', focused); v.addEventListener('focusout', left); v.addEventListener('click', pressed);
    // What is in the middle comes back to the middle when the phone is turned, and the place is kept for next time.
    const middle = () => { const r = page.getBoundingClientRect(), s = sight(); return r.height ? { x: (v.getBoundingClientRect().left + v.clientWidth / 2 - r.left) / r.width, y: ((s.top + s.bottom) / 2 - r.top) / r.height } : null; };
    const keep = () => { if (name && kept && mid && !box && v.clientWidth === wide) keepPhonePlace(name, { ...mid, y: v.scrollTop < 8 ? 0 : mid.y, ...(atRest ? {} : { size: zoom }) }); };
    let saving = 0, turned = false;
    const moved = () => { if (v.clientWidth !== wide || turned) return; mid = middle(); window.clearTimeout(saving); saving = window.setTimeout(keep, 300); };
    window.addEventListener('scroll', moved, { passive: true, capture: true }); window.addEventListener('pagehide', keep);
    // The keyboard opened, or the phone was turned: the box is still in view.
    const ro = new ResizeObserver(() => {
      if (v.clientWidth !== wide && v.clientWidth) { wide = v.clientWidth; turned = true; setScreen(wide); }
      settle();
      if (box) bring(box, zoom, false);
    });
    // A phone that is turned changes its width first and its height some time later: until it is touched again, the place stays.
    const settle = () => {
      if (turned) {
        const m = mid;
        if (!box && m && m.y > 0 && m.y < 1 && (lesson || v.scrollTop >= 8)) { const s = sight(), r = v.getBoundingClientRect(); put(atRest ? rest().z : zoom, m.x, m.y, r.left + r.width / 2, (s.top + s.bottom) / 2); } else if (!box && atRest) { grow(rest().z); v.scrollLeft = rest().left; }
      }
    };
    const touched = () => { turned = false; };
    for (const e of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(e, touched, { passive: true, capture: true });
    ro.observe(v);
    let kb = document.documentElement.style.getPropertyValue('--kb');
    const keys = new MutationObserver(() => { settle(); const is = document.documentElement.style.getPropertyValue('--kb'); if (is === kb) return; kb = is; if (box) bring(box, zoom, false); });
    keys.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    fitted.current = () => {
      if (box) { if (before?.rest) return; } else if (atRest) { const m = mid, s = sight(), r = v.getBoundingClientRect(); if (m && m.y > 0 && m.y < 1 && (lesson ? page.getBoundingClientRect().top < s.top : v.scrollTop >= 8)) put(rest().z, m.x, m.y, r.left + r.width / 2, (s.top + s.bottom) / 2); else { grow(rest().z); v.scrollLeft = rest().left; } }
      if (kept) return;
      // The first page is there: on from where it was left.
      kept = true;
      const had = phonePlace(name), s = sight(), r = v.getBoundingClientRect();
      if (had && (had.y > 0 || had.size)) put(had.size ? Math.min(MOST, Math.max(1, had.size)) : rest().z, had.x, had.y || 0, r.left + r.width / 2, had.y ? (s.top + s.bottom) / 2 : s.top);
    };
    const closer = (x: number, y: number) => about(zoom > rest().z + 0.05 ? rest().z : rest().z * 2.2, x, y, 0, 0, true);
    press.current = () => { const s = sight(), r = v.getBoundingClientRect(), top = Math.max(s.top, r.top), bottom = Math.min(s.bottom, r.bottom); closer(r.left + r.width / 2, top + (bottom - top) / 3); };
    let raw = 1; // what the fingers ask for: past the smallest and the largest the page gives a little, and goes back
    const offs = still ? [] : [
      pinch(v, { start: () => { raw = zoom; }, move: (p) => { before = null; raw *= p.scale; page.style.scale = ''; about(raw, p.x, p.y, p.dx, p.dy); stretched(page, stretch(raw, 1, MOST).more, p.x, p.y); }, end: () => { unstretch(page); if (Math.abs(zoom - rest().z) < 0.05) { const r = v.getBoundingClientRect(); about(rest().z, r.left, Math.max(r.top, sight().top)); } } }),
      doubleTap(v, (x, y) => { if (!pen.current && !box && !boxOf(document.elementFromPoint(x, y))) closer(x, y); }),
    ];
    fitted.current();
    return () => {
      keep(); writing(false); fitted.current = () => {};
      window.clearTimeout(timer); window.clearTimeout(saving); ro.disconnect(); keys.disconnect(); offs.forEach((f) => f()); plain();
      window.removeEventListener('scroll', moved, true); window.removeEventListener('pagehide', keep); for (const e of ['pointerdown', 'wheel', 'keydown']) window.removeEventListener(e, touched, true);
      v.removeEventListener('focusin', focused); v.removeEventListener('focusout', left); v.removeEventListener('click', pressed);
      page.style.width = ''; v.style.marginBottom = ''; v.removeAttribute('data-larger');
    };
  }, [on, view, still, lesson, name]);
  useEffect(() => { if (!trim) return; shown.current = trim; if (lesson) view?.style.setProperty('--pdf-cut', `${-(trim.t ?? 0) * 100}%`); fitted.current(); }, [trim, on, view, still, lesson]);
  if (lesson && !on) return <>{children}</>;
  return (
    <Inside.Provider value={true}>
      <div className={'gv-hold' + (lesson ? ' in-lesson' : '')}>
        {on && <div className="gv-size" data-away={away || undefined}><SizeButton larger={larger} onClick={() => press.current()} /></div>}
        <div ref={setView} className={lesson ? 'gv-inline' : 'gv-page'} {...(label ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}><div ref={inner} className="gv-zoom">{children}</div></div>
      </div>
    </Inside.Provider>
  );
}
