import { useLayoutEffect, useReducer, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, type Location } from 'react-router-dom';
import { lessMotion } from './motion';
import { onPhone } from './useMedia';
import './page-slide.css';

// On a phone a class, a lesson or a file comes in from the right, over the page it was opened from, and going back it
// leaves the same way (page-slide.css). Places along the bottom, tabs and everything on a computer change at once.
//
// The old page stays, as a picture, until the new one has something to show. Nothing waits longer than HOLD.
const HOLD = 500;
const LOADING = '#root > .boot, .boot, .loader, .wait-cover:not([data-leaving]), .opening';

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

// The browser has shown a movement of its own (a swipe from the edge of the screen).
let shownByBrowser = false;
if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => { shownByBrowser = !!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition; window.setTimeout(() => { shownByBrowser = false; }, 0); }, true);

const still = () => !!document.querySelector('[data-still], video') || lessMotion();
const ready = async (from: number) => { while (performance.now() - from < HOLD && (document.querySelector(LOADING) || !document.getElementById('root')?.innerText.trim())) await new Promise((r) => window.setTimeout(r, 25)); };

/** The address <Routes> shows: nothing, for the one it is, or for a moment still the one before. */
export function useSlidingPage(): Location | undefined {
  const location = useLocation(), shown = useRef(location), busy = useRef(false), [, again] = useReducer((n: number) => n + 1, 0);
  const way = !busy.current && 'startViewTransition' in document && onPhone() && !document.documentElement.hasAttribute('data-keyboard') && !shownByBrowser && !still() ? wayOf(shown.current.pathname, location.pathname) : null;
  const now = useRef(location);
  now.current = location;
  useLayoutEffect(() => {
    if (!way) { shown.current = location; if (busy.current) again(); return; }
    const root = document.documentElement, from = performance.now();
    busy.current = true;
    const turn = () => { shown.current = now.current; flushSync(again); };
    const move = document.startViewTransition(async () => { turn(); await ready(from); if (still()) move.skipTransition(); });
    root.dataset.slide = way;
    move.ready.catch(() => { /* it is there, without moving */ });
    void move.updateCallbackDone.catch(turn);
    void move.finished.catch(() => {}).then(() => { busy.current = false; delete root.dataset.slide; });
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps
  return way || busy.current ? shown.current : undefined;
}
