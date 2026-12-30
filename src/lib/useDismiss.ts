import { useEffect, useRef } from 'react';
import { useBackCloses } from './touch';

// Menus and pop-ups close when you click anywhere else, or press Escape.
export function useDismiss<T extends HTMLElement = HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  const fn = useRef(close);
  fn.current = close;
  useBackCloses(open, close);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => {
      const root = ref.current;
      // A menu can be in a window of its own (a pop-out), whose elements belong to that window.
      const target = e.target as Node | null;
      if (!root || !target || !('nodeType' in target) || root.contains(target)) return;
      // Select renders its choices in a portal. Keep this menu open while a choice
      // belonging to a Select inside it is pressed, so the choice can receive click.
      const list = 'closest' in target ? (target as Element).closest('.sel-list, .pick-over') : null;
      const listId = list?.querySelector('[role="listbox"]')?.id;
      if (listId && Array.from(root.querySelectorAll('[aria-controls]')).some((control) => control.getAttribute('aria-controls') === listId)) return;
      fn.current();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && fn.current();
    const docs = [...new Set([document, ref.current?.ownerDocument ?? document])];
    for (const d of docs) {
      d.addEventListener('mousedown', down);
      d.addEventListener('touchstart', down, { passive: true });
      d.addEventListener('keydown', key);
    }
    return () => {
      for (const d of docs) {
        d.removeEventListener('mousedown', down);
        d.removeEventListener('touchstart', down);
        d.removeEventListener('keydown', key);
      }
    };
  }, [open]);
  return ref;
}
