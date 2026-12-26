import { P, S, PS, O, E, R, put, flip, flop, turn, move, palm, flat, flatLines, cuff, edged, lifted, marks, heart, SKINS } from '../kit.mjs';
import { bone } from './parts-faces.mjs';
import { both, sign, knuckles, palmDown, legShape, armShape, ear } from './parts-hands.mjs';

// Every hand is also made in the five skin tones.
const hand = (draw) => ({ draw, tones: true });

const thumb = (c) => P('M13 34c7-1 10.5-6 12.5-12c1.5-4.5 1-9 2.5-13c1.5-4.5 7.5-5 10-1.5c2.5 3.5 2 10-1 17.5h16v31h-29c-4 0-7-2-11-2z', c) + S('M41 30h13M41 38.5h15M41 47h13.5M40 54.5h11', c, 8.6);
const thumbLines = (deep) => S('M43 34.3h12.5M43 42.8h13M42 51h11', deep, 1.9);
const thumbs = (down) => ([b, d]) => {
  const way = (s) => (down ? move(0, -1.5, flop(s)) : s);
  return lifted((c) => way(thumb(c)), [b, d]) + way(thumbLines(d)) + way(cuff(3, 29, 12, 29, 'teal'));
};

const pointing = (c) => S('M23 40v-29.5', c, 9.6) + S('M34 36v8M43 37v7M51.5 39.5v3', c, 8.6) + PS('M21 38h32.5c1 7-2 12-6 15h-19c-5-3-7.5-8-7.5-15z', c, 5);
const pointingLines = (deep) => S('M28.5 36.5v7M38.5 34.5v6.5M47.2 37v5M23 46.5c4 3 9 3 14.5 .5', deep, 1.9);
// The hand is turned, its lower edge is not.
const point = (turned) => ([b, d]) => {
  const place = (s) => turned(move(-5, 0, s));
  return lifted((c) => place(pointing(c)), [b, d], 1.8) + place(pointingLines(d) + cuff(20, 52, 31, 9.5, 'blue'));
};

const praying = (c) => P('M32 4.5c-3.5 0-5.5 2.5-6 6l-3 18c-.8 4.5-3 7.5-6 10.5l-5 5 11 11 5-5c3-2.5 4-5 4-9z', c);
const okay = (c) => S('M33 34c-3-10-14-12-19-6c-5 6.5 0 15 7 14.5c6-.5 9-6 9.5-9', c, 8) + S('M35.5 34l-1-23.5M44 35l3-21.5M51 39l6-15.5', c, 8.6) + PS('M34 34l17 5c1 6-2 11-5 14.5v2h-15v-3c-4-2-7-4.5-9-8.5z', c, 6);


const splay = (c, w = 0) => PS('M22 36l-7-19M30.5 32l-2-22M39.5 33l6-20.5M46 38l11-14M21 48l-12-6M22 35h24l-1 10c-1 6-5 9-12 9s-11-2-12-8z', c, 8 + w);
/** A fist from the front: folded fingers above, the thumb across them. */
const fist = (thumb, sleeve) => ([b, d]) => {
  const base = (c) => PS('M18.5 20h27.5l2 22c-1 7-5 9-9 9h-12c-5 0-9-3-10-9z', c, 9);
  return lifted(base, [b, d], 1.6) + edged(knuckles(15, 17, 18.5, 9.3, 8.6), [b, d], 1.5) + edged((c, w) => S(thumb, c, 9 + w), [b, d], 1.6) + cuff(20, 52, 25, 9, sleeve);
};
const sideFist = ([b, d]) => {
  const base = (c) => PS('M16 18h30v28h-28z', c, 11);
  return lifted(base, [b, d], 1.8) + edged((c, w) => S('M14.5 23.5h13M13 32.5h14.5M14 41.5h13M17 50h9.5', c, 8.6 + w), [b, d], 1.4) + edged((c, w) => S('M44 25c-6-6-15-9.5-23.5-7.5', c, 9 + w), [b, d], 1.6) + cuff(49, 17, 12, 35, 'purple');
};
const side = (way) => ([b, d]) => lifted((c) => way(turn(90, move(0, -3, flip(flat(c))))), [b, d], 1.8) + way(turn(90, move(0, -3, flip(flatLines(d)))) + cuff(3.5, 20, 10, 28, 'blue'));
const push = (way) => ([b, d]) => lifted((c) => way(move(0, -2, flip(flat(c)) + PS('M36 40l16 4v8l-16 2z', c, 6))), [b, d], 1.8) + way(move(0, -2, flip(flatLines(d))) + S('M26 44c3 3 7 3.5 11 2', d, 2) + cuff(50, 36, 10.5, 24, 'teal') + marks('M5.5 10q-2 8 0 16', 'blue', 3.2));
const upDown = (way) => (skin) => palmDown(skin, way);
const lips = 'M32 19c4-4.5 8-6.5 12.5-5c6.5 2 11.5 8.5 16 17c-6 12-15 20.5-28.5 20.5s-22.5-8.5-28.5-20.5c4.5-8.5 9.5-15 16-17c4.5-1.5 8.5.5 12.5 5z';

const shake = (left, right) => move(0, -4, edged((c, w) => PS('M53 24l-13-4-11 5 1 10 14 12 9-6z', c, 6 + w), right, 1.7)
    + edged((c, w) => PS('M27 28l21 9.5M24 33l20 11M21 38l17 11.5M18 42l13 10.5M11 22l14 1 6 5-4 14-8 2-8-4z', c, 7 + w), left, 1.7) + S('M39 38.5l6 2.9M35 44l5 3M31 48.5l3 2.2', left[1], 1.9)
    + edged((c, w) => S('M45 21.5l-9-.5-10 7', c, 7.5 + w), right, 1.7) + cuff(3, 16, 10, 28, 'teal', -4) + cuff(51, 18, 10, 26, 'purple', 4));
// A handshake between two people: every pair of different skin tones.
const TONES = Object.keys(SKINS).slice(1);
const twoTones = Object.fromEntries(TONES.flatMap((a) => TONES.filter((b) => b !== a).map((b) => [`1faf1-${a}-200d-1faf2-${b} handshake`, shake(SKINS[a], SKINS[b])])));

export default {
  '1f44d thumbs up': hand(thumbs(false)),
  '1f44e thumbs down': hand(thumbs(true)),
  '1f44f clapping hands': hand(([b, d]) => edged((c, w) => put(24.5, 32, .78, -48, flat(c, w / .78)), [d, d], 0) + put(26.5, 34, .78, -44, flat(b)) + edged((c, w) => put(37.5, 39, .8, -28, flip(flat(c, w / .8))), [b, d]) + put(37.5, 39, .8, -28, flip(flatLines(d))) + marks('M34 5v6M46 7l-3 5.5M55 15l-5 3', 'orange', 3.2)),
  '1f44b waving hand': hand(([b, d]) => lifted((c) => put(33, 33.5, .9, -20, palm(c)), [b, d]) + put(33, 33.5, .9, -20, S('M23 47c4-1 7-4 8-8', d, 2.2)) + marks('M50.5 8.5q6 3 8 9M6.5 47q1.5 7 8 10.5', 'blue', 3.2)),
  '1f64c raising hands': hand(([b, d]) => {
    const one = lifted((c) => put(17.5, 32, .6, -8, flip(palm(c))), [b, d], 1.6) + cuff(12.5, 46, 15, 13, 'purple', -8);
    return one + flip(one) + marks('M32 4.5v8M23.5 6.5l2 6M40.5 6.5l-2 6', 'orange', 3);
  }),
  '1f44c OK hand': hand(([b, d]) => move(-2, -1.5, lifted(okay, [b, d]) + S('M40 32.5l-.2 4M47.5 36l-.8 4', d, 1.9) + cuff(27.5, 52.5, 23, 8.5, 'teal'))),
  '1f64f folded hands': hand(([b, d]) => {
    const half = lifted(praying, [b, d], 1.8) + S('M22 44c3.5-2 5-5 6-10', d, 1.9) + R(10.5, 43, 9, 18, 3, 'blue', -45);
    return half + flip(half) + S('M32 7v35', d, 1.9);
  }),
  '1f446 pointing up': hand(point((s) => s)),
  '1f447 pointing down': hand(point((s) => flop(s))),
  '1f448 pointing left': hand(point((s) => turn(-90, s))),
  '1f449 pointing right': hand(point((s) => turn(90, s))),
  '1f4aa strong arm': hand(([b, d]) => lifted(armShape, [b, d]) + S('M30 32.5c-1.5 2.5-2 5-1.8 8M25 20.5c2 .8 4 .8 6-.2M22.5 12.5h7.5', d, 2.2)),
  '270d writing hand': hand(([b, d]) => put(31.5, 31.7, .97, 0, S('M4.5 58.5h20', 'grey', 2.6) + S('M43 7l-24 40', 'blue', 7) + P('M16.2 45.5l6 3.6-7.2 6.4z', 'ink') + cuff(46, 47, 15, 13, 'teal', 35) + edged((c, w) => PS('M36 26l14 2 6 15-10 10-9-2-6-12z', c, 6 + w) + S('M47 27l-14-2.5-8 11M46 38l-15 5M46 46l-11 4', c, 7 + w), [b, d], 1.7) + S('M31.5 40l8.5-3.3M36 47l6-2.3', d, 1.9))),
  '1f91d handshake': hand((skin) => shake(skin, skin)),
  ...twoTones,

  '1f91a raised back of hand': hand(([b, d]) => lifted((c) => move(0, -4, flip(palm(c))), [b, d], 1.6) + S('M34 32.5l.5 3M25 33.5l1 3M42 33.5l0 3', d, 2.2) + cuff(20, 51.5, 23, 9, 'purple')),
  '1f590 hand with fingers splayed': hand(([b, d]) => lifted((c) => move(-1, -4, splay(c)), [b, d], 1.6) + S('M24.5 43c4.5 0 8-3 9.5-7.5', d, 2.2) + cuff(20.5, 51.5, 23, 9, 'teal')),
  '270b raised hand': hand(([b, d]) => lifted((c) => move(1, -4, flip(flat(c))), [b, d], 1.6) + move(1, -4, flip(flatLines(d)) + S('M23 47c4.5-.5 8-3.5 9-8.5', d, 2.2)) + cuff(23, 51.5, 23, 9, 'blue')),
  '1f596 fingers parted in two pairs': hand(([b, d]) => lifted((c) => move(0, -4, PS('M22 34l-8-17.5M29.5 32l-6-20.5M39 32l4.5-20.5M46 34l7.5-16.5M21 47l-10-8M22 35h24l-1 10c-1 6-5 9-12 9s-11-2-12-8z', c, 8.2)), [b, d], 1.6) + S('M19.5 15l5 13M46.5 15l-3.5 13', d, 1.9) + S('M24 43c4.5 0 8-3 9.5-7.5', d, 2.2) + cuff(20.5, 51.5, 23, 9, 'purple')),
  '1faf1 hand to the right': hand(side((s) => s)),
  '1faf2 hand to the left': hand(side((s) => flip(s))),
  '1faf3 palm down': hand(upDown((s) => move(0, 4, s))),
  '1faf4 palm up': hand(upDown((s) => move(0, -4, flop(s)))),
  '1faf7 hand pushing left': hand(push((s) => s)),
  '1faf8 hand pushing right': hand(push((s) => flip(s))),
  '1f90c pinched fingers': hand(([b, d]) => {
    const f = (l, w = 8.4) => edged((c, e) => S(l, c, w + e), [b, d], 1.5);
    return f('M18.5 35c-2-9 3-17 9.5-22') + f('M45.5 35c2-9-3-17-9.5-22') + f('M27.5 35c-1.5-9 0-17 2.5-24.5') + f('M37.5 35c1-9-1-17-4-25') + lifted((c) => PS('M18.5 34h27l1 4-7 9v7h-15v-7l-7-9z', c, 8), [b, d], 1.4) + f('M25 43c4-5 7-13 7-24', 9) + S('M25 42.5l2 4', b, 8.8) + cuff(20.5, 52, 23, 9, 'teal');
  }),
  '1f90f pinching hand': hand(([b, d]) => move(-1, 0, edged((c, w) => S('M36 27.5h10M35 35h10', c, 8 + w), [b, d], 1.4) + edged((c, w) => S('M10.5 23c7-13 25-15 36-5v26c-10 7.5-26 6.5-36-3', c, 9.4 + w) + S('M47 20l4 8v12l-4 5', c, 9.4 + w), [b, d], 1.7) + S('M46 20v24', b, 6) + cuff(51, 17, 10.5, 32, 'purple'))),
  '270c victory hand': hand(sign('M23 36l-6.5-25.5M31.5 36l7.5-26', [2, 3], 'M20.5 46c6 2 11 1.5 17-1.5')),
  '1f91e crossed fingers': hand((k) => sign('M24 36l1-5M31 36v-4', [2, 3], 'M20.5 46c6 2 11 1.5 17-1.5', 'blue', '')(k).replace('<g', edged((c, w) => S('M33 37l-9.5-26', c, 9 + w), k, 1.6) + '<g') + edged((c, w) => S('M23 30.5l12.5-21.5', c, 9 + w), k, 1.6) + S('M22.5 33l2-3.5', k[0], 9)),
  '1faf0 finger and thumb crossed': hand((k) => sign('M24 36l4-10', [1, 2, 3], '', 'purple')(k) + edged((c, w) => S('M27 38l11.5-18', c, 9 + w), k, 1.6) + edged((c, w) => S('M21 44l3-13 4-8-2-4', c, 9 + w), k, 1.6) + S('M21 45v-3', k[0], 9) + heart(46, 11, 15, 'red')),
  '1f91f love-you hand': hand(sign('M22 36l-3-26M48.5 38l4-23M22 48l-13-9', [1, 2], '', 'purple')),
  '1f918 sign of the horns': hand(sign('M22 36l-2.5-26M48.5 38l3-23', [1, 2], 'M20.5 47c7 2.5 14 1.5 20-2', 'blue')),
  '1f919 call me hand': hand(sign('M48.5 40l7.5-23M22 47l-10.5-20', [0, 1, 2], '', 'teal')),
  '1f595 middle finger': hand(sign('M32 38v-28', [0, 2, 3], 'M20.5 47c4 1.5 8 1.5 11.5 0', 'purple')),
  '261d index finger up': hand(sign('M23 38v-28.5', [1, 2, 3], 'M20.5 47c7 2.5 14 1.5 19-1', 'purple')),
  '1faf5 pointing at you': hand(([b, d]) => lifted((c) => PS('M17 22h31l2 18c-1 7-6 10-11 10h-13c-6 0-9-3-10-10z', c, 10), [b, d], 1.6) + edged((c, w) => S('M36 20v13M44.5 20.5v12.5M52 23v8.5', c, 8 + w), [b, d], 1.5) + edged((c, w) => S('M15.5 43c8 4 18 4 25-.5', c, 9 + w), [b, d], 1.6) + edged((c, w) => S('M28 18l-3 3', c, 21 + w), [b, d], 1.7) + edged((c, w) => O(19, 27.5, 12 + w / 2, c), [b, d], 1.7) + S('M14.5 23c0-4.5 8-4.5 8 0v3c0 4-8 4-8 0z', d, 1.9) + cuff(20, 52, 25, 9, 'blue')),
  '1faf9 thumb to the left': hand(([b, d]) => lifted((c) => turn(-90, thumb(c)), [b, d]) + turn(-90, thumbLines(d) + cuff(3, 29, 12, 29, 'blue'))),
  '1fafa thumb to the right': hand(([b, d]) => lifted((c) => flip(turn(-90, thumb(c))), [b, d]) + flip(turn(-90, thumbLines(d) + cuff(3, 29, 12, 29, 'purple')))),
  '270a raised fist': hand(fist('M17 40c8 3.5 17 2.5 24-3', 'teal')),
  '1f44a oncoming fist': hand(([b, d]) => move(0, 3, lifted((c) => PS('M16 20h32l2 16c-1 9-6 12-12 12h-12c-6 0-11-3-12-12z', c, 10), [b, d], 2) + edged(knuckles(18, 14, 16.5, 10.3, 9.6), [b, d], 1.5) + edged((c, w) => S('M15 42c9 3.5 17 3 24-2', c, 9.5 + w), [b, d], 1.6)) + marks('M32 4.5v4M14 6l2.5 4.5M50 6l-2.5 4.5', 'orange', 3.2)),
  '1f91b fist to the left': hand(sideFist),
  '1f91c fist to the right': hand((k) => flip(sideFist(k))),
  '1faf6 heart hands': hand(([b, d]) => both(lifted((c) => PS('M13.5 27l-2.5 14 3 9 8 2z', c, 8) + S('M14 30c0-14 13-19.5 18-6', c, 9.5) + S('M17 47c6 .5 10 2.5 15 7', c, 9), [b, d], 1.6) + S('M22.5 12c-5 1.5-7 5-7.5 9', d, 2) + cuff(3, 47, 16, 10, 'purple', 38)) + S('M32 21v8M32 50.5v7', d, 1.9)),
  '1f450 open hands': hand(([b, d]) => {
    const one = lifted((c) => put(18.2, 28, .62, -14, flip(palm(c))), [b, d], 1.6) + put(18.2, 28, .62, -14, S('M41 46c-4-1-7-4-8-8', d, 2.9)) + cuff(13.5, 44, 15, 13, 'teal', -14);
    return one + flip(one);
  }),
  '1f932 palms up together': hand(([b, d]) => {
    const one = lifted((c) => put(19.6, 28, .67, 3, flip(flat(c))), [b, d], 1.6) + put(19.6, 28, .67, 3, flip(flatLines(d)) + S('M21 46c5 0 9-3 10-8', d, 2.9)) + cuff(12.5, 46, 16, 13, 'blue', -4);
    return one + flip(one);
  }),
  '1f485 nail polish': hand(([b, d]) => {
    const way = (s) => put(28.5, 36, .88, -24, s);
    return lifted((c) => way(flat(c)), [b, d]) + way(flatLines(d) + S('M19 20v-2M27 13v-2M35 13.5v-2M43 21v-2', 'red', 5.6)) + S('M41 24l4.5-6', 'red', 5) + S('M47 15.5l8.5-9', 'purple', 6.5);
  }),
  '1f933 selfie': hand(([b, d]) => put(35, 30.5, .92, 0, R(25, 4, 24, 41, 5, 'coal', 18) + R(27.5, 8, 19, 31, 2.5, 'blue.l', 18) + edged((c, w) => PS('M10 52l14-10 8 6-12 12z', c, 5 + w) + S('M27 46l-6-18', c, 8.4 + w) + S('M28 45l13-3M29.5 51l12-1.5', c, 7.6 + w), [b, d], 1.7) + S('M24 47l5 2.5', b, 8) + cuff(4, 47, 15, 13, 'teal', -40))),
  '1f9be mechanical arm': lifted(armShape, ['grey.l', 'grey'], 2.2) + S('M13 24.5l15 1.5M43 27l3 28', 'grey', 3) + O(22, 44, 8, 'blue') + O(22, 44, 3.4, 'blue.l') + S('M25 20.5c2 .8 4 .8 6-.2M22.5 12.5h7.5', 'grey.d', 2.4) + S('M33 42l6-1.5M34 48.5l6 .5', 'blue', 3),
  '1f9bf mechanical leg': lifted((c) => move(0, -1, P('M11 4.5h22l3 11h-21.5zM30 34l11 3-5 14h-10z', c)), ['grey.l', 'grey'], 1.5) + lifted((c) => P('M14 14h21.5c1.5 4 4 7 7 9.5c3 3 3.5 7 2 11.5h-15c-7-4-12-12-15.5-21z', c), ['blue', 'blue.d'], 2) + O(33.5, 25.5, 5, 'grey.l') + O(33.5, 25.5, 2, 'grey.d') + lifted((c) => P('M26.5 48h11.5c4.5 3.5 10.5 5 15 6.5c2.5 1 2.5 4.5-.5 4.5h-24.5c-3 0-4.5-2-4-5z', c), ['teal', 'teal.d'], 1.5),
  '1f9b5 leg': hand(([b, d]) => lifted(legShape, [b, d], 1.6) + S('M31 28c1.5 2.5 4 3.5 7 3', d, 2.2)),
  '1f9b6 foot': hand(([b, d]) => lifted((c) => P('M7 5h20c0 10 2.5 16 9 20.5c7 4.5 15 6.5 20.5 11.5c5 4.5 4.5 13-1 15c-4 2-9 2-14 1.5c-5 0-7-2.5-11-2.5c-5 0-7 5.5-14 5.5c-8 0-12.5-6-11.5-14c1.5-11 4-21 2-37.5z', c), [b, d]) + edged((c, w) => O(28.5, 54, 3.3 + w / 2, c) + O(33.5, 54.5, 3.6 + w / 2, c) + O(39.5, 54.2, 4 + w / 2, c) + O(46, 53, 4.6 + w / 2, c) + O(53.5, 50.5, 6 + w / 2, c), [b, d], 1.5) + S('M12 43c0 3 1.5 5 4 6', d, 2.2)),
  '1f442 ear': hand(ear),
  '1f9bb ear with hearing aid': hand((k) => ear(k) + S('M50.5 14c7 8 6.5 19 1 27', 'blue', 7) + S('M50 44c-3 4-9 3-13-1.5', 'blue.d', 2.6) + O(35.5, 40.5, 4.6, 'blue')),
  '1f443 nose': hand(([b, d]) => lifted((c) => P('M32 4c5 0 7 4 7.5 11c.6 9 3 14.5 8.5 19.5c5 4.5 8.5 8 8.5 13.5c0 6-4.5 10-10.5 10c-5 0-7.5-1.5-14-1.5s-9 1.5-14 1.5c-6 0-10.5-4-10.5-10c0-5.5 3.5-9 8.5-13.5c5.5-5 7.9-10.5 8.5-19.5c.5-7 2.5-11 7.5-11z', c), [b, d]) + both(S('M18.5 38.5c-4 3-5 7-3 10', d, 2.4) + E(24.5, 50.5, 4.6, 2.8, d, -14))),
  '1f9e0 brain': lifted((c) => PS('M33 53c-3 5-10 5-12 0c-6 2-12-2-11-9c-5-3-6-11-1-15c-1-8 5-13 11-12c3-6 11-7 15-3c6-3 13 0 14 5c6 1 9 7 7 12c4 5 2 13-3 15c-1 6-8 9-12 6c-2 2-5 2.5-8 1z', c, 3), ['pink', 'red'], 2.4) + S('M33 14c-2 5 2 7 0 12s2 8 0 13 1.5 7 0 11M22 21c4 0 5 3 4.5 6M10.5 32c4-3 8-1 9 3M21 48c0-4 3-6 6-5.5M43 20c-3 1.5-4 4-3 7M55 32c-4-2-8-.5-9.5 3M47 47c0-4-2-6-5.5-6', 'red', 2.6),
  '1fac0 anatomical heart': S('M30 22c-1-6 0-12 4-15M34 17c4-6 10-7 14-4', 'red', 7.5) + S('M20 24c-1-6-1-11-3-15M52 27l5.5-3', 'blue', 7) + lifted((c) => P('M19 21c5-4 11-3.5 15-1c6-3.5 15-1.5 18.5 5c4.5 9 1.5 21-6.5 28c-5 4.5-11 6-16 3c-9-5-17-14-19-22c-1.5-5.5 2-10 8-13z', c), ['red', 'red.d'], 2.2) + S('M35 23c-4 5-3 9 1 13s4 9 1.5 13M36 36c5-1 8-4 9.5-8M36 38c-6 0-9-2-11-5', 'pink', 2.6),
  '1fac1 lungs': both(lifted((c) => P('M22 13c5-1 6 6 6 14l-1 21c-.5 6-6 7-12 8.5c-6 1.5-11 .5-11.5-5c-.5-13 6.5-35 18.5-38.5z', c), ['pink', 'red'], 2.2) + S('M26 30l-9 8M20.5 35.5v9M17 38l-6 2', 'red', 2.6)) + S('M32 5v17.5M29 30l3-6 3 6', 'blue', 5),
  '1f9b7 tooth': edged((c, w) => PS('M32 13c6-6 20-7 22 6c1.5 9-4 14-5 22c-1 9-3 16-7 16c-5 0-3-17-10-17s-5 17-10 17c-4 0-6-7-7-16c-1-8-6.5-13-5-22c2-13 16-12 22-6z', c, 3 + w), ['cream', 'grey']) + S('M26 18.5c3 2.5 7 3.5 11 2.5', 'grey.l', 2.6),
  '1f9b4 bone': edged((c, w) => put(32, 32, 1.35, -45, move(0, -14, bone(c, w / 1.35, 16))), ['cream', 'grey']),
  '1f440 eyes': both(E(17.5, 32, 14.5, 22.5, 'grey') + E(17.5, 31.5, 12.3, 20, 'cream')) + E(21.5, 35, 6.4, 9, 'ink') + E(50, 35, 6.4, 9, 'ink') + O(19.5, 31, 2.2, 'cream') + O(48, 31, 2.2, 'cream'),
  '1f441 eye': P('M3 33c6.5-13 17-19.5 29-19.5s22.5 6.5 29 19.5c-6.5 12-17 18-29 18s-22.5-6-29-18z', 'grey') + P('M6 33c6-10.5 15.5-16.5 26-16.5s20 6 26 16.5c-6 9.5-15.5 15-26 15s-20-5.5-26-15z', 'cream') + O(32, 31.5, 14, 'teal') + O(32, 31.5, 7.5, 'ink') + O(36.5, 27, 3.3, 'cream') + S('M4 31c6.5-11 16.5-17.5 28-17.5s21.5 6.5 28 17.5', 'brown.d', 3.6),
  '1f445 tongue': lifted((c) => P('M12 8c6-3 14-1 20 2c6-3 14-5 20-2c2 9 2 17 1 25c-1.5 15-9 26-21 26s-19.5-11-21-26c-1-8-1-16 1-25z', c), ['pink', 'red'], 2.4) + S('M32 15v21', 'red', 3.2),
  '1f444 mouth': lifted((c) => P(lips, c), ['red', 'red.d'], 2) + P('M9.5 31c7-1.5 14-3.5 22.5-3.5s15.5 2 22.5 3.5c-6 7-13 10.5-22.5 10.5s-16.5-3.5-22.5-10.5z', 'wine') + P('M12 30.6c6-1.4 12.5-3.1 20-3.1s14 1.7 20 3.1c-5 3.4-12 4.9-20 4.9s-15-1.5-20-4.9z', 'cream'),
  '1fae6 biting lip': lifted((c) => P(lips, c), ['red', 'red.d'], 2) + P('M9.5 30.5c7-1.5 14-2 22.5-2s15.5.5 22.5 2c-6 5-13 6.5-22.5 6.5s-16.5-1.5-22.5-6.5z', 'wine') + P('M22 28.5h20v8.5a3 3 0 0 1-3 3h-3.5a3 3 0 0 1-3-3 3 3 0 0 1-3.5 3h-4a3 3 0 0 1-3-3z', 'cream') + S('M32 29.5v7.5', 'grey', 1.8),
};
