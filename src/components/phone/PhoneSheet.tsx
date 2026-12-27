import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLeaving } from '../../lib/leaving';
import { glide, swipe, useBackCloses } from '../../lib/touch';
import { UiIcon } from '../UiIcon';
import { useWindowKeys, WinCloseIcon } from '../Window';
import './phone.css';

// A sheet from the bottom of a phone. Close, a press outside it, a pull down, Escape and the phone's Back all close it.
export function PhoneSheet({ title, sub, onClose, children, className = '', style, clear }: {
  title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; className?: string; style?: CSSProperties;
  /** The page behind stays as bright as it was (choosing how the words on it look). */ clear?: boolean;
}) {
  const box = useRef<HTMLElement>(null), all = useRef<HTMLDivElement>(null), now = useRef(onClose), id = useId();
  now.current = onClose;
  const keys = useWindowKeys(box, onClose, { initial: 'window' });
  useBackCloses(true, onClose);
  useLeaving(all, true);
  useEffect(() => {
    const el = box.current!, was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const off = swipe(el, {
      axis: 'y', can: (way) => way > 0 && el.scrollTop <= 0,
      move: (d) => { el.style.translate = `0 ${Math.max(0, d)}px`; },
      end: (way, d) => { el.style.translate = ''; glide(el, { from: { translate: `0 ${Math.max(0, d)}px` }, to: { translate: `0 ${way > 0 ? el.offsetHeight : 0}px` } }, () => { if (way > 0) now.current(); }); },
    });
    return () => { off(); document.body.style.overflow = was; };
  }, []);
  return createPortal(
    <div ref={all} className={'pho-over' + (clear ? ' is-clear' : '')} style={style} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <section ref={box} className={'pho-sheet ' + className} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={keys}>
        <header>
          <span className="pho-grab" aria-hidden="true" />
          <div><h2 id={id}>{title}</h2>{sub && <p>{sub}</p>}</div>
          <button type="button" className="pho-x" aria-label="Close" onClick={onClose}><WinCloseIcon /></button>
        </header>
        {children}
      </section>
    </div>,
    document.body,
  );
}

/** A row in a sheet: an icon, what it does, a few words under it, and what is at its end (a switch, an arrow). */
export function SheetRow({ icon, label, hint, end, onClick, danger, disabled, checked }: { /** A UiIcon's name, or a drawing. */ icon?: ReactNode; label: ReactNode; hint?: ReactNode; end?: ReactNode; onClick?: () => void; danger?: boolean; disabled?: boolean; /** A setting that is on or off. */ checked?: boolean }) {
  return (
    <button type="button" className={'pho-row' + (danger ? ' danger' : '')} role={checked === undefined ? undefined : 'switch'} aria-checked={checked} disabled={disabled} onClick={onClick}>
      {typeof icon === 'string' ? <UiIcon name={icon} size={22} /> : icon}
      <span>{label}{hint && <small>{hint}</small>}</span>
      {checked === undefined ? end : <i className="pho-switch" aria-hidden="true" />}
    </button>
  );
}
