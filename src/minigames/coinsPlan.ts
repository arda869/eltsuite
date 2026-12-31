import { AGAIN, coinsNow, FIRST } from './prizeRules';
import { opened, type PrizeShape } from './prizePlan';
import type { WorldApi } from './world';

// Double up: what stands where on the table, and how the coins move, for every look.

/** Places along the table, from its left, in lengths of the scene. up: the amounts stand over the piles, not beside them. */
export type Table = { w: number; h: number; main: number; next: number; by: number; old: [number, number]; mine?: [number, number]; more: [number, number] };
const BESIDE = 0.52, OVER = 1.62;
export const TABLES = {
  one: { w: 6.9, h: 1.72, main: 2.1, by: 3.15, next: 4.2, old: [0.95, 0.25], more: [5.9, BESIDE] },
  oneSmall: { w: 3.7, h: 2.4, main: 0.85, by: 1.87, next: 2.85, old: [-3, -3], more: [2.75, OVER] },
  rise: { w: 5.3, h: 2.35, main: 1.4, by: 2.45, next: 3.75, old: [0.3, -0.2], more: [3.75, OVER] },
  all: { w: 7, h: 3, main: 2.9, by: 4.1, next: 5.45, old: [1.75, 1.1], mine: [2.9, OVER], more: [5.45, OVER] },
} satisfies Record<string, Table>;
export type Named = keyof typeof TABLES;
/** Which table is seen: the strip along the floor, the one that comes up over the answers, or the whole one before Play. */
export const tableOf = (p: PrizeShape | null): Named => (!p || p.open ? 'all' : p.rise ? 'rise' : p.how === 'wide' ? 'one' : 'oneSmall');

/** The stacks a pile is made of: across, back, and how many coins high. It stops growing where the number says the rest. */
export const STACKS: [number, number, number][][] = [[[0, 0, 1]], [[0, 0, 2]], [[0, 0, 4]], [[-0.38, 0, 5], [0.38, 0, 3]], [[-0.38, 0.15, 5], [0.38, 0.15, 5], [0, -0.55, 6]], [[-0.39, 0.3, 6], [0.39, 0.3, 6], [-0.39, -0.48, 10], [0.39, -0.48, 10]], [[-0.39, 0.3, 8], [0.39, 0.3, 9], [-0.39, -0.48, 12], [0.39, -0.48, 12]]];
export const levelOf = (pile: number) => Math.max(0, Math.floor(Math.log2(pile / FIRST)));

export type Coins = { /** The largest pile there is, and where it is on its way from the next place (1) to this one (0). */ level: number; away: number; fill: number; pile: number; /** What a right answer brings: as many again, or a few when the question has come back. */ again: boolean; next: number; won: number; just: boolean; /** Seconds since the few came, and since the coins of this round were missed: 99 when they weren't. */ few: number; missed: number; /** The go is over: only the coins there are stand there. */ over: boolean; demo: boolean };
export function coinsMove(api: WorldApi) {
  const v: Coins = { level: 0, away: 0, fill: 1, pile: FIRST, again: false, next: FIRST * 2, won: 99, just: false, few: 99, missed: 99, over: false, demo: false }; let ready = false;
  return { v, tick: (dt: number, /** Before anything is answered it shows what the coins can become. */ demo = false) => {
    const c = api.now(); v.just = false; v.won += dt; v.few += dt; v.missed += dt;
    v.over = !c && ready; if (v.over) { v.away = 0; v.fill = 1; return true; }
    if (!c || !Object.keys(c.play.a).length) { v.demo = !c || demo; v.level = v.demo ? 3 : 0; v.pile = FIRST * 2 ** v.level; v.next = v.pile * 2; v.again = false; v.few = v.missed = 99; v.away = 0; ready = !v.demo; return true; }
    v.demo = false; const now = coinsNow(c), pile = now.got && !opened(c.game, c.play, c, c.g) ? now.before : now.pile, to = levelOf(pile), over = c.ended && !now.got;
    if (!over) v.missed = 99; else if (v.missed > 90) v.missed = ready ? 0 : 9;
    if (!ready) v.away = 0;
    else if (to > v.level) { v.away = api.calm ? 0 : 1; v.won = 0; v.just = true; }
    else if (pile > v.pile) v.few = 0;
    else if (to < v.level) v.away = 0;
    v.level = to; v.pile = pile; v.again = now.again; v.next = pile + (now.again ? AGAIN : pile); ready = true;
    // It fills where the next one stood, and then comes to its place.
    v.fill = api.calm ? 1 : Math.min(1, v.won / 0.35); if (v.away > 0 && v.won > 0.7) v.away = Math.max(0, v.away - dt * 2.6);
    return true;
  } };
}
/** How much of what a right answer brings is still seen: none once it is missed, or on its way to the pile. */
export const stillThere = (v: Coins, calm: boolean) => (v.over || v.few < 1.2 ? 0 : v.missed > 90 ? 1 : calm ? 0 : Math.max(0, 1 - v.missed / 0.4));
