// Shapes that several celebrations, sports and games share: medals, tickets, rays, a football's patches.
import { P, S, PS, O, R, ball, ring, poly, flip } from '../kit.mjs';

/** A point r away from x, y at an angle in degrees, 0 to the right and clockwise. */
export const at = (x, y, r, deg) => [x + r * Math.cos((deg * Math.PI) / 180), y + r * Math.sin((deg * Math.PI) / 180)].map((v) => Math.round(v * 10) / 10);
/** Rays round a point, from r1 to r2; each colour takes its turn. */
export const rays = (x, y, r1, r2, count, colours, w = 4, from = 0) => colours.map((c, k) => S(Array.from({ length: count }, (_, i) => i).filter((i) => i % colours.length === k).map((i) => `M${at(x, y, r1, from + (i * 360) / count)}L${at(x, y, r2, from + (i * 360) / count)}`).join(''), c, w)).join('');
/** Confetti: [x, y, turn, colour] each; every third one is round. */
export const confetti = (list) => list.map(([x, y, t, c], i) => (i % 3 === 2 ? O(x, y, 2.6, c) : R(x - 3.2, y - 2, 6.4, 4, 1.2, c, t))).join('');
/** A medal on a ribbon with a sign on its face. */
export const medal = (c, d, l, sign, band = 'blue') => P('M14 3h13l12 24h-13z', band) + P('M50 3h-13l-12 24h13z', band + '.d') + ball(32, 41.5, 19.5, c, d, 2.5) + ring(32, 40.5, 14.5, d, 2.2) + sign;
export const DIGITS = { 1: 'M28.5 36.5l4.5-3.5v15.5', 2: 'M27.5 36.5c.5-5 9-5 8.8.2c-.2 3.8-5.5 7-8.8 11.3h9.5', 3: 'M27.5 35c1.5-3.5 8.8-3 8.5 1c-.2 2.8-2.5 3.8-5 3.9c3 0 5.7 1.3 5.7 4.3c0 4.8-8 5.3-9.7 1.3' };
export const ticket = (c, d, on) => P('M7 17h50a4 4 0 0 1 4 4v6.5a5.5 5.5 0 0 0 0 11v6.5a4 4 0 0 1-4 4h-50a4 4 0 0 1-4-4v-6.5a5.5 5.5 0 0 0 0-11v-6.5a4 4 0 0 1 4-4z', c) + P('M3 43.5h58v1.5a4 4 0 0 1-4 4h-50a4 4 0 0 1-4-4z', d) + on;
/** The dark patches and seams of a football. */
export const patches = (x, y, r) => PS(poly([0, 1, 2, 3, 4].map((i) => at(x, y, r * 0.29, -90 + i * 72))), 'coal', 2.5)
  + S([0, 1, 2, 3, 4].map((i) => `M${at(x, y, r * 0.35, -90 + i * 72)}L${at(x, y, r * 0.7, -90 + i * 72)}M${at(x, y, r * 0.86, -72 + i * 72)}L${at(x, y, r * 0.86, -36 + i * 72)}`).join(''), 'coal', 2.2)
  + [0, 1, 2, 3, 4].map((i) => { const a = -90 + i * 72, q = (s, g) => at(x, y, r * s, a + g); return P(`M${q(0.68, 0)}L${q(0.8, 19)}L${q(0.97, 16)}A${r * 0.97} ${r * 0.97} 0 0 0 ${q(0.97, -16)}L${q(0.8, -19)}z`, 'coal'); }).join('');
/** A playing card's black signs. */
export const SUITS = {
  spade: 'M32 4c4 8 25 18 25 33c0 12-13 16-21 8c.5 6 3 10 7 14q1 2-1 2h-20q-2 0-1-2c4-4 6.5-8 7-14c-8 8-21 4-21-8c0-15 21-25 25-33z',
  club: 'M32 3a13.5 13.5 0 0 1 12.5 18.5a13.5 13.5 0 1 1-8.5 23.5c.5 6 3 10 7 14q1 2-1 2h-20q-2 0-1-2c4-4 6.5-8 7-14a13.5 13.5 0 1 1-8.5-23.5a13.5 13.5 0 0 1 12.5-18.5z',
};
/** A reef knot: two ropes, each with a loop round the other. */
export const reefKnot = (() => {
  const A = 'M7 27.5h6c13 0 18-16 29-16', B = 'M7 36.5h6c13 0 18 16 29 16', on = 'c1.5 0 3 .3 4 .9';
  const rope = (d, [c, k], long = '') => S(d, k, 9) + S(d + long, c, 5.8);
  const loop = A + 'c7 0 12 9 12 20.5s-5 20.5-12 20.5c-11 0-16-16-29-16h-6', l = ['orange', 'brown.d'], r = ['blue.l', 'blue.d'];
  return flip(rope(loop, r)) + rope(loop, l) + flip(rope(A, r, on) + rope(B, r, on.replace('.9', '-.9'))) + rope(B, l, on.replace('.9', '-.9'));
})();
