// Hands that share one build: fingers up from a fist, seen from the palm's side, the index finger at the left.
import { P, S, PS, flip, lifted, edged, cuff } from '../kit.mjs';

export const both = (s) => s + flip(s);
const at = [22, 31, 40, 48.5];
/** `up` has the finger lines that stand; `folded` says which fingers (0 to 3) are bent; `thumb` is its line, or nothing. */
export const sign = (up, folded, thumb, sleeve = 'teal', behind = '') => ([b, d]) => {
  const whole = (c) => S(up, c, 9) + PS('M21.5 38h27l-1 9c-1 5-5 7-9 7h-8c-4 0-7-2-8-7z', c, 8);
  const bend = edged((c, w) => S(folded.map((i) => `M${at[i]} ${i === 3 ? 38 : 36.5}v6`).join(''), c, 8 + w), [b, d], 1.6);
  return behind + lifted(whole, [b, d], 1.6) + bend + (thumb ? edged((c, w) => S(thumb, c, 8.4 + w), [b, d], 1.6) : '') + cuff(23, 53, 24, 8, sleeve);
};
/** Folded fingers in a row, knuckles up. */
export const knuckles = (y, h, x0, step, w) => (c, e) => S([0, 1, 2, 3].map((i) => `M${x0 + i * step} ${y + (i === 0 || i === 3 ? 1.5 : 0)}v${h - (i === 3 ? 2 : 0)}`).join(''), c, w + e);
/** A hand from the side, its palm down. */
export const palmDown = ([b, d], way = (s) => s) => {
  const back = (c, w = 0) => S('M33 25c9 1 15 7 18.5 16.5', c, 8.4 + w);
  const main = (c, w = 0) => PS('M15 17.5l17-2c10 1.5 19 7.5 24.3 17.5c-6-3-12-5-20-4.5l-7 3.5-15 2z', c, 8 + w);
  return way(edged(back, [b, d], 1.6) + main(d, 3.2) + main(b) + edged((c, w) => S('M23 30c4 6 8 9.5 14.5 12.5', c, 8.4 + w), [b, d], 1.6) + S('M20 26l6 4.5', b, 10.5) + S('M45 27.5c3 1 5.5 2 8 3.5', d, 1.9) + cuff(3.5, 11, 10, 27, 'purple'));
};
export const legShape = (c) => P('M11 4.5h22c1.5 8 5 14 9.5 19c3 3.5 3.5 7 2 11.5l-4.5 14c4 3 9 4 13.5 5.5c2.5 1 2.5 4.5-.5 4.5h-24.5c-3 0-4.5-2-4-5l2.5-16.5c-7-6-13-19-16-33z', c);
export const armShape = (c) => P('M12 19c0-9 5-14.5 12.5-14.5c7 0 11.5 3.5 11.5 8.5c0 4.5-3 7-7 7.5l1 12c5-6.5 13-8.5 20-6.5c7.5 2.5 11 9.5 11 18c0 9-9 13.5-26 13.5c-16.5 0-29-2.5-31-10c-2-7.5 5.5-19 8-28.5z', c);
const outer = (c) => P('M33 4.5c12.5 0 20.5 8.5 20.5 20c0 8-4 12.5-8.5 17c-3.5 3.5-4 6.5-5.5 11c-1.7 4.5-5 7-9.5 7c-6.5 0-11-5-11-11.5c0-3 .5-6-1.5-10c-3-5-5.5-8.5-5.5-14c0-11.5 8.5-19.5 21-19.5z', c);
/** An ear, seen from its side. */
export const ear = ([b, d]) => lifted(outer, [b, d], 1.8) + S('M20 26.5c0-9 5.5-14 13-14c8 0 12.5 5 12.5 12c0 6-3.5 9-7 12.5M24 32c4-1 6 1 5.5 4c-.3 2.5-2.5 3.5-2.5 6.5c0 3 2 4.5 4 4.5M28 24.5c1-3.5 8-4.5 10 0c1.5 4-2 7-5 9', d, 3.2);
