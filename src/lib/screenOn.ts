import { useEffect } from 'react';

/** The screen stays on: a phone that locks itself lets the microphone go. The browser ends it by itself while the page is hidden. */
export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let live = true, held: WakeLockSentinel | null = null;
    const hold = () => { if (document.visibilityState === 'visible') void navigator.wakeLock.request('screen').then((l) => { if (live) held = l; else void l.release(); }).catch(() => {}); };
    hold(); document.addEventListener('visibilitychange', hold);
    return () => { live = false; document.removeEventListener('visibilitychange', hold); void held?.release().catch(() => {}); };
  }, [on]);
}
