import { useLayoutEffect, type RefObject } from 'react';

// Windows and lists keep their size. A list that opens beside a button or the text stays as tall as it
// opened while you type to find something in it: fewer matches leave room under them, nothing moves.
// (A window has its own fixed size: `steady` in Window.tsx.)
export function useHeldHeight(ref: RefObject<HTMLElement | null>, open: unknown) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const hold = () => { el.style.height = ''; el.style.height = el.offsetHeight + 'px'; };
    hold();
    window.addEventListener('resize', hold);
    return () => { window.removeEventListener('resize', hold); el.style.height = ''; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
