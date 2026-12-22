import { useEffect, useRef } from 'react';

// The browser's Back from an editor with unsaved work: the editor hears of it first, and stays open until it
// has saved or the teacher has said to leave. leave(go) is called with what to do when it may close.
//
// Listeners on the window run in the order they were added, so this one is added as the app starts
// (main.tsx imports this file), before the router's. The open editor puts its own guard in `guard`.
let guard: ((e: PopStateEvent) => void) | null = null;
window.addEventListener('popstate', (e) => guard?.(e));

export function useLeaveGuard(unsaved: boolean, leave: (go: () => void) => void) {
  const now = useRef({ unsaved, leave });
  now.current = { unsaved, leave };
  useEffect(() => {
    const at = (window.history.state as { idx?: number } | null)?.idx;
    let by = 0; // how far the teacher asked to go, while the page is being put back where it was
    let free = false;
    const mine = (e: PopStateEvent) => {
      // Back in place: only now ask, or a quick save would leave in the middle of the browser's own move.
      if (by) {
        const far = by;
        by = 0;
        e.stopImmediatePropagation();
        now.current.leave(() => { free = true; window.history.go(far); });
        return;
      }
      if (free || !now.current.unsaved || at === undefined) return;
      const to = (e.state as { idx?: number } | null)?.idx;
      by = to === undefined || to === null ? -1 : to - at;
      if (!by) return;
      e.stopImmediatePropagation();
      window.history.go(-by);
    };
    guard = mine;
    return () => { if (guard === mine) guard = null; };
  }, []);
}
