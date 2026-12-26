import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { menuSize, placeByButton } from './placeMenu';

// A small menu or panel that belongs to the button beside it, shown over everything (the browser’s top layer), so no
// scrolling box or heading can cut it off. It opens where there is room and follows its button when the page moves.
export function FloatBy({ className, role, label, children }: { className: string; role: 'menu' | 'dialog' | 'group'; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current as (HTMLSpanElement & { showPopover?: () => void }) | null, by = el?.parentElement;
    if (!el || !by) return;
    el.setAttribute('popover', 'manual');
    try { el.showPopover?.(); } catch { /* it still opens, on the page itself */ }
    const place = () => {
      const { left, top } = placeByButton(by.getBoundingClientRect(), menuSize(el));
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, []);
  return <span ref={ref} className={className} role={role} aria-label={label} style={{ position: 'fixed', inset: 'auto', margin: 0, border: 0, color: 'inherit', maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto' }}>{children}</span>;
}
