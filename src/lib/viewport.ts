import { PHONE } from './useMedia';

// The part of the screen you can see, kept in CSS variables: when the on-screen keyboard opens on a
// phone, the visible area shrinks (and on iPhones, moves), but the page does not. Full-screen views
// such as an open chat use --vv-h and --vv-top, so what you type stays just above the keyboard.
// html[data-phone] is a phone (PHONE in useMedia.ts), html[data-keyboard] one with its keyboard open.
export function startViewport() {
  const m = window.matchMedia(PHONE), phone = () => { document.documentElement.toggleAttribute('data-phone', m.matches); setStill(); };
  phone();
  m.addEventListener('change', phone);
  const vv = window.visualViewport;
  if (!vv) return;
  const h = document.documentElement;
  let raf = 0;
  const set = () => {
    raf = 0;
    h.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
    h.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    h.style.setProperty('--kb', `${Math.round(kb)}px`);
    h.toggleAttribute('data-keyboard', kb > 120);
  };
  const soon = () => {
    if (!raf) raf = requestAnimationFrame(set);
  };
  vv.addEventListener('resize', soon);
  vv.addEventListener('scroll', soon);
  set();
  // A field coming into focus on a phone: keep it in view once the keyboard is up.
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement | null;
    if (!el || window.innerWidth > 820 || !el.matches('input, textarea, [contenteditable="true"], .ProseMirror')) return;
    // A page of writing is taller than the screen, and a line of a PDF that was made larger is wider: the browser brings its cursor into view, not its edge.
    window.setTimeout(() => { if (el.offsetHeight < (vv.height || window.innerHeight) && el.offsetWidth <= window.innerWidth) el.scrollIntoView({ block: 'nearest' }); }, 280);
  });
}

// On a computer and a tablet browser zoom works everywhere (pinch, Ctrl/Cmd and the wheel, Ctrl/Cmd and + or −): people
// with low vision rely on it. The exception is a surface that zooms itself (Collab's pages, the whiteboard, anything
// with touch-action: none): there a pinch or Ctrl+wheel zooms that surface, not the whole page. Double-tap zoom is off
// through touch-action in cohesion.css, so fast taps still work.
// On a phone the screens of the app keep still, as in any app: a pinch zooms only a picture, a PDF, a page or a calendar
// that zooms itself. Text size is in Settings and the phone's own settings. Public pages are web pages and still zoom.
const zoomsItself = (t: EventTarget | null) => {
  for (let el = t instanceof Element ? t : null; el && el !== document.documentElement; el = el.parentElement) {
    if (getComputedStyle(el).touchAction === 'none') return true;
  }
  return false;
};
const VIEW = 'meta[name="viewport"]', STILL = ', maximum-scale=1';
// An iPhone also zooms into a small field and stays there; only this line in the page's head stops that.
const IPHONE = /iPhone|iPod/.test(navigator.userAgent);
let publicPages = 0;
/** The page itself can't be zoomed: a phone, inside the app. */
const keepsStill = () => document.documentElement.hasAttribute('data-phone') && !publicPages;
function setStill() {
  const still = keepsStill(), meta = document.querySelector<HTMLMetaElement>(VIEW);
  document.documentElement.toggleAttribute('data-still-page', still);
  if (meta) meta.content = meta.content.replace(STILL, '') + (still && IPHONE ? STILL : '');
}
/** A public page is open: a phone may zoom it. Returns what to do when it closes. */
export function publicPageOpen() { publicPages++; setStill(); return () => { publicPages--; setStill(); }; }
export function stopPinchZoom() {
  const stop = (e: Event) => { if (e.cancelable && (keepsStill() || zoomsItself(e.target))) e.preventDefault(); };
  // iPhone and iPad Safari send their own gesture events for a pinch.
  document.addEventListener('gesturestart', stop, { passive: false });
  document.addEventListener('gesturechange', stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
  // A trackpad pinch on a computer arrives as a wheel event with Ctrl held.
  window.addEventListener('wheel', (e) => { if (e.ctrlKey && e.cancelable && zoomsItself(e.target)) e.preventDefault(); }, { passive: false });
}

// How much room this browser keeps for a scroll bar with our styles (none on a phone), so a page that scrolls keeps the
// same space at both sides (components/page-frame.css). Called once the styles are in.
export function measureScrollBar() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;width:60px;height:60px;overflow-y:auto;scrollbar-gutter:stable';
  document.body.append(probe);
  document.documentElement.style.setProperty('--scroll-bar', `${probe.offsetWidth - probe.clientWidth}px`);
  probe.remove();
}
