import { useEffect, useLayoutEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePhone } from '../../lib/useMedia';
import { UiIcon } from '../UiIcon';
import './phone.css';

// The one main button of a phone screen. Going down a list it is only its icon, so it covers less; going up, or back
// at the top, its word is there again. Its page gets room at the end, so the last row is never under it.
export function PhoneMain({ label, icon = 'plus', onClick, onNear, style }: { label: string; icon?: string; /** The finger is down: what opens can be fetched already. */ onNear?: () => void; onClick: (e: MouseEvent<HTMLButtonElement>) => void; style?: CSSProperties }) {
  const phone = usePhone(), [small, setSmall] = useState(false);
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
  if (!phone) return null;
  return createPortal(<button type="button" className={'pho-main' + (small ? ' is-small' : '')} aria-label={label} style={style} onPointerDown={onNear} onClick={onClick}><UiIcon name={icon} size={22} /><span><b>{label}</b></span></button>, document.body);
}
