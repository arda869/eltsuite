import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { byTouch, useBackCloses } from '../../lib/touch';
import { MINI_WHOLE } from '../together';
import { borrow, lend } from './cross';
import { growFrom, shrinkTo } from './grow';

// A minigame on a phone is an app of its own: it takes the whole screen, keeps the screen awake while it is played, and nothing a
// finger does in it moves, zooms or marks the page under it. Only on a phone. On a computer, a tablet and a class's screen all of
// this is off (`onGamePhone`).

/** A phone, whichever way it is held. Its own screen says so, not the window: a keyboard makes that one lower on a tablet too. */
export const onGamePhone = () => byTouch() && Math.min(window.screen.width, window.screen.height) < 500;

const fullNow = () => document.fullscreenElement ?? (document as { webkitFullscreenElement?: Element }).webkitFullscreenElement ?? null;
/** What a finger may still move: a list that is longer than its place. */
const scrolls = (t: EventTarget | null, root: Element) => { for (let e = t instanceof Element ? t : null; e && e !== root; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true; return false; };
const isField = (t: EventTarget | null) => t instanceof HTMLInputElement;

type How = {
  /** The game has the whole screen of a phone. */ on: boolean;
  /** Somebody is playing: not paused, not at the start and not at the end. */ playing: boolean;
  pause: () => void; leave: () => void;
};
/** All that keeps the phone's own ways out of a game while it is played. */
export function usePhoneGame(root: RefObject<HTMLDivElement | null>, { on, playing, pause, leave }: How) {
  const now = useRef({ on, playing, pause, leave }); now.current = { on, playing, pause, leave };
  // Back pauses a game that is being played, and leaves one that isn't. Each has a step of its own.
  useBackCloses(on, () => now.current.leave());
  useBackCloses(on && playing, () => now.current.pause());

  // No scroll, bounce, pull to refresh, zoom, chosen text or held menu.
  useEffect(() => {
    const r = root.current; if (!on || !r) return;
    const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
    const move = (e: TouchEvent) => { if (e.touches.length > 1 || (!isField(e.target) && !scrolls(e.target, r))) stop(e); };
    const held = (e: Event) => { if (!isField(e.target)) stop(e); };
    // A second tap in the same place is a tap, not a zoom, on phones that would zoom all the same.
    r.addEventListener('touchmove', move, { passive: false }); r.addEventListener('contextmenu', held); r.addEventListener('selectstart', held); r.addEventListener('dblclick', held); r.addEventListener('gesturestart', stop);
    const h = document.documentElement; h.setAttribute('data-game-on', '');
    return () => { r.removeEventListener('touchmove', move); r.removeEventListener('contextmenu', held); r.removeEventListener('selectstart', held); r.removeEventListener('dblclick', held); r.removeEventListener('gesturestart', stop); h.removeAttribute('data-game-on'); };
  }, [on, root]);

  // The screen stays on while it is played. The browser lets go of it by itself when the page is hidden.
  useEffect(() => {
    if (!on || !playing || !navigator.wakeLock) return;
    let live = true, lock: WakeLockSentinel | null = null;
    const hold = () => { if (document.visibilityState === 'visible') void navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release(); }).catch(() => {}); };
    hold(); document.addEventListener('visibilitychange', hold);
    return () => { live = false; document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => {}); };
  }, [on, playing]);

  // The phone's keyboard: the game keeps the shape it had, and what is typed in stands just over the keyboard, under its question.
  useEffect(() => {
    const r = root.current, v = window.visualViewport; if (!on || !r || !v) return;
    let high = window.innerHeight, wide = window.innerWidth;
    const see = () => {
      const typing = isField(document.activeElement) && r.contains(document.activeElement);
      if (window.innerWidth !== wide || (!typing && v.height > high)) { wide = window.innerWidth; high = v.height; }
      const up = typing && v.height < high - 100;
      r.toggleAttribute('data-typing', up);
      if (up) { r.style.setProperty('--seen-h', `${Math.round(v.height)}px`); r.style.setProperty('--seen-top', `${Math.round(v.offsetTop)}px`); r.style.setProperty('--whole-h', `${Math.round(high)}px`); }
    };
    const later = () => window.setTimeout(see, 60);
    v.addEventListener('resize', see); v.addEventListener('scroll', see); r.addEventListener('focusin', see); r.addEventListener('focusout', later); see();
    return () => { v.removeEventListener('resize', see); v.removeEventListener('scroll', see); r.removeEventListener('focusin', see); r.removeEventListener('focusout', later); r.removeAttribute('data-typing'); };
  }, [on, root]);

  // Real full screen, where the browser has it (an iPhone doesn't). There the phone's Back ends it first, so that is a Back too.
  const ours = useRef(false), left = useRef(false);
  useEffect(() => {
    if (!on) return;
    left.current = false;
    const seen = () => {
      if (fullNow()) return;
      if (!ours.current) return;
      ours.current = false;
      if (document.hidden) return;
      if (now.current.playing) now.current.pause(); else now.current.leave();
    };
    document.addEventListener('fullscreenchange', seen);
    return () => { left.current = true; document.removeEventListener('fullscreenchange', seen); if (ours.current) { ours.current = false; if (fullNow() && !lend()) void document.exitFullscreen?.().catch(() => {}); } };
  }, [on]);
  /** Asked for in the press that opens the game or goes on with it. Where it can't be had, the game fills the page. */
  const wholeScreen = useCallback(() => {
    const h = document.documentElement;
    if (borrow() && fullNow()) { ours.current = true; return; }
    if (fullNow() || !h.requestFullscreen || document.fullscreenEnabled === false) return;
    left.current = false;
    try {
      void h.requestFullscreen({ navigationUI: 'hide' }).then(() => {
        const r = root.current;
        if (left.current || !r) { if (fullNow()) void document.exitFullscreen().catch(() => {}); return; }
        ours.current = true;
        // The page is over everything now, so the game is put over the page again.
        if (r.getAttribute('popover') !== null && r.hidePopover) { const had = r.contains(document.activeElement) ? document.activeElement as HTMLElement : null; r.hidePopover(); r.showPopover(); had?.focus({ preventScroll: true }); document.dispatchEvent(new Event(MINI_WHOLE)); }
      }, () => { /* It fills the page without it. */ });
    } catch { /* The same. */ }
  }, [root]);
  return wholeScreen;
}

/** The keyboard is up, or on its way: only the height went, while somebody types. */
export const underKeyboard = (root: HTMLElement, was: { w: number; h: number }) => root.hasAttribute('data-typing') || (isField(document.activeElement) && root.contains(document.activeElement) && onGamePhone() && root.clientWidth === was.w && root.clientHeight < was.h - 100);

/** The picture grows to the whole screen from where it was, and goes back there. */
export function useGrowing(root: RefObject<HTMLDivElement | null>, outer: RefObject<HTMLDivElement | null>, full: boolean) {
  const from = useRef<DOMRect | null>(null);
  useLayoutEffect(() => { const r = root.current, f = from.current; from.current = null; if (full && r && f) growFrom(r, f); }, [full, root]);
  return {
    from: (r: DOMRect | null) => { from.current = r; },
    back: (to?: DOMRect | null) => { const r = root.current, box = to ?? outer.current?.getBoundingClientRect(); return r && box ? shrinkTo(r, box) : Promise.resolve(); },
  };
}
