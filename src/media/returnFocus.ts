import { useEffect, useLayoutEffect, useRef } from 'react';

// Leaving an editor puts the keyboard back where it was: on the button that opened it, or on + New when Media
// Editor’s list is drawn again.
let left = 0;
// Marked while the editor is taken off the page, so it is known before the list’s button is put on it.
export function useEditorLeft() { useLayoutEffect(() => () => { left = Date.now(); }, []); }
const cameFromEditor = () => { const was = Date.now() - left < 5000; left = 0; return was; };

// The ref of + New.
export const backToNew = (el: HTMLButtonElement | null) => { if (el && cameFromEditor()) el.focus({ preventScroll: true }); };

// For an editor opened over a page.
export function useReturnFocus() {
  const from = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => { const el = from.current; return () => { window.setTimeout(() => { if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true }); }, 0); }; }, []);
}
