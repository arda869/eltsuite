import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { glide, swipe } from '../../lib/touch';
import type { MenuItem } from '../ContextMenu';
import { UiIcon } from '../UiIcon';
import './row-swipe.css';

// A file's row, moved to the left with a finger, shows its Share and Delete. They are the same two rows of the menu its
// ••• opens, so nothing is only a swipe. Put it inside the box that holds the rows (each has data-sel).
const WIDE = 84;
type Row = { label: string; icon?: string; onClick: () => void; danger?: boolean };

export function RowSwipe({ menu }: { menu: (key: string) => MenuItem[] }) {
  const me = useRef<HTMLSpanElement>(null), asked = useRef(menu), [open, setOpen] = useState<{ el: HTMLElement; rows: Row[]; at: { top: number; height: number } } | null>(null);
  const row = useRef<HTMLElement | null>(null), shut = useRef(() => {});
  asked.current = menu;
  useEffect(() => {
    const box = me.current!.parentElement!;
    let rows: Row[] = [], from = 0, x = 0;
    const put = (el: HTMLElement, to: number) => {
      el.style.translate = '';
      glide(el, { from: { translate: `${x}px 0` }, to: { translate: `${to}px 0` } }, () => { if (!to) { if (row.current === el) { row.current = null; setOpen(null); } } });
      el.style.translate = to ? `${to}px 0` : ''; x = to;
    };
    shut.current = () => { if (row.current) put(row.current, 0); };
    return swipe(box, {
      axis: 'x',
      may: (e) => {
        const el = (e.target as Element).closest<HTMLElement>('[data-sel]');
        if (!el || (e.target as Element).closest('input') || box.querySelector('.chosen')) return false;
        if (el !== row.current) {
          shut.current(); x = 0;
          rows = asked.current(el.dataset.sel!).filter((r): r is Exclude<MenuItem, 'sep'> => r !== 'sep' && /^(Share…|Delete)$/.test(r.label)).map((r) => ({ label: r.label, icon: r.icon, danger: r.danger, onClick: r.onClick }));
          if (!rows.length) return false;
          row.current = el;
        }
        from = x;
        return true;
      },
      can: (way) => (way < 0 ? !from : !!from),
      move: (d) => {
        const el = row.current;
        if (!el) return;
        x = Math.min(0, Math.max(-rows.length * WIDE - 24, from + d));
        el.style.translate = `${x}px 0`;
        const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
        setOpen((o) => (o?.el === el ? o : { el, rows, at: { top: r.top - b.top + box.scrollTop - box.clientTop, height: r.height } }));
      },
      end: (way) => { if (row.current) put(row.current, way < 0 || (!way && from) ? -rows.length * WIDE : 0); },
    });
  }, []);
  // Said on the list and on the page, for the styles (row-swipe.css).
  useLayoutEffect(() => {
    const box = me.current!.parentElement!, page = document.documentElement;
    box.dataset.swipes = open ? 'open' : ''; page.toggleAttribute('data-phone-swiped', !!open);
    return () => { delete box.dataset.swipes; page.removeAttribute('data-phone-swiped'); };
  }, [open]);
  // A touch anywhere else, or the page moving, puts the row back; that touch does nothing more.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e.type === 'scroll') return void shut.current();
      const t = e.target as Element;
      if (t.closest('.row-swipe')) return;
      // The press may be the start of moving the open row back; the tap it ends in opens nothing.
      // It comes after the finger lifts, however late on a busy phone; a new touch or key is a new press.
      let late = 0;
      const over = () => { window.clearTimeout(late); for (const [k, f] of ends) window.removeEventListener(k, f, true); };
      const tap = (c: Event) => { if (!c.isTrusted) return; c.preventDefault(); c.stopPropagation(); over(); shut.current(); };
      const lifted = () => { late = window.setTimeout(over, 1500); };
      // On the window: this touch has passed it already, so only the next one ends the wait.
      const ends: [string, (x: Event) => void][] = [['click', tap], ['pointerup', lifted], ['pointercancel', over], ['pointerdown', over], ['keydown', over]];
      for (const [k, f] of ends) window.addEventListener(k, f, true);
      if (!open.el.contains(t)) shut.current();
    };
    for (const k of ['pointerdown', 'scroll']) document.addEventListener(k, away, true);
    return () => { for (const k of ['pointerdown', 'scroll']) document.removeEventListener(k, away, true); };
  }, [open]);
  return (
    <span ref={me} className="row-swipe" style={open ? { top: open.at.top, height: open.at.height } : undefined} hidden={!open}>
      {open?.rows.map((r) => <button key={r.label} type="button" className={r.danger ? 'danger' : ''} style={{ width: WIDE }} onClick={() => { shut.current(); r.onClick(); }}><UiIcon name={r.icon ?? 'more'} size={20} />{r.label.replace('…', '')}</button>)}
    </span>
  );
}
