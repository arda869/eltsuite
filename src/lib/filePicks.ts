import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent as KeyEvent, type MouseEvent as ClickEvent, type PointerEvent as PressEvent } from 'react';
import { pressed } from './shortcuts';
import { newTab, type Click } from './openFile';
import { notice } from '../schwa/store';
import { buzz } from './buzz';
import { PHONE } from './useMedia';
import type { MenuItem } from '../components/ContextMenu';

// Choosing and opening files, one way wherever file tiles and rows appear. With a mouse, a click chooses,
// Ctrl or ⌘ and Shift choose several, and a double-click opens. With a finger, a tap opens and holding
// chooses; then taps add to the choice. On a phone, holding opens the file's menu, as in every other list, with “Choose
// several” in it; once something is chosen, taps and holding add. With the keyboard, the arrows move, Space chooses and Enter opens
// (with Ctrl, in a new tab). A click on empty space or Escape clears.
// Where a click has always opened (the tasks of a lesson, `opens`), it still does, and leaves nothing chosen; the rest is
// the same: Ctrl or ⌘ and Shift choose, so do the boxes, holding a finger and Space. The arrows move, and choose with Shift.

const HOLD = 450;
const onPhone = () => window.matchMedia(PHONE).matches;
const SEL = '[data-sel]';
const elOf = (k: string) => document.querySelector<HTMLElement>(`[data-sel="${CSS.escape(k)}"]`);

export type Picks = ReturnType<typeof usePicks>;

/** What is carried by a drag, in words, whatever the browser would have drawn. */
export function carry(e: DragEvent, words: string) {
  const tag = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'drag-files' }));
  tag.appendChild(Object.assign(document.createElement('span'), { textContent: words }));
  e.dataTransfer.setDragImage(tag, -12, 8);
  window.setTimeout(() => tag.remove());
}

/** list: what is on the page, in the order it is read. opens: a click opens; `from` is the one that is open, where
 *  Shift starts. */
export function usePicks(list: string[] | (() => string[]), open: (key: string, e?: Click) => void, on = true, { opens = false, from: openNow = '' } = {}) {
  const [chosen, setSel] = useState<Set<string>>(new Set());
  // One that has gone from the list (moved out, deleted) isn't chosen any more, so nothing says “1 selected” with nothing marked.
  const sel = Array.isArray(list) && [...chosen].some((k) => !list.includes(k)) ? new Set([...chosen].filter((k) => list.includes(k))) : chosen;
  // And it is let go of for good: brought back with Undo, it comes back not chosen.
  useEffect(() => { if (sel !== chosen) setSel(sel); });
  const anchor = useRef<string | null>(null);
  const cursor = useRef<string | null>(null);
  const finger = useRef(false);
  const hold = useRef<{ timer: number; x: number; y: number; done: boolean }>({ timer: 0, x: 0, y: 0, done: false });

  const now = () => (typeof list === 'function' ? list() : list);
  const toggle = (key: string) => {
    if (!opens && sel.size && !sel.has(key)) notice(['several']);
    anchor.current = cursor.current = key;
    setSel((s) => (s.has(key) ? new Set([...s].filter((x) => x !== key)) : new Set([...s, key])));
  };
  const select = (key: string, e?: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, here = false) => {
    const order = now();
    if (opens && !here && !sel.size && order.includes(openNow)) anchor.current = openNow;
    if (e?.shiftKey && anchor.current) {
      const a = order.indexOf(anchor.current), b = order.indexOf(key);
      if (a >= 0 && b >= 0) { cursor.current = key; return setSel(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1))); }
    }
    if (e?.metaKey || e?.ctrlKey) return toggle(key);
    anchor.current = cursor.current = key;
    setSel(new Set([key]));
  };
  const clear = () => setSel((s) => (s.size ? new Set() : s));
  const go = (key: string, as: string, e?: Click) => { if (opens) { anchor.current = cursor.current = key; clear(); } open(as, e); };
  const all = () => setSel(new Set(now()));
  const stopHold = () => window.clearTimeout(hold.current.timer);
  // A button inside the row (its ⋮, its box) does its own job.
  const inner = (e: { target: EventTarget; currentTarget: EventTarget }) => {
    const b = (e.target as Element).closest('button, a, input'), me = e.currentTarget as Element;
    return !!b && b !== me && me.contains(b);
  };

  /** What a tile's or row's own element needs. `as`: what it opens, when that isn't what it chooses. */
  const press = (key: string, as = key) => ({
    onPointerDown: (e: PressEvent) => {
      hold.current.done = false;
      stopHold();
      if (e.pointerType !== 'touch' || inner(e) || (onPhone() && !sel.size)) return;
      hold.current = { x: e.clientX, y: e.clientY, done: false, timer: window.setTimeout(() => { hold.current.done = true; buzz('tick'); toggle(key); }, HOLD) };
    },
    onPointerMove: (e: PressEvent) => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) stopHold(); },
    onPointerUp: stopHold,
    onPointerCancel: stopHold,
    onClick: (e: ClickEvent) => {
      if (inner(e)) return;
      e.preventDefault();
      if (hold.current.done) return void (hold.current.done = false);
      // No pointer: Enter, or a screen reader's “activate”.
      if (e.detail === 0) return go(key, as, e);
      if (finger.current) return sel.size ? toggle(key) : go(key, as, null);
      if (opens && !e.shiftKey && !e.metaKey && !e.ctrlKey) return go(key, as, null);
      select(key, e);
    },
    onDoubleClick: (e: ClickEvent) => {
      if (opens || inner(e) || finger.current || e.shiftKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      open(key, null);
    },
    onAuxClick: (e: ClickEvent) => {
      if (opens || e.button !== 1 || inner(e)) return;
      e.preventDefault();
      open(key, e);
    },
    onKeyDown: (e: KeyEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === ' ') { e.preventDefault(); if (e.shiftKey) select(key, e); else toggle(key); }
      if (e.key === 'Enter') { e.preventDefault(); go(key, as, e.ctrlKey || e.metaKey ? { ctrlKey: true, metaKey: true, button: 0 } : null); }
    },
    // Space presses a button when it is let go, which would open the file.
    onKeyUp: (e: KeyEvent) => { if (e.key === ' ' && e.target === e.currentTarget) e.preventDefault(); },
  });
  /** The menu of a file on a phone, with the way to choose more than one. */
  const several = (key: string, items: MenuItem[]): MenuItem[] => {
    if (!onPhone() || sel.size) return items;
    const end = items.lastIndexOf('sep'), at = end < 0 ? items.length : end;
    return [...items.slice(0, at), { label: 'Choose several', icon: 'selectAll', onClick: () => toggle(key) }, ...items.slice(at)];
  };
  /** A right-click chooses what it is on and shows its menu; so does holding a finger on a phone, without choosing.
      On a tablet, or once something is chosen, holding a finger only chooses. */
  const menu = (key: string, show: (e: ClickEvent) => void) => (e: ClickEvent) => {
    if (finger.current && onPhone() && !sel.size && !hold.current.done) return show(e);
    if (finger.current) {
      e.preventDefault();
      e.stopPropagation();
      stopHold();
      if (!hold.current.done) { hold.current.done = true; buzz('tick'); toggle(key); }
      return;
    }
    if (!sel.has(key)) { if (opens) clear(); else select(key); }
    show(e);
  };

  useEffect(() => {
    const point = (e: PointerEvent) => void (finger.current = e.pointerType === 'touch');
    window.addEventListener('pointerdown', point, true);
    return () => { window.removeEventListener('pointerdown', point, true); stopHold(); };
  }, []);
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || t.closest?.('input, textarea, select, [contenteditable=true], [role=separator], [role=menu], [role=dialog], [role=alertdialog], .wn-back') || document.querySelector('.ctx-menu, .scrim')) return;
      const order = now();
      const inFiles = (t === document.body && !opens) || !!t.closest?.(SEL);
      if (e.key === 'Escape') { if (opens && sel.size) e.preventDefault(); return clear(); }
      if (opens && !inFiles) return;
      if (pressed(e, 'all')) return e.preventDefault(), all();
      if (!inFiles || !order.length) return;
      if (e.key.startsWith('Arrow') && !e.altKey) {
        e.preventDefault();
        const here = t.closest?.<HTMLElement>(SEL)?.dataset.sel;
        const from = here && order.includes(here) ? here : cursor.current && order.includes(cursor.current) ? cursor.current : '';
        const to = from ? stepFrom(order, from, e.key) : order[0];
        if (!to) return;
        if (opens && !e.shiftKey) cursor.current = to;
        else { if (opens && !sel.size) anchor.current = from || to; select(to, { shiftKey: e.shiftKey, metaKey: false, ctrlKey: false }, opens); }
        const el = elOf(to);
        el?.scrollIntoView({ block: 'nearest' });
        (el?.tabIndex === 0 ? el : el?.querySelector<HTMLElement>('[data-main]'))?.focus({ preventScroll: true });
      } else if (e.key === 'Enter' && t === document.body && sel.size === 1) {
        e.preventDefault();
        open([...sel][0], newTab({ ctrlKey: e.ctrlKey, metaKey: e.metaKey, button: 0 }) ? { ctrlKey: true, metaKey: true, button: 0 } : null);
      }
    };
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || !sel.size || t === document.documentElement) return;
      if (t.closest(`${SEL}, button, a, input, select, textarea, label, .ctx-menu, .wn-back, .ma-selbar, .ma-detail, [role=dialog], [role=separator]`)) return;
      clear();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('mousedown', away);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mousedown', away); };
  });
  return { sel, setSel, select, toggle, clear, all, press, menu, several };
}

// The next item with the arrow keys, as laid out on the screen: left and right in order, up and
// down to the nearest item in the row above or below.
export function stepFrom(order: string[], from: string, key: string): string {
  const i = order.indexOf(from);
  if (key === 'ArrowLeft') return order[Math.max(0, i - 1)];
  if (key === 'ArrowRight') return order[Math.min(order.length - 1, i + 1)];
  const rect = (k: string) => elOf(k)?.getBoundingClientRect();
  const r0 = rect(from);
  if (!r0) return from;
  const down = key === 'ArrowDown';
  let best = '';
  let bestD = Infinity;
  for (const k of order) {
    const r = rect(k);
    if (!r || (down ? r.top <= r0.top + 4 : r.top >= r0.top - 4)) continue;
    const d = Math.abs(r.top - r0.top) * 4 + Math.abs(r.left + r.width / 2 - (r0.left + r0.width / 2));
    if (d < bestD) (bestD = d), (best = k);
  }
  return best || from;
}
