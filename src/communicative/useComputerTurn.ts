import { useEffect, useRef } from 'react';
import { THINKING } from './computerPlayer';

/**
 * Makes a computer player's move when it is its turn: after everything being said has been heard, and a moment's
 * thought. One move for each `turn` (a name that changes with every step of the game, null while a person plays);
 * asked for again if the game hasn't moved on after a while, in case the first one was lost. The game itself refuses
 * a second move for the same turn, so asking again is safe.
 */
export function useComputerTurn({ turn, quiet, move, thinking = THINKING }: { turn: string | null; quiet: boolean; move: () => void; thinking?: number }) {
  const act = useRef(move);
  useEffect(() => { act.current = move; });
  useEffect(() => {
    if (turn === null || !quiet) return;
    let again = 0, tries = 0;
    const go = () => { act.current(); if (++tries < 6) again = window.setTimeout(go, 2500 * tries); };
    const first = window.setTimeout(go, thinking);
    return () => { window.clearTimeout(first); window.clearTimeout(again); };
  }, [turn, quiet, thinking]);
}
