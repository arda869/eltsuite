import { BarIcon } from '../../components/barIcons';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// The small parts every PDF tool shares: its icon, its panel on the right, a switch and a choice of a few.

export const ICON = {
  ask: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.7 9.6a2.4 2.4 0 1 1 3.500 2.200c-.8.4-1.200.9-1.200 1.700v.4M12 16.800v.01', shapes: 'M4 4.500h8.500V13H4zM15.500 10a5 5 0 1 1-5 6',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  select: 'M4 4l6.5 15 2.2-6.3L19 10.5zM15.5 17.5v.01', mark: 'm9 15 3.5 1 7-7.5-4-4L8 12zM9 15l-1.5-3M9 15l-3 3h3.5M4 21h9', draw: 'M5 19l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L9 17.5zM14.5 6l3 3',
  text: 'M5 7V4.5h14V7M12 4.5v15M9 19.5h6', comment: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-8l-4 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM8 9h8M8 12h5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  search: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5', prev: 'm15 6-6 6 6 6', next: 'm9 6 6 6-6 6', close: 'M6 6l12 12M18 6 6 18', bin: 'M5 7h14M10 7V4.5h4V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5',
  pages: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', header: 'M5 4h14v16H5zM8 7.5h8M8 16.5h8M8 11h2M8 13.5h4', gap: 'M3 9h3.5M10 9h4M17.5 9H21M3 15.5h5M10 15.5h4.5M16.5 15.5H21', task: 'M6 4h12v16H6zM9 8.5h6M9 12h6M9 15.5h3',
  show: 'M4 5h16v11H4zM9 20h6M12 16v4M10.5 8v5l4-2.5z', copies: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.3-3 2-4.5 4.5-4.5s4.2 1.5 4.5 4.5M13 15.2c.8-.5 1.8-.7 3-.7 2.5 0 4.2 1.5 4.5 4.5', print: 'M7 9V4h10v5M7 17H4.5V9h15v8H17M7 14h10v6H7z', download: 'M12 4v10M8 10.5l4 4 4-4M4.5 16v3.5h15V16',
  shape: 'M3.5 13.5h7v7h-7zM17 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM13.5 20.5l7-7', erase: 'M8 20h12M4.5 15.5l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L13 19H8.5z', tick: 'M5 12.5l4.5 4.5L19 7.5', sound: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', left: 'M10 9.5h9v11h-9zM15 5.5h-4.5a5 5 0 0 0-5 5V13M8 10.7l-2.5 2.5L3 10.7', right: 'M5 9.5h9v11H5zM9 5.5h4.5a5 5 0 0 1 5 5V13M16 10.7l2.5 2.5 2.5-2.5',
  ab: 'M3.5 17.5 7.25 6.5 11 17.5M4.8 14h4.9M14 6.5h3.2a2.7 2.7 0 0 1 0 5.4H14zM14 11.9h3.8a2.8 2.8 0 0 1 0 5.6H14z', swap: 'M4 8h13M13.5 4.5 17 8l-3.5 3.5M20 16H7M10.5 12.5 7 16l3.5 3.5',
  picture: 'M3.5 5h17v14h-17zM4 17l5-4.5 4 3.5 3-2.5 4 3.5M9 10h.01',
  sign: 'M3.5 19.5h17M4 15c2.5 0 6-9 4.5-10.500C6.5 3 5.5 15 8 15c1.800 0 2.500-5 4-5 1.200 0 0 4.500 1.500 4.500S15.500 11 17 11s.5 3 3.500 2.500', date: 'M4.500 6h15v14h-15zM4.500 10.500h15M8.500 3.500V7M15.500 3.500V7',
  words: 'M4 6.5h16M4 11h9M4 15.5h6M14 19l2.5-7 2.5 7M15 16.6h3',
  smaller: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
  larger: 'M3 18 8 6l5 12M4.7 14h6.6M15.5 18l2.75-6.5L21 18M16.4 16h3.7',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19.5V20M19.5 14H20',
  savers: 'M3.5 6h17v12h-17zM12 6v12M6 10h3.5M6 13h3.5M14.5 10H18M14.5 13H18',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', save: 'M6 3.5h8l4 4v13H6zM12 10v6M9 13h6', blank: 'M6 3.5h12v17H6z', lined: 'M6 3.5h12v17H6zM9 9h6M9 12h6M9 15h6', photo: 'M4 7h4l1.5-2.5h5L16 7h4v12H4zM12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', file: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4', unit: 'M5 4h11l3 4-3 4H5zM5 4v17', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2', prepare: 'M5 19l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L9 17.5zM14.5 6l3 3', more: 'M12 5.5v.01M12 12v.01M12 18.5v.01', eye: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', upload: 'M12 15V5M8 8.5l4-4 4 4M4.5 16v3.5h15V16',
} as const;
export type IconName = keyof typeof ICON;
// The bar's own tools are drawn as in every other bar.
const BAR: Partial<Record<IconName, string>> = { select: 'select', mark: 'highlight', draw: 'draw', text: 'textBox', comment: 'comment', plus: 'add' };
export const Ic = ({ n, size = 18, w = 1.8 }: { n: IconName; size?: number; w?: number }) => Object.hasOwn(BAR, n) ? <BarIcon icon={BAR[n]!} size={size} /> : <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'more' ? 3 : w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[n]} /></svg>;

// On a wide screen the pane's first tab carries the name of the tool in it, and the way to close it.
export type Head = { title: string; close?: () => void } | null;
export const PaneHead = createContext<((h: Head) => void) | null>(null);
export function usePaneHead(title: string, onClose?: () => void) {
  const up = useContext(PaneHead), close = useRef(onClose), can = !!onClose;
  close.current = onClose;
  useLayoutEffect(() => { up?.({ title, close: can ? () => close.current?.() : undefined }); return () => up?.(null); }, [up, title, can]);
  return !!up;
}
export function Panel({ icon, title, onClose, foot, children, className = '' }: { icon: IconName; title: string; onClose?: () => void; foot?: ReactNode; children: ReactNode; className?: string }) {
  const inTab = usePaneHead(title, onClose);
  return (
    <section className={'pds-panel ' + className} aria-label={title}>
      {!inTab && <header><Ic n={icon} /><h2>{title}</h2>{onClose && <button type="button" className="pds-ib" aria-label={`Close ${title}`} data-tip="Close (Esc)" onClick={onClose}><Ic n="close" size={16} /></button>}</header>}
      <div className="pds-panel-b">{children}</div>
      {foot && <footer>{foot}</footer>}
    </section>
  );
}
export function Switch({ label, hint, on, set, disabled }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void; disabled?: boolean }) {
  return <label className="pds-switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" className="switch" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} /></label>;
}
export function Seg<T extends string>({ label, value, set, options, disabled }: { label: string; value: T; set: (v: T) => void; options: { k: T; label: string }[]; disabled?: boolean }) {
  return <span className="seg pds-seg" role="radiogroup" aria-label={label}>{options.map((o) => <button key={o.k} type="button" role="radio" aria-checked={value === o.k} className={value === o.k ? 'on' : ''} disabled={disabled} onClick={() => set(o.k)}>{o.label}</button>)}</span>;
}
export function useWide(q: string) {
  const [on, set] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}
// The drawn pages of the open PDF, for what a tool puts over them.
export function useStack(dep: unknown) {
  const [stack, set] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const find = () => { const el = document.querySelector<HTMLElement>('.pdff .pdf-stack'); if (el) set(el); else raf = requestAnimationFrame(find); };
    find();
    return () => cancelAnimationFrame(raf);
  }, [dep]);
  return stack;
}
// Brings something on a page into view. Only the pages move, never the screen round them.
export function toView(what: string) {
  const el = document.querySelector<HTMLElement>('.pdff ' + what), box = el?.closest<HTMLElement>('.pdff-page');
  if (!el || !box) return;
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  // How far to go, along or down, for it to stand in the middle; nothing where it can be seen already.
  const go = (from: number, to: number, start: number, end: number) => (from < start + 24 || to > end - 24 ? (from + to - start - end) / 2 : 0);
  const top = go(r.top, r.bottom, b.top, b.bottom), left = go(r.left, r.right, b.left, b.right);
  if (top || left) box.scrollBy({ top, left, behavior: 'smooth' });
}
// Kept apart from the PDF's own editor: clicks and typing in a tool never reach it.
export const apart = { contentEditable: false, suppressContentEditableWarning: true, onMouseDown: (e: React.SyntheticEvent) => e.stopPropagation(), onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation(), onKeyDown: (e: React.SyntheticEvent) => e.stopPropagation(), onBeforeInput: (e: React.SyntheticEvent) => e.stopPropagation(), onInput: (e: React.SyntheticEvent) => e.stopPropagation() } as const;
