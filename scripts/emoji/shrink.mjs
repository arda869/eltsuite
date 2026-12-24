// Makes a drawing's SVG small without changing how it looks: turns and sizes are worked into the numbers, paths
// are written from point to point with one decimal place (under a fifth of a pixel at 96 px), and neighbours drawn the
// same way become one path.
const r1 = (v) => Math.round(v * 10) / 10;
const text = (v) => String(r1(v) || 0).replace(/^(-?)0\./, '$1.');
const COUNT = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** A path as absolute commands, moved by the matrix m. Lines across and down become plain lines. */
function parse(d, m = [1, 0, 0, 1, 0, 0]) {
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const size = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), mirrored = m[0] * m[3] - m[1] * m[2] < 0;
  const out = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const nums = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number), k = COUNT[letter.toLowerCase()], own = letter === letter.toLowerCase();
    let kind = letter.toLowerCase();
    if (kind === 'z') { out.push(['z']); x = sx; y = sy; continue; }
    if (!nums.length || nums.length % k) throw new Error('Not a path: ' + d);
    for (let i = 0; i < nums.length; i += k) {
      const a = nums.slice(i, i + k), ox = own ? x : 0, oy = own ? y : 0;
      if (kind === 'a') {
        if (a[0] !== a[1]) throw new Error('Arcs are round here: ' + d);
        x = ox + a[5]; y = oy + a[6];
        out.push(['a', a[0] * size, a[3], mirrored ? 1 - a[4] : a[4], ...at(x, y)]);
        continue;
      }
      const pts = kind === 'h' ? [[ox + a[0], y]] : kind === 'v' ? [[x, oy + a[0]]] : Array.from({ length: k / 2 }, (_, j) => [ox + a[2 * j], oy + a[2 * j + 1]]);
      [x, y] = pts.at(-1);
      if (kind === 'm') { sx = x; sy = y; }
      out.push([kind === 'h' || kind === 'v' ? 'l' : kind, ...pts.flatMap(([px, py]) => at(px, py))]);
      if (kind === 'm') kind = 'l';
    }
  }
  return out;
}
function write(cmds) {
  let s = '', last = '', x = 0, y = 0, sx = 0, sy = 0;
  const put = (letter, values) => {
    if (letter !== last && !(last === 'm' && letter === 'l')) s += letter;
    else if (letter === 'm') s += letter;
    last = letter;
    for (const v of values) s += (/[a-zA-Z]$/.test(s) || v[0] === '-' || (v[0] === '.' && /\.\d+$/.test(s)) ? '' : ' ') + v;
  };
  cmds.forEach((c) => {
    if (c[0] === 'z') { s += 'z'; last = 'z'; x = sx; y = sy; return; }
    const ex = r1(c.at(-2)), ey = r1(c.at(-1)), dx = text(ex - x), dy = text(ey - y);
    if (c[0] === 'm') { put('m', [dx, dy]); sx = ex; sy = ey; }
    else if (c[0] === 'a') put('a', [text(c[1]), text(c[1]), '0', String(c[2]), String(c[3]), dx, dy]);
    else if (c[0] === 'l') { if (dy === '0' && dx !== '0') put('h', [dx]); else if (dx === '0' && dy !== '0') put('v', [dy]); else if (dx !== '0' || dy !== '0') put('l', [dx, dy]); }
    else put(c[0], c.slice(1).map((v, j) => text(v - (j % 2 ? y : x))));
    x = ex; y = ey;
  });
  return s;
}
/** Which way round a single closed shape goes, or 0 when that can't be said. */
function way(cmds) {
  if (cmds.filter((c) => c[0] === 'm').length > 1) return 0;
  const pts = cmds.flatMap((c) => (c[0] === 'z' ? [] : c[0] === 'a' ? [[c[4], c[5]]] : Array.from({ length: (c.length - 1) / 2 }, (_, j) => [c[1 + 2 * j], c[2 + 2 * j]])));
  return Math.sign(pts.reduce((a, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + x * v - u * y; }, 0));
}

const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
function matrix(t) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, f, args] of t.matchAll(/(\w+)\(([^)]+)\)/g)) {
    const a = args.trim().split(/[\s,]+/).map(Number);
    if (f === 'matrix') m = times(m, a);
    else if (f === 'translate') m = times(m, [1, 0, 0, 1, a[0], a[1] ?? 0]);
    else if (f === 'scale') m = times(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0]);
    else if (f === 'rotate') { const c = Math.cos((a[0] * Math.PI) / 180), s = Math.sin((a[0] * Math.PI) / 180), [x, y] = [a[1] ?? 0, a[2] ?? 0]; m = times(times(times(m, [1, 0, 0, 1, x, y]), [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -x, -y]); }
    else throw new Error('Unknown transform ' + t);
  }
  return m;
}
const attrs = (s) => Object.fromEntries([...s.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
const tag = (name, a) => `<${name}${Object.entries(a).map(([k, v]) => ` ${k}="${v}"`).join('')}/>`;
const num = (v) => Number(v ?? 0);

/** One shape, moved. A box that would end up on a slant, or an oval, keeps a turn of its own. */
function moved(name, a, m) {
  if (a.transform) { m = times(m, matrix(a.transform)); a = { ...a }; delete a.transform; }
  const size = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const o = { ...a };
  if (a['stroke-width']) o['stroke-width'] = num(a['stroke-width']) * size;
  if (name === 'path') return [name, { ...o, d: parse(a.d, m) }];
  const deg = (Math.atan2(m[1], m[0]) * 180) / Math.PI, mirrored = m[0] * m[3] - m[1] * m[2] < 0;
  // A mirrored box or oval looks the same as one turned the other way.
  const lean = mirrored ? (Math.atan2(-m[1], -m[0]) * 180) / Math.PI : deg, flat = Math.abs(lean % 180) < 0.05 || Math.abs(Math.abs(lean % 180) - 180) < 0.05;
  if (name === 'rect') {
    const w = num(a.width) * size, h = num(a.height) * size, [cx, cy] = at(num(a.x) + num(a.width) / 2, num(a.y) + num(a.height) / 2);
    return [name, { ...o, x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: num(a.rx) * size, ...(flat ? {} : { transform: `rotate(${text(lean)} ${text(cx)} ${text(cy)})` }) }];
  }
  const [cx, cy] = at(num(a.cx), num(a.cy));
  if (name === 'circle') return [name, { ...o, cx, cy, r: num(a.r) * size }];
  return [name, { ...o, cx, cy, rx: num(a.rx) * size, ry: num(a.ry) * size, ...(flat ? {} : { transform: `rotate(${text(lean)} ${text(cx)} ${text(cy)})` }) }];
}

export function shrink(svg) {
  if (svg.replace(/<[^>]+>/g, '').trim()) throw new Error('Words in a drawing: ' + svg.replace(/<[^>]+>/g, ''));
  // Every shape in order, with its place worked out.
  const shapes = [], stack = [[1, 0, 0, 1, 0, 0]];
  for (const [, close, name, rest] of svg.matchAll(/<(\/?)(\w+)([^>]*?)\/?>/g)) {
    if (name === 'g') { if (close) stack.pop(); else stack.push(times(stack.at(-1), matrix(attrs(rest).transform ?? ''))); continue; }
    if (!['path', 'circle', 'ellipse', 'rect'].includes(name)) throw new Error('Not used in our emoji: ' + name);
    shapes.push(moved(name, attrs(rest), stack.at(-1)));
  }
  // A leaning flag badge is the one thing that is not only moved, turned and sized; circles there stay round.
  const done = [];
  for (const [name, a] of shapes) {
    for (const k of Object.keys(a)) if (typeof a[k] === 'number') a[k] = text(a[k]);
    for (const k of ['x', 'y', 'rx']) if (name === 'rect' && a[k] === '0') delete a[k];
    const before = done.at(-1), key = JSON.stringify({ ...a, d: 0 });
    if (name === 'path' && before?.key === key && (a.fill === 'none' || (way(a.d) && way(a.d) === before.way))) { before.a.d.push(...a.d); continue; }
    done.push({ name, a, key, way: name === 'path' ? way(a.d) : 0 });
  }
  let s = done.map(({ name, a }) => tag(name, name === 'path' ? { ...a, d: write(a.d) } : a)).join('').replace(/#([\da-f])\1([\da-f])\2([\da-f])\3\b/g, '#$1$2$3');
  const round = ' stroke-linecap="round" stroke-linejoin="round"';
  if (s.split(round).length > 2) s = `<g${round}>${s.replaceAll(round, '')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${s}</svg>`;
}
