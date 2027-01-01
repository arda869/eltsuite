import { useEffect } from 'react';
import { held, reach } from './spring';
import { byTouch, caught, glide, heading, speedOf } from './touch';
import { lessMotion } from './motion';
import { zoomOf } from './zoom';

// The end of a page, a chat or a list: pulled on past it, it gives a little and goes back once it is let go. An iPhone does
// this by itself. Elsewhere the browser does it only for a whole page, and ours scroll inside their frame.
// The browser goes on scrolling as it always did: this only listens, and moves the whole frame, cut off where it stood, so
// nothing in it is laid out again and its place in the page is never lost.

const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LARGE = 200; // a frame with nothing more to scroll gives too, unless it is only a small box
/** Games and boards have movements of their own. */
const OWN = '.mini, input[type="range"], [data-own-scroll]';

/** What scrolls under the finger, the nearest first; nothing where a finger does something else. */
function frameOf(from: Element | null): HTMLElement | null {
  if (!from?.closest || from.closest(OWN)) return null;
  for (let n: Element | null = from; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (!/auto|manipulation|pan-y/.test(s.touchAction)) return null;
    if (/auto|scroll/.test(s.overflowY) && (n.scrollHeight > n.clientHeight + 1 || (n.clientHeight >= LARGE && !n.closest('.pho-sheet, .wn')))) return n as HTMLElement;
  }
  return null;
}
/** There is more that way: a finger going down (1) brings what is above. */
const more = (el: HTMLElement, way: number) => (way > 0 ? el.scrollTop > 0.5 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);
/** A frame around it still goes on that way: then that one scrolls. */
const around = (el: HTMLElement, way: number) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (more(n, way) && /auto|scroll/.test(getComputedStyle(n).overflowY)) return true; return false; };
/** A sheet goes down with the finger from its top (pullDown.ts). */
const goesDown = (el: HTMLElement) => !!el.closest('.pho-sheet, html[data-phone] .wn');
/** Cut off where the frame stood, so it never covers the bar beside it; a little room at the sides for its shadow. */
const cut = (d: number) => `inset(${-d}px -24px ${d}px -24px)`;

/** Its own colour goes on past its end, so what gives is the page and not a gap in it. */
const paint = (el: HTMLElement, on: boolean) => {
  if (on === el.hasAttribute('data-gives')) return;
  el.toggleAttribute('data-gives', on);
  el.style.boxShadow = '';
  const { backgroundColor: c, boxShadow: own } = getComputedStyle(el);
  if (on && !/, 0\)$|transparent/.test(c)) el.style.boxShadow = `0 80px 0 0 ${c}, 0 -80px 0 0 ${c}${own === 'none' ? '' : `, ${own}`}`;
};

export function useScrollEnds() {
  useEffect(() => {
    if (!byTouch() || ios()) return;
    let el: HTMLElement | null = null, x = 0, y = 0, size = 0, zoom = 1, past = 0, sure = false;
    let trail: { t: number; d: number }[] = [];
    const put = (d: number) => {
      if (!el) return;
      if (d) paint(el, true);
      el.style.translate = d ? `0 ${d}px` : '';
      el.style.clipPath = d ? cut(d) : '';
    };
    const back = (speed: number) => {
      const was = el, d = was ? held(past, false, size) : 0;
      put(0); el = null; past = 0;
      if (was && !d) paint(was, false);
      if (was && d) glide(was, { from: { translate: `0 ${d}px`, clipPath: cut(d) }, to: { translate: '0 0', clipPath: cut(0) }, speed }, () => paint(was, false));
    };
    const down = (e: TouchEvent) => {
      if (el) back(0);
      const one = e.touches[0];
      if (e.touches.length !== 1 || e.defaultPrevented) return;
      el = frameOf(e.target as Element | null);
      if (!el || lessMotion(el)) { el = null; return; }
      x = one.clientX; y = one.clientY; size = el.clientHeight; zoom = zoomOf(el) || 1; sure = false; trail = [];
      const was = caught(el, 'y');
      past = was ? reach(was.at, false, size) : 0;
      if (was) { sure = true; put(was.at); }
    };
    const move = (e: TouchEvent) => {
      if (!el) return;
      if (e.defaultPrevented || e.touches.length !== 1 || !el.isConnected) return back(0);
      const one = e.touches[0];
      if (!sure) {
        const way = heading(one.clientX - x, one.clientY - y);
        if (!way) return;
        if (way === 'x') return back(0);
        sure = true; y = one.clientY;
        return;
      }
      const by = (one.clientY - y) / zoom, way = Math.sign(by);
      y = one.clientY;
      if (!way) return;
      // Back the other way first takes up what it has given; past the end again it starts anew.
      if (past && way !== Math.sign(past)) past = Math.abs(by) >= Math.abs(past) ? 0 : past + by;
      else if (past || (!more(el, way) && !around(el, way) && !(way > 0 && goesDown(el)))) past += by;
      const d = held(past, false, size);
      trail.push({ t: e.timeStamp, d }); if (trail.length > 12) trail.shift();
      put(d);
    };
    const up = (e: TouchEvent) => { if (el) back(speedOf(trail, e.timeStamp)); };
    const o = { passive: true } as const;
    window.addEventListener('touchstart', down, o); window.addEventListener('touchmove', move, o);
    window.addEventListener('touchend', up, o); window.addEventListener('touchcancel', up, o);
    return () => {
      if (el) { put(0); paint(el, false); }
      window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up); window.removeEventListener('touchcancel', up);
    };
  }, []);
}
