import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLeaving } from '../../lib/leaving';
import { Chevron } from '../Chevron';
import { UiIcon } from '../UiIcon';
import { useWindowKeys, WinCloseIcon } from '../Window';
import './phone.css';

/** The top of every sheet: the bar to pull, its name and Close, and the way back when it came from another sheet. A menu's sheet (ContextMenu.tsx) has it too. */
export function SheetHead({ id, title, sub, onClose, back }: { id?: string; title: ReactNode; sub?: ReactNode; onClose: () => void; back?: () => void }) {
  return (
    <header>
      <span className="pho-grab" aria-hidden="true" />
      {back && <button type="button" className="pho-x pho-up" aria-label="Back" onClick={back}><Chevron side size={22} /></button>}
      <div><h2 id={id}>{title}</h2>{sub && <p>{sub}</p>}</div>
      <button type="button" className="pho-x" aria-label="Close" onClick={onClose}><WinCloseIcon /></button>
    </header>
  );
}

/** The end of every sheet. While there is more under the screen's edge, the last of it fades and an arrow points down. */
export function SheetMore() {
  const end = useRef<HTMLElement>(null), mark = useRef<HTMLElement>(null);
  useEffect(() => {
    const eye = new IntersectionObserver((seen) => mark.current?.toggleAttribute('data-more', !seen.at(-1)!.isIntersecting), { root: end.current!.closest('.pho-sheet'), rootMargin: '0px 0px 4px' });
    eye.observe(end.current!);
    return () => eye.disconnect();
  }, []);
  return <><i ref={end} className="pho-end" aria-hidden="true" /><i ref={mark} className="pho-more" aria-hidden="true"><Chevron size={18} /></i></>;
}

// A sheet from the bottom of a phone. Close, a press outside it, a pull down, Escape and the phone's Back all close it
// (useWindowKeys has the last two, as for every window).
export function PhoneSheet({ title, sub, onClose, back, children, className = '', overClass = '', style, clear }: {
  title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; className?: string; /** A class for the whole layer, the page's shade with it. */ overClass?: string; style?: CSSProperties;
  /** Opened from another sheet: the phone's Back opens that one again. */ back?: () => void;
  /** The page behind stays as bright as it was (choosing how the words on it look). */ clear?: boolean;
}) {
  const box = useRef<HTMLElement>(null), all = useRef<HTMLDivElement>(null), id = useId();
  const keys = useWindowKeys(box, onClose, { initial: 'window', back });
  useLeaving(all, true);
  // A press on the page behind closes the sheet, when it began there: the end of the tap that opened it doesn't.
  const began = useRef(false);
  useEffect(() => {
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = was; };
  }, []);
  return createPortal(
    <div ref={all} className={'pho-over' + (clear ? ' is-clear' : '') + (overClass ? ' ' + overClass : '')} style={style} onPointerDown={(e) => { began.current = e.target === e.currentTarget; }} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget && (began.current || !e.detail)) onClose(); }}>
      <section ref={box} className={'pho-sheet ' + className} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={keys}>
        <SheetHead id={id} title={title} sub={sub} onClose={onClose} back={back} />
        {children}
        <SheetMore />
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
