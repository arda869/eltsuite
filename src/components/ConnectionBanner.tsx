import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { plainWords, usePageWords, workIsKept } from '../lib/offlineWords';
import { thisDevice } from '../lib/useMedia';

// While the device is offline: what that means on this page (lib/offlineWords.ts). At the bottom, so it covers no search and no title;
// on a small screen it is a strip under a task's buttons, never over them.
export function ConnectionBanner() {
  const learner = useAuth().profile?.role === 'learner';
  const [online, setOnline] = useState(() => navigator.onLine);
  const [back, setBack] = useState(false), own = usePageWords();
  useEffect(() => {
    const on = () => {
      setOnline(true);
      setBack(true);
      window.setTimeout(() => setBack(false), 2500);
    };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  // Its height, for the rows of buttons that stand on it on a small screen.
  const ref = useRef<HTMLDivElement>(null), shown = !online || back;
  useLayoutEffect(() => {
    const el = ref.current, root = document.documentElement;
    if (!el) return;
    const measure = () => root.style.setProperty('--conn-h', `${el.offsetHeight}px`);
    const watch = new ResizeObserver(measure);
    measure(); watch.observe(el);
    return () => { watch.disconnect(); root.style.removeProperty('--conn-h'); };
  }, [shown]);
  if (!shown) return null;
  return (
    <div ref={ref} className={'conn-banner' + (online ? ' ok' : '')} role="status">
      <span className="conn-dot" aria-hidden="true" />
      {online ? 'You’re back online.' : own || (learner && workIsKept() ? `No internet. Your answers are saved on this ${thisDevice()}.` : plainWords(workIsKept()))}
    </div>
  );
}
