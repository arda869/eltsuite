// The shared parts of everybody: heads, hair, busts, whole figures, and the ways to make three people of one job.
import { P, S, PS, O, E, R, put, flip, move, turnAt, palm, flat, edged, ball, SKINS, HAIR } from '../kit.mjs';

export const both = (s) => s + flip(s);
const TONES = Object.keys(SKINS).slice(1);
const depth = ([base]) => Object.values(SKINS).findIndex((s) => s[0] === base);
/** The deep tone of a colour that is worn. */
export const deep = (c) => ({ pink: 'red', cream: 'grey.l', 'grey.l': 'grey', coal: 'ink', 'pink.l': 'pink', 'purple.l': 'purple', 'green.l': 'green', 'honey.l': 'honey.d', 'blue.l': 'blue' })[c] ?? (c.endsWith('.d') ? 'coal' : c + '.d');
/** Hair as [front, back]. Ordinary hair gets darker with the skin, so it never has the tone of the face. */
export const hairOf = (colour, skin) => {
  const t = depth(skin);
  if (colour === 'white') return ['grey.l', 'grey'];
  if (colour === 'blond') return t > 0 ? ['honey', 'honey.d'] : ['honey.l', 'honey.d'];
  if (colour === 'black') return t > 3 ? ['ink', 'coal'] : ['coal', 'coal'];
  if (colour === 'red') return ['orange', 'orange.d'];
  if (['brown', 'orange'].includes(colour)) return t > 3 ? ['ink', 'coal'] : t === 3 ? ['brown.d', 'brown.d'] : [colour, colour + '.d'];
  return [colour, deep(colour)];
};

const curls = (list, c) => list.map(([x, y, r]) => O(x, y, r, c)).join('');
// Each style: `back` behind the head, `front` over the forehead. Head's middle is 32, 25.
export const STYLES = {
  ...HAIR,
  none: () => ({ back: '', front: '' }),
  /** Short curls. */
  curls: (c, d) => ({ back: curls([[18, 21, 6], [46, 21, 6], [20, 13, 6.5], [44, 13, 6.5], [32, 10, 8]], d), front: curls([[19.5, 17, 4.6], [24.5, 11.5, 5.2], [32, 9.5, 5.4], [39.5, 11.5, 5.2], [44.5, 17, 4.6]], c) }),
  /** A full round head of curls. */
  cloud: (c, d) => ({ back: curls([[15, 30, 7.5], [49, 30, 7.5], [13, 20, 8], [51, 20, 8], [19, 11.5, 8], [45, 11.5, 8], [32, 9.5, 7]], d) + O(32, 22, 17, d), front: curls([[19.5, 17, 4.6], [25, 11.5, 5.2], [32, 9.5, 5.4], [39, 11.5, 5.2], [44.5, 17, 4.6]], c) }),
  /** Curls to the jaw. */
  curlyBob: (c, d) => ({ back: curls([[16, 29, 6.5], [48, 29, 6.5], [16, 20, 6.5], [48, 20, 6.5], [21, 12, 7], [43, 12, 7]], d), front: P('M18.5 24c-2-11 4-18.5 13.5-18.5s15.5 7.5 13.5 18.5c-3-1-4-4-4-7c-3 1-5 0-7-2.5c-4 4.5-8 5-12 3.5c0 3-1.5 5-4 6z', c) }),
  bun: (c, d) => ({ back: O(32, 7.5, 5.8, c) + P('M17 27c-3-13 2.5-21 15-21s18 8 15 21z', d), front: P('M18.5 24c-1.5-11 4-16.5 13.5-16.5s15 5.5 13.5 16.5c-3-5-7.5-8-13.5-8s-10.5 3-13.5 8z', c) }),
  /** Short, swept up. */
  swept: (c, d) => ({ back: P('M17 27c-3-13 1-21 14-22.5c13-1.5 19 8 16 22.5z', d), front: P('M18 24c-3-11 0-17 7-18.5c7-3.5 17-2 20 5c1.5 4 1.5 8.5 1 13.5c-2.5-1.5-3-5-3.5-8c-7 1-13 .5-18.5-2c-2 3-3.5 6-6 10z', c) }),
  /** What is left on an old man's head. */
  sides: (c, d) => ({ back: P('M16 31c-3-7-1-13 3-15h26c4 2 6 8 3 15z', d), front: P('M18 28c-2-5-1-9 2-11.5c.8 3 .8 6-2 11.5zM46 28c2-5 1-9-2-11.5c-.8 3-.8 6 2 11.5z', c) }),
  /** One lock on a baby's head. */
  lock: (c) => ({ back: '', front: S('M31 11c-2-4 1.5-7 4-5c2 2-.5 4.5-2.5 3', c, 2.6) }),
};
export const EYE = {
  open: () => E(26.5, 26.5, 1.9, 2.6, 'ink') + E(37.5, 26.5, 1.9, 2.6, 'ink'),
  shut: () => S('M23.8 26q2.7 2.8 5.4 0M34.8 26q2.7 2.8 5.4 0', 'ink', 2),
  happy: () => S('M23.8 27.5q2.7-3.6 5.4 0M34.8 27.5q2.7-3.6 5.4 0', 'ink', 2),
  big: () => E(26, 27, 2.5, 3.4, 'ink') + E(38, 27, 2.5, 3.4, 'ink'),
  side: () => E(24.5, 26.5, 1.9, 2.6, 'ink') + E(35, 26.5, 1.9, 2.6, 'ink'),
};
export const LIPS = {
  smile: () => S('M28 32.5q4 3.5 8 0', 'ink', 2),
  sad: () => S('M28 34.8q4-3.5 8 0', 'ink', 2),
  flat: () => S('M28.5 33.8h7', 'ink', 2),
  skew: () => S('M28.5 34.3q3-1.8 7-1.3', 'ink', 2),
  smirk: () => S('M27.5 33.3q5 1.5 9-1.8', 'ink', 2),
  sing: () => E(32, 34, 3.4, 3.8, 'wine') + P('M29.5 36.3q2.5-2 5 0q-2.5 2.5-5 0z', 'pink'),
  grin: () => P('M26.3 32h11.4c0 4-2.3 6-5.7 6s-5.7-2-5.7-6z', 'wine') + P('M29 37.2q3-2 6 0q-3 1.7-6 0z', 'pink'),
  open: () => P('M26.5 31.5h11c0 4-2.3 6-5.5 6s-5.5-2-5.5-6z', 'wine') + P('M27 31.5h10v1.8h-10z', 'cream'),
};
export const BROW = {
  up: () => S('M23.5 21.2q3-2.2 5.5-1M35 20.2q2.5-1.2 5.5 1', 'brown.d', 1.9),
  worried: () => S('M23.5 22.5l5-2.2M40.5 22.5l-5-2.2', 'brown.d', 1.9),
  cross: () => S('M23.3 20.8l5.7 2.5M40.7 20.8l-5.7 2.5', 'ink', 2.2),
  none: () => '',
};
/** A whole beard with its moustache; the mouth goes over it. */
export const beard = (c, long = 0) => P(`M18.5 23c.5 3.5 2 5.5 4.5 6c3-1.5 5.5-2 9-2s6 .5 9 2c2.5-.5 4-2.5 4.5-6c1.5 ${11 + long * .4}-3 ${20 + long}-13.5 ${20 + long}s-15-${9 + long * .6}-13.5-${20 + long}z`, c);
// Dark eyes on the darkest skin get a point of light, or they are lost when small.
const glint = { open: O(26, 25.4, .8, 'cream') + O(37, 25.4, .8, 'cream'), side: O(24, 25.4, .8, 'cream') + O(34.5, 25.4, .8, 'cream'), big: O(25.2, 25.6, 1, 'cream') + O(37.2, 25.6, 1, 'cream') };
const part = (set, v) => set[v]?.() ?? v;
/** A head in three layers: what is behind the shoulders, the neck, and the rest. Its middle is 32, 25. */
const layers = ({ skin = SKINS.honey, hair = 'short', colour = 'brown', eyes = 'open', mouth = 'smile', brows = 'none', cheek = '', face = '', hat = '', back = '', nod = 0 }) => {
  const [b, d] = skin, [c, e] = hairOf(colour, skin), h = STYLES[hair](c, e);
  const look = (cheek ? E(23, 31.5, 2.8, 1.9, cheek) + E(41, 31.5, 2.8, 1.9, cheek) : '') + face + part(EYE, eyes) + (depth(skin) === 5 ? glint[eyes] ?? '' : '') + part(LIPS, mouth);
  return [back + h.back, P('M25.5 36h13v6c0 3.8-2.8 6-6.5 6s-6.5-2.2-6.5-6z', d), O(18.5, 27, 3, d) + O(45.5, 27, 3, d)
    + P('M18.5 24c0-9 5-14 13.5-14s13.5 5 13.5 14c0 9.5-5.5 16-13.5 16s-13.5-6.5-13.5-16z', b) + (nod ? move(0, nod, look) : look) + h.front + part(BROW, brows) + hat];
};
export const head = (o = {}) => { const [a, , c] = layers(o); return a + c; };
/** Shoulders, their top at 41.5 or `low` px below, down to 61. */
export const shoulders = (top, low = 0, half = 24) => { const k = 1 - low / 19.5; return P(`M${32 - half} 61c0-${13 * k} 7-${19.5 * k} ${half}-${19.5 * k}s${half} ${6.5 * k} ${half} ${19.5 * k}z`, top); };
/** Head and shoulders, standing on y 61. `low` lowers the head to make room for a hat; at another `size` it still stands there. */
export const bust = ({ top = 'teal', collar = '', over = '', behind = '', low = 0, size = 1, x = 32, body, tilt = 0, ...rest } = {}) => {
  const [a, neck, c] = layers(rest), at = (s) => move(0, low, tilt ? turnAt(tilt, 32, 40, s) : s);
  const s = behind + at(a) + (body ?? shoulders(top, low)) + move(0, low, neck + collar) + at(c) + over;
  return size === 1 && x === 32 ? s : put(x, 61 - 29 * size, size, 0, s);
};

/* ---------- Arms on a bust ---------- */
/** A sleeve along a line, with an edge so it shows on a top of its own colour. */
export const sleeve = (d, top, w = 9) => S(d, deep(top), w + 3) + S(d, top, w);
/** A closed hand, round something. */
export const fist = (x, y, [b, d], r = 4.8) => ball(x, y, r, b, d, 1.6);
/** An open hand at x, y, its fingers up before it is turned. */
export const open = (x, y, deg, skin, size = 0.4, way = (s) => s) => put(x, y, size, deg, way(edged((c, w) => palm(c, w / size), skin, 1.3)));
export const shutHand = (x, y, deg, skin, size = 0.4, way = (s) => s) => put(x, y, size, deg, way(edged((c, w) => flat(c, w / size), skin, 1.3)));

/* ---------- Three people of one kind ---------- */
const tone = (draw) => ({ draw, tones: true });
export const WHO = {
  p: { hair: 'bob', colour: 'orange', top: 'teal' },
  m: { hair: 'short', colour: 'brown', top: 'blue' },
  w: { hair: 'long', colour: 'brown', top: 'purple' },
};
/** The person, the man and the woman of a job. `draw` gets the skin and who it is; `looks` changes some of them. */
export const job = (code, name, draw, looks = {}) => trio({ p: '1f9d1-200d-' + code, m: '1f468-200d-' + code, w: '1f469-200d-' + code }, name, draw, looks);
/** The same three where the list has one sign and its man and woman. */
export const signs = (code, name, draw, looks = {}, tones = true) => trio({ p: code, m: code + '-200d-2642', w: code + '-200d-2640' }, name, draw, looks, tones);
const trio = (codes, name, draw, looks, tones = true) => Object.fromEntries(['p', 'm', 'w'].filter((k) => looks[k] !== null).map((k) => {
  const who = { ...WHO[k], ...looks[k], who: k };
  return [`${codes[k]} ${typeof name === 'string' ? { p: 'person ', m: 'man ', w: 'woman ' }[k] + name : name[k] ?? { m: 'man ', w: 'woman ' }[k] + name.p}`, { ...tone((skin) => draw({ ...who, skin })), tones }];
}));
export const one = (draw) => tone(draw);

/* ---------- Whole figures ---------- */
// They look to the left, as the list's do; `flip` turns them round. A figure is a head, a body and four limbs, each
// a list of points. The far arm and leg are in the deep tone.
const HAIR_SIDE = {
  short: (c, d) => [P('M19 23c-3-11 3-18.5 13.5-18.5c11 0 17 7 16 17c-.4 5.5-2 9.5-4.5 12.5l-8-2z', d), P('M17.5 20c1-9.5 6.5-14.5 15-14.5c9.5 0 14.5 6 14 15c-.3 4.5-1.5 8-4 10.5c-3-2-4-6-4.5-10.5c-6.5 2-14 2-20.5-.5z', c)],
  long: (c, d) => [P('M17 22c-2-11 4-18.5 15-18.5c12 0 18 8 17.5 19.5c0 9 2 15 6.5 21c-8 5-17 4-23 0z', d), P('M17.5 21c.5-10 6.5-15.5 15-15.5c9.5 0 15 6.5 14.5 16c-.2 7 .3 12 2.5 17c-6-1-10-7-11-17.5c-7 2.5-14 2.5-21 0z', c)],
  bob: (c, d) => [P('M16.5 22c-2-11 4-18.5 15.5-18.5c13 0 19 9 18 21c-.4 5-.5 8-1.5 11.5c-1 2.5-4 3-7 2.5l-9-1z', d), P('M17.5 21c.5-10 6.5-15.5 15-15.5c9.5 0 15 6.5 14.5 16c-.2 5-.6 9-1.5 13c-5-1-6.5-7-7.5-13.5c-7 2.5-13.5 2.5-20.5 0z', c)],
  bun: (c, d) => [O(48, 11, 6.5, c) + P('M17.5 22c-2-11 4-18.5 15-18.5c12 0 17.5 8 16.5 17.5c-.5 6-3 10-6 13l-8-3z', d), P('M17.5 20.5c.5-9.5 6.5-15 15-15c9.5 0 15 6 14.5 15c-.2 5-2 8.5-4.5 10.5c-3-2-4-6-4.5-10.5c-7 2-14 2-20.5 0z', c)],
};
HAIR_SIDE.swept = HAIR_SIDE.short;
/** A small head from the side, looking left, its middle put at x, y. Its features are larger than a bust's. */
export const sideHead = (x, y, { skin = SKINS.honey, hair = 'short', colour = 'brown', hat = '', eyes = 'open', mouth = 'smile', tip = 0, size = .6 } = {}) => {
  const [b, d] = skin, [c, e] = hairOf(colour, skin), [back, front] = HAIR_SIDE[hair](c, e);
  return put(x, y, size, tip, move(0, 7, back + P('M17.5 24c0-9 5-14 14-14s14.5 5 14.5 14c0 9.5-6 16.5-14.5 16.5s-14-7-14-16.5z', b) + O(41.5, 27, 3.2, d)
    + (eyes === 'shut' ? S('M19.5 26q2.5 3 5 0M29.5 26q2.5 3 5 0', 'ink', 2.6) : E(22, 25.5, 2.5, 3.4, 'ink') + E(32, 25.5, 2.5, 3.4, 'ink')) + (mouth === 'kiss' ? O(20.5, 32.5, 2.2, 'wine') : mouth === 'flat' ? S('M22 33.5h6', 'ink', 2.6) : mouth === 'open' ? E(26.5, 33.5, 3.2, 3.4, 'wine') : S('M23 32.5q3.5 3 7 0', 'ink', 2.6)) + front + hat));
};
/** The same head from the front. */
export const smallHead = (x, y, { skin = SKINS.honey, hair = 'short', colour = 'brown', hat = '', eyes = 'open', mouth = 'smile', tip = 0, size = .6 } = {}) => {
  const [a, , c] = layers({ skin, hair, colour, hat, eyes: eyes === 'shut' ? S('M23.5 25.5q2.8 3 5.6 0M35 25.5q2.8 3 5.6 0', 'ink', 2.6) : E(26, 26, 2.5, 3.4, 'ink') + E(38, 26, 2.5, 3.4, 'ink'), mouth: mouth === 'open' ? E(32, 34, 3.4, 3.4, 'wine') : S('M28 33q4 3.5 8 0', 'ink', 2.6) });
  return put(x, y, size, tip, move(0, 7, a + c));
};
const line = (p) => p.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('');
const half = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** An arm: shoulder, elbow, hand. Its sleeve ends at the elbow unless it is `long`. */
export const arm = (p, colour, skin, { long = false, w = 5.6 } = {}) => (long ? O(...p.at(-1), 3.1, skin) + S(line([p[0], p[1], [p[1][0] + (p[2][0] - p[1][0]) * .75, p[1][1] + (p[2][1] - p[1][1]) * .75]]), colour, w + .4) : S(line(p), skin, w - .6) + S(line([p[0], half(p)]), colour, w + 1));
/** A leg: hip, knee, ankle, toe. `bare` is the skin of a leg in shorts. */
export const leg = ([a, b, c, t], colour, { bare, shoe = 'coal', w = 7 } = {}) => S(line([c, t]), shoe, 5.4) + (bare ? S(line([a, b, c]), bare, w - 1.4) + S(line([a, half([a, b])]), colour, w + 1) : S(line([a, b, c]), colour, w));
/** Everything together. `far` and `near` are { arm, leg }; `mid` is drawn over the body and under the near arm. */
export const figure = ({ skin = SKINS.honey, head: h, body, near = {}, far = {}, top = 'teal', legs = 'blue.d', shoe = 'coal', shorts = false, long = false, mid = '', bw = 12, front = false, ...looks }) => {
  const [b, d] = skin, bare = (s) => (shorts ? s : undefined), [x1, y1, x2, y2] = body, up = front ? smallHead : sideHead;
  return (far.arm ? arm(far.arm, deep(top), d, { long }) : '') + (far.leg ? leg(far.leg, deep(legs), { bare: bare(d), shoe }) : '') + (near.leg ? leg(near.leg, legs, { bare: bare(b), shoe }) : '')
    + S(`M${x1} ${y1}L${h[0] + (x1 - h[0]) * .3} ${h[1] + (y1 - h[1]) * .3}`, d, 5.5) + PS(`M${x1} ${y1}L${x2} ${y2}`, top, bw) + mid + (h[3] === 'back' ? '' : up(h[0], h[1], { skin, ...looks, tip: h[2] ?? 0 })) + (near.arm ? (long ? S(line(near.arm.slice(0, 2)), deep(top), 8) : '') + arm(near.arm, near.sleeve ?? top, b, { long }) : '');
};

/* ---------- Two people, two skins ---------- */
/** All the codes of a sign with two people: with no tone, in each tone, and in two tones. `first` and `second` are
 * the people's codes and `join` what stands between them; `sign` is the short code, where there is one. */
export const pair = (name, { first, second, join, sign }, draw) => {
  const out = {}, add = (code, a, b) => { out[`${code} ${name}`] = draw(a, b); };
  const long = (t, u) => [first + t, join, second + u].join('-200d-');
  add(sign ?? long('', ''), SKINS.honey, SKINS.honey);
  for (const t of TONES) for (const u of TONES) add(sign && t === u ? sign.replace(/^[\da-f]+/, (c) => c + '-' + t) : long('-' + t, '-' + u), SKINS[t], SKINS[u]);
  return out;
};
/** A drawing that fills the box l, t, r, b, made to keep the clear edge and to stand in the middle, on y 61. */
export const fit = (s, l, t, r, b) => { const k = Math.min(1, 58.4 / (r - l), 58 / (b - t)); return put(32 - ((l + r) / 2 - 32) * k, 61 - (b - 32) * k, k, 0, s); };
