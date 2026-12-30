import { useEffect, useRef, type RefObject } from 'react';
import { byTouch, glide, swipe } from './touch';

// A sheet at the foot of the screen (a window, a menu, a session's card) goes down with the finger and closes; let go
// early, it goes back. One way for all of them, beside their own Close.

/** It stands on the foot of the screen, as wide as the screen: a sheet, and not a window in the middle. */
export const isSheet = (r: { left: number; right: number; bottom: number }, width: number, height: number) => r.bottom >= height - 40 && r.left <= 12 && r.right >= width - 12;
/** Something between the finger and the sheet is scrolled down: the finger scrolls it up first. */
const scrolled = (from: Element | null, el: Element) => { for (let n = from; n; n = n === el ? null : n.parentElement) if (n.scrollTop > 0) return true; return false; };

export function usePullDown(ref: RefObject<HTMLElement | null>, close: () => void, on = true) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || !byTouch()) return;
    const at = (d: number) => { el.style.translate = d ? `0 ${d}px` : ''; };
    const back = (d: number) => { at(0); glide(el, { from: { translate: `0 ${d}px` }, to: { translate: '0 0' } }); };
    const off = swipe(el, {
      axis: 'y',
      may: (e) => (el.matches('.pho-sheet, html[data-phone] .wn') || isSheet(el.getBoundingClientRect(), window.innerWidth, window.innerHeight)) && !scrolled(e.target as Element, el),
      can: (way) => way > 0,
      move: (d) => at(Math.max(0, d)),
      end: (way, d) => {
        if (way < 1) return back(Math.max(0, d));
        const foot = window.innerHeight - el.getBoundingClientRect().top + d;
        at(foot);
        glide(el, { from: { translate: `0 ${d}px` }, to: { translate: `0 ${foot}px` } }, () => {
          el.dataset.atOnce = ''; // it has gone already, so it doesn't fade as well
          latest.current();
          // One that asks first (work not saved) is still here: it comes back up.
          window.setTimeout(() => { if (!el.isConnected) return; delete el.dataset.atOnce; back(foot); }, 80);
        });
      },
    });
    return () => { off(); at(0); };
  }, [ref, on]);
}
