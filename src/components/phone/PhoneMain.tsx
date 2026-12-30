import { useEffect, useLayoutEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePhone } from '../../lib/useMedia';
import { UiIcon } from '../UiIcon';
import './phone.css';

// The one main button of a phone screen. It stays in its corner. Going down a list it is only its icon, so it covers
// less; going up, or back at the top, its word is there again. Its page gets room at the end, so every row can be
// brought clear of it. It changes only for a real move: not for a small one, nor when a page springs back at its end.
const FOLD = 12, OPEN = 48;
export function PhoneMain({ label, icon = 'plus', onClick, onNear, style }: { label: string; icon?: string; /** The finger is down: what opens can be fetched already. */ onNear?: () => void; onClick: (e: MouseEvent<HTMLButtonElement>) => void; style?: CSSProperties }) {
  const phone = usePhone(), [small, setSmall] = useState(false);
  useLayoutEffect(() => {
    if (!phone) return;
    document.documentElement.setAttribute('data-phone-main', '');
    return () => document.documentElement.removeAttribute('data-phone-main');
  }, [phone]);
  useEffect(() => {
    if (!phone) return;
    // For each page: is it folded, and the furthest it has gone since (down while folded, up while open).
    const pages = new WeakMap<EventTarget, { folded: boolean; far: number }>();
    const look = (e: Event) => {
      const t = e.target as Node, el = t === document ? document.scrollingElement! : (t as Element);
      if (el.clientHeight < window.innerHeight / 2) return; // a small list of its own
      const y = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight)), at = pages.get(el) ?? { folded: false, far: 0 };
      at.far = at.folded ? Math.max(at.far, y) : Math.min(at.far, y);
      if (y < 24) { at.folded = false; at.far = y; }
      else if (at.folded ? at.far - y > OPEN : y - at.far > FOLD) { at.folded = !at.folded; at.far = y; }
      pages.set(el, at); setSmall(at.folded);
    };
    document.addEventListener('scroll', look, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', look, { capture: true });
  }, [phone]);
  if (!phone) return null;
  return createPortal(<button type="button" className={'pho-main' + (small ? ' is-small' : '')} aria-label={label} style={style} onPointerDown={onNear} onClick={onClick}><UiIcon name={icon} size={22} /><span className="pho-main-say"><b>{label}</b></span></button>, document.body);
}
