import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { UiIcon } from '../components/UiIcon';
import { useBackCloses } from '../lib/touch';
import './flash-app.css';

// Practising and showing the cards to a class take the whole window. Escape, the phone's Back or the cross closes them.
export function Full({ label, bar, head, foot, onClose, children, className = '' }: { label: string; bar?: ReactNode; /** A top row of its own, with its own way back. */ head?: ReactNode; /** What stands under the words that scroll. */ foot?: ReactNode; onClose: () => void; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackCloses(true, onClose);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    const root = document.documentElement, before = root.style.overflow;
    root.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      // A window, a menu or a question over it answers its own keys.
      if (document.querySelector('.ctx-menu, .ask, .win, .wn, .wn-back, .pho-sheet')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); }
      else if (e.key === 'Tab' && box.current) {
        const can = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href], [tabindex="0"]')].filter((x) => x.offsetParent);
        if (!can.length) return;
        const first = can[0], last = can[can.length - 1], at = document.activeElement;
        if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (at === last || !box.current.contains(at))) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); root.style.overflow = before; was?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div ref={box} className={'fl-full ' + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      {head ?? <header className="fl-full-h">
        <button type="button" className="fl-ic" aria-label="Close" data-tip="Close" onClick={onClose}><UiIcon name="close" size={20} /></button>
        {bar}
      </header>}
      <div className="fl-full-b">{children}</div>
      {foot}
    </div>,
    document.body,
  );
}
