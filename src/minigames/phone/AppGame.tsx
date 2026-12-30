import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import type { MiniPlayerProps } from '../MiniPlayer';
import { growFrom } from './grow';
import './phone.css';

// A minigame opened from its picture on a phone: in a message, or on a learner's shelf of games. It covers everything, and leaving it
// goes back to that picture. The picture itself grows while the game's code is still on its way.

const Player = lazy(() => import('../MiniPlayer'));
/** Nothing that is done in the game reaches what is under it: a message that is held or swiped, a card that is pressed. */
const stop = (e: SyntheticEvent) => e.stopPropagation();

export function AppGame({ from, picture, onLeave, ...game }: Omit<MiniPlayerProps, 'opened' | 'fill'> & { /** Where the picture stands on the page. */ from: DOMRect | null; picture: string; onLeave: () => void }) {
  const waited = useRef(false), had = useRef<Element | null>(null);
  useEffect(() => { had.current = document.activeElement; return () => { const h = had.current as HTMLElement | null; window.setTimeout(() => { if (h?.isConnected && (!document.activeElement || document.activeElement === document.body)) h.focus({ preventScroll: true }); }); }; }, []);
  return createPortal(
    <div className="mini-app-host" onClick={stop} onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onTouchStart={stop} onTouchMove={stop} onTouchEnd={stop} onContextMenu={stop} onKeyDown={stop}>
      <Suspense fallback={<Coming from={from} picture={picture} seen={() => { waited.current = true; }} />}>
        <Player {...game} fill opened={{ from, get grown() { return waited.current; }, leave: onLeave }} />
      </Suspense>
    </div>, document.body);
}
/** The picture, on its way to the whole screen. */
function Coming({ from, picture, seen }: { from: DOMRect | null; picture: string; seen: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { seen(); if (box.current && from) growFrom(box.current, from); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className="mini-coming" role="status"><img src={picture} alt="" /><span className="sr-only">One moment…</span></div>;
}
