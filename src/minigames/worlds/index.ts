import bridgeAdult from './bridge-adult.webp';
import popupAdult from './popup-adult.webp';
import mazeAdult from './maze-adult.webp';
import { lookOf, type MiniKind, type MiniLook } from '../model';
import bridge from './bridge.webp';
import popup from './popup.webp';
import maze from './maze.webp';
import balloon from './balloon.webp';
import fruit from './fruit.webp';
import sort from './sort.webp';
import safari from './safari.webp';
import drums from './drums.webp';
import potato from './potato.webp';
import train from './train.webp';
import bugs from './bugs.webp';
import echo from './echo.webp';
import safariAdult from './safari-adult.webp';
import drumsAdult from './drums-adult.webp';
import potatoAdult from './potato-adult.webp';
import balloonAdult from './balloon-adult.webp';
import fruitAdult from './fruit-adult.webp';
import sortAdult from './sort-adult.webp';
import noughts from './noughts.webp';
import odd from './odd.webp';
import missing from './missing.webp';
import track from './track.webp';
import trainAdult from './train-adult.webp';
import bugsAdult from './bugs-adult.webp';
import echoAdult from './echo-adult.webp';
import noughtsAdult from './noughts-adult.webp';
import oddAdult from './odd-adult.webp';
import missingAdult from './missing-adult.webp';
import trackAdult from './track-adult.webp';

// A picture of each game's world, 4:3 (960 by 720) like the game's own frame, without its score and clue: on the start page, in My Files and
// behind a game that isn't ready to play yet. Each game has one for
// each look; a new game needs both.
export const WORLDS: Record<MiniKind, string> = {
  bridge, popup, maze, balloon, fruit, sort, safari, drums, potato, train, bugs, echo, noughts, odd, missing, track,
};
const ADULT: Record<MiniKind, string> = {
  bridge: bridgeAdult, popup: popupAdult, maze: mazeAdult, balloon: balloonAdult, fruit: fruitAdult, sort: sortAdult,
  noughts: noughtsAdult, odd: oddAdult, missing: missingAdult, track: trackAdult,
  train: trainAdult, bugs: bugsAdult, echo: echoAdult, safari: safariAdult, drums: drumsAdult, potato: potatoAdult,
};
/** The game in this look: its grown-up world where it has a picture of one. */
export const pictureOf = (k: MiniKind, look: MiniLook) => (look === 'adult' ? ADULT : WORLDS)[k];
/** A game as a new file shows it, before anyone has chosen a look. */
export const newWorld = (game: MiniKind) => pictureOf(game, lookOf({ game }));
/** A minigame file's picture, in the file's look; nothing for any other file. */
export const worldOf = (d?: { kind?: string; mini?: { game: MiniKind; look?: MiniLook } }) => (d?.kind === 'minigame' ? pictureOf(d.mini?.game ?? 'bridge', lookOf(d.mini ?? { game: 'bridge' })) : undefined);
