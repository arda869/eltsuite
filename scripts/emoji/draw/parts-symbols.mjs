// Shared by the signs: the tile they stand on, a small alphabet of lines, arrows and little figures.
import { P, S, O, R, PS, ring, move } from '../kit.mjs';

const n = (v) => String(Math.round(v * 100) / 100);

/** A sign's tile. The middle of its face is 32, 30.5. */
export const tile = (c, ...on) => R(4, 4, 56, 56, 13, c + '.d') + R(4, 4, 56, 53, 13, c) + on.flat().join('');

/* ---------- Letters: 20 high from 0, 0, each with its width. No arcs, so they can be any size. ---------- */
const o = 'c4.5 0 7.5 4 7.5 10s-3 10-7.5 10s-7.5-4-7.5-10s3-10 7.5-10z';
export const LETTERS = {
  A: [15, 'M0 20l7.5-20l7.5 20M2.6 13.5h9.8'], B: [11.5, 'M0 0v20h6c7.3 0 7.3-10.5 0-10.5h-6M0 0h5.5c6.3 0 6.3 9.5 0 9.5'],
  C: [13, 'M13 3.5c-1.8-2.3-3.7-3.5-6-3.5c-4 0-7 4-7 10s3 10 7 10c2.3 0 4.2-1.2 6-3.5'],
  D: [13, 'M0 0v20h4.5c5 0 8.5-4 8.5-10s-3.5-10-8.5-10z'], E: [10, 'M10 0h-10v20h10M0 10h8.5'], F: [10, 'M10 0h-10v20M0 10h8.5'],
  G: [13.5, 'M13 3.5c-1.8-2.3-3.7-3.5-6-3.5c-4 0-7 4-7 10s3 10 7 10c4 0 6.5-2.5 6.5-7v-1.5h-5.5'],
  I: [0, 'M0 0v20'], K: [11.5, 'M0 0v20M11 0l-11 12M4.5 7.5l7 12.5'], L: [9.5, 'M0 0v20h9.5'],
  M: [16, 'M0 20v-20l8 13l8-13v20'], N: [12.5, 'M0 20v-20l12.5 20v-20'], O: [15, 'M7.5 0' + o],
  P: [11, 'M0 20v-20h5.5c7.3 0 7.3 11.5 0 11.5h-5.5'], R: [12, 'M0 20v-20h5.5c7 0 7 11 0 11h-5.5M6 11l6 9'],
  S: [11.5, 'M10.8 3c-1.3-2-3-3-5.1-3c-3 0-5.2 1.8-5.2 4.7c0 6.5 11 3.8 11 10.5c0 3-2.5 4.8-5.5 4.8c-2.5 0-4.5-1-6-3.3'],
  T: [13, 'M0 0h13M6.5 0v20'], U: [13, 'M0 0v13c0 4.5 2.5 7 6.5 7s6.5-2.5 6.5-7v-13'], V: [14, 'M0 0l7 20l7-20'],
  W: [20, 'M0 0l5 20l5-15l5 15l5-20'], X: [13, 'M0 0l13 20M13 0l-13 20'],
  a: [10, 'M10 7v13M10 13.5c0-4-2-6.5-5-6.5s-5 2.5-5 6.5s2 6.5 5 6.5s5-2.5 5-6.5z'], b: [10, 'M0 0v20M0 13.5c0-4 2-6.5 5-6.5s5 2.5 5 6.5s-2 6.5-5 6.5s-5-2.5-5-6.5z'],
  c: [9, 'M9 9c-1.2-1.4-2.4-2-4-2c-3 0-5 2.5-5 6.5s2 6.5 5 6.5c1.6 0 2.8-.6 4-2'], d: [10, 'M10 0v20M10 13.5c0-4-2-6.5-5-6.5s-5 2.5-5 6.5s2 6.5 5 6.5s5-2.5 5-6.5z'],
  0: [13, 'M6.5 0c4 0 6.5 4 6.5 10s-2.5 10-6.5 10s-6.5-4-6.5-10s2.5-10 6.5-10z'], 1: [6, 'M0 4.5l6-4.5v20'],
  2: [12, 'M.5 5c.5-3 2.5-5 5.5-5s5.5 2 5.5 5c0 5-7 8-11.5 15h12'], 3: [11.5, 'M.5 3c1.2-2 3-3 5-3c3.2 0 5.2 2 5.2 4.7c0 3-2.4 4.6-5.7 4.6c3.8 0 6.5 1.7 6.5 5.2c0 3.3-2.5 5.5-6 5.5c-2.4 0-4.3-1-5.5-3'],
  4: [13, 'M9.5 20v-20l-9.5 14h13'], 5: [11.5, 'M10.5 0h-8.5l-1 9.3c1.2-1 2.7-1.6 4.5-1.6c3.7 0 6 2.5 6 6s-2.4 6.3-6 6.3c-2.4 0-4.2-1-5.5-2.8'],
  6: [12.5, 'M9.5 0c-5.5 2.5-9.5 7.5-9.5 13.5c0 4 2.5 6.5 6.2 6.5s6.3-2.5 6.3-6.2s-2.5-6-6-6c-3 0-5.3 1.5-6.3 4'],
  7: [12, 'M0 0h12c-4 6-6.5 12-7.5 20'], 8: [12.5, 'M6.2 9.2c-7.5 0-7.5-9.2 0-9.2s7.5 9.2 0 9.2c-8.3 0-8.3 10.8 0 10.8s8.3-10.8 0-10.8z'],
  9: [12.5, 'M3 20c5.5-2.5 9.5-7.5 9.5-13.5c0-4-2.5-6.5-6.2-6.5s-6.3 2.5-6.3 6.2s2.5 6 6 6c3 0 5.3-1.5 6.3-4'],
  '!': [0, 'M0 0v12.5M0 19.9v.1'], '?': [11, 'M0 5c0-3 2-5 5.5-5s5.5 2 5.5 4.8c0 4-5.5 4.2-5.5 8.7M5.5 19.9v.1'],
  '#': [15, 'M5.5 0l-2.5 20M13 0l-2.5 20M1 6.5h14M0 13.5h14'], '*': [13, 'M6.5 2.5v15M0 6.3l13 7.5M13 6.3l-13 7.5'],
  $: [11.5, 'M10.8 4.8c-1.3-1.5-3-2.3-5.1-2.3c-3 0-5.2 1.3-5.2 3.7c0 5 11 2.5 11 7.9c0 2.3-2.5 3.9-5.5 3.9c-2.5 0-4.5-.8-6-2.5M5.8-1v3M5.8 18v3'],
  '¥': [13, 'M0 0l6.5 10l6.5-10M6.5 10v10M1 10.5h11M1 15h11'], '%': [13, 'M12.5 1l-12 18M2.5 4v.1M10.5 16v.1'],
  '&': [14, 'M13.5 20l-10-12c-2.5-3.5-1-8 2.5-8c4 0 5 4.5 1.5 7c-4 2.5-7.5 4-7.5 8c0 3 2 5 5 5c4.5 0 7.5-3.5 8.5-8'],
  '-': [8, 'M0 11h8'],
};
/** A path of M, h, v, l, c, s and z at another size (`s` across, `t` down) and place. */
export const fit = (d, s, x = 0, y = 0, t = s) => d.replace(/([a-zA-Z])([^a-zA-Z]*)/g, (_, c, v) => {
  const nums = (v.match(/-?\d*\.?\d+/g) || []).map((q, i) => { const down = c === 'v' || (c !== 'h' && i % 2); return Number(q) * (down ? t : s) + (c === 'M' ? (down ? y : x) : 0); });
  return c + nums.map(n).join(' ').replace(/ -/g, '-');
});
/** Words in our letters, `h` px high, their middle at x, y. Longer words get narrower letters, `most` px together. */
export const word = (text, x, y, h, fill = 'cream', w = h * .24, most = 46, gap = w * 1.62) => {
  const at = [...text].map((c) => LETTERS[c]), wide = at.reduce((t, [q]) => t + q, 0), space = gap * (at.length - 1);
  const s = h / 20, a = Math.min(s, (most - w - space) / wide);
  let l = x - (wide * a + space) / 2;
  return S(at.map(([q, d]) => { const p = fit(d, a, l, y - h / 2, s); l += q * a + gap; return p; }).join(''), fill, w);
};
/** Part of a circle with an arrow's head at its end; angles in degrees, clockwise from the right. */
export const bow = (x, y, r, from, to, head = 7) => {
  const at = (a, q = r) => [x + q * Math.cos(a * Math.PI / 180), y + q * Math.sin(a * Math.PI / 180)], way = Math.sign(to - from);
  const [ax, ay] = at(from), [bx, by] = at(to), t = (to + way * 90 - way * 14) * Math.PI / 180;
  const tip = (d) => [n(bx + head * Math.cos(t + d)), n(by + head * Math.sin(t + d))].join(' ');
  return `M${n(ax)} ${n(ay)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${way > 0 ? 1 : 0} ${n(bx)} ${n(by)}` + (head ? `M${tip(Math.PI * .75)}L${n(bx)} ${n(by)}L${tip(-Math.PI * .75)}` : '');
};
/** An ellipse as a path, for lines round it. */
export const oval = (x, y, a, b) => { const p = a * .552, q = b * .552; return `M${n(x - a)} ${n(y)}C${n(x - a)} ${n(y - q)} ${n(x - p)} ${n(y - b)} ${n(x)} ${n(y - b)}S${n(x + a)} ${n(y - q)} ${n(x + a)} ${n(y)}S${n(x + p)} ${n(y + b)} ${n(x)} ${n(y + b)}S${n(x - a)} ${n(y + q)} ${n(x - a)} ${n(y)}z`; };

/* ---------- Figures: 0, 0 is the middle, 38 px high ---------- */
export const man = (x, y, c = 'cream') => move(x, y, O(0, -15, 4.4, c), S('M-7.6-5.5v11M7.6-5.5v11', c, 3.6), PS('M-5.3-6.5h10.6v10.5h-10.6z', c, 4), S('M-3.4 4v13M3.4 4v13', c, 4.8));
export const woman = (x, y, c = 'cream') => move(x, y, O(0, -15, 4.4, c), S('M-5-5.5l-4 11M5-5.5l4 11', c, 3.5), PS('M-3-6.5h6l5 14.5h-16z', c, 4), S('M-3 9v8M3 9v8', c, 4.2));
/** The round red sign that forbids what is on it. */
export const ban = (...on) => O(32, 33.5, 27.5, 'red.d') + O(32, 31.5, 27.5, 'red') + O(32, 31.5, 21, 'cream') + on.join('') + S('M17 16.5l30 30', 'red', 6);
export { P, S, O, R, PS, ring };
