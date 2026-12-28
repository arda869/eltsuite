import { FIRST, pileOf } from './prizeRules';
import { opened, type PrizeShape } from './prizePlan';
import type { WorldApi } from './world';

// Double or nothing: what stands where on the table, and how the coins move, for every look.

/** Places along the table, from its left, in lengths of the scene. up: the amounts stand over the piles, not beside them. */
export type Table = { w: number; h: number; main: number; next: number; by: number; old: [number, number]; mine?: [number, number]; more: [number, number]; chest?: number; kept?: [number, number] };
const BESIDE = 0.52, OVER = 1.62;
export const TABLES = {
  one: { w: 6.9, h: 1.72, main: 2.1, by: 3.15, next: 4.2, old: [0.95, 0.25], more: [5.9, BESIDE] },
  oneSmall: { w: 3.7, h: 2.4, main: 0.85, by: 1.87, next: 2.85, old: [-3, -3], more: [2.75, OVER] },
  rise: { w: 5.3, h: 2.35, main: 1.4, by: 2.45, next: 3.75, old: [0.3, -0.2], more: [3.75, OVER] },
  all: { w: 8.6, h: 3, main: 4.5, by: 5.7, next: 7.05, old: [3.3, 2.65], chest: 0.95, kept: [0.95, OVER], mine: [4.5, OVER], more: [7.05, OVER] },
} satisfies Record<string, Table>;
export type Named = keyof typeof TABLES;
/** Which table is seen: the strip along the floor, the one that comes up over the answers, or the whole one before Play. */
export const tableOf = (p: PrizeShape | null): Named => (!p || p.open ? 'all' : p.rise ? 'rise' : p.how === 'wide' ? 'one' : 'oneSmall');

/** The stacks a pile is made of: across, back, and how many coins high. It stops growing where the number says the rest. */
export const STACKS: [number, number, number][][] = [[[0, 0, 1]], [[0, 0, 2]], [[0, 0, 4]], [[-0.38, 0, 5], [0.38, 0, 3]], [[-0.38, 0.15, 5], [0.38, 0.15, 5], [0, -0.55, 6]], [[-0.39, 0.3, 6], [0.39, 0.3, 6], [-0.39, -0.48, 10], [0.39, -0.48, 10]], [[-0.39, 0.3, 8], [0.39, 0.3, 9], [-0.39, -0.48, 12], [0.39, -0.48, 12]]];
export const levelOf = (pile: number) => Math.round(Math.log2(pile / FIRST));

export type Coins = { /** The largest pile there is, and where it is on its way from the next place (1) to this one (0). */ level: number; away: number; fill: number; pile: number; kept: number; won: number; just: boolean; /** Seconds since the pile was lost, or kept: 99 when it wasn't. */ lost: number; put: number; gone: number; demo: boolean };
export function coinsMove(api: WorldApi) {
  const v: Coins = { level: 0, away: 0, fill: 1, pile: FIRST, kept: 0, won: 99, just: false, lost: 99, put: 99, gone: 0, demo: false }; let ready = false, q = '';
  return { v, tick: (dt: number, /** Before anything is answered it shows what the coins can become. */ demo = false) => {
    const c = api.now(); v.just = false; v.won += dt; v.lost += dt; v.put += dt;
    if (!c || !Object.keys(c.play.a).length) { v.demo = !c || demo; v.level = v.demo ? 3 : 0; v.pile = FIRST * 2 ** v.level; v.kept = 0; v.away = 0; ready = !v.demo; return true; }
    v.demo = false; const now = pileOf(c.play), right = c.ended && !!c.play.a[c.i]?.r, pile = right && !opened(c.game, c.play, c, c.g) ? now.pile / 2 : now.pile, to = levelOf(pile), here = c.i + ':' + c.from;
    if (here !== q && !c.ended) { q = here; v.lost = 99; }
    if (!ready) { v.level = to; v.away = 0; }
    else if (to > v.level) { v.level = to; v.away = api.calm ? 0 : 1; v.won = 0; v.just = true; }
    else if (levelOf(now.pile) < v.level) { v.gone = v.level; if (now.kept > v.kept) v.put = 0; else v.lost = 0; v.level = to; v.away = 0; }
    v.pile = FIRST * 2 ** v.level; v.kept = now.kept; ready = true;
    // It fills where the next one stood, and then comes to its place.
    v.fill = api.calm ? 1 : Math.min(1, v.won / 0.35); if (v.away > 0 && v.won > 0.7) v.away = Math.max(0, v.away - dt * 2.6);
    return true;
  } };
}
