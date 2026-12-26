// Parts of our teaching emoji (teaching.mjs).
import { P, S, PS, O, E, R, SKINS, edged, pebble, put } from '../kit.mjs';

/** A round arrow about x, y, open at the top right. */
export const again = (x, y, r, c, w) => { const p = (a) => [x + r * Math.cos(a * Math.PI / 180), y + r * Math.sin(a * Math.PI / 180)].map((v) => v.toFixed(1)).join(' '); const s = r * .27; const [hx, hy] = p(-38).split(' ').map(Number);
  return S(`M${p(12)}A${r} ${r} 0 1 1 ${p(-42)}`, c, w) + PS(`M${hx + s * .75} ${hy - s * 1.25}V${hy + s * .8}H${hx - s * 1.3}z`, c, w * .55); };
export const bubble = (x, y, w, h, c, tail) => PS(tail, c, 3) + R(x, y, w, h, Math.min(w, h) * .38, c);
export const lips = 'M32 19c4-4.5 8-6.5 12.5-5c6.5 2 11.5 8.5 16 17c-6 12-15 20.5-28.5 20.5s-22.5-8.5-28.5-20.5c4.5-8.5 9.5-15 16-17c4.5-1.5 8.5.5 12.5 5z';
export const tick = (x, y, r) => O(x, y + 1, r + 2, 'green.d') + O(x, y, r + 1, 'green') + S(`M${x - r * .45} ${y + r * .05}l${r * .35} ${r * .38}l${r * .62} ${-r * .75}`, 'cream', r * .32);
export const small = (x, y, r, c, d, f) => pebble(x, y, r, c, d, r * .11) + put(x, y, r / 29, 0, f);
export const eyes = (x, y, g, r = 2.4) => E(x - g, y, r, r * 1.35, 'ink') + E(x + g, y, r, r * 1.35, 'ink');
/** A face in a mask. */
export const spy = (x, y, c, d, dx) => pebble(x, y, 14.5, c, d, 2) + P(`M${x - 12.5} ${y - 8}q6.5-2 12.5 1.5q6-3.5 12.5-1.5c1 7-1.5 10.5-6 10.5c-3.5 0-5-3-6.5-3s-3 3-6.5 3c-4.5 0-7-3.5-6-10.5z`, 'coal') + O(x - 5.5 + dx, y - 3, 2.5, 'cream') + O(x + 5.5 + dx, y - 3, 2.5, 'cream') + S(`M${x - 5} ${y + 7}q5 3.5 10 0`, 'ink', 2.6);
/** The outside of an ear (parts-hands.mjs), for an edge round it. */
export const EAR = 'M33 4.5c12.5 0 20.5 8.5 20.5 20c0 8-4 12.5-8.5 17c-3.5 3.5-4 6.5-5.5 11c-1.7 4.5-5 7-9.5 7c-6.5 0-11-5-11-11.5c0-3 .5-6-1.5-10c-3-5-5.5-8.5-5.5-14c0-11.5 8.5-19.5 21-19.5z';
/** A small thumbs up in front of a face. */
export const well = (x, y) => put(x, y, 1, 0, edged((c, w) => S('M28.5 32c4-2.5 6-6 6-11.5', c, 7 + w) + PS('M28 31h13v13h-13z', c, 6 + w), SKINS.honey, 1.9) + S('M36.5 33h6M36.5 38h6M36.5 43h5', 'honey.d', 1.9) + R(18, 27.5, 7.5, 19, 2.5, 'teal'));
/** A small bulb, shining. */
export const bulb = (x, y) => put(x, y, .86, 14, S('M32 17v-1.5M21.5 20.5l-1-1M42.5 20.5l1-1M18.5 30h-1M45.5 30h1', 'orange', 3.4) + O(32, 30, 9.5, 'orange.d') + O(32, 30, 7.8, 'honey.l') + PS('M29.5 41h5v3h-5z', 'grey', 4) + S('M29.5 43.5h5', 'grey.d', 2.2));
/** A finger up to the lips. */
export const hush = (x, y) => put(x, y, 1, 0, edged((c, w) => S('M30 34V20', c, 6 + w) + PS('M30 34h12v7h-12z', c, 6 + w), SKINS.honey, 1.7) + S('M35.5 34v3M40.5 34v3', 'honey.d', 1.8));
/** A tongue tied in a knot: it hangs from the mouth, goes round itself and ends below. */
const strand = (d, w = 9) => S(d, 'red.d', w + 4) + S(d, 'pink', w);
export const knot = strand('M25 33C25 37 26 40 29 43', 10) + strand('M36 50C39 52 41 54 42.5 55.5', 10.5) + strand('M23 51C28 54 36 53 41.5 46.5') + strand('M22.5 45C27 39.5 36 40 42 47.5');
/** A running shoe, its toe to the right. */
export const shoe = (x, y, deg) => put(x, y, 1, deg, PS('M24 27.5l5 1 3 4c4 1.5 8 2 8.5 5h-16.5z', 'blue', 3) + S('M37 36.5h2', 'red', 4) + S('M30 31.5l-2 2', 'cream', 2.2) + S('M23.5 39.5h17', 'grey', 3.5));
