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
import ladder from './ladder.webp';
import double from './double.webp';
import trainAdult from './train-adult.webp';
import bugsAdult from './bugs-adult.webp';
import echoAdult from './echo-adult.webp';
import noughtsAdult from './noughts-adult.webp';
import oddAdult from './odd-adult.webp';
import missingAdult from './missing-adult.webp';
import trackAdult from './track-adult.webp';
import ladderAdult from './ladder-adult.webp';
import doubleAdult from './double-adult.webp';
import bridgeSimple from './bridge-simple.webp';
import popupSimple from './popup-simple.webp';
import mazeSimple from './maze-simple.webp';
import balloonSimple from './balloon-simple.webp';
import fruitSimple from './fruit-simple.webp';
import sortSimple from './sort-simple.webp';
import safariSimple from './safari-simple.webp';
import drumsSimple from './drums-simple.webp';
import potatoSimple from './potato-simple.webp';
import trainSimple from './train-simple.webp';
import bugsSimple from './bugs-simple.webp';
import echoSimple from './echo-simple.webp';
import noughtsSimple from './noughts-simple.webp';
import oddSimple from './odd-simple.webp';
import missingSimple from './missing-simple.webp';
import trackSimple from './track-simple.webp';
import ladderSimple from './ladder-simple.webp';
import doubleSimple from './double-simple.webp';

// A picture of each game's world, 4:3 (960 by 720) like the game's own frame, without its score and clue: on the start page, in My Files and
// behind a game that isn't ready to play yet. Each game has one for each look; a new game needs all three.
export const WORLDS: Record<MiniKind, string> = {
  bridge, popup, maze, balloon, fruit, sort, safari, drums, potato, train, bugs, echo, noughts, odd, missing, track, ladder, double,
};
const ADULT: Record<MiniKind, string> = {
  bridge: bridgeAdult, popup: popupAdult, maze: mazeAdult, balloon: balloonAdult, fruit: fruitAdult, sort: sortAdult,
  noughts: noughtsAdult, odd: oddAdult, missing: missingAdult, track: trackAdult, ladder: ladderAdult, double: doubleAdult,
  train: trainAdult, bugs: bugsAdult, echo: echoAdult, safari: safariAdult, drums: drumsAdult, potato: potatoAdult,
};
const SIMPLE: Record<MiniKind, string> = {
  bridge: bridgeSimple, popup: popupSimple, maze: mazeSimple, balloon: balloonSimple, fruit: fruitSimple, sort: sortSimple,
  noughts: noughtsSimple, odd: oddSimple, missing: missingSimple, track: trackSimple, ladder: ladderSimple, double: doubleSimple,
  train: trainSimple, bugs: bugsSimple, echo: echoSimple, safari: safariSimple, drums: drumsSimple, potato: potatoSimple,
};
/** The game in this look: its grown-up world, or the one in cut paper. */
export const pictureOf = (k: MiniKind, look: MiniLook) => (look === 'adult' ? ADULT : look === 'simple' ? SIMPLE : WORLDS)[k];
/** A game as a new file shows it, before anyone has chosen a look. */
export const newWorld = (game: MiniKind) => pictureOf(game, lookOf({ game }));
/** A minigame file's picture, in the file's look; nothing for any other file. */
export const worldOf = (d?: { kind?: string; mini?: { game: MiniKind; look?: MiniLook } }) => (d?.kind === 'minigame' ? pictureOf(d.mini?.game ?? 'bridge', lookOf(d.mini ?? { game: 'bridge' })) : undefined);
