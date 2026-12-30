import { ANY_INTERACTION, KIND_INTERACTION } from '../communicative/interactionRules';
import { WAY_NAME } from '../communicative/way';
import { MINI_GAMES } from '../minigames/model';
import { TABLE_GAMES } from '../offline/tableGames';

// How a game can be played, said the same way on every card and list where a teacher chooses one (PlayWays.tsx).
// A minigame says it beside its name (`ways` in MINI_GAMES). An activity's ways are the ones its task offers in Teach live
// (KIND_INTERACTION), and the computer for the games a learner can play against it. Nothing else lists them:
// test/play-ways.test.mjs compares every card with those rules and with the games themselves.

export type PlayWay = 'own' | 'groups' | 'computer';
/** Who takes part, as every card in the Add window says it: some activities can be for the whole class. */
export type WhoPlays = PlayWay | 'class';
/** Always in this order, and in Teach live's own words. */
export const PLAY_WAYS: readonly PlayWay[] = ['own', 'groups', 'computer'];
const WHO: readonly WhoPlays[] = ['own', 'groups', 'class', 'computer'];
export const PLAY_WAY_NAME: Record<WhoPlays, string> = { own: WAY_NAME.own, groups: WAY_NAME.groups, class: WAY_NAME.class, computer: 'Against the computer' };

/** Nearly every minigame: a learner alone, several who share one game, or a learner against the computer (rival.ts). */
const USUAL = PLAY_WAYS;
export const waysOfMini = (k: string): readonly PlayWay[] => MINI_GAMES.find((g) => g.k === k)?.ways ?? USUAL;
/** One learner can play it without a partner, so it can stand on its own in a class. */
export const playsAlone = (k: string) => waysOfMini(k).includes('own');
/** An activity (`goFish`): every way its task can be done. */
export const waysOfActivity = (kind: string): readonly WhoPlays[] => WHO.filter((w) => (w === 'computer' ? kind in TABLE_GAMES : (KIND_INTERACTION[kind] ?? ANY_INTERACTION).allowed.includes(w)));
/** Several kinds on one card: every way that one of them can be done. */
export const waysOfAll = (each: readonly (readonly WhoPlays[])[]): readonly WhoPlays[] => WHO.filter((w) => each.some((ways) => ways.includes(w)));
