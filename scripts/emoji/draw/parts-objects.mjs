// Shapes that several things share: books standing up, sheets of paper, folders, envelopes, arrows.
import { COLOURS, P, S, PS, O, R, ring, move, ball, E } from '../kit.mjs';

/** A closed book standing up, its spine on the left. */
export const tall = (c, d, on = '') => R(9, 4, 46, 56, 7, d) + P('M17 46.5h36.5v9.5h-36.5a4.75 4.75 0 0 1 0-9.5z', 'cream') + S('M20 51.3h31', 'grey', 1.8) + P('M16 4h32a7 7 0 0 1 7 7v33a4 4 0 0 1-4 4h-35z', c) + on;
/** A white sheet with a grey edge. */
export const sheet = (x, y, w, h, r = 5) => R(x, y, w, h, r, 'grey') + R(x + 2.2, y + 2.2, w - 4.4, h - 5, r - 2, 'cream');
/** Lines of writing: [x, y, length] each. */
export const lines = (list, c = 'grey', w = 3) => S(list.map(([x, y, l]) => `M${x} ${y}h${l}`).join(''), c, w);
export const folder = (c, d) => P('M8 11h14c2 0 3 .7 4.2 2l3.3 4h26.5a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5h-48a5 5 0 0 1-5-5v-34a5 5 0 0 1 5-5z', d);
/** An open tray for letters. */
export const tray = P('M8 37h48l5 12v7a5 5 0 0 1-5 5h-48a5 5 0 0 1-5-5v-7z', 'blue.d') + P('M6 45h12c1.5 0 2.3.8 2.8 2l1 2.5c.5 1.2 1.5 2 3 2h14.4c1.5 0 2.5-.8 3-2l1-2.5c.5-1.2 1.3-2 2.8-2h12a3 3 0 0 1 3 3v5.5a5 5 0 0 1-5 5h-48a5 5 0 0 1-5-5v-5.5a3 3 0 0 1 3-3z', 'blue');
/** A closed envelope seen from its back, w x h. */
export const envelope = (x, y, w, h, c = 'cream', d = 'grey') => {
  const m = x + w / 2;
  return R(x, y, w, h, 6, d) + R(x + 2.4, y + 2.4, w - 4.8, h - 5.4, 3.8, c) + S(`M${x + 4.5} ${y + h - 6}l${w * 0.3} ${-h * 0.34}M${x + w - 4.5} ${y + h - 6}l${-w * 0.3} ${-h * 0.34}`, d, 2.6) + PS(`M${x + 3.5} ${y + 4}L${m - 3} ${y + h * 0.56}q3 2.4 6 0L${x + w - 3.5} ${y + 4}`, c, 3) + S(`M${x + 3.5} ${y + 5}L${m - 3} ${y + h * 0.58}q3 2.4 6 0L${x + w - 3.5} ${y + 5}`, d, 2.8);
};
/** A fat arrow pointing down, its tip at x, y and h long; deg turns it about its middle. */
export const arrow = (x, y, h, c, d = 0, s = 6) => S(`M${x} ${y - h}V${y - 2}M${x - s * 1.5} ${y - s * 1.6}L${x} ${y - 1}L${x + s * 1.5} ${y - s * 1.6}`, c, s);
/** A square of writing with a coil along its top. */
export const coils = (y = 9) => S([14, 23, 32, 41, 50].map((x) => `M${x} ${y - 5}v9`).join(''), 'coal', 3.8);
/** A chart's paper with its two axes. */
export const chart = (on) => R(3, 4, 58, 56, 7, 'grey') + R(5.4, 6.4, 53.2, 50.6, 4.6, 'cream') + S('M19 13v32M31 13v32M43 13v32', 'grey.l', 2.4) + on + S('M12 13v35.5h40', 'coal', 3.4);
/** A letterbox on a post, seen from the side, its door on the left. */
export const letterbox = (open, up) => R(29, 40, 9, 21, 2, 'brown') + P('M17 13h30a14 14 0 0 1 14 14v18h-44z', 'blue') + R(17, 40.5, 44, 4.5, 0, 'blue.d')
  + (open
    ? R(4, 40, 24, 13, 6, 'blue.d') + P('M3 45v-19a13 13 0 0 1 26 0v19z', 'blue.d') + P('M7 42v-16a9 9 0 0 1 18 0v16z', 'coal') + (open === 2 ? '' : R(5.5, 25, 21, 15.5, 3, 'grey') + R(7.3, 26.8, 17.4, 11.6, 1.8, 'cream') + S('M9 29l7 5 7-5', 'grey', 2.2))
    : P('M3 45v-19a13 13 0 0 1 26 0v19z', 'blue.d') + P('M7 41v-15a9 9 0 0 1 18 0v15z', 'blue.l') + S('M16 27v6', 'blue.d', 3.4))
  + (up ? S('M46 30v-25', 'red', 4) + R(46, 3.5, 14, 11, 2.5, 'red') : S('M38 29h17', 'red', 4) + R(46, 29, 11, 13, 2.5, 'red'));
/** A padlock; `bow` is the path of its metal loop. */
export const lock = (bow, on = S('M32 41v7', 'brown.d', 6)) => S(bow, 'grey', 7) + R(8, 27, 48, 34, 8, 'honey.d') + R(8, 27, 48, 31, 8, 'honey') + on;
export const SHUT = 'M19 29v-10a13 13 0 0 1 26 0v10', OPEN = 'M19 29v-13a12.5 12.5 0 0 1 24 -3.5';
/** A key lying flat, its teeth to the left. */
export const key = (c, d) => move(0, 1.6, S('M32 32h-26M8 34v9M18 34v6', d, 6.5) + ring(45, 32, 11.5, d, 9)) + S('M32 32h-26M8 34v9M18 34v6', c, 6.5) + ring(45, 32, 11.5, c, 9);
/** A telephone's handset, lying across the top of the square. */
export const handset = (c, d) => { const one = (k) => P('M5 21c4-10 14-15 27-15s23 5 27 15l1 7a3 3 0 0 1-3 3.5h-10a3.5 3.5 0 0 1-3.5-3.5l-.5-5.5c-7-2.5-15-2.5-22 0l-.5 5.5a3.5 3.5 0 0 1-3.5 3.5h-10a3 3 0 0 1-3-3.5z', k); return move(0, 2.4, one(d)) + one(c); };
/** A battery standing up, `on` inside it. */
export const battery = (on) => R(23, 3, 18, 9, 3, 'grey.d') + R(13, 8, 38, 53, 7, 'coal') + R(17.5, 12.5, 29, 44, 3.5, 'grey.l') + on;
/** A camera from the front. */
export const camera = R(9, 11, 13, 8, 2.5, 'coal') + P('M22 16l3-6.5c.6-1.4 1.6-2 3-2h12c1.4 0 2.4.6 3 2l3 6.5z', 'grey') + R(3, 15, 58, 42, 7, 'coal') + R(3, 15, 58, 39, 7, 'grey.d') + R(3, 24, 58, 21, 0, 'coal') + O(33, 35, 16, 'grey.l') + O(33, 35, 12, 'blue.d') + O(33, 35, 7, 'blue') + O(29.5, 31.5, 2.8, 'cream') + R(48, 19, 8, 4, 1.5, 'honey');
/** A shining disc. */
export const disc = (c, d, l) => ball(32, 32, 29, c, d, 2.5) + P('M32 32L13 12a28 28 0 0 1 13-7.3z', l) + P('M32 32l19 19a27 27 0 0 1-13 7z', l) + O(32, 31.5, 11, d) + O(32, 31.5, 8.5, l) + O(32, 31.5, 4, 'coal');
/** A loudspeaker's shape with its waves. */
export const speaker = (waves) => P('M8 23h9l14-12c2-1.6 4.5-.6 4.5 2v38c0 2.6-2.5 3.6-4.5 2l-14-12h-9a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4z', 'purple') + P('M8 23h9v18h-9a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4z', 'purple.d') + waves;
/** A crotchet's or quaver's head at x, y with a stem h high. */
export const note = (x, y, h, c, w = 4.4) => E(x, y, 7.4, 5.8, c, -18) + S(`M${x + 5.5} ${y - 1.5}v${-h}`, c, w);
/** A banknote with its sign in the middle. */
export const banknote = (c, d, l, sign) => R(3, 13, 58, 39, 6, d) + R(3, 13, 58, 36, 6, c) + S('M15 19h34a6 6 0 0 0 6 6v12a6 6 0 0 0 -6 6h-34a6 6 0 0 0 -6 -6v-12a6 6 0 0 0 6 -6z', l, 2.4) + O(32, 31, 11.5, l) + S(sign, d, 3);
// Tools lie flat, their working end on the right, and are turned by the drawing that uses them.
export const HAMMER = R(-2, 27, 54, 10, 5, 'brown.d') + R(-2, 27, 54, 7.5, 3.7, 'brown') + P('M46 28c0-10-3-15-9-20c13-2 24 5 26.5 18h1a2 2 0 0 1 2 2v23a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3z', 'grey') + R(45.5, 46, 21, 8, 3, 'grey.d');
export const PICK = R(-3, 27, 63, 9.5, 4.5, 'brown.d') + R(-3, 27, 63, 7, 3.5, 'brown') + P('M43 2c10 6 18 17 18 30s-8 24-18 30c5-9 8-19 8-30s-3-21-8-30z', 'grey') + P('M43 62c10-6 18-17 18-30h-10c0 11-3 21-8 30z', 'grey.d') + R(48, 24.5, 13, 15, 3, 'coal');
export const WRENCH = S('M14 34h32', 'grey.d', 9.5) + S('M14 32h32', 'grey', 9.5) + ring(5, 32, 7.5, 'grey', 7) + S('M61 21.5a11 11 0 1 0 0 21', 'grey', 9);
/** A sword with its point to the left. */
export const sword = (len = 46) => P(`M${46 - len} 32l9-6h${len - 9}v12h-${len - 9}z`, 'grey.l') + P(`M${46 - len} 32h${len}v6h-${len - 9}z`, 'grey') + R(49, 28, 13, 8, 3, 'brown') + R(44, 19, 6.5, 26, 3, 'honey') + O(64, 32, 5, 'honey.d');
export const chainLink = (x, y, deg, c = 'grey', w = 6) => `<g transform="rotate(${deg} ${x} ${y})"><rect x="${x - 13}" y="${y - 7.5}" width="26" height="15" rx="7.5" fill="none" stroke="${COLOURS[c]}" stroke-width="${w}"/></g>`;
/** A hammer with a plain head, for crossing with something else. */
export const MALLET = R(-3, 27, 58, 9.5, 4.5, 'brown.d') + R(-3, 27, 58, 7, 3.5, 'brown') + R(46, 14, 18, 36, 4, 'grey.d') + R(46, 14, 13, 36, 4, 'grey');
