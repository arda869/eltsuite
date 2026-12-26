// Shapes that travel, places, sky and time share: clocks, moons, clouds, skies, vehicles and buildings.
import { P, S, PS, O, E, R, ball, lifted, flip, drop, move, put, sparkle } from '../kit.mjs';

export const both = (s) => s + flip(s);

/* ---------- Time ---------- */
/** A clock's hand from x, y: degrees clockwise from twelve, length, thickness. */
export const hand = (deg, l, w, x = 32, y = 31, c = 'ink') => { const a = (deg * Math.PI) / 180; return S(`M${x} ${y}L${+(x + l * Math.sin(a)).toFixed(1)} ${+(y - l * Math.cos(a)).toFixed(1)}`, c, w); };
/** Both hands at a time, `s` times the size on the 24 clock faces. The hour hand moves on with the minutes. */
export const hands = (hour, minute, s = 1, x = 32, y = 31) => hand((hour % 12) * 30 + minute / 2, 11 * s, 5.4 * s, x, y) + hand(minute * 6, 17.5 * s, 3.6 * s, x, y);
export const clock = (hour, minute) => ball(32, 32, 29, 'teal', 'teal.d', 3) + O(32, 31, 22.5, 'cream') + S('M32 11.8v.1M51.2 31h.1M32 50.2v.1M12.8 31h-.1', 'grey', 3.6) + hands(hour, minute);
/** An hourglass; `sand` is drawn in the glass. */
export const hourglass = (sand) => P('M14 9h36c0 12-4 17-13 23c9 6 13 11 13 23h-36c0-12 4-17 13-23c-9-6-13-11-13-23z', 'blue.l') + sand + R(9, 53, 46, 8, 3, 'brown.d') + R(9, 53, 46, 5.5, 2.7, 'brown') + R(9, 3, 46, 8, 3, 'brown.d') + R(9, 3, 46, 5.5, 2.7, 'brown');

/* ---------- Moon ---------- */
// The edge between light and dark is half an ellipse, `a` px wide (minus is to the left), on a disc 29 px round.
const half = (a, up, back) => {
  const h = 29 - up / 2, m = 32 - up / 2, k = 0.552, y = (s) => +(m + s * h).toFixed(2), x = (v) => +(32 + v).toFixed(2), d = back ? 1 : -1;
  return `C${x(a * k)} ${y(d)} ${x(a)} ${y(d * k)} ${x(a)} ${y(0)}S${x(a * k)} ${y(-d)} 32 ${y(-d)}`;
};
/** The lit part between two edges. */
const lit = (a, b, up) => `M32 ${32 - up / 2 - 29 + up / 2}${half(a, up)}${half(b, up, true)}z`;
const CRATERS = [[39, 19.5, 4.2], [24.5, 38, 4.6], [52.5, 34, 3], [37, 48, 3.2], [11.5, 26, 2.6]];
/** A moon lit from edge a (left) to edge b (right), both from -29 to 29. */
export const moon = (a, b, marks = true) => ball(32, 32, 29, 'grey.d', 'coal', 3) + (a < b ? P(`M32 3${half(a, a === -29 ? 0 : 3)}L32 61${half(b, b === 29 ? 0 : 3, true).replace(/^/, b === 29 ? '' : 'L32 58')}z`, 'honey.d') + P(lit(a, b, 3), 'honey') : '')
  + (marks ? CRATERS.map(([x, y, r]) => O(x, y, r, x - 32 > a * 0.95 && x - 32 < b * 0.95 ? 'honey.d' : 'coal')).join('') : '');

/* ---------- Weather ---------- */
export const cloud = (c) => P('M17 42c-7.5 0-13-5-13-12c0-6.5 5-11.5 11.5-11.7c2-8.5 9-13.8 17.5-13.8c9.5 0 17 6.5 18 15.5c5.5.5 9 5 9 10.5c0 6.5-5 11.5-12 11.5z', c);
export const greyCloud = lifted(cloud, ['grey.l', 'grey'], 3);
const rays = Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, p = (r) => `${+(32 + r * Math.cos(a)).toFixed(1)} ${+(32 + r * Math.sin(a)).toFixed(1)}`; return `M${p(22.5)}L${p(27.5)}`; }).join('');
export const sun = S(rays, 'orange', 5) + ball(32, 32, 17, 'honey', 'honey.d', 2.5);
export const bolt = (x, y, s) => put(x, y, s, 0, PS('M36 6l-18 28h11l-4 24 21-31h-12l6-21z', 'honey.d', 4), move(-1, -1.5, PS('M36 6l-18 28h11l-4 24 21-31h-12l6-21z', 'honey', 2.5)));
export const flake = (x, y, r, c = 'blue', w = 3) => { let d = ''; for (let i = 0; i < 3; i++) { const a = (i * 60 + 30) * Math.PI / 180, u = r * Math.cos(a), v = r * Math.sin(a); d += `M${+(x - u).toFixed(1)} ${+(y - v).toFixed(1)}L${+(x + u).toFixed(1)} ${+(y + v).toFixed(1)}`; } return S(d, c, w); };
export const rain = (...at) => at.map(([x, y, h = 13]) => drop(x, y, h, 'blue', 15)).join('');
/** An open umbrella's top, its edge on y 34. */
export const canopy = (c, d) => P('M3 35c0-17 12-28 29-28s29 11 29 28c-3.5-4.5-11-4.5-14.5 0c-3.5-4.5-11-4.5-14.5 0c-3.5-4.5-11-4.5-14.5 0c-3.5-4.5-11-4.5-14.5 0z', c) + P('M32 7c-9 5-14 15-14.5 28c3.5-4.5 11-4.5 14.5 0c3.5-4.5 11-4.5 14.5 0c-.5-13-5.5-23-14.5-28z', d) + S('M32 7v-2.5', d, 4);
export const crook = S('M32 30v21.5a5.5 5.5 0 0 0 11 0', 'brown', 4.4);
export const snowman = (x = 0) => S('M14.5 37l-9-8M9.5 32.5l-1-5.5M49.5 37l9-8M54.5 32.5l1-5.5', 'brown', 3) + ball(32, 45, 16.5, 'grey.l', 'grey', 3) + ball(32, 23, 12.5, 'grey.l', 'grey', 2)
  + P('M21 31.5c7 4 15 4 22 0l1.5 4.5c-3 1.8-5.5 2.8-8 3.3l1.5 8h-6l-1-7.5c-4 0-8-1.3-11.5-3.5z', 'red') + R(18, 11.5, 28, 5, 2.4, 'coal') + P('M23 13v-8a2.5 2.5 0 0 1 2.5-2.5h13a2.5 2.5 0 0 1 2.5 2.5v8z', 'coal') + (x ? '' : R(23, 8.5, 18, 3.4, 0, 'red')) + E(27.5, 21.5, 1.8, 2.3, 'ink') + E(36.5, 21.5, 1.8, 2.3, 'ink') + PS('M32 25l8.5 2.3-8.5 1.2z', 'orange', 2) + S('M28 45v.1M28 53v.1', 'ink', 3.8);

/* ---------- Scenes ---------- */
/** The lower part of a square picture with soft corners, from y down, its top edge a path from 3, y to 61, y. */
export const ground = (y, c, top = 'h58') => P(`M3 ${y}${top}V51a10 10 0 0 1-10 10h-38a10 10 0 0 1-10-10z`, c);
export const scene = (sky, ...parts) => R(3, 3, 58, 58, 10, sky) + parts.join('');
export const stars = (list, c = 'honey.l') => list.map(([x, y, r]) => sparkle(x, y, r, c)).join('');

/* ---------- Vehicles ---------- */
// Seen from the side they face right, as the bus does: honey light in front, red light behind.
export const wheel = (x, y, r) => O(x, y, r, 'coal') + O(x, y, r * .45, 'grey.l');
/** A car from the side; `on` goes on its body, `top` stands on its roof (y 14). */
export const car = (c, d, { on = '', top = '', tail = 'red.d' } = {}) => top + P('M12 32l5.5-13c1.2-3 3.5-5 7-5h13c3.5 0 5.5 1.3 7.5 4l9 14z', d) + P('M18.5 30l4-9.5c.6-1.5 1.5-2.3 3-2.3h4.5v11.8zM34 18.2h3.5c1.5 0 2.6.6 3.5 1.8l6.5 10h-13.5z', 'blue.l')
  + P('M10 28h38c8 0 13 4 13 11v5a5 5 0 0 1-5 5h-48a5 5 0 0 1-5-5v-9a7 7 0 0 1 7-7z', d) + P('M10 28h38c8 0 13 4 13 11v1a5 5 0 0 1-5 5h-48a5 5 0 0 1-5-5v-5a7 7 0 0 1 7-7z', c) + on
  + R(56, 34, 5, 5, 2, 'honey.l') + R(3, 33, 4, 5, 1.6, tail) + wheel(17, 47.5, 7.5) + wheel(46, 47.5, 7.5);
/** A car coming towards us. */
export const oncoming = (c, d, { top = '', on = '', light = 'honey.l' } = {}) => R(9, 46, 11, 13, 3.5, 'coal') + R(44, 46, 11, 13, 3.5, 'coal') + top + P('M11 32l5-15c1-3 3.2-5 6.5-5h19c3.3 0 5.5 2 6.5 5l5 15z', d) + P('M17 30l4-11.5c.5-1.5 1.5-2.5 3-2.5h16c1.5 0 2.5 1 3 2.5l4 11.5z', 'blue.l') + R(3, 23, 9, 7, 3, d) + R(52, 23, 9, 7, 3, d)
  + R(6, 28, 52, 26, 8, d) + R(6, 28, 52, 22.5, 8, c) + on + O(15, 38, 4.6, light) + O(49, 38, 4.6, light) + R(23, 42, 18, 5.5, 2, 'coal');
/** A lorry's cab from the side, its front at x + 19 or so; it stands on y 48. */
export const cab = (x, c, d) => P(`M${x} 48v-26a4 4 0 0 1 4-4h7c2.5 0 4.2 1 5.3 3.2l4.2 9c.4.9.5 1.6.5 2.5v12.3a3 3 0 0 1-3 3z`, d) + P(`M${x} 44.5v-22.5a4 4 0 0 1 4-4h7c2.5 0 4.2 1 5.3 3.2l4.2 9c.4.9.5 1.6.5 2.5v11.8z`, c) + P(`M${x + 5} 22.5h6c.9 0 1.5.4 1.9 1.2l3.3 7.3h-11.2z`, 'blue.l') + R(x + 17, 37, 4, 4.5, 1.5, 'honey.l');
export const rails = S('M20 50l-6 9M44 50l6 9M17 55.5h30', 'grey.d', 3.6);
/** A train's front. */
export const trainFront = (c, d, { on = '', screen = 'blue.l' } = {}) => R(12, 4, 40, 48, 9, d) + R(12, 4, 40, 45, 9, c) + R(17, 13, 30, 17, 4, screen) + on + O(20.5, 40, 3.6, 'honey.l') + O(43.5, 40, 3.6, 'honey.l');
/** A carriage from the side, on a rail. */
export const carriage = (c, d, { y = 14, h = 34, on = '', stripe = 'cream' } = {}) => wheel(14, y + h, 5) + wheel(24, y + h, 5) + wheel(40, y + h, 5) + wheel(50, y + h, 5) + R(3, y, 58, h, 6, d) + R(3, y, 58, h - 3.5, 6, c) + R(3, y + h * .64, 58, 3.6, 0, stripe)
  + R(8, y + 6, 10, 11, 2, 'blue.l') + R(46, y + 6, 10, 11, 2, 'blue.l') + on;
export const track = S('M4 57.5h56', 'grey.d', 4);
export const siren = (x, y, c = 'blue') => P(`M${x - 6} ${y}v-3.5a6 6 0 0 1 12 0v3.5z`, c);
export const cross = (x, y, r, c, w = 5) => S(`M${x} ${y - r}v${2 * r}M${x - r} ${y}h${2 * r}`, c, w);
/** The sea under a boat, and a boat's hull with its bow on the right. */
export const sea = P('M4 53q4.7-4.5 9.3 0t9.3 0t9.3 0t9.3 0t9.3 0t9.3 0v5a3 3 0 0 1-3 3h-49.8a3 3 0 0 1-3-3z', 'blue');
export const hull = (x, y, w, h, c) => P(`M${x} ${y}h${w}l${-h * .62} ${h}h${-(w - h)}c-3 0-4.8-1.5-5.5-4z`, c);
/** An aeroplane from the side, its nose on the right. */
export const jet = P('M5 14h5.5c1.5 0 2.5.6 3.3 1.8l8.2 13.2h-12z', 'blue') + P('M4 27c14-2 28-2.5 41-1.5c8 .6 14.5 4 16 8c.5 2-1 3-3.5 3h-36.5c-10 0-15.5-3-17-9.5z', 'grey') + P('M4 27c14-2 28-2.5 41-1.5c7 .5 12.5 3 15 6c-18 2.5-38 3-54.5 0q-1-2-1.5-4.5z', 'grey.l') + P('M46.5 26c4 .5 7.5 2 10 4h-10.5z', 'blue.d') + S('M20 29.5h.1M27 29.5h.1M34 29.5h.1M40.5 29.5h.1', 'blue', 2.8) + PS('M35 35l-14 13h-4l7-13z', 'blue.d', 3);
/** A cabin that hangs from a cable, its roof on y 22. */
export const cabin = (c, d) => R(10, 22, 44, 36, 9, d) + R(10, 22, 44, 32.5, 9, c) + R(15, 28, 15, 13, 2.5, 'blue.l') + R(34, 28, 15, 13, 2.5, 'blue.l') + S('M15 47h34', 'cream', 3.2);

/* ---------- Places ---------- */
/** Windows in rows: their left edges, their tops, and the size of each. */
export const panes = (xs, ys, w, h, c = 'blue.l', r = 1.2) => xs.map((x) => ys.map((y) => R(x, y, w, h, r, c)).join('')).join('');
/** A tall plain building with a flat roof, its foot on y 61. */
export const block = (x, y, w, c, d, r = 3) => R(x, y, w, 61 - y, r, c) + R(x - 1.5, y, w + 3, 5, 2, d);
/** A mountain with a white top, its peak at x, y; `w` is half its foot. */
export const peak = (x, y, w, foot, c, top = 'grey.l') => {
  const s = w / (foot - y), t = (foot - y) * .36, X = (k) => +(x + s * k).toFixed(1), Y = (k) => +(y + k).toFixed(1);
  return PS(`M${x} ${y}L${X(foot - y)} ${foot}H${X(y - foot)}z`, c, 4) + PS(`M${x} ${y}L${X(t)} ${Y(t)}l${(-s * t * .5).toFixed(1)} ${(-t * .22).toFixed(1)}L${x} ${Y(t * 1.15)}L${X(-t * .5)} ${Y(t * .78)}L${X(-t)} ${Y(t)}z`, top, 3);
};
export const pine = (x, y, s = 1) => R(x - 1.5, y - 5 * s, 3, 5 * s, .5, 'brown.d') + PS(`M${x} ${y - 22 * s}l${6.5 * s} ${9 * s}h${-3 * s}l${5 * s} ${8 * s}h${-17 * s}l${5 * s} ${-8 * s}h${-3 * s}z`, 'green.d', 2);
/** A dome with a point on it: the middle of its foot at x, y. */
export const dome = (x, y, r, c, tip = 'honey') => S(`M${x} ${y - r * 1.25}v${-r * .42}`, tip, 2.8) + P(`M${x - r} ${y}c${-r * .16} ${-r * .62} ${r * .42} ${-r * .82} ${r} ${-r * 1.42}c${r * .58} ${r * .6} ${r * 1.16} ${r * .8} ${r} ${r * 1.42}z`, c);
export const sixStar = (x, y, r, c, w = 2.2) => S([0, 180].map((o) => 'M' + [0, 120, 240].map((a) => `${+(x + r * Math.sin((a + o) * Math.PI / 180)).toFixed(1)} ${+(y - r * Math.cos((a + o) * Math.PI / 180)).toFixed(1)}`).join('L') + 'z').join(''), c, w);
/** A city's outline across a square picture, with lit windows. */
export const city = (c, lights) => ground(36, c, 'h8v-9h10v13h4v-24h13v17h4v-8h11v11h8') + S('M12 34h.1M17 34h.1M12 41h.1M30 23h.1M34.5 23h.1M30 30h.1M34.5 38h.1M30 45h.1M47 33h.1M51 40h.1M17 49h.1M42.5 50h.1M55 47h.1M24.5 52h.1', lights, 3.2);
