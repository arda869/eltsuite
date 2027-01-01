import { useEffect } from 'react';
import { E, T, lessMotion } from '../lib/motion';
import { pressedSize } from '../lib/spring';
import { PHONE } from '../lib/useMedia';

// Touch: holding a finger on something marked data-hold, or on a row with a ••• (data-menu-row), opens its right-click menu (on a tablet a file, data-sel, is chosen instead: filePicks.ts). Most phones and tablets send
// that themselves; where the browser doesn't (an iPhone, an iPad) it is sent here. Lifting the finger then opens nothing.
// What is touched says so as the finger comes down (data-held, src/motion.css), long before its menu, and before the tap is
// known to be one: a button, a link or a row. A finger that goes on to scroll takes it back. What a tap has opened may take
// the phone a moment to draw, so it stays pressed until then. The menu itself makes the phone tick (openMenu).
const HOLD = 520, STAYS = 120, TAP = ['mousedown', 'mouseup', 'click'] as const;
// A press of any of these is answered. Not in a task, a game or on a page being written: those have answers of their own.
const PRESS = 'a[href], button:not(:disabled), summary, [role="button"], [role="menuitem"], [role="tab"], [role="option"]';
const OWN = '.frame-body, .ProseMirror, [data-still], [data-own-press], .mini, .pho-switch, [aria-disabled="true"]';
const small = (el: Element) => el.clientHeight < window.innerHeight / 2;
// A link stretched over its card (::after, inset 0) is the card. Made smaller itself it would keep only its own words, and the tap would miss.
const loosely = (el: Element) => getComputedStyle(el).position === 'static';
const stretched = (el: Element) => loosely(el) && ['::before', '::after'].some((k) => { const s = getComputedStyle(el, k); return s.content !== 'none' && s.position === 'absolute'; });
const card = (el: Element) => { const c = (el as HTMLElement).offsetParent; return c && c !== document.body && small(c) ? c : el; };
/** What shows that the finger is on it: the button or link touched, or the row it is in when the row can be held. */
function pressed(t: Element, it: Element | null | undefined) {
  const b = t.closest(PRESS), way = b && !b.closest(OWN) && small(b) ? b : null;
  if (!it || !small(it)) return way && stretched(way) ? card(way) : way;
  // A link that is the row's name or its whole width stands for the row. A button in the row is itself.
  return way && it.contains(way) && way !== it && way.matches('button, summary, [role]') && way.clientWidth < it.clientWidth / 2 ? way : it;
}
/** It goes in two px at most, and comes back as gently as it went. Words in a line stay as they are, and everything with less motion. */
function press(el: HTMLElement, x: number, y: number) {
  el.setAttribute('data-held', '');
  if (lessMotion(el) || !el.offsetWidth || getComputedStyle(el).display === 'inline' || stretched(el)) return;
  // At its very edge only the fainter colour: made smaller, it would leave the finger and the tap would be on what is behind it.
  const r = el.getBoundingClientRect(), size = pressedSize(el.offsetWidth, el.offsetHeight), gone = (1 - size) / 2, dx = r.width * gone + 1, dy = r.height * gone + 1;
  if (x < r.left + dx || x > r.right - dx || y < r.top + dy || y > r.bottom - dy) return;
  const to = String(size);
  el.style.setProperty('--press', to);
  el.animate?.([{ scale: 1 }, { scale: to }], { duration: T.leave, easing: E.out });
}
function letUp(el: HTMLElement) {
  const from = el.style.getPropertyValue('--press');
  el.removeAttribute('data-held'); el.style.removeProperty('--press');
  if (!el.getAttribute('style')) el.removeAttribute('style');
  if (from && el.isConnected) el.animate?.([{ scale: from, opacity: .9 }, {}], { duration: T.move, easing: E.out });
}
export function useLongPress() {
  useEffect(() => {
    let timer = 0, late = 0, x = 0, y = 0;
    let held: HTMLElement | null = null;
    let sent = 0; // when the menu opened, while the finger is still down
    let eat = 0; // when that finger was lifted
    let since = 0, open: (() => void) | null = null; // when it went down, and what is still to open under it
    const stop = () => { open = null; window.clearTimeout(timer); };
    const loose = () => { stop(); window.clearTimeout(late); if (held) letUp(held); held = null; };
    const down = (e: TouchEvent) => {
      loose();
      sent = eat = 0; // a new finger down: its tap is meant
      const t = e.target as HTMLElement | null, one = e.touches[0], it = t?.closest?.('[data-hold], [data-menu-row], [data-sel]');
      if (e.touches.length !== 1 || !t?.closest || t.closest('input, textarea, [contenteditable="true"]')) return;
      // A thing, not the whole page or list it is on.
      held = pressed(t, it) as HTMLElement | null;
      x = one.clientX;
      y = one.clientY;
      if (held) press(held, x, y);
      if (!it) return;
      if (t.closest('[data-own-hold]')) return; // it can be carried too: carry (lib/touch.ts) opens its menu
      if (!it.matches('[data-hold], [data-menu-row]') && !window.matchMedia(PHONE).matches) return;
      since = e.timeStamp;
      open = () => {
        open = null;
        // The page may have been drawn again under the finger: then it is what is there now.
        (t.isConnected ? t : document.elementFromPoint(x, y))?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        sent = Date.now();
      };
      timer = window.setTimeout(() => open?.(), HOLD);
    };
    // A finger that shakes a little doesn't close the menu it has just opened.
    const move = (e: TouchEvent) => { const p = e.touches[0]; if (sent) e.stopImmediatePropagation(); else if (Math.hypot(p.clientX - x, p.clientY - y) > 8) loose(); };
    // The browser's own long press: first, it is the one that counts; after ours, it is the same press again.
    const menu = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      stop();
      if (sent) (e.preventDefault(), e.stopImmediatePropagation());
    };
    // On a busy phone the finger's lifting is heard before the time that was up: it rested long enough all the same.
    const up = (e: TouchEvent) => { if (e.type === 'touchend' && open && e.timeStamp - since >= HOLD) { window.clearTimeout(timer); open(); } if (e.type === 'touchend' && held && !sent) { stop(); late = window.setTimeout(loose, STAYS); } else loose(); if (sent) (sent = 0, eat = Date.now()); };
    // The tap a browser makes of the lifted finger would close the menu, or open what is behind it.
    const tap = (e: MouseEvent) => { if (Date.now() - eat < 400) (e.preventDefault(), e.stopImmediatePropagation()); };
    window.addEventListener('touchstart', down, { passive: true, capture: true });
    window.addEventListener('touchmove', move, { passive: true, capture: true });
    window.addEventListener('touchend', up, true);
    window.addEventListener('touchcancel', up, true);
    window.addEventListener('contextmenu', menu, true);
    for (const k of TAP) window.addEventListener(k, tap, true);
    return () => {
      loose();
      window.removeEventListener('touchstart', down, true);
      window.removeEventListener('touchmove', move, true);
      window.removeEventListener('touchend', up, true);
      window.removeEventListener('touchcancel', up, true);
      window.removeEventListener('contextmenu', menu, true);
      for (const k of TAP) window.removeEventListener(k, tap, true);
    };
  }, []);
}
