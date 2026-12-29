import { useEffect, useRef } from 'react';
import { claimSound, releaseSound } from './oneSound';

/** For what mixes its own sound (the Media Editor): while it plays, nothing else does, and it stops when something else starts. */
export function useSoundTurn(on: boolean, stop: () => void) {
  const now = useRef(stop);
  now.current = stop;
  useEffect(() => {
    if (!on) return;
    const me = {};
    claimSound(me, () => now.current());
    return () => releaseSound(me);
  }, [on]);
}
