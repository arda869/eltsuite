import { useEffect, useRef, type RefObject } from 'react';
import { useBackCloses } from '../lib/touch';
import { useLeaving } from '../lib/leaving';

// Where the pointer was last moved to or pressed.
const pointer = { x: -1, y: -1 };
if (typeof window !== 'undefined') for (const type of ['pointermove', 'pointerdown'] as const) window.addEventListener(type, (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { capture: true, passive: true });

// An editor gets the focus its own way, which puts back the words that were selected. The browser's way leaves
// whatever it made of the selection while the menu was open: the whole paragraph, so the next key replaced it.
const refocus = (el: HTMLElement) => {
  const view = (el as HTMLElement & { editor?: { isDestroyed: boolean; view: { focus: () => void } } }).editor;
  if (view && !view.isDestroyed) view.view.focus(); else el.focus({ preventScroll: true });
};

// Keys for every menu (role="menu" with role="menuitem" buttons): ↑ ↓ Home End move, a letter jumps
// to the next item starting with it, Enter or Space chooses (the buttons' own click), Escape and
// Tab close. Cut, Copy and Paste (ClipRow) and a line of colours are each one row: ← and → move along it, and ↑ and ↓
// come back to the cell last used. Focus goes into the menu when it opens and back where it was when it closes.
// up: what a phone's Back does, where it isn't to close (a second list goes back to the first).
// first: put focus on the first item (opened from the keyboard) rather than on the menu itself.
export function useMenuKeys(ref: RefObject<HTMLElement>, open: unknown, close: () => void, first = false, up?: () => void) {
  useLeaving(ref, open);
  useBackCloses(up ? open : !!open, up ?? close);
  const back = useRef<HTMLElement | null>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const menu = ref.current;
    if (!menu) return;
    const page = menu.ownerDocument; // the lesson pane can be in a window of its own
    back.current = page.activeElement as HTMLElement | null;
    const items = () => Array.from(menu.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled]), [role=menuitemradio]:not([disabled])'));
    // On a phone the rows are in a sheet, with a name and Close over them: the list itself gets the focus.
    const list = menu.matches('.ctx-sheet') ? menu.querySelector<HTMLElement>('[role=menu]') ?? menu : menu;
    if (!list.hasAttribute('tabindex')) list.tabIndex = -1;
    // After the menu has its place on screen (it is measured hidden first).
    // Focus that is in the menu by then stays where it is.
    const arrive = () => { if (!menu.contains(page.activeElement)) (first ? items()[0] ?? list : list).focus({ preventScroll: true }); };
    // Opened from the keyboard, as soon as it is placed: the next key is the menu's, however quickly it comes.
    let gone = false;
    if (first) queueMicrotask(() => { if (!gone) arrive(); });
    const t = window.setTimeout(arrive, 0);
    const ROWS = '.clip-row, .hl-swatches', cells = new Map<Element, HTMLElement>(); // the one last used in each row
    const key = (e: KeyboardEvent) => {
      const all = items();
      if (!all.length) return;
      const now = page.activeElement as HTMLElement, at = all.includes(now) ? now.closest(ROWS) : null, row = at ? all.filter((x) => x.closest(ROWS) === at) : [];
      if (at) cells.set(at, now);
      const kept = (r: Element) => { const c = cells.get(r); return c && all.includes(c) ? c : all.find((x) => x.closest(ROWS) === r); };
      if (row.includes(now) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        e.stopPropagation();
        return row[(row.indexOf(now) + (e.key === 'ArrowRight' ? 1 : -1) + row.length) % row.length].focus();
      }
      // A letter finds every cell; ↑ and ↓ take a row as one.
      const rows = e.key.length === 1 ? all : all.filter((x) => { const r = x.closest(ROWS); return !r || x === kept(r); });
      const i = rows.indexOf(now);
      const go = (j: number) => (e.preventDefault(), e.stopPropagation(), rows[(j + rows.length) % rows.length].focus());
      if (e.key === 'ArrowDown') go(i + 1);
      else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1);
      else if (e.key === 'Home' || e.key === 'PageUp') go(0);
      else if (e.key === 'End' || e.key === 'PageDown') go(-1);
      else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        closeRef.current();
      } else if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const ch = e.key.toLowerCase();
        const order = [...rows.slice(i + 1), ...rows.slice(0, i + 1)];
        const hit = order.find((el) => (el.textContent ?? '').trim().toLowerCase().startsWith(ch));
        if (hit) (e.preventDefault(), e.stopPropagation(), hit.focus());
      }
    };
    // The pointer moves the focus too, so the item under it and the one the keys move are the same
    // and only one is highlighted. Not while someone is typing in the menu's own field. A menu opened from the
    // keyboard can appear under a mouse nobody is touching: that takes nothing until the mouse moves.
    let still: { x: number; y: number } | null = first ? { ...pointer } : null;
    const wheel = () => { still = null; };
    const over = (e: PointerEvent) => {
      if (still && e.clientX === still.x && e.clientY === still.y) return;
      still = null;
      const item = (e.target as Element | null)?.closest?.<HTMLElement>('[role=menuitem], [role=menuitemradio], [role=menuitemcheckbox]');
      const now = page.activeElement;
      if (!item || !menu.contains(item) || item === now || item.matches(':disabled, [aria-disabled=true]')) return;
      if (now && menu.contains(now) && now.matches('input, textarea, [contenteditable=true]')) return;
      item.focus({ preventScroll: true });
    };
    menu.addEventListener('keydown', key);
    menu.addEventListener('pointerover', over);
    menu.addEventListener('pointermove', over);
    menu.addEventListener('wheel', wheel, { passive: true });
    return () => {
      gone = true;
      window.clearTimeout(t);
      menu.removeEventListener('keydown', key);
      menu.removeEventListener('pointerover', over);
      menu.removeEventListener('pointermove', over);
      menu.removeEventListener('wheel', wheel);
      // Back to where the cursor was, unless the click that closed the menu put it somewhere else.
      const el = back.current, had = page.activeElement;
      back.current = null;
      window.setTimeout(() => {
        const now = page.activeElement;
        // A second list has come in its place and the keyboard is already on one of its rows: it stays there.
        if (now !== had && menu.isConnected && menu.contains(now)) return;
        if (el?.isConnected && (!now || now === page.body || menu.contains(now) || !now.isConnected)) refocus(el);
      }, 0);
    };
  }, [open, ref, first]);
}
