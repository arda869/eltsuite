import { useLayoutEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { usePhone } from '../../lib/useMedia';
import { UiIcon } from '../UiIcon';
import './phone.css';

// The bar along the bottom of a phone: the places, each with its name, and the count of what is new there. It goes
// away while the keyboard is open. A page that fills the screen leaves var(--phone-bar) free.
export type PhonePlace = { k: string; label: string; icon: string; to?: string; onClick?: () => void; open?: boolean; count?: number };
let shown = 0;
/** This page has a bar along the bottom of a phone: --phone-bar is its height. */
export function usePhoneBar(on: boolean) {
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    shown++; root.setAttribute('data-phone-bar', '');
    return () => { if (!--shown) root.removeAttribute('data-phone-bar'); };
  }, [on]);
}
export function PhoneBar({ places, on, label = 'Main', style }: { places: PhonePlace[]; /** The place this is. */ on?: string | null; label?: string; style?: CSSProperties }) {
  const phone = usePhone();
  usePhoneBar(phone);
  if (!phone) return null;
  return createPortal(
    <nav className="pho-bar" aria-label={label} style={style}>
      {places.map((p) => {
        const here = p.k === on, count = here ? 0 : p.count ?? 0, inside = <>
          <UiIcon name={p.icon} size={22} />
          <span className="pho-word">{p.label}</span>
          {count > 0 && <span className="pho-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
        </>;
        const all = { className: 'pho-place' + (here ? ' on' : ''), 'aria-label': count ? `${p.label}, ${count} new` : undefined };
        return p.to
          ? <Link key={p.k} to={p.to} {...all} aria-current={here ? 'page' : undefined}>{inside}</Link>
          : <button key={p.k} type="button" {...all} aria-haspopup="dialog" aria-expanded={!!p.open} onClick={p.onClick}>{inside}</button>;
      })}
    </nav>,
    document.body,
  );
}
