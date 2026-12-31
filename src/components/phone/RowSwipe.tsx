import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buzz } from '../../lib/buzz';
import { caught, glide, held, swipe } from '../../lib/touch';
import { rowMenu, type MenuItem } from '../ContextMenu';
import { UiIcon } from '../UiIcon';
import './row-swipe.css';

// One rule for every list of rows: a row moved to the left with a finger shows its buttons and waits. All the way across
// does the first one, and letting go before that only shows them. The buttons are rows of the menu its ••• opens (the
// ones with `swipe`, a short word), so nothing is only a swipe. One that deletes is never done by going all the way.
// Put it inside the box that holds the rows: files (data-sel), rows with a ••• (data-menu-row), or rows with data-row,
// for which `menu` gives the rows of the menu.
const WIDE = 84;
const ROW = '[data-sel], [data-row], [data-menu-row]';
type Act = Exclude<MenuItem, 'sep'> & { swipe: string };
type Shown = { el: HTMLElement; acts: Act[]; at: { top: number; height: number } };

export function RowSwipe({ menu }: { menu?: (key: string) => MenuItem[] }) {
  const me = useRef<HTMLSpanElement>(null), asked = useRef(menu), [open, setOpen] = useState<Shown | null>(null);
  const row = useRef<HTMLElement | null>(null), shut = useRef(() => {});
  asked.current = menu;
  useEffect(() => {
    const box = me.current!.parentElement!, tray = me.current!;
    let acts: Act[] = [], from = 0, x = 0, all = false, grip: HTMLElement | null = null, stopped = false;
    // The buttons fill the room the row leaves; from the point where letting go does the first one, that one has all of it.
    const room = (full: boolean) => {
      tray.style.width = `${Math.max(acts.length * WIDE, -x)}px`;
      tray.toggleAttribute('data-all', full);
      if (full !== all) { all = full; buzz('tick'); }
    };
    const put = (el: HTMLElement, to: number, speed?: number) => {
      const is = caught(el, 'x')?.at ?? x;
      el.style.translate = '';
      glide(el, { from: { translate: `${is}px 0` }, to: { translate: `${to}px 0` }, speed }, () => { if (!to) { el.removeAttribute('data-moved'); row.current = null; setOpen(null); } });
      el.style.translate = to ? `${to}px 0` : ''; x = to; all = false;
      tray.style.width = `${acts.length * WIDE}px`; tray.removeAttribute('data-all');
    };
    shut.current = () => { if (row.current) put(row.current, 0); };
    const wide = () => acts.length * WIDE, far = () => !acts[0].danger && -x > box.offsetWidth * .6;
    return swipe(box, {
      axis: 'x',
      quiet: true,
      // Taken again while it opens or closes: it stays under the finger, with the buttons it had.
      hold: (e) => {
        const el = row.current, was = el?.contains(e.target as Node) ? caught(el, 'x') : null;
        stopped = !!was;
        if (!el || !was) return null;
        x = from = was.at; grip = el;
        el.style.translate = `${x}px 0`;
        return { at: 0, leaves: false };
      },
      may: (e) => {
        const t = e.target as Element, el = t.closest<HTMLElement>(ROW);
        if (!el || t.closest('input, .row-swipe') || box.querySelector('.chosen')) return false;
        // A row that is closing is closed: its buttons are asked for again, since what it was may have changed.
        if (el !== row.current || !x) {
          if (el !== row.current) shut.current();
          x = 0;
          const key = el.dataset.sel ?? el.dataset.row, items = key !== undefined ? asked.current?.(key) : rowMenu(el)?.items;
          acts = (items ?? []).filter((r): r is Act => r !== 'sep' && !!r.swipe && !r.disabled);
          if (!acts.length) return false;
          if (el !== row.current) row.current?.removeAttribute('data-moved');
          row.current = el;
        }
        grip = el;
        from = x;
        return true;
      },
      can: (way) => way < 0 || !!from,
      move: (d) => {
        const el = grip;
        if (!el) return;
        row.current = el;
        // One that deletes stops at its buttons: past them it gives a little.
        const to = Math.min(0, from + d), past = acts[0].danger ? Math.min(0, to + wide()) : 0;
        x = Math.max(-box.offsetWidth, to - past + held(past, false, box.offsetWidth));
        el.style.translate = `${x}px 0`; el.setAttribute('data-moved', '');
        room(far());
        const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
        setOpen((o) => (o?.el === el && o.acts === acts ? o : { el, acts, at: { top: r.top - b.top + box.scrollTop - box.clientTop, height: r.height } }));
      },
      end: (way, _, speed) => {
        const el = row.current;
        if (!el) return;
        if (way < 0 && far()) { put(el, 0, speed); acts[0].onClick(); }
        else put(el, way < 0 || (!way && (stopped ? -x > wide() / 2 : from)) ? -wide() : 0, speed);
      },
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
      {open?.acts.map((r) => <button key={r.swipe} type="button" className={r.danger ? 'danger' : ''} onClick={() => { shut.current(); r.onClick(); }}><UiIcon name={r.icon ?? 'more'} size={20} />{r.swipe}</button>)}
    </span>
  );
}
