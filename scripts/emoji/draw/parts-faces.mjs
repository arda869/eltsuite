// Shapes the faces share.
import { P, S, PS, O, E, SKINS, EYES, edged, move, put, pebble, flip, turn } from '../kit.mjs';

const own = SKINS.honey;
export const both = (s) => s + flip(s);
/** A hand held over the mouth, two folded fingers and a thumb in sight. */
export const handOver = edged((c, w) => S('M20 41.5l17-3M19.5 49l16-1', c, 7 + w) + PS('M36 36l5-3.5 11 1c3 5 3 13-1 19l-13 3-6-6z', c, 7 + w) + S('M27.5 56l9-2', c, 6.5 + w), own) + S('M36.5 43.3l-8 1M36 51l-5.5 .8', 'honey.d', 1.9);
/** A small cloud, `size` 1 is 32 px wide, its middle at x, y. */
export const cloud = (x, y, size = 1, c = ['grey.l', 'grey']) => put(x, y, size, 0, edged((k, w) => PS('M22 38h20', k, 10 + w) + O(25, 32, 6.5 + w / 2, k) + O(34, 28.5, 8 + w / 2, k) + O(42.5, 34.5, 5.5 + w / 2, k), c, 1.6 / size));
/** A spiral eye. */
export const spiral = (x, y) => S(`M${x} ${y}c1.8-1.8 4 .5 2.6 2.8c-2 3-7 2-7.4-2c-.4-5 4.5-8 9-6c4.6 2 5.6 8 2.6 11.8`, 'ink', 2.6);
export const crossed = (x, y, r = 4.6) => `M${x - r} ${y - r}l${2 * r} ${2 * r}M${x + r} ${y - r}l${-2 * r} ${2 * r}`;
/** The cold blue of a frightened forehead. */
export const chill = P('M3.6 25.5c1.8-15 11.8-22.5 28.4-22.5s26.6 7.5 28.4 22.5c-3 1.5-5-2-9-2s-5.5 2.5-9.7 2.5-5.5-2.5-9.7-2.5-5.5 2.5-9.7 2.5-5.2-2.5-9.2-2.5-6 3.5-9.5 2z', 'blue.l');
/** Mouths this file adds to the kit's. */
export const frownOpen = P('M32 38.5c7.5 0 11.5 4.5 11.5 9.5c0 2.5-1.5 3.5-3.5 3.2c-5-1-11-1-16 0c-2 .3-3.5-.7-3.5-3.2c0-5 4-9.5 11.5-9.5z', 'wine');
export const wavy = (y = 44) => S(`M19.5 ${y + 1}q4.2-5.5 8.4 0t8.4 0 8.4 0`, 'ink', 3.4);

/** A cat's head: eyes and mouth change. */
export const cat = (eyes, mouth, on = '') => both(PS('M9.5 28l-.5-21.5 17 10z', 'orange', 5)) + pebble(32, 35, 26, 'orange', 'orange.d') + both(PS('M12.5 19l0-7.5 7 4.5z', 'pink', 2.5))
  + S('M32 11.5v6M25 12.5l1 4M39 12.5l-1 4M7 38.5l5 .6M57 38.5l-5 .6M8.5 46l5.5 0M55.5 46l-5.5 0', 'orange.d', 2.6) + eyes + mouth + P('M28 36.5c0-1.5 8-1.5 8 0c0 2-2.5 3.8-4 3.8s-4-1.8-4-3.8z', 'pink') + on;
/** A monkey's head, features left out. */
export const monkey = (inside, on = '') => both(O(9, 33, 6.5, 'brown') + O(9.5, 33, 3.5, 'brown.l')) + pebble(32, 32.5, 26, 'brown', 'brown.d')
  + P('M32 19.5c4-5.5 18-5 18 6c0 4-1.5 6-1.5 8c4 3 5 6.5 4 11c-1.5 7-10 10.5-20.5 10.5s-19-3.5-20.5-10.5c-1-4.5 0-8 4-11c0-2-1.5-4-1.5-8c0-11 14-11.5 18-6z', 'brown.l') + inside + on;
export const muzzle = S('M29.5 38.5v.5M34.5 38.5v.5', 'brown.d', 2.6);
/** A whole hand of a monkey, fingers up. */
export const paw = (x, y, deg, size = .5) => edged((c, w) => put(x, y, size, deg, PS('M19 32l-1-13M28 30l0-17M37 30l1-16M46 33l3-12M19 32h27l1 12c-2 8-7 11-14 11s-12-3-14-11z', c, 8.6 + w / size)), ['brown', 'brown.d'], 1.7);
export const catEyes = { happy: move(0, 3, EYES.happy()) };
const open = 'M21 42.5h22a2.4 2.4 0 0 1 2.4 2.8c-1.2 6.2-6.2 10-13.4 10s-12.2-3.8-13.4-10a2.4 2.4 0 0 1 2.4-2.8z';
export const catGrin = P(open, 'wine') + P('M24.5 52.5c1.7-2.3 4.3-3.5 7.5-3.5s5.8 1.2 7.5 3.5c-2 1.8-4.5 2.8-7.5 2.8s-5.5-1-7.5-2.8z', 'pink') + P('M22.5 42.5h5l-2.5 5zM36.5 42.5h5l-2.5 5z', 'cream');
export const catTeeth = P(open, 'ink') + P('M21.5 45h21c-.3 1.2-.8 2.2-1.5 3.2h-18c-.7-1-1.2-2-1.5-3.2zM25.5 50.7h13c-1.7 1.2-3.8 1.9-6.5 1.9s-4.8-.7-6.5-1.9z', 'cream');
export const monkeyEyes = E(24.5, 28.5, 3.3, 4.5, 'ink') + E(39.5, 28.5, 3.3, 4.5, 'ink');
/** A bone lying across, `r` from its middle to its ends, put at 32, 45. */
export const bone = (c, w, r = 18, deg = 0) => move(0, 14, turn(deg, S(`M${32 - r} 32h${2 * r}`, c, 6 + w) + [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => O(32 + a * (r + 2), 32 + b * 3.4, 4.2 + w / 2, c)).join('')));
/** A heart in two halves, a jagged gap between them. */
export const turnHalf = (c) => move(-2, 0, turn(-5, P('M30 15c-3-5-7-7.5-12-7.5c-8.5 0-15 6.5-15 16c0 15.5 18 27.5 24.5 33q1.5 1.2 3.5 1l-2.5-11 5-8.5-7-8 5.5-8z', c))) + move(2, 0, turn(5, P('M34 15c3-5 7-7.5 12-7.5c8.5 0 15 6.5 15 16c0 15.5-18 27.5-24.5 33q-1 .8-2 1l-1.5-10.5 5-9-7-8 5.5-8z', c)));
