import { useEffect, useRef } from 'react';

// Choosing a question or a block opens and closes things around it. What somebody presses must stay where it is until they
// let go, or the press lands on something else: so a press chooses when it is over, and the keyboard at once.

let pressed = false;
const over = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressed = true; }, true);
  // The click comes with the release, before this.
  const end = () => window.setTimeout(() => { pressed = false; over.forEach((f) => f()); }, 0);
  window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true);
}
/** `focus`: something in it was reached; `click`: it was pressed. */
export function useChoosing<T>(choose: (t: T) => void) {
  const now = useRef(choose), next = useRef<{ t: T } | null>(null);
  now.current = choose;
  // A press that didn't end as a click, as when words are picked with the mouse.
  useEffect(() => { const f = () => { const n = next.current; next.current = null; if (n) now.current(n.t); }; over.add(f); return () => void over.delete(f); }, []);
  return useRef({
    focus: (t: T) => { if (pressed) next.current = { t }; else now.current(t); },
    click: (t: T) => { next.current = null; now.current(t); },
  }).current;
}
