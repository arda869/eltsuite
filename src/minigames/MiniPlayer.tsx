import { miniName, type MiniGame, type MiniResult } from './model';
import { WORLDS } from './worlds';
import './mini-file.css';

// STAND-IN. The games themselves are built on the `minigames` branch, whose MiniPlayer takes the place of
// this file, with the same props. This one shows the game's world and its name.
export function MiniPlayer({ game }: { game: MiniGame; onAnswer?: (item: number, right: boolean) => void; onDone?: (r: MiniResult) => void }) {
  return <div className="mini-still"><img src={WORLDS[game.game]} alt="" /><b>{miniName(game.game)}</b></div>;
}
