import { useLayoutEffect, useReducer, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, type Location } from 'react-router-dom';
import { lessMotion } from './motion';
import { onPhone } from './useMedia';
import './page-slide.css';

// On a phone a class, a lesson or a file comes in from the right, over the page it was opened from, and going back it
// leaves the same way (page-slide.css). Places along the bottom, tabs and everything on a computer change at once.
//
// While the browser takes its picture of both pages nothing on the screen can change, not even what is pressed. So it is
// never kept waiting: a page that is still coming slides in as it is, and fills in where it stands.
//
// Back is answered first: with the phone's own Back no finger is on anything that could look pressed, so the page dims a
// little, as anything pressed does, in the very next frame. Only then is the page under it drawn, and the one over it leaves. It
// never leaves before that: it would slide away from nothing. A chat to its list, and a place along the bottom, are the same.

/** How deep a page is: a place, a class, what is opened from either. */
export function depthOf(path: string): number | null {
  if (/^\/(doc|learn)\/[^/]+$|^\/class\/[^/]+\/lesson\/[^/]+$/.test(path)) return 2;
  if (/^\/class\/[^/]+$/.test(path)) return 1;
  return /^\/[^/]*$/.test(path) ? 0 : null;
}
/** Into it, back from it, or neither. */
export function wayOf(from: string, to: string): 'in' | 'back' | null {
  const a = depthOf(from), b = depthOf(to);
  return a === null || b === null || a === b ? null : b > a ? 'in' : 'back';
}

// The browser has shown a movement of its own (a swipe from the edge of the screen); and whether this is a step back or on.
let shownByBrowser = false, stepped = false;
if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => { shownByBrowser = !!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition; stepped = true; window.setTimeout(() => { shownByBrowser = stepped = false; }, 0); }, true);

/** Once what has changed so far is on the screen; soon all the same where nothing is drawn (a tab behind another). */
function nextFrame(then: () => void) {
  let done = false;
  const go = () => { if (!done) { done = true; then(); } };
  requestAnimationFrame(() => window.setTimeout(go, 0));
  window.setTimeout(go, 100);
}
const still = () => !!document.querySelector('[data-still], video') || lessMotion();

/** The address <Routes> shows: nothing, for the one it is, or for a moment still the one before. */
export function useSlidingPage(): Location | undefined {
  const location = useLocation(), shown = useRef(location), busy = useRef(false), [, again] = useReducer((n: number) => n + 1, 0);
  const moves = !busy.current && onPhone() && !document.documentElement.hasAttribute('data-keyboard') && !shownByBrowser && !still();
  // Back out of a window that is open over the page changes nothing of the address: that answers for itself.
  const elsewhere = location.pathname + location.search !== shown.current.pathname + shown.current.search;
  const way = moves && 'startViewTransition' in document ? wayOf(shown.current.pathname, location.pathname) : null, answers = moves && elsewhere && (way === 'back' || (!way && stepped));
  const now = useRef(location);
  now.current = location;
  useLayoutEffect(() => {
    if (!way && !answers) { shown.current = location; if (busy.current) again(); return; }
    const root = document.documentElement;
    busy.current = true;
    let turned = false, move: ReturnType<typeof document.startViewTransition> | undefined;
    const turn = () => { if (turned) return; turned = true; shown.current = now.current; flushSync(again); delete root.dataset.leaves; if (still()) move?.skipTransition(); };
    const over = () => { turn(); busy.current = false; delete root.dataset.slide; };
    const slide = () => {
      const going = move = document.startViewTransition(turn);
      root.dataset.slide = way!;
      going.ready.catch(() => { /* it is there, without moving */ });
      void going.finished.catch(() => {}).then(over);
    };
    if (!answers) return slide();
    root.dataset.leaves = '';
    nextFrame(way ? slide : over);
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps
  return way || answers || busy.current ? shown.current : undefined;
}
