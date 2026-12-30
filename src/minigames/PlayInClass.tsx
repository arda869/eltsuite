import { Full } from '../flash/Full';
import type { MiniGame, MiniLook } from './model';
import { MiniPlayer } from './MiniPlayer';
import './mini-file.css';

// Play in class: a minigame over the whole page, for the classroom screen. Nothing of this is kept with the learners' scores.
export function PlayInClass({ game, title, look, space, onClose }: { game: MiniGame; title: string; look: MiniLook; space: string; onClose: () => void }) {
  return (
    <Full label={`${title}, played in class`} onClose={onClose} bar={<h2 className="fl-wall-t">{title}</h2>}>
      <div className="mini-room"><div className="mini-stage"><MiniPlayer game={game} look={look} space={space} fill start /></div></div>
    </Full>
  );
}
