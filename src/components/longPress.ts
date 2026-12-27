import { useEffect } from 'react';

// Touch: holding a finger on something marked data-hold, or on a row with a ••• (data-menu-row), opens its right-click menu (a file, data-sel, is chosen instead). Most phones and tablets send
// that themselves; where the browser doesn't (an iPhone, an iPad) it is sent here. Lifting the finger then opens nothing.
const HOLD = 520, TAP = ['mousedown', 'mouseup', 'click'] as const;
export function useLongPress() {
  useEffect(() => {
    let timer = 0, x = 0, y = 0;
    let sent = 0; // when the menu opened, while the finger is still down
    let eat = 0; // when that finger was lifted
    const stop = () => window.clearTimeout(timer);
    const down = (e: TouchEvent) => {
      stop();
      sent = 0;
      const t = e.target as HTMLElement | null, one = e.touches[0];
      if (e.touches.length !== 1 || !t?.closest?.('[data-hold], [data-menu-row], [data-sel]')?.matches('[data-hold], [data-menu-row]') || t.closest('input, textarea, [contenteditable="true"]')) return;
      x = one.clientX;
      y = one.clientY;
      timer = window.setTimeout(() => {
        navigator.vibrate?.(12);
        t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        sent = Date.now();
      }, HOLD);
    };
    // A finger that shakes a little doesn't close the menu it has just opened.
    const move = (e: TouchEvent) => { const p = e.touches[0]; if (sent) e.stopImmediatePropagation(); else if (Math.hypot(p.clientX - x, p.clientY - y) > 8) stop(); };
    // The browser's own long press: first, it is the one that counts; after ours, it is the same press again.
    const menu = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      stop();
      if (sent) (e.preventDefault(), e.stopImmediatePropagation());
    };
    const up = () => { stop(); if (sent) (sent = 0, eat = Date.now()); };
    // The tap a browser makes of the lifted finger would close the menu, or open what is behind it.
    const tap = (e: MouseEvent) => { if (Date.now() - eat < 400) (e.preventDefault(), e.stopImmediatePropagation()); };
    window.addEventListener('touchstart', down, { passive: true, capture: true });
    window.addEventListener('touchmove', move, { passive: true, capture: true });
    window.addEventListener('touchend', up, true);
    window.addEventListener('touchcancel', up, true);
    window.addEventListener('contextmenu', menu, true);
    for (const k of TAP) window.addEventListener(k, tap, true);
    return () => {
      stop();
      window.removeEventListener('touchstart', down, true);
      window.removeEventListener('touchmove', move, true);
      window.removeEventListener('touchend', up, true);
      window.removeEventListener('touchcancel', up, true);
      window.removeEventListener('contextmenu', menu, true);
      for (const k of TAP) window.removeEventListener(k, tap, true);
    };
  }, []);
}
