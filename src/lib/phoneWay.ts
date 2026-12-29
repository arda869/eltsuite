import { useEffect, useLayoutEffect, useRef } from 'react';
import { useNavigationType, type Location } from 'react-router-dom';
import { leaveTo, pageBefore } from './backStep';
import { usePhone } from './useMedia';

// Finding the way on a phone, one rule for the whole app:
//   stepUp()        the arrow at the top left is the phone's own Back when the page before is where it leads.
//   placeOf(), rememberPlace()  a place along the bottom opens where it was left on this visit, and its start when pressed again.
//   useKeptScroll() a list is where it was when somebody comes back to it.
// All of it is in memory: nothing is stored on the device.

/** Whether `before` is where `to` leads. What more its address says (a tab, a folder) is where they were in it. */
export function leadsTo(to: string, before: string | undefined) {
  if (!before) return false;
  const a = new URL(to, 'http://x'), b = new URL(before, 'http://x');
  return a.pathname === b.pathname && [...a.searchParams].every(([k, v]) => b.searchParams.get(k) === v);
}
/** Goes back a step, when that is where `to` leads. False: nothing was done. */
export function stepUp(to: string) {
  if (!leadsTo(to, pageBefore())) return false;
  leaveTo();
  return true;
}

const left = new Map<string, string>();
/** Where a person was last in one of the places along the bottom. */
export const placeOf = (who: string, k: string) => left.get(`${who} ${k}`);
export const rememberPlace = (who: string, k: string, address: string) => void left.set(`${who} ${k}`, address);

type Spot = { at: string; top: number };
const spots = new Map<string, Spot>();
// What has a place of its own: a file, a lesson, a chat and the calendar.
const OWN = /^\/(doc|learn|people|timetable|quiz|listen|s)(\/|$)|\/lesson\//;
const boxOf = (at: string) => (at ? document.querySelector<HTMLElement>(at) : document.scrollingElement as HTMLElement | null);
/** Mounted once, inside the router. `at` is the page on the screen: while pages slide (pageSlide.ts) the address is ahead of it. */
export function useKeptScroll(at: Location) {
  const { key, pathname } = at, how = useNavigationType(), phone = usePhone(), now = useRef(key), busy = useRef(false);
  const on = phone && !OWN.test(pathname);
  useLayoutEffect(() => { now.current = key; }, [key]);
  useEffect(() => {
    if (!on) return;
    const save = (e: Event) => {
      if (busy.current) return;
      const el = e.target === document ? null : (e.target as HTMLElement);
      if (el && !(el.classList?.length && el.clientWidth > window.innerWidth * 0.9 && el.clientHeight > window.innerHeight * 0.6)) return;
      spots.set(now.current, { at: el ? `.${CSS.escape(el.classList[0])}` : '', top: el ? el.scrollTop : window.scrollY });
    };
    document.addEventListener('scroll', save, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', save, { capture: true });
  }, [on]);
  useEffect(() => {
    const spot = spots.get(key);
    if (!on || how !== 'POP' || !spot?.top) return;
    // The list fills in as it loads: its place is tried until there is room for it, then held for a moment. A finger stops that.
    busy.current = true;
    let held = 0;
    const stop = () => { window.clearInterval(t); busy.current = false; for (const k of ['pointerdown', 'wheel', 'keydown']) window.removeEventListener(k, stop, true); };
    const put = () => {
      const el = boxOf(spot.at);
      if (!el || el.scrollHeight - el.clientHeight < spot.top - 1) { held = 0; return; }
      if (Math.abs(el.scrollTop - spot.top) > 1) el.scrollTo({ top: spot.top, behavior: 'instant' });
      if (++held > 12) stop();
    };
    const t = window.setInterval(put, 50), end = window.setTimeout(stop, 8000);
    for (const k of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(k, stop, true);
    put();
    return () => { stop(); window.clearTimeout(end); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function KeptScroll({ at }: { at: Location }) { useKeptScroll(at); return null; }
