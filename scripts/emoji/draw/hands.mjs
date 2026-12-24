import { P, S, PS, R, put, flip, flop, turn, move, palm, flat, flatLines, cuff, edged, lifted, marks } from '../kit.mjs';

// A hand is { draw: (skin) => ..., tones: true } once it is wanted in the five skin tones too.
const hand = (draw, tones = false) => ({ draw, tones });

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

export default {
  '1f44d thumbs up': hand(thumbs(false), true),
  '1f44e thumbs down': hand(thumbs(true)),
  '1f44f clapping hands': hand(([b, d]) => edged((c, w) => put(24.5, 32, .78, -48, flat(c, w / .78)), [d, d], 0) + put(26.5, 34, .78, -44, flat(b)) + edged((c, w) => put(37.5, 39, .8, -28, flip(flat(c, w / .8))), [b, d]) + put(37.5, 39, .8, -28, flip(flatLines(d))) + marks('M34 5v6M46 7l-3 5.5M55 15l-5 3', 'orange', 3.2)),
  '1f44b waving hand': hand(([b, d]) => lifted((c) => put(33, 33.5, .9, -20, palm(c)), [b, d]) + put(33, 33.5, .9, -20, S('M23 47c4-1 7-4 8-8', d, 2.2)) + marks('M50.5 8.5q6 3 8 9M6.5 47q1.5 7 8 10.5', 'blue', 3.2), true),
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
  '1f4aa strong arm': hand(([b, d]) => lifted((c) => P('M12 19c0-9 5-14.5 12.5-14.5c7 0 11.5 3.5 11.5 8.5c0 4.5-3 7-7 7.5l1 12c5-6.5 13-8.5 20-6.5c7.5 2.5 11 9.5 11 18c0 9-9 13.5-26 13.5c-16.5 0-29-2.5-31-10c-2-7.5 5.5-19 8-28.5z', c), [b, d]) + S('M30 32.5c-1.5 2.5-2 5-1.8 8M25 20.5c2 .8 4 .8 6-.2M22.5 12.5h7.5', d, 2.2)),
  '270d writing hand': hand(([b, d]) => put(31.5, 31.7, .97, 0, S('M4.5 58.5h20', 'grey', 2.6) + S('M43 7l-24 40', 'blue', 7) + P('M16.2 45.5l6 3.6-7.2 6.4z', 'ink') + cuff(46, 47, 15, 13, 'teal', 35) + edged((c, w) => PS('M36 26l14 2 6 15-10 10-9-2-6-12z', c, 6 + w) + S('M47 27l-14-2.5-8 11M46 38l-15 5M46 46l-11 4', c, 7 + w), [b, d], 1.7) + S('M31.5 40l8.5-3.3M36 47l6-2.3', d, 1.9))),
  '1f91d handshake': hand(([b, d]) => move(0, -4, edged((c, w) => PS('M53 24l-13-4-11 5 1 10 14 12 9-6z', c, 6 + w), [b, d], 1.7)
    + edged((c, w) => PS('M27 28l21 9.5M24 33l20 11M21 38l17 11.5M18 42l13 10.5M11 22l14 1 6 5-4 14-8 2-8-4z', c, 7 + w), [b, d], 1.7) + S('M39 38.5l6 2.9M35 44l5 3M31 48.5l3 2.2', d, 1.9)
    + edged((c, w) => S('M45 21.5l-9-.5-10 7', c, 7.5 + w), [b, d], 1.7) + cuff(3, 16, 10, 28, 'teal', -4) + cuff(51, 18, 10, 26, 'purple', 4))),
};
