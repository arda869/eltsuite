import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePhone } from '../../lib/useMedia';
import { UiIcon } from '../UiIcon';
import './phone.css';

// The one main button of a phone screen. Going down a list it is only its icon, so it covers less; going up, or back
// at the top, its word is there again. Its page gets room at the end, so the last row is never under it. It never covers
// a small button: when a row's ••• comes under it, it steps to the left of the ••• and stays there until its corner is free.
const PRESS = 'button, a[href], input, select, textarea, [role=button]', OVER = '.pho-over, .wn-back, .ctx-scrim, .ctx-sheet, .ctx-menu, .menu', EDGE = 16;
/** How far left a button this wide has to go to cover no small button: 0 in its corner, -1 with nowhere to go, null while something is open over the page. */
function clearOf(el: HTMLElement, w: number): number | null {
  const css = getComputedStyle(el), corner = window.innerWidth - parseFloat(css.right), bottom = window.innerHeight - parseFloat(css.bottom), top = bottom - el.offsetHeight;
  const steps = (from: number, to: number) => { const n = Math.ceil((to - from) / 14); return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n); };
  for (let right = corner; right - w >= EDGE; ) {
    let left = Infinity;
    for (const y of steps(top, bottom)) for (const x of steps(right - w, right)) {
      const at = document.elementsFromPoint(x, y).find((e) => !el.contains(e));
      if (at?.closest(OVER)) return null;
      const r = at?.closest(PRESS)?.getBoundingClientRect();
      if (r && r.width <= 140 && x > r.left - 16 && x < r.right + 16) left = Math.min(left, r.left); // a row is wide, and so is a short name whose whole row opens it: the rest of it is still there to press
    }
    if (left === Infinity) return corner - right;
    right = Math.min(right - 1, Math.floor(left) - 8);
  }
  return -1;
}
export function PhoneMain({ label, icon = 'plus', onClick, onNear, style }: { label: string; icon?: string; /** The finger is down: what opens can be fetched already. */ onNear?: () => void; onClick: (e: MouseEvent<HTMLButtonElement>) => void; style?: CSSProperties }) {
  const phone = usePhone(), [small, setSmall] = useState(false), [place, setPlace] = useState({ aside: 0, tight: false }), button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!phone) return;
    document.documentElement.setAttribute('data-phone-main', '');
    return () => document.documentElement.removeAttribute('data-phone-main');
  }, [phone]);
  useEffect(() => {
    if (!phone) return;
    const at = new WeakMap<EventTarget, number>();
    const look = (e: Event) => {
      const t = e.target as Node, el = t === document ? document.scrollingElement! : (t as Element), y = el.scrollTop, was = at.get(el) ?? 0;
      if (el.clientHeight < window.innerHeight / 2) return; // a small list of its own
      if (y < 24) setSmall(false); else if (Math.abs(y - was) < 8) return; else setSmall(y > was);
      at.set(el, y);
    };
    document.addEventListener('scroll', look, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', look, { capture: true });
  }, [phone]);
  useEffect(() => {
    if (!phone) return;
    let timer = 0, wide = 0;
    const look = () => {
      timer = 0;
      const el = button.current; if (!el?.offsetWidth) return;
      const folded = el.classList.contains('is-small'); if (!folded && !el.getAnimations({ subtree: true }).length) wide = el.offsetWidth;
      let aside = clearOf(el, folded && !el.dataset.tight ? el.offsetWidth : wide || el.offsetWidth), tight = false;
      if (aside === null) return;
      if (aside < 0) { aside = Math.max(0, clearOf(el, 56) ?? 0); tight = true; } // no room for its word there
      setPlace((was) => (was.aside === aside && was.tight === tight ? was : { aside: aside!, tight }));
    };
    const soon = () => { timer ||= window.setTimeout(look, 80); }, rows = new MutationObserver(soon); // rows come and go without a scroll
    soon(); rows.observe(document.body, { childList: true, subtree: true });
    const el = button.current; el?.addEventListener('transitionend', soon);
    document.addEventListener('scroll', soon, { capture: true, passive: true }); window.addEventListener('resize', soon);
    return () => { window.clearTimeout(timer); rows.disconnect(); el?.removeEventListener('transitionend', soon); document.removeEventListener('scroll', soon, { capture: true }); window.removeEventListener('resize', soon); };
  }, [phone]);
  if (!phone) return null;
  return createPortal(<button ref={button} type="button" className={'pho-main' + (small || place.tight ? ' is-small' : '')} data-tight={place.tight || undefined} aria-label={label} style={place.aside ? { ...style, translate: `${-place.aside}px 0` } : style} onPointerDown={onNear} onClick={onClick}><UiIcon name={icon} size={22} /><span><b>{label}</b></span></button>, document.body);
}
