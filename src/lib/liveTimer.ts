import { useEffect, useRef, useState } from 'react';

// What every countdown in class shares: its last minute, and a minute more. Exam clocks have a rule of their own.
const MINUTE = 60_000;
/** After it ends, the teacher can still give a minute more for this long. */
export const OVER_FOR = MINUTE;

/** In its last minute. A timer of a minute or less has none: it would start in it. */
export const lastMinute = (total: number, left: number) => total > 60 && left > 0 && left <= MINUTE;
/** The timer with `secs` more. One that has ended starts again with just those. */
export const moreTime = <T extends { endsAt: number; total: number }>(t: T, secs: number, now: number): T => (t.endsAt > now
  ? { ...t, endsAt: t.endsAt + secs * 1000, total: t.total + secs }
  : { ...t, endsAt: now + secs * 1000, total: secs });

/** `on` in the last minute; `said` once this screen has watched it come, for screen readers, with `ring` at that moment.
 *  Opening a lesson with half a minute left says and rings nothing. */
export function useLastMinute(total: number, left: number | null, ring: () => void) {
  const on = left !== null && lastMinute(total, left), before = left !== null && left > MINUTE;
  const watched = useRef(false), [said, setSaid] = useState(false), sound = useRef(ring);
  sound.current = ring;
  useEffect(() => {
    if (before) watched.current = true;
    else if (on && watched.current) { watched.current = false; setSaid(true); sound.current(); return; }
    else if (!on) watched.current = false;
    setSaid(false);
  }, [on, before]);
  return { on, said: on && said };
}
