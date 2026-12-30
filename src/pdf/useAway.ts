import { useEffect, useState } from 'react';

const STILL = 10; // px a finger may move and still tap

/** On a phone, what stands over the pages is out of the way while a finger moves down them. It comes back on the way up, at
 *  the top and with a tap, as the main button of a list does (PhoneMain). A page chosen from the sheet doesn't hide it. */
export function useAway(pages: HTMLElement | null, on = true): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    if (!pages || !on) return;
    let was = pages.scrollTop, byHand = false, from = { x: 0, y: 0 };
    const moved = () => { byHand = true; }, pressed = (e: PointerEvent) => { byHand = false; from = { x: e.clientX, y: e.clientY }; }, back = () => { byHand = false; setAway(false); };
    // A tap that stops pages still gliding is no click to the browser: the finger that lifts where it came down is what counts.
    const lifted = (e: PointerEvent) => { if (e.pointerType === 'touch' && e.isPrimary && Math.hypot(e.clientX - from.x, e.clientY - from.y) < STILL) back(); };
    const look = () => {
      const y = pages.scrollTop;
      if (y >= 24 && Math.abs(y - was) < 8) return;
      if (y < 24) setAway(false); else if (byHand) setAway(y > was);
      was = y;
    };
    window.addEventListener('pointerdown', pressed, true); pages.addEventListener('click', back); pages.addEventListener('pointerup', lifted);
    for (const e of ['touchmove', 'wheel'] as const) pages.addEventListener(e, moved, { passive: true });
    pages.addEventListener('scroll', look, { passive: true });
    return () => { window.removeEventListener('pointerdown', pressed, true); pages.removeEventListener('click', back); pages.removeEventListener('pointerup', lifted); for (const e of ['touchmove', 'wheel'] as const) pages.removeEventListener(e, moved); pages.removeEventListener('scroll', look); };
  }, [pages, on]);
  return away;
}
