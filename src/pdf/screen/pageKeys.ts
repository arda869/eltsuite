import { useEffect } from 'react';
import { covered } from '../../lib/shortcuts';

// Page Down, Page Up, Space, Home and End move the pages when nothing else has the keys: a PDF just opened, or a button
// just pressed (where Space presses the button again). The pages scroll inside the window, so the browser doesn't move
// them by itself then. What is in the middle is what moves: the PDF, a learner's copy or the copies to print.
const KEYS = ['PageDown', 'PageUp', ' ', 'Home', 'End'];
const scrolls = (from: Element | null) => { let at = from; while (at && !(at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY))) at = at.parentElement; return at; };

export function usePageKeys(stage: HTMLElement | null) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!KEYS.includes(e.key) || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !stage || covered()) return;
      const on = e.target as HTMLElement;
      if (on !== document.body && (e.key === ' ' || !on.closest('button, a') || on.closest('[role=menu], [role=listbox]') || scrolls(on))) return;
      const r = stage.getBoundingClientRect();
      const at = scrolls(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      if (!at) return;
      e.preventDefault();
      if (e.key === 'Home') at.scrollTop = 0;
      else if (e.key === 'End') at.scrollTop = at.scrollHeight;
      else at.scrollTop += at.clientHeight * 0.875 * (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [stage]);
}
