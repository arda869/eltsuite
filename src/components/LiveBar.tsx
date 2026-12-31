import { useEffect, useState } from 'react';
import { useOffline } from '../lib/useOffline';
import { UiIcon } from './UiIcon';

// The two parts every bar has while a lesson is live: the Live chip (who is here, and for how long)
// and “End the lesson”. With no connection the chip says that instead: who is here can't be known. Class lessons and standalone lessons use the same two.
export function LiveChip({ here, of, since }: { here: number; of?: number; since?: number }) {
  const [now, setNow] = useState(Date.now), offline = useOffline();
  useEffect(() => {
    if (!since) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [since]);
  const min = since ? Math.max(0, Math.floor((now - since) / 60_000)) : 0;
  return (
    <span className={'live-chip' + (offline ? ' off' : '')}>
      {!offline && <span className="live-dot" aria-hidden="true" />}
      <b>{offline ? 'No connection' : 'Live'}</b>
      {!offline && <span className="live-chip-here" role="status">{here}{of !== undefined ? ` of ${of}` : ''} here</span>}
      {!!since && <span className="live-chip-time">{min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}</span>}
    </span>
  );
}

export function EndLesson({ onEnd, disabled }: { onEnd: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="end-lesson" aria-label="End the lesson" data-tip="End the lesson" disabled={disabled} onClick={onEnd}>
      <UiIcon name="presentOff" size={16} />
      <span className="end-lesson-say">End the lesson</span>
    </button>
  );
}
