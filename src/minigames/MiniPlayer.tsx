import { useState, type ReactNode } from 'react';
import { miniName, playable, type MiniGame, type MiniResult } from './model';
import { WORLDS } from './worlds';
import './mini-file.css';

// STAND-IN. The games themselves are built on the `minigames` branch, whose MiniPlayer takes the place of this
// file, with the same props. This one shows the game's world, asks for the word of each clue, and gives a result,
// so everything around a game can be tried. `load` gets one recording by its id, for a player without an account.
export type MiniPlayerProps = { game: MiniGame; onAnswer?: (item: number, right: boolean) => void; onDone?: (r: MiniResult) => void; fill?: boolean; aside?: ReactNode; load?: (audioId: string) => Promise<string> };
export function MiniPlayer({ game, onDone, aside }: MiniPlayerProps) {
  const words = playable(game.items), [at, setAt] = useState(-1), [missed, setMissed] = useState<string[]>([]), [from, setFrom] = useState(0), [done, setDone] = useState<MiniResult | null>(null);
  const begin = () => { setAt(0); setMissed([]); setDone(null); setFrom(Date.now()); };
  const pick = (w: string) => {
    const now = words[at];
    if (w !== now.w) return setMissed((m) => [...new Set([...m, now.w])]);
    if (at < words.length - 1) return setAt(at + 1);
    const right = words.length - missed.length, r = { score: right * 100, right, total: words.length, seconds: Math.round((Date.now() - from) / 1000), missed };
    setAt(-1); setDone(r); onDone?.(r);
  };
  return (
    <div className="mini-still"><img src={WORLDS[game.game]} alt="" />
      <div className="mini-standin">
        <strong>{done ? `Score: ${done.score}` : miniName(game.game)}</strong>
        {done && <span>{done.right} of {done.total} right the first time</span>}
        {done && aside}
        {at < 0 ? <button type="button" className="btn primary mini-go" onClick={begin}>{done ? 'Play again' : 'Play'}</button> : (
          <><span className="mini-plate">{words[at].c}</span>{words.map((x) => <button key={x.w} type="button" className="btn" data-point={x.w} onClick={() => pick(x.w)}>{x.w}</button>)}</>
        )}
      </div>
    </div>
  );
}
