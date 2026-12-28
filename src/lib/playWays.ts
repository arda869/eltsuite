import { KIND_INTERACTION, WAY_NAME } from '../communicative/way';
import { MINI_GAMES } from '../minigames/model';
import { TABLE_GAMES } from '../offline/tableGames';

// How a game can be played, said the same way on every card and list where a teacher chooses one (PlayWays.tsx).
// A minigame says it beside its name (`ways` in MINI_GAMES). An activity's ways are the ones its task offers in Teach live,
// and the games a learner can play against the computer. test/play-ways.test.mjs compares both with the games themselves.

export type PlayWay = 'own' | 'groups' | 'computer';
/** Who takes part, as every card in the Add window says it: some activities are for the whole class. */
export type WhoPlays = PlayWay | 'class';
/** Always in this order, and in Teach live's own words. */
export const PLAY_WAYS: readonly PlayWay[] = ['own', 'groups', 'computer'];
export const PLAY_WAY_NAME: Record<WhoPlays, string> = { own: WAY_NAME.own, groups: WAY_NAME.groups, class: WAY_NAME.class, computer: 'Against the computer' };

/** Nearly every minigame: a learner alone, or several who share one game. */
const USUAL: readonly PlayWay[] = ['own', 'groups'];
export const waysOfMini = (k: string): readonly PlayWay[] => MINI_GAMES.find((g) => g.k === k)?.ways ?? USUAL;
export const waysOfActivity = (kind: string): readonly PlayWay[] => PLAY_WAYS.filter((w) => (w === 'computer' ? kind in TABLE_GAMES : KIND_INTERACTION[kind]?.allowed.includes(w)));
