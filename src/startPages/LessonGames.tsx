import { useEffect, useRef } from 'react';
import { Chevron } from '../components/Chevron';
import { openMenuAt } from '../components/ContextMenu';
import { ask } from '../lib/ask';
import { LESSON_GAMES, type LessonGame } from './gamesInLessons';
import './start-pages.css';

// Under the minigames: the games that are played in a lesson instead, for a teacher who looks for Go fish here. Choosing one
// makes a lesson with it. `play` is one found in Search: where it is is said first.
export function LessonGames({ play, onPlayed, onMake, busy }: { play: string; onPlayed: () => void; onMake: (g: LessonGame, el: HTMLElement) => void; busy?: boolean }) {
  const button = useRef<HTMLButtonElement>(null), make = useRef(onMake), asked = useRef(''); make.current = onMake;
  useEffect(() => {
    const g = LESSON_GAMES.find((x) => x.id === play);
    if (asked.current === play) return;
    asked.current = play;
    if (!play) return;
    onPlayed();
    if (g) void ask(`${g.name} is played in a lesson. Make a lesson with it now, or open a lesson you have and choose Add, then Games.`, { ok: 'Make a lesson' }).then((ok) => { if (ok && button.current) make.current(g, button.current); });
  }, [play]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <p className="mk-lessongames">
      <span>Looking for Go fish, Battleships or Bingo? They are games you play in a lesson.</span>
      <button ref={button} type="button" className="btn small-btn" aria-haspopup="menu" disabled={busy} onClick={(e) => { const el = e.currentTarget; openMenuAt(el, LESSON_GAMES.map((g) => ({ label: g.name, onClick: () => window.setTimeout(() => make.current(g, el), 0) }))); }}>Games for a lesson<Chevron /></button>
    </p>
  );
}
