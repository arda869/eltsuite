import { useContext, useRef, useState } from 'react';
import { tell } from '../lib/ask';
import { MiniStyle } from '../minigames/together';
import { sureOfSamples } from '../minigames/samples';
import type { GameSource } from './gameSource';
import '../minigames/mini-file.css';

// Downloading one game as a file, wherever its settings are: a minigame’s own page, a game in a lesson, and the games with
// cards or boards there. The file itself is made in gameExport.ts, which is fetched when somebody asks for one.

export const MAKING_GAME = 'Making the offline game…';
/** Makes the file and saves it. `making`: it takes a few seconds, and a second press does nothing. */
export function useOfflineGame() {
  const [making, setMaking] = useState(false), on = useRef(false);
  const download = async (game: GameSource) => {
    if (on.current) return;
    if (game.mini?.sample && !(await sureOfSamples(game.mini, 'Download it'))) return;
    on.current = true; setMaking(true);
    let say = 'We couldn’t download the game just now. Refresh the page and try again. Your game is still here.';
    try { say = await (await import('./export')).downloadOfflineLesson({ game }); } catch { /* said below */ }
    on.current = false; setMaking(false);
    if (say) void tell(say);
  };
  return { making, download };
}

/** The button and what it does, in a game’s settings. alone: it is played against the computer. */
export function OfflineGame({ game, alone }: { game: () => GameSource; alone?: boolean }) {
  const { making, download } = useOfflineGame(), usual = useContext(MiniStyle);
  return <div className="offline-game">
    <p className="hint">One file that opens in a browser, without the internet. {alone ? 'One learner plays the computer. ' : ''}Scores stay on the learner’s device.</p>
    <button type="button" className="btn" aria-disabled={making} aria-busy={making} onClick={() => void download({ usual, ...game() })}>{making ? MAKING_GAME : 'Download offline game'}</button>
    <span className="sr-only" role="status">{making ? MAKING_GAME : ''}</span>
  </div>;
}
