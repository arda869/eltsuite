// Shared by the flags: stripes, crosses, slanting bands, crescents, the Union Flag at any size, and emblems.
import { P, S, O, E, R, PS, flag, on, bar, badge, star, poly, put } from '../kit.mjs';

const n = (v) => String(Math.round(v * 100) / 100);
const clip = (pts, shape) => shape.reduce((list, [ax, ay], i) => {
  const [bx, by] = shape[(i + 1) % shape.length], side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), out = [];
  list.forEach((q, j) => {
    const p = list[(j + list.length - 1) % list.length], sp = side(p), sq = side(q);
    if (sp >= 0 !== sq >= 0) { const t = sp / (sp - sq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    if (sq >= 0) out.push(q);
  });
  return out;
}, pts);
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const inner = [[4.5, 4.5, 180], [53.5, 4.5, 270], [53.5, 35.5, 0], [4.5, 35.5, 90]].flatMap(([x, y, from]) => [0, 30, 60, 90].map((d) => { const a = (from + d) * Math.PI / 180; return [x + 3 * Math.cos(a), y + 3 * Math.sin(a)]; }));
/** A polygon in a colour; a large white one has a thin grey edge where the cloth ends, so it shows on a white page. */
export const area = (pts, c) => (c === 'cream' ? on(pts, 'grey') + on(clip(pts, inner), c) : on(pts, c));
/** A flag with a white field. */
export const pale = (c, ...parts) => flag('grey', on(clip(box(0, 0, 58, 40), inner), c), ...parts);

/* ---------- Fields ---------- */
const bare = (...parts) => flag('grey', ...parts).replace(/^<path[^>]*>/, '');
const starts = (sizes, all) => { const sum = sizes.reduce((a, b) => a + b); let at = 0; return sizes.map((s) => { const o = at; at += (s / sum) * all; return o; }); };
// White is one piece under all the stripes; the others reach a little under their neighbour, so no line shows between.
const stripes = (list, at, piece, parts) => bare(list.includes('cream') ? area(box(0, 0, 58, 40), 'cream') : '',
  list.map((c, i) => (c === 'cream' ? '' : on(piece(at[i], at[i + 1] + (list[i + 1] === 'cream' || i === list.length - 1 ? 0 : .6)), c))), ...parts);
/** Stripes from top to bottom: their colours, their heights if they aren't all the same, and what lies on them. */
export const rows = (list, sizes, ...parts) => stripes(list, [...starts(sizes || list.map(() => 1), 40), 40], (a, b) => box(0, a, 58, b - a), parts);
/** Stripes from the pole to the fly. */
export const cols = (list, sizes, ...parts) => stripes(list, [...starts(sizes || list.map(() => 1), 58), 58], (a, b) => box(a, 0, b - a, 40), parts);
/** A triangle on the pole's side. */
export const gore = (deep, c) => area([[0, 0], [deep, 20], [0, 40]], c);
/** A cross, its upright's middle at x. */
export const cross = (w, c, x = 29) => bar(x - w / 2, 0, w, 40, c) + bar(0, 20 - w / 2, 58, w, c);
export const nordic = (field, a, b) => (field === 'cream' ? pale : flag)(field, cross(7.6, a, 21.5), b ? cross(3.6, b, 21.5) : '');
/** A band `w` wide from corner to corner, up towards the fly (or down). `off` moves it to one side. */
export const band = (w, c, down = false, off = 0) => {
  const l = Math.hypot(58, 40), dx = 58 / l, dy = (down ? 40 : -40) / l, y = down ? 0 : 40;
  const at = (t, o) => [dx * t - dy * o, y + dy * t + dx * o];
  return on([at(-20, off - w / 2), at(l + 20, off - w / 2), at(l + 20, off + w / 2), at(-20, off + w / 2)], c);
};
/** Half of the flag along a diagonal: 'ul' is the upper half on the pole's side, and so on. */
export const half = (corner, c) => on({ ul: [[0, 40], [0, 0], [58, 0]], lr: [[0, 40], [58, 40], [58, 0]], ur: [[0, 0], [58, 0], [58, 40]], ll: [[0, 0], [58, 40], [0, 40]] }[corner], c);

/* ---------- Stars, moons, suns ---------- */
const spikes = (x, y, r, points, inner, from) => poly(Array.from({ length: points * 2 }, (_, i) => { const a = (from + (i * 180) / points) * Math.PI / 180, q = i % 2 ? r * inner : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }));
/** Stars as one path. Each is [x, y, size, from], measured from the badge. */
export const stars = (list, c, { points = 5, inner = .42 } = {}) => P(list.map(([x, y, r, from = -90]) => spikes(x, y, r, points, inner, from)).join(''), c);
const lift = (x) => -2.4 * Math.sin(x * 2 * Math.PI / 58), slope = (x) => -2.4 * 2 * Math.PI / 58 * Math.cos(x * 2 * Math.PI / 58);
/** Like badge, but upright: for arcs that must stay truly round. */
export const stand = (x, y, ...parts) => `<g transform="translate(${n(3 + x)} ${n(12 + y + lift(x))})">${parts.flat().join('')}</g>`;
/** A star cut off by the flag's edge. */
export const cutStar = (x, y, r, c) => on(Array.from({ length: 10 }, (_, j) => { const a = (-90 + j * 36) * Math.PI / 180, q = j % 2 ? r * .42 : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }), c);
/** Stars placed on the flag itself, each moved and leaning with the cloth, as one path. */
export const sky = (c, list, { points = 5, inner: i = .42 } = {}) => P(list.map(([x, y, r, from = -90]) => poly(Array.from({ length: points * 2 }, (_, j) => {
  const a = (from + (j * 180) / points) * Math.PI / 180, q = j % 2 ? r * i : r, dx = q * Math.cos(a);
  return [3 + x + dx, 12 + y + lift(x) + q * Math.sin(a) + dx * slope(x)];
}))).join(''), c);
/** A wavy stripe right across the flag: its top, its height, how high its `halves` half waves are, its colour. */
export const swell = (y, h, amp, halves, c) => {
  const s = 58 / halves, top = Array.from({ length: halves + 1 }, (_, i) => [i * s, y + (i % 2 ? amp : -amp)]), at = (x, v) => `${n(3 + x)} ${n(12 + v + lift(x))}`, k = s * .4;
  const run = (pts, side) => pts.slice(1).map(([x, v], i) => { const [a, b] = pts[i]; return `C${at(a + side * k, b)} ${at(x - side * k, v)} ${at(x, v)}`; }).join('');
  return P(`M${at(...top[0])}${run(top, 1)}L${at(58, top[halves][1] + h)}${run(top.map(([x, v]) => [x, v + h]).reverse(), -1)}z`, c);
};
export const one = (x, y, r, c, o = {}) => badge(x, y, stars([[0, 0, r, o.from ?? -90]], c, o));
export const round = (count, r, f, from = -90) => Array.from({ length: count }, (_, i) => { const a = (from + (i * 360) / count) * Math.PI / 180; return f(r * Math.cos(a), r * Math.sin(a), from + (i * 360) / count); });
/** A crescent, its horns to the right: the outer circle, the inner one and how far along that is. */
export const moon = (R1, r, d, c, turn = 0) => {
  const x = (d * d + R1 * R1 - r * r) / (2 * d), y = Math.sqrt(R1 * R1 - x * x);
  const p = P(`M${n(x)} ${n(-y)}A${R1} ${R1} 0 ${x > 0 ? 1 : 0} 0 ${n(x)} ${n(y)}A${r} ${r} 0 ${x > d ? 1 : 0} 1 ${n(x)} ${n(-y)}z`, c);
  return turn ? `<g transform="rotate(${turn})">${p}</g>` : p;
};

/* ---------- The Union Flag, also in a corner ---------- */
const inside = (pts, w, h) => clip(pts, box(0, 0, w, h));
export const jack = (w = 29, h = 20, field = 'blue.d') => {
  const s = h / 40, cx = w / 2, cy = h / 2;
  const arm = (x, y, a, b, fill) => {
    const l = Math.hypot(x - cx, y - cy), ux = (x - cx) / l, uy = (y - cy) / l;
    const at = (t, o) => [cx + ux * t + uy * o, cy + uy * t - ux * o];
    return on(inside([at(0, a), at(l + 6, a), at(l + 6, b), at(0, b)], w, h), fill);
  };
  const long = (x) => { const l = Math.hypot(w, h), ux = (x ? -w : w) / l, uy = h / l, at = (t, o) => [x + ux * t + uy * o, uy * t - ux * o]; return on(inside([at(-6, -4.2 * s), at(l + 6, -4.2 * s), at(l + 6, 4.2 * s), at(-6, 4.2 * s)], w, h), 'cream'); };
  const corner = [[0, 0], [w, 0], [0, h], [w, h]];
  return bar(0, 0, w, h, field) + long(0) + long(w) + corner.map(([x, y]) => arm(x, y, 0, 2.8 * s, 'red')).join('')
    + bar(cx - 7 * s, 0, 14 * s, h, 'cream') + bar(0, cy - 7 * s, w, 14 * s, 'cream') + bar(cx - 4 * s, 0, 8 * s, h, 'red') + bar(0, cy - 4 * s, w, 8 * s, 'red');
};
/** A flag with the Union Flag in its corner and arms, or anything else, in the fly. */
export const ensign = (field, ...parts) => flag(field, jack(), ...parts);
export const arms = (...parts) => badge(43.5, 20.5, ...parts);

/* ---------- Shapes for emblems. All stand round 0, 0. ---------- */
/** A shape that is the same on both sides: its right half from top to bottom. */
export const sym = (half_, c, soft = .8, x = 0, y = 0, s = 1) => { const p = half_.map(([a, b]) => [x + a * s, y + b * s]), q = half_.filter(([a]) => a).reverse().map(([a, b]) => [x - a * s, y + b * s]); return soft ? PS(poly([...p, ...q]), c, soft) : P(poly([...p, ...q]), c); };
/** A shield, half its width and half its height. */
export const shield = (w, h, c, x = 0, y = 0) => P(`M${n(x - w)} ${n(y - h)}h${n(2 * w)}v${n(h)}c0 ${n(h * .55)} ${n(-w * .45)} ${n(h * .8)} ${n(-w)} ${n(h)}c${n(-w * .55)} ${n(-h * .2)} ${n(-w)} ${n(-h * .45)} ${n(-w)} ${n(-h)}z`, c);
export const at = (x, y, s, ...parts) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${parts.flat().join('')}</g>`;
/** A wreath of two branches, open at the top. */
export const wreath = (r, c, w = 2) => S(`M${n(-r * .82)} ${n(-r * .57)}A${r} ${r} 0 0 0 ${n(-r * .1)} ${n(r)}M${n(r * .82)} ${n(-r * .57)}A${r} ${r} 0 0 1 ${n(r * .1)} ${n(r)}`, c, w);
export const leaves = (r, c, w = 1.8, from = 40, to = 320, step = 28) => S(Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => { const a = (from - 90 + i * step) * Math.PI / 180, k = Math.cos(a) >= 0 ? -1 : 1; return `M${n(r * Math.cos(a))} ${n(r * Math.sin(a))}l${n(k * 1.2 * -Math.sin(a) * 1.4 + 1.6 * Math.cos(a))} ${n(k * 1.2 * Math.cos(a) * 1.4 + 1.6 * Math.sin(a))}`; }).join(''), c, w);
export const EAGLE2 = [[0, -4], [1.5, -6.5], [1.2, -10.5], [3, -13], [6, -12.8], [8.5, -10.8], [5.2, -10.2], [4.4, -8], [4.4, -4.8], [6.5, -4.3], [8, -7], [9.3, -11.5], [11, -8.5], [13.5, -10], [13.3, -6.5], [15.8, -6.5], [14.6, -3.5], [16.5, -2], [14.3, 0], [15, 3], [12, 2.5], [11.5, 5.5], [9, 4], [7, 6], [5, 4.5], [4.2, 7], [7.5, 8.5], [8.5, 11], [5.5, 10.5], [3.5, 9], [4.3, 13.5], [1.8, 12], [0, 15]];
/** One head, looking to the left; wings open. */
export const eagle = (c, soft = .8) => PS('M-1.5-7l-1-3.5l-3-.2l2.5-2c1.5-1.3 5-1 5.5 2l0 3.5l3.5 0l7-6l-.5 5l2 .5l-2 3l1 2l-3 1.5l0 2l-3.5 .5l-3.5-1.5l3.5 5.5l-2.5 1l-2.5-2.5l1 6l-2.5-1.5l-2.5 1.5l1-6l-2.5 2.5l-2.5-1l3.5-5.5l-3.5 1.5l-3.5-.5l0-2l-3-1.5l1-2l-2-3l2-.5l-.5-5l7 6z', c, soft);
export const crown = (w, c, x = 0, y = 0) => { const k = w / 10; return PS(poly([[x - 5 * k, y - 3 * k], [x - 2.6 * k, y - .5 * k], [x, y - 4 * k], [x + 2.6 * k, y - .5 * k], [x + 5 * k, y - 3 * k], [x + 4 * k, y + 3 * k], [x - 4 * k, y + 3 * k]]), c, .8); };
/** A lion walking to the left. */
export const lion = (c, s = 1, x = 0, y = 0) => at(x, y, s, PS('M-7-4.5l3-1.5l2 2l6 .5l2.5 1.5v6h-2l-1.5-3.5l-4 0l-1 3.5h-2l0-4l-2.5 2l-2-1l2.5-3z', c, 1.4), S('M6-1.5c4-1 1-4 4-5', c, 1.3));
export const palmTree = (c = 'green', trunk = 'brown', s = 1, x = 0, y = 0) => at(x, y, s, S('M0 7c1-4 1-8 0-12', trunk, 1.8), S('M0-5c-2-3-5-3-6-.5M0-5c2-3 5-3 6-.5M0-5c-3-.5-5 1.5-5 4M0-5c3-.5 5 1.5 5 4M0-5v-3.5', c, 1.8));
export const ship = (s = 1, x = 0, y = 0, sail = 'cream') => at(x, y, s, P('M-6 3h12c-.5 2.5-2 4-3.5 4h-5c-1.5 0-3-1.5-3.5-4z', 'brown'), P('M-4.5-5h4v7h-5zM.5-7h4.5l1 9h-5.5z', sail));
export { P, S, O, E, R, PS, flag, on, bar, badge, star, poly, put };
