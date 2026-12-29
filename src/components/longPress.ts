import { useEffect } from 'react';
import { PHONE } from '../lib/useMedia';

// Touch: holding a finger on something marked data-hold, or on a row with a ••• (data-menu-row), opens its right-click menu (on a tablet a file, data-sel, is chosen instead: filePicks.ts). Most phones and tablets send
// that themselves; where the browser doesn't (an iPhone, an iPad) it is sent here. Lifting the finger then opens nothing.
// What is held says so at once (data-held, src/motion.css), long before its menu: the same answer on a phone that can't
// vibrate. The menu itself makes the phone tick (openMenu).
const HELD = 40, HOLD = 520, TAP = ['mousedown', 'mouseup', 'click'] as const;
export function useLongPress() {
  useEffect(() => {
    let timer = 0, soon = 0, x = 0, y = 0;
    let held: Element | null = null;
    let sent = 0; // when the menu opened, while the finger is still down
    let eat = 0; // when that finger was lifted
    let since = 0, open: (() => void) | null = null; // when it went down, and what is still to open under it
    const stop = () => { open = null; window.clearTimeout(timer); window.clearTimeout(soon); };
    const loose = () => { stop(); held?.removeAttribute('data-held'); held = null; };
    const down = (e: TouchEvent) => {
      loose();
      sent = eat = 0; // a new finger down: its tap is meant
      const t = e.target as HTMLElement | null, one = e.touches[0], it = t?.closest?.('[data-hold], [data-menu-row], [data-sel]');
      if (e.touches.length !== 1 || !t || !it || t.closest('input, textarea, [contenteditable="true"]')) return;
      // A thing, not the whole page or list it is on.
      if (it.clientHeight < window.innerHeight / 2) soon = window.setTimeout(() => { held = it; it.setAttribute('data-held', ''); }, HELD);
      x = one.clientX;
      y = one.clientY;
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
    const up = (e: TouchEvent) => { if (e.type === 'touchend' && open && e.timeStamp - since >= HOLD) { window.clearTimeout(timer); open(); } loose(); if (sent) (sent = 0, eat = Date.now()); };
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
