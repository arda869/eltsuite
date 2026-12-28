import { useLayoutEffect, useState, type RefObject } from 'react';

// The top of the room a popover may use: under the app's top bar when it is on screen.
function topRoom(): number {
  let top = 8;
  for (const bar of Array.from(document.querySelectorAll<HTMLElement>('.topbar, .lesson-topbar, .rhl-head'))) {
    const r = bar.getBoundingClientRect();
    if (r.height && r.top <= 8 && r.bottom > top && r.bottom < window.innerHeight / 3) top = r.bottom + 8;
  }
  return top;
}

// Places a popover beside its anchor using fixed positioning, so it is never cut off by a
// scrolling panel, and keeps it inside the window and clear of the top bar. Under the anchor
// when it fits, else over it; a tall popover that fits neither goes to the side of the anchor.
// Pass the popover itself as `pop` so its height can be measured.
export function usePopPos(anchor: RefObject<HTMLElement>, open: boolean, width: number, gap = 6, pop?: RefObject<HTMLElement>) {
  // Below the anchor: top is set. Above it: bottom is set, so the popover sits right on the anchor
  // whatever its height.
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return setPos(null);
    // The page the anchor is on: the lesson pane can be in a window of its own (LivePopout.ts).
    const view = anchor.current?.ownerDocument.defaultView ?? window;
    let raf = 0;
    let tries = 0;
    const place = () => {
      const el = anchor.current;
      const r = el?.getBoundingClientRect();
      // A gap that has just been added is drawn a moment after this runs; until it is on the page
      // its box is empty and the popover would land in the top-left corner. Wait for it.
      if (!el || !r || !el.isConnected || (r.width === 0 && r.height === 0 && r.top === 0 && r.left === 0)) {
        if (tries++ < 30) raf = view.requestAnimationFrame(place);
        return;
      }
      const roof = view === window ? topRoom() : 8;
      const floor = view.innerHeight - 8;
      const wide = Math.min(width, view.document.documentElement.clientWidth - 16);
      const left = Math.max(8, Math.min(r.left, view.document.documentElement.clientWidth - wide - 8));
      const below = floor - r.bottom - gap;
      const above = r.top - gap - roof;
      const tall = pop?.current ? pop.current.scrollHeight : 0;
      if (tall) {
        if (tall <= below) return setPos({ top: r.bottom + gap, left, maxHeight: below });
        if (tall <= above) return setPos({ bottom: view.innerHeight - r.top + gap, left, maxHeight: above });
        // Neither: beside the anchor, as high as it needs, inside the window.
        const right = r.right + gap + wide <= view.document.documentElement.clientWidth - 8;
        const side = right ? r.right + gap : r.left - gap - wide >= 8 ? r.left - gap - wide : left;
        const top = Math.max(roof, Math.min(r.top, floor - tall));
        return setPos({ top, left: side, maxHeight: floor - top });
      }
      // Hardly any room on either side of the anchor: over it, inside the window.
      if (Math.max(below, above) < 160) { const top = Math.max(roof, Math.min(r.bottom + gap, floor - 320)); return setPos({ top, left, maxHeight: floor - top }); }
      if (below >= 320 || below >= above) setPos({ top: r.bottom + gap, left, maxHeight: below });
      else setPos({ bottom: view.innerHeight - r.top + gap, left, maxHeight: Math.min(above, 560) });
    };
    place();
    // Measure again once the popover has drawn its content.
    raf = view.requestAnimationFrame(place);
    // Follow the anchor if the text around it moves (typing, a panel opening).
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => ((tries = 0), place())) : null;
    if (anchor.current) ro?.observe(anchor.current);
    if (pop?.current) ro?.observe(pop.current);
    view.addEventListener('resize', place);
    view.addEventListener('scroll', place, true);
    return () => {
      view.cancelAnimationFrame(raf);
      ro?.disconnect();
      view.removeEventListener('resize', place);
      view.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, width, gap, pop]);
  // Over the top bar's layer, so nothing in the page can cover it.
  return pos ? { position: 'fixed' as const, zIndex: 60, top: pos.top ?? 'auto', bottom: pos.bottom ?? 'auto', right: 'auto', left: pos.left, maxHeight: pos.maxHeight, overflow: 'auto' as const } : { visibility: 'hidden' as const };
}
