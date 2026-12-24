import bridgeAdult from './bridge-adult.webp';
import popupAdult from './popup-adult.webp';
import mazeAdult from './maze-adult.webp';
import { MINI_GAMES, miniGroup, type MiniGroup, type MiniKind, type MiniLook } from '../model';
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

// A picture of each game's world, 4:3 (960 by 720) like the game's own frame, without its score and clue: on the start page, in My Files and
// behind a game that isn't ready to play yet. A game whose picture isn't made yet has a plain sky and the
// Minigames mark: put its .webp beside these and import it here in its place.
const toCome = (top: string, foot: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 720"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient></defs><rect width="960" height="720" fill="url(#g)"/><g transform="translate(360 240) scale(5)" fill="#fff"><rect x="8" y="5" width="32" height="38" rx="7" opacity=".9"/><g fill="${foot}"><rect x="13" y="10" width="22" height="14" rx="3" opacity=".6"/><rect x="15.5" y="28" width="3.6" height="10" rx="1.5"/><rect x="12.300" y="31.2" width="10" height="3.600" rx="1.5"/><circle cx="29" cy="35" r="2.6"/><circle cx="34" cy="30.5" r="2.6"/></g></g></svg>`);
const PICTURES: Partial<Record<MiniKind, string>> = {
  bridge, popup, maze, balloon, fruit, sort, safari, drums, potato, train, bugs, echo,
};
const ADULT: Partial<Record<MiniKind, string>> = {
  bridge: bridgeAdult, popup: popupAdult, maze: mazeAdult,
  safari: safariAdult, drums: drumsAdult, potato: potatoAdult,
};
const SKY: Record<MiniGroup, string> = { words: toCome('#8ccff2', '#3d8fc4'), classic: toCome('#d9c2f0', '#7a5aa8'), sentences: toCome('#a8e0c0', '#2f8a68'), sounds: toCome('#f4b6cf', '#a8487c') };
export const WORLDS = Object.fromEntries(MINI_GAMES.map((g) => [g.k, PICTURES[g.k] ?? SKY[miniGroup(g.k)]])) as Record<MiniKind, string>;
/** The game in this look: its grown-up world where it has a picture of one. */
export const pictureOf = (k: MiniKind, look: MiniLook) => (look === 'adult' ? ADULT[k] : undefined) ?? WORLDS[k];
/** A minigame file's picture; nothing for any other file. */
export const worldOf = (d?: { kind?: string; mini?: { game: MiniKind } }) => (d?.kind === 'minigame' ? WORLDS[d.mini?.game ?? 'bridge'] : undefined);
