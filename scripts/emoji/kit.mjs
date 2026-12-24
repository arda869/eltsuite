// The kit our emoji are drawn with: the palette, the plain shapes, and the parts drawings share (faces, hands,
// people, flags). The rules are in STYLE.md. Everything is drawn on a 64 x 64 square with 3 px kept clear.

/* ---------- Colours ---------- */
// A family has a base and up to one light (.l) and one deep (.d) tone. Use names, never hex, in drawings.
export const COLOURS = {
  honey: '#fcc84a', 'honey.l': '#ffe08d', 'honey.d': '#eca032',
  orange: '#f08c3e', 'orange.d': '#cf6727',
  red: '#e0503f', 'red.d': '#b83a31',
  pink: '#f08d8f', 'pink.l': '#f9c4bf',
  purple: '#8f6fc6', 'purple.l': '#cdbbeb', 'purple.d': '#6a4da1',
  blue: '#4b93d1', 'blue.l': '#a8d4f2', 'blue.d': '#316ba8',
  teal: '#37a294', 'teal.d': '#237a70',
  green: '#6cb04e', 'green.l': '#b9da7f', 'green.d': '#46833c',
  brown: '#a96e45', 'brown.l': '#dcae7c', 'brown.d': '#75482f',
  grey: '#b3aea6', 'grey.l': '#e6e3dc', 'grey.d': '#7b756d',
  cream: '#fffdf9', ink: '#2f2a26', coal: '#57514c', wine: '#742f30', blush: '#f7a24f',
};
// Skin: the base and its deep tone. The first is the default, for a hand or a person with no tone chosen.
export const SKINS = {
  honey: ['#fcc84a', '#eca032'],
  '1f3fb': ['#fad9c1', '#eab596'], '1f3fc': ['#ecc196', '#d39d6c'], '1f3fd': ['#cb9468', '#a97048'],
  '1f3fe': ['#9d6843', '#7a4b2f'], '1f3ff': ['#6b4835', '#4b3024'],
};
const col = (c) => {
  if (c[0] === '#') return c;
  if (!COLOURS[c]) throw new Error('No colour called ' + c);
  return COLOURS[c];
};

/* ---------- Shapes ---------- */
const n = (v) => String(Math.round(v * 100) / 100);
export const P = (d, fill) => `<path d="${d}" fill="${col(fill)}"/>`;
/** A line with round ends. */
export const S = (d, stroke, w = 3) => `<path d="${d}" fill="none" stroke="${col(stroke)}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A shape whose corners are softened: its own colour drawn round it. It grows by w / 2. */
export const PS = (d, fill, w = 4) => `<path d="${d}" fill="${col(fill)}" stroke="${col(fill)}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const O = (x, y, r, fill) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${col(fill)}"/>`;
export const ring = (x, y, r, stroke, w) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${col(stroke)}" stroke-width="${n(w)}"/>`;
export const E = (x, y, rx, ry, fill, turn = 0) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${col(fill)}"${turn ? ` transform="rotate(${turn} ${n(x)} ${n(y)})"` : ''}/>`;
export const R = (x, y, w, h, r, fill, turn = 0) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${col(fill)}"${turn ? ` transform="rotate(${turn} ${n(x + w / 2)} ${n(y + h / 2)})"` : ''}/>`;

/* ---------- Placing ---------- */
export const turn = (deg, ...parts) => `<g transform="rotate(${deg} 32 32)">${parts.flat().join('')}</g>`;
export const turnAt = (deg, x, y, ...parts) => `<g transform="rotate(${deg} ${x} ${y})">${parts.flat().join('')}</g>`;
export const move = (x, y, ...parts) => `<g transform="translate(${n(x)} ${n(y)})">${parts.flat().join('')}</g>`;
export const flip = (...parts) => `<g transform="matrix(-1 0 0 1 64 0)">${parts.flat().join('')}</g>`;
/** Upside down, as in still water. */
export const flop = (...parts) => `<g transform="matrix(1 0 0 -1 0 64)">${parts.flat().join('')}</g>`;
/** Parts at a size and a turn, with their own 32, 32 put at x, y. */
export const put = (x, y, size, deg, ...parts) => `<g transform="translate(${n(x)} ${n(y)})${deg ? ` rotate(${deg})` : ''} scale(${n(size)}) translate(-32 -32)">${parts.flat().join('')}</g>`;

// A path written only with small letters, at another size.
const rel = (d, s) => d.replace(/-?\d*\.?\d+/g, (v) => ' ' + n(v * s)).replace(/([a-z]) /g, '$1').replace(/ -/g, '-');

/* ---------- Small things used in many drawings ---------- */
/** Our face shape: a circle pressed very slightly towards a square, like our icons' tiles. `edge` is the deep part below. */
export const pebble = (x, y, r, base, deep, edge = 3, k = 0.63) => {
  const at = (up) => {
    const h = r - up / 2, m = y - up / 2;
    // The top half keeps its curve, so only the lower edge shows the deep tone.
    return `M${n(x - r)} ${n(m)}C${n(x - r)} ${n(m - h * k)} ${n(x - r * k)} ${n(y - r)} ${n(x)} ${n(y - r)}S${n(x + r)} ${n(m - h * k)} ${n(x + r)} ${n(m)} ${n(x + r * k)} ${n(m + h)} ${n(x)} ${n(m + h)} ${n(x - r)} ${n(m + h * k)} ${n(x - r)} ${n(m)}z`;
  };
  return P(at(0), deep) + P(at(edge), base);
};
/** A true circle with a deeper lower edge. */
export const ball = (x, y, r, base, deep, edge = 3) => pebble(x, y, r, base, deep, edge, 0.552);
/** A heart, `w` px wide, with its middle at x, y. */
export const heart = (x, y, w, fill) => {
  const s = w / 54;
  return P(`M${n(x)} ${n(y - 18 * s)}${rel('c-2.5-4-7-6.5-12-6.5c-8 0-15 6.5-15 16c0 15.5 18.5 27.5 24 32q3 2.4 6 0c5.5-4.5 24-16.5 24-32c0-9.5-7-16-15-16c-5 0-9.5 2.5-12 6.5z', s)}`, fill);
};
const starPoints = (x, y, R_, inner, points, from = -90) => Array.from({ length: points * 2 }, (_, i) => {
  const a = ((from + (i * 180) / points) * Math.PI) / 180, r = i % 2 ? inner : R_;
  return [x + r * Math.cos(a), y + r * Math.sin(a)];
});
export const poly = (pts) => 'M' + pts.map(([x, y]) => n(x) + ' ' + n(y)).join('L') + 'z';
/** A star with soft points. R is out to its tips. */
export const star = (x, y, R_, fill, { points = 5, inner = 0.55, soft = 0.2, from = -90 } = {}) => {
  const w = R_ * soft, r = R_ - w / 2;
  return w ? PS(poly(starPoints(x, y, r, r * inner, points, from)), fill, w) : P(poly(starPoints(x, y, r, r * inner, points, from)), fill);
};
/** A four-pointed sparkle with curved sides. */
export const sparkle = (x, y, r, fill) => P(`M${n(x)} ${n(y - r)}${rel('c1.2 6.5 3.5 8.8 10 10c-6.5 1.2-8.8 3.5-10 10c-1.2-6.5-3.5-8.8-10-10c6.5-1.2 8.8-3.5 10-10z', r / 10)}`, fill);
/** A drop of water, `h` px tall, its middle at x, y. */
export const drop = (x, y, h, fill, deg = 0) => {
  const s = h / 20, d = `M${n(x)} ${n(y - 10 * s)}${rel('c2 4 6.5 8 6.5 13c0 4-3 7-6.5 7s-6.5-3-6.5-7c0-5 4.5-9 6.5-13z', s)}`;
  return deg ? `<g transform="rotate(${deg} ${n(x)} ${n(y)})">${P(d, fill)}</g>` : P(d, fill);
};
/** Short lines that show movement or sound. */
export const marks = (d, colour = 'blue', w = 3) => S(d, colour, w);

/* ---------- Faces ---------- */
// The face is 58 px across. Eyes stand on y 27, 10 px each side of the middle; the mouth is centred on y 41.
const pair = (f) => f(22, -1) + f(42, 1);
export const EYES = {
  oval: () => pair((x) => E(x, 27, 3.8, 5.4, 'ink')),
  big: () => pair((x) => E(x, 26, 4.3, 6.2, 'ink')),
  dot: () => pair((x) => E(x, 27.5, 3.3, 3.8, 'ink')),
  happy: () => S('M15.5 28.5q6-8.5 12 0M36.5 28.5q6-8.5 12 0', 'ink', 3.4),
  shut: () => S('M15.5 26q6 6.5 12 0M36.5 26q6 6.5 12 0', 'ink', 3.2),
  squint: () => S('M16 21.5l9.5 5.2-9.5 5.2M48 21.5l-9.5 5.2 9.5 5.2', 'ink', 3.4),
  flat: () => S('M16 27.5h11M37 27.5h11', 'ink', 3.4),
  wink: () => E(22, 27, 3.8, 5.4, 'ink') + S('M36.5 28q6-7 12 0', 'ink', 3.4),
  hearts: () => pair((x, s) => put(x + s, 25.5, 1, 8 * s, heart(32, 32, 18, 'red'))),
  /** Half closed, looking to the side. */
  lids: () => pair((x) => P(`M${x - 5} 24.5h11.5a5.75 5.75 0 0 1-10.5 3z`, 'ink')) + S('M15.5 24h13M35.5 24h13', 'ink', 2.8),
  /** Whites with the pupils looking somewhere. */
  wide: (dx = 0, dy = 0, r = 7.4) => pair((x) => O(x, 26, r, 'cream') + O(x + dx, 26 + dy, 3.5, 'ink')),
  /** Wet eyes: two lights in each. */
  pleading: () => pair((x) => E(x, 28.5, 7, 7.8, 'ink') + O(x - 2, 25.5, 2.7, 'cream') + O(x + 2.5, 31.5, 1.5, 'cream')),
};
const openMouth = 'M19.5 35.5h25a2.8 2.8 0 0 1 2.8 3.2c-1.3 8.2-7.3 13.3-15.3 13.3s-14-5.1-15.3-13.3a2.8 2.8 0 0 1 2.8-3.2z';
const tongue = P('M22.5 48.3c2-3.3 5.5-5 9.5-5s7.5 1.7 9.5 5c-2.5 2.4-5.7 3.7-9.5 3.7s-7-1.3-9.5-3.7z', 'pink');
const topTeeth = P('M20.5 35.5h23l-.7 3a2.6 2.6 0 0 1-2.5 2h-16.6a2.6 2.6 0 0 1-2.5-2z', 'cream');
export const MOUTHS = {
  smile: () => S('M20.5 38.5q11.5 11.5 23 0', 'ink', 3.4),
  soft: () => S('M23 40.5q9 7 18 0', 'ink', 3.4),
  grin: () => P(openMouth, 'wine') + tongue + topTeeth,
  laugh: () => P(openMouth, 'wine') + tongue,
  /** All teeth. */
  beam: () => P('M19 36h26a2.5 2.5 0 0 1 2.5 2.7c-.8 7-6.5 11.8-15.5 11.8s-14.7-4.8-15.5-11.8a2.5 2.5 0 0 1 2.5-2.7z', 'ink') + P('M20.5 38.5h23c-.3 1.5-.9 2.7-1.7 3.8h-19.6c-.8-1.1-1.4-2.3-1.7-3.8zM25 44.8h14c-1.9 1.1-4.3 1.7-7 1.7s-5.1-.6-7-1.7z', 'cream'),
  flat: () => S('M23 42.5h18', 'ink', 3.4),
  sad: () => S('M22.5 45.5q9.5-8.5 19 0', 'ink', 3.4),
  smirk: () => S('M23.5 43.5c7 1.5 15 .5 19.5-6', 'ink', 3.4),
  skew: () => S('M24 44.5c5-3 11-4 17-3', 'ink', 3.4),
  oh: (rx = 5, ry = 6) => E(32, 44, rx, ry, 'wine'),
  wail: () => P('M32 37c8 0 12.5 5 12.5 11c0 2.8-2 4-4 4h-17c-2 0-4-1.2-4-4c0-6 4.5-11 12.5-11z', 'wine') + P('M24 52c.8-3.7 4-6 8-6s7.2 2.3 8 6z', 'pink'),
  kiss: () => S('M29.5 37.5c6-1 6.5 4.5 1.5 4.7c6 .1 5 6.3-1.5 5.3', 'ink', 3),
  /** A smile with the tongue out. */
  tongue: () => S('M20 38q12 10 24 0', 'ink', 3.4) + P('M28 43h11.5v5.5a5.75 5.75 0 0 1-11.5 0z', 'red') ,
};
export const BROWS = {
  up: () => S('M16.5 16.5q5-4 10-2M37.5 14.5q5-2 10 2', 'brown.d', 2.8),
  worried: () => S('M15.5 19.5q5.5-.8 9.5-5M39 14.5q4 4.2 9.5 5', 'brown.d', 2.8),
  cross: () => S('M14.5 17.5l11 5.5M49.5 17.5l-11 5.5', 'ink', 3.4),
};
export const cheeks = (colour = 'blush', y = 37.5) => E(13.5, y, 4.6, 3.2, colour) + E(50.5, y, 4.6, 3.2, colour);
/** A face. `skin` is a colour family's name; `shift` moves the features, `tilt` turns them; `on` is drawn last. */
export const face = ({ eyes = '', mouth = '', brows = '', cheek = false, skin = 'honey', shift, tilt, under = '', on = '' } = {}) => {
  const part = (set, v) => (Array.isArray(v) ? v.map((x) => part(set, x)).join('') : set[v] ? set[v]() : v);
  let f = (cheek ? cheeks(cheek === true ? undefined : cheek) : '') + part(BROWS, brows) + part(EYES, eyes) + part(MOUTHS, mouth);
  if (shift || tilt) f = `<g transform="${shift ? `translate(${shift.join(' ')})` : ''}${tilt ? `rotate(${tilt} 32 32)` : ''}">${f}</g>`;
  return under + pebble(32, 32, 29, skin, skin + '.d') + f + on;
};
/** Something in front of a thing of its own colour gets a thin edge in the deep tone, as our app icons do: the
 * same drawing twice, first in the deep tone with every line `edge` px wider on each side. */
export const edged = (draw, [base, deep], edge = 1.9) => draw(deep, edge * 2) + draw(base, 0);
/** A drawing with a deeper lower edge: itself in the deep tone a little lower, then in its own. */
export const lifted = (draw, [base, deep], by = 2.2) => move(0, by, draw(deep, 0)) + draw(base, 0);

/* ---------- Hands ---------- */
// Each takes a colour and how much wider to draw its lines (for `edged`), and stands upright around 32, 32.
/** An open palm, fingers up and a little apart, thumb to the left. */
export const palm = (c, w = 0) => PS('M21 34l-3-16.5M30 31l-.5-20M39 32l2.5-18.5M46.5 36l5.5-14M20 47l-9.5-9M20 34h28l-1 9c-1 7-6 11-13 11s-12-3-14-9z', c, 8.2 + w);
/** A flat hand, fingers together, thumb to the right. */
export const flat = (c, w = 0) => PS('M19 34v-15M27 32v-20M35 32v-19.5M43 34v-14M44 46l9.5-9M19 33h24l1.5 11c-1.5 7-6 10.5-13 10.5s-11-4-12.5-11z', c, 8.4 + w);
export const flatLines = (deep) => S('M23 21v10.5M31 17v14M39 20.5v11', deep, 1.9);
/** A sleeve's end, for a hand that shows its wrist. */
export const cuff = (x, y, w, h, colour = 'teal', deg = 0) => R(x, y, w, h, 3, colour, deg);

/* ---------- People ---------- */
// Head and shoulders on 64 x 64: the head's middle is 32, 25. Hair goes behind (`back`) and in front (`front`) of it.
export const HAIR = {
  long: (c, d) => ({ back: P('M15.5 27c-1-14 6-22.5 16.5-22.5s17.5 8.5 16.5 22.5c-.3 6 1.5 11 4 15c-6 4.5-35 4.5-41 0c2.5-4 4.3-9 4-15z', d), front: P('M18.5 25c-1.5-11.5 4-19 13.5-19s15 7.5 13.5 19c-6-1-11.5-4.5-14.5-9.5c-2 4.5-6.5 8.5-12.5 9.5z', c) }),
  short: (c, d) => ({ back: P('M17 27c-3-13 2.5-22 15-22s18 9 15 22z', d), front: P('M18 24c-3-11 2-19.5 11-19.5c3 0 5 .5 7 1.5c8 0 12 8 10 18c-1.5-1-2.5-3-3-6c-6 1.5-15.5 1-21-2.5c0 3.5-1.5 6.5-4 8.5z', c) }),
  bob: (c, d) => ({ back: P('M14 32c-2-17 5.5-27 18-27s20 10 18 27c-.5 3-3 5-6 5h-24c-3 0-5.5-2-6-5z', d), front: P('M18 26c-1.5-12 4-19.5 14-19.5s15.5 7.5 14 19.5c-1-4.5-2.5-7-5-9.5c-6 2-14 2-18 0c-2.5 2.5-4 5-5 9.5z', c) }),
  bunches: (c, d) => ({ back: O(14, 30, 6, d) + O(50, 30, 6, d) + P('M17 27c-3-13 2.5-22 15-22s18 9 15 22z', d), front: P('M18.5 24c-1.5-11 4-18 13.5-18s15 7 13.5 18c-7-1-12-4-13.5-9c-1.5 5-6.5 8-13.5 9z', c) }),
};
export const person = ({ skin = SKINS.honey, hair = 'short', colour = 'brown', top = 'teal', collar = '', over = '' } = {}) => {
  const [b, d] = skin, h = HAIR[hair](colour, colour + '.d');
  return h.back + P('M8 61c0-13 7-19.5 24-19.5s24 6.5 24 19.5z', top) + P('M25.5 36h13v6c0 3.8-2.8 6-6.5 6s-6.5-2.2-6.5-6z', d) + collar
    + O(18.5, 27, 3, d) + O(45.5, 27, 3, d) + P('M18.5 24c0-9 5-14 13.5-14s13.5 5 13.5 14c0 9.5-5.5 16-13.5 16s-13.5-6.5-13.5-16z', b)
    + h.front + E(26.5, 26.5, 1.9, 2.6, 'ink') + E(37.5, 26.5, 1.9, 2.6, 'ink') + S('M28 32.5q4 3.5 8 0', 'ink', 2) + over;
};

/* ---------- Flags ---------- */
// A flag is drawn flat, 58 x 40 from 0, 0, out of polygons. The kit cuts it to a rectangle with soft corners and
// bends it into one gentle wave.
const FW = 58, FH = 40, WAVE = 2.4, TURN = (2 * Math.PI) / FW;
const lift = (x) => -WAVE * Math.sin(x * TURN);
const slope = (x) => -WAVE * TURN * Math.cos(x * TURN);
const frame = (() => {
  const r = 4.5, out = [];
  for (const [cx, cy, from] of [[r, r, 180], [FW - r, r, 270], [FW - r, FH - r, 0], [r, FH - r, 90]])
    for (let i = 0; i < 6; i++) { const a = ((from + i * 18) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
})();
const cut = (pts) => {
  let o = pts;
  frame.forEach(([ax, ay], i) => {
    const [bx, by] = frame[(i + 1) % frame.length];
    const side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const next = [];
    o.forEach((q, j) => {
      const p = o[(j + o.length - 1) % o.length], sp = side(p), sq = side(q);
      if (sp >= 0 !== sq >= 0) { const t = sp / (sp - sq); next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
      if (sq >= 0) next.push(q);
    });
    o = next;
  });
  return o;
};
const wave = (pts) => {
  const at = ([x, y]) => n(3 + x) + ' ' + n(12 + y + lift(x));
  return 'M' + at(pts[0]) + pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1], steps = Math.max(1, Math.round(Math.abs(dx) / 20));
    if (i === pts.length - 1 && Math.abs(dx) < 4) return '';
    if (Math.abs(dx) < 4) return 'L' + at(q);
    return Array.from({ length: steps }, (_, k) => {
      const a = [p[0] + (dx * k) / steps, p[1] + (dy * k) / steps], b = [p[0] + (dx * (k + 1)) / steps, p[1] + (dy * (k + 1)) / steps], h = dx / steps / 3, v = dy / steps / 3;
      return `C${n(3 + a[0] + h)} ${n(12 + a[1] + lift(a[0]) + v + h * slope(a[0]))} ${n(3 + b[0] - h)} ${n(12 + b[1] + lift(b[0]) - v - h * slope(b[0]))} ${at(b)}`;
    }).join('');
  }).join('') + 'z';
};
/** A flag from its field colour and its parts. */
export const flag = (field, ...parts) => P(wave(frame), field) + parts.flat().join('')
  + `<path d="${wave(cut([[43, 0], [52, 0], [50, 40], [41, 40]]))}" fill="${COLOURS.ink}" opacity=".08"/>`;
/** A polygon on a flag. */
export const on = (pts, fill) => P(wave(cut(pts)), fill);
export const bar = (x, y, w, h, fill) => on([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill);
/** A small drawing on a flag, its own 0, 0 put at x, y and leaning with the cloth there. */
export const badge = (x, y, ...parts) => `<g transform="matrix(1 ${n(slope(x))} 0 1 ${n(3 + x)} ${n(12 + y + lift(x))})">${parts.flat().join('')}</g>`;
