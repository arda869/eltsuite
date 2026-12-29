import { useEffect, useState } from 'react';

/** On a phone, what stands over the pages is out of the way while a finger moves down them. It comes back on the way up, at
 *  the top and with a tap, as the main button of a list does (PhoneMain). A page chosen from the sheet doesn't hide it. */
export function useAway(pages: HTMLElement | null, on = true): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    if (!pages || !on) return;
    let was = pages.scrollTop, byHand = false;
    const moved = () => { byHand = true; }, pressed = () => { byHand = false; }, back = () => setAway(false);
    const look = () => {
      const y = pages.scrollTop;
      if (y >= 24 && Math.abs(y - was) < 8) return;
      if (y < 24) setAway(false); else if (byHand) setAway(y > was);
      was = y;
    };
    window.addEventListener('pointerdown', pressed, true); pages.addEventListener('click', back);
    for (const e of ['touchmove', 'wheel'] as const) pages.addEventListener(e, moved, { passive: true });
    pages.addEventListener('scroll', look, { passive: true });
    return () => { window.removeEventListener('pointerdown', pressed, true); pages.removeEventListener('click', back); for (const e of ['touchmove', 'wheel'] as const) pages.removeEventListener(e, moved); pages.removeEventListener('scroll', look); };
  }, [pages, on]);
  return away;
}
