import { useEffect, useRef, type ReactNode } from 'react';
import type { MiniKind } from '../model';
import { Hand, wayOf } from './Finger';

// A game on a phone that is paused: all that was left off the screen while playing is here. What is pressed most stands under the thumb.

export function PausedOnPhone({ how, children, onCarryOn, onAgain, onLeave }: { how: ReactNode; /** Sound and music. */ children: ReactNode; onCarryOn: () => void; onAgain: () => void; onLeave: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mini-cover is-hung is-sheet"><div className="mini-card is-board" role="dialog" aria-label="Paused">
      <div className="mini-sheet-top"><h3>Paused</h3>{how}<div className="mini-row mini-switches">{children}</div></div>
      <div className="mini-thumb">
        <button type="button" ref={first} className="mini-go" onClick={onCarryOn}><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>Carry on</button>
        <button type="button" className="mini-other" onClick={onAgain}>Start again</button>
        <button type="button" className="mini-other" onClick={onLeave}>Leave</button>
      </div>
    </div></div>
  );
}
/** How to play, with the finger that shows it the first time. */
export const HowTo = ({ game, children }: { game: MiniKind; children: ReactNode }) => <div className="mini-howto"><i className={'is-' + wayOf(game).how} aria-hidden="true"><Hand /></i><div><h4>How to play</h4><p>{children}</p></div></div>;
