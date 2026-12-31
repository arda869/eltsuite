import { useEffect, useRef, type RefObject } from 'react';
import { byTouch, caught, glide, swipe } from './touch';

// A sheet at the foot of the screen (a window, a menu, a session's card) goes down with the finger and closes; let go
// early, it goes back. One way for all of them, beside their own Close. Pulled up it gives a little. While it opens or closes
// a finger can take hold of it, and nothing has closed until it has gone.

/** It stands on the foot of the screen, as wide as the screen: a sheet, and not a window in the middle. */
export const isSheet = (r: { left: number; right: number; bottom: number }, width: number, height: number) => r.bottom >= height - 40 && r.left <= 12 && r.right >= width - 12;
/** Something between the finger and the sheet is scrolled down: the finger scrolls it up first. */
const scrolled = (from: Element | null, el: Element) => { for (let n = from; n; n = n === el ? null : n.parentElement) if (n.scrollTop > 0) return true; return false; };

/** Something between the finger and the sheet has more below: the finger scrolls it. */
const goesOn = (from: Element | null, el: Element) => { for (let n = from; n; n = n === el ? null : n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return true; return false; };
/** Its own colour goes on under it, so the page behind doesn't show there while it is pulled up. */
export function below(el: HTMLElement, on: boolean) {
  if (on === el.hasAttribute('data-below')) return;
  el.toggleAttribute('data-below', on);
  el.style.boxShadow = on ? `0 96px 0 0 ${getComputedStyle(el).backgroundColor}` : '';
}

export function usePullDown(ref: RefObject<HTMLElement | null>, close: () => void, on = true) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || !byTouch()) return;
    let from: Element | null = null;
    const stands = () => el.matches('.pho-sheet, html[data-phone] .wn') || isSheet(el.getBoundingClientRect(), window.innerWidth, window.innerHeight);
    const at = (d: number) => { el.style.translate = d ? `0 ${d}px` : ''; if (d) below(el, d < 0); };
    const back = (d: number, speed: number) => { at(0); if (d) glide(el, { from: { translate: `0 ${d}px` }, to: { translate: '0 0' }, speed }, () => below(el, false)); else below(el, false); };
    const off = swipe(el, {
      axis: 'y',
      may: (e) => { from = e.target as Element; return stands() && !scrolled(from, el); },
      can: (way) => way > 0,
      gives: () => !goesOn(from, el),
      hold: () => { const was = caught(el, 'y', true); if (was) at(was.at); return was; },
      move: at,
      end: (way, d, speed) => {
        if (way < 1) return back(d, speed);
        const foot = window.innerHeight - el.getBoundingClientRect().top + d;
        at(foot);
        glide(el, { from: { translate: `0 ${d}px` }, to: { translate: `0 ${foot}px` }, speed, leaves: true }, () => {
          el.dataset.atOnce = ''; // it has gone already, so it doesn't fade as well
          latest.current();
          // One that asks first (work not saved) is still here: it comes back up.
          window.setTimeout(() => { if (!el.isConnected) return; delete el.dataset.atOnce; back(foot, 0); }, 80);
        });
      },
    });
    // Closed another way while it goes: that was the once.
    return () => { off(); caught(el, 'y'); at(0); below(el, false); };
  }, [ref, on]);
}
