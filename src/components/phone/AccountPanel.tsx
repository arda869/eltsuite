import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type ReactNode, type Ref } from 'react';
import { usePhone } from '../../lib/useMedia';
import { PhoneSheet } from './PhoneSheet';

/** What your picture at the top opens, a teacher's and a learner's: a menu under it on a computer, the usual sheet on a phone. */
export function AccountPanel({ box, className = '', onClose, children }: { box: Ref<HTMLDivElement>; className?: string; onClose: () => void; children: ReactNode }) {
  const phone = usePhone(), list = useRef<HTMLDivElement | null>(null), [from] = useState(() => document.activeElement as HTMLElement | null);
  // Focus goes to the first row when the keyboard opened it, and back to your picture when it closes. A click changes nothing.
  useEffect(() => {
    if (from?.matches('[aria-haspopup=menu]:focus-visible')) stops(list.current)[0]?.focus();
    return () => { window.setTimeout(() => { if (from?.isConnected && (!document.activeElement || document.activeElement === document.body)) from.focus({ preventScroll: true }); }, 0); };
  }, [from]);
  const menu = <div ref={(el) => { list.current = el; if (phone || !box) return; if (typeof box === 'function') box(el); else (box as MutableRefObject<HTMLDivElement | null>).current = el; }} onKeyDown={menuKeys} className={('menu ' + className).trim()} role="menu" aria-label={phone ? 'Account' : undefined}>{children}</div>;
  return phone ? <PhoneSheet title="Account" className="account-sheet" onClose={onClose}>{menu}</PhoneSheet> : menu;
}

// ↑ ↓ Home and End go through the rows, and through the choices for reading when they are open. Tab still goes on, as
// those choices are in the same panel. Sets of choices with keys of their own (radioKeys) keep ← and →.
const stops = (menu: HTMLElement | null) => [...(menu?.querySelectorAll<HTMLElement>('[role=menuitem], [role=menuitemradio], [role=radio][tabindex="0"], input, a[href]') ?? [])].filter((x) => !x.matches(':disabled') && x.getClientRects().length > 0);
function menuKeys(e: KeyboardEvent<HTMLDivElement>) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const now = document.activeElement as HTMLElement, theme = now.closest('.theme-choice');
  const along = theme && ['ArrowLeft', 'ArrowRight'].includes(e.key) ? stops(theme as HTMLElement) : null;
  const all = along ?? stops(e.currentTarget), at = all.indexOf(now);
  const to = e.key === 'ArrowDown' || e.key === 'ArrowRight' && along ? at + 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' && along ? (at < 0 ? -1 : at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? -1 : null;
  if (to === null || !all.length) return;
  e.preventDefault();
  all[(to + all.length) % all.length].focus();
}
