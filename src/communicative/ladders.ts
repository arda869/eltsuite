// Snakes and ladders: one grid, with the snakes and ladders lying along its lines, so they never cover a square's
// words. The squares, the jumps and the drawing are all made here, for the board on paper, the screen and the server.

const f = (n: number) => n.toFixed(2);
/** Squares in a row. Short rows keep the words readable; a longer game needs more of them. */
export const laddersCols = (count: number) => count <= 16 ? 4 : count <= 40 ? 5 : count <= 54 ? 6 : count <= 70 ? 7 : count <= 88 ? 8 : 9;
/** The squares from Start at the bottom left, to and fro. up: rows counted from the bottom. */
export function laddersLayout(count: number) {
  const cols = laddersCols(count), rows = Math.ceil(count / cols);
  const cells = Array.from({ length: count }, (_, n) => { const up = Math.floor(n / cols), k = n % cols; return { up, col: up % 2 ? cols - 1 - k : k }; });
  return { rows, cols, cells };
}
type End = { up: number; side: -1 | 1 };
/** A snake or a ladder on line g, between columns g - 1 and g. from: where a counter lands. to: where it goes. */
export type JumpPiece = { kind: 'snake' | 'ladder'; g: number; lo: number; hi: number; from: number; to: number; a: End; b: End };

/** The same snakes and ladders every time for a board of this size. */
export function laddersPieces(count: number): JumpPiece[] {
  const { rows, cols, cells } = laddersLayout(count), at = (up: number, col: number) => cells.findIndex(c => c.up === up && c.col === col);
  const out: JumpPiece[] = [], used = new Set([0, count - 1]);
  const place = (kind: JumpPiece['kind'], lo: number, hi: number, g: number, aSide: number, bSide: number) => {
    const aUp = kind === 'snake' ? hi : lo, bUp = kind === 'snake' ? lo : hi, a = at(aUp, g + aSide), b = at(bUp, g + bSide);
    if (a < 0 || b < 0 || used.has(a) || used.has(b) || (kind === 'snake' ? a <= b : a >= b)) return false;
    if (out.some(t => t.g === g && lo <= t.hi && hi >= t.lo)) return false;
    // A snake's head keeps off the edge of the Finish square: its line doesn't run beside Finish in the head's row.
    if (kind === 'snake' && [at(aUp, g - 1), at(aUp, g)].includes(count - 1)) return false;
    // A head needs its square to itself: no second snake on the line beside it.
    if (kind === 'snake' && out.some(t => Math.abs(t.g - g) === 1 && (t.a.up === aUp || t.b.up === aUp)) && out.some(t => Math.abs(t.g - g) === 1 && t.kind === 'snake')) return false;
    used.add(a); used.add(b);
    out.push({ kind, g, lo, hi, from: a, to: b, a: { up: aUp, side: aSide ? -1 : 1 }, b: { up: bUp, side: bSide ? -1 : 1 } });
    return true;
  };
  const want = (kind: JumpPiece['kind'], most: number, spans: [number, number][], lines: number[]) => {
    const sides = kind === 'snake' ? [[-1, 0], [0, -1], [-1, -1], [0, 0]] : [[-1, 0], [0, -1], [0, 0], [-1, -1]];
    for (const [lo, hi] of spans) {
      if (out.filter(p => p.kind === kind).length >= most) return;
      const g = lines.find(line => line >= 1 && line < cols && sides.some(([a, b]) => place(kind, lo, hi, line, a, b)));
      if (g !== undefined) lines = [...lines.filter(q => q !== g), g];
    }
  };
  const top = rows - 1, many = rows >= 6 ? 3 : rows >= 4 ? 2 : 1, mid = Math.ceil(cols / 2);
  want('snake', many, ([[Math.max(0, top - 3), top], [0, Math.min(2, top - 1)], [Math.max(0, top - 4), top - 2], [1, 3]] as [number, number][]).filter(([l, h]) => h > l), [mid, 1, cols - 1, mid - 1]);
  want('ladder', many, ([[0, 1], [top - 2, top - 1], [1, 3], [2, 3], [top - 3, top - 1], [1, 2]] as [number, number][]).filter(([l, h]) => l >= 0 && h > l && h <= top), [cols - 1, mid + 1, mid - 1, 1, mid]);
  return out;
}

type Point = { x: number; y: number };
const smooth = (pts: Point[]) => { // Catmull-Rom through the points, sampled evenly
  const out: Point[] = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 24; k++) { const t = k / 24, q = (a: number, b: number, c: number, d: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); out.push({ x: q(p0.x, p1.x, p2.x, p3.x), y: q(p0.y, p1.y, p2.y, p3.y) }); } }
  out.push(pts[pts.length - 1]);
  const len = [0]; for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y));
  const L = len[len.length - 1], N = Math.max(40, Math.round(L / .8)); let j = 0;
  return { L, pts: Array.from({ length: N + 1 }, (_, i) => { const d = (L * i) / N; while (j < len.length - 2 && len[j + 1] < d) j++; const t = (d - len[j]) / (len[j + 1] - len[j] || 1); return { x: out[j].x + (out[j + 1].x - out[j].x) * t, y: out[j].y + (out[j + 1].y - out[j].y) * t }; }) };
};
/** A snake down its line of the grid. u: how thick the body is, in mm. */
export function snakeArt(p: JumpPiece, W: number, H: number, rows: number, u: number): string {
  const x = p.g * W, yOf = (up: number) => (rows - 1 - up) * H, s = p.a.side, e = p.b.side;
  const top = yOf(p.a.up), low = yOf(p.b.up), headY = top + u * 1.25;
  const pts = [{ x: x + s * W * .5, y: headY + u * .3 }, { x: x + s * W * .27, y: headY - u * .12 }, { x: x + s * u * .75, y: headY + u * .55 }];
  // down the line, swaying from side to side
  const y0 = headY + u * 2.2, y1 = low + H - u * 2.5, n = Math.max(2, Math.round((y1 - y0) / (u * 3.6)));
  for (let i = 0; i <= n; i++) pts.push({ x: x + (i % 2 ? -1 : 1) * s * u * .3, y: y0 + ((y1 - y0) * i) / n });
  pts.push({ x: x + e * u * .9, y: y1 + u * 1.7 }, { x: x + e * u * 2.3, y: y1 + u * 1.75 }, { x: x + e * u * 2.75, y: y1 + u * .7 });
  const { pts: P, L } = smooth(pts), N = P.length - 1;
  const at = (i: number) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: P[i].x, y: P[i].y, tx: (b.x - a.x) / l, ty: (b.y - a.y) / l }; };
  const half = (k: number) => (u / 2) * (k < .06 ? .74 + .26 * (k / .06) : 1) * Math.min(1, Math.pow((1 - k) / .3, .8) + .03);
  const side = (q: number) => P.map((_, i) => { const a = at(i), h = half(i / N); return `${f(a.x - a.ty * h * q)} ${f(a.y + a.tx * h * q)}`; });
  // The pattern: small diamonds down its back, light enough to print.
  let marks = ''; const mm = N / L, step = u * 1.5 * mm;
  for (let i = u * 2 * mm; i < N * .86; i += step) { const c = Math.round(i), a = at(c), w = half(c / N) * .56, l = Math.round(u * .46 * mm), A = at(Math.max(0, c - l)), B = at(Math.min(N, c + l));
    marks += `<path class="sn-mark" d="M${f(A.x)} ${f(A.y)}L${f(a.x - a.ty * w)} ${f(a.y + a.tx * w)}L${f(B.x)} ${f(B.y)}L${f(a.x + a.ty * w)} ${f(a.y - a.tx * w)}Z"/>`; }
  // The head: drawn facing left at the origin, turned to face away from the body.
  const h0 = at(0), ang = (Math.atan2(-h0.ty, -h0.tx) * 180) / Math.PI, flip = -h0.tx > 0 ? 1 : -1;
  const head = `<g transform="translate(${f(P[0].x)} ${f(P[0].y)}) rotate(${f(ang)}) scale(${f(u)} ${f(u * flip)})">`
    + `<path class="sn-tongue" d="M1.12 .1C1.3 .1 1.4 .02 1.55 .04M1.55 .04L1.75 -.08M1.55 .04L1.74 .17"/>`
    + `<path class="sn-head" d="M-.3 -.37C-.05 -.4 .1 -.62 .48 -.6C.88 -.58 1.2 -.3 1.2 -.02C1.2 .3 .85 .5 .48 .52C.1 .54 -.05 .4 -.3 .37"/>`
    + `<path class="sn-smile" d="M1.17 .08C.98 .24 .78 .28 .6 .22"/><circle class="sn-eye" cx=".52" cy="-.2" r=".15"/><circle class="sn-pupil" cx=".57" cy="-.19" r=".07"/><circle class="sn-pupil" cx="1.02" cy="-.1" r=".035"/></g>`;
  return `<g class="snake"><path class="sn-body" d="M${side(1).join('L')}L${side(-1).reverse().join('L')}Z"/>${marks}${head}</g>`;
}
/** A ladder between two squares. u: how wide it is, in mm. */
export function ladderArt(p: JumpPiece, W: number, H: number, rows: number, u: number): string {
  const x = p.g * W, yOf = (up: number) => (rows - 1 - up) * H, lean = p.a.side === p.b.side ? 0 : 1;
  const ax = x + p.a.side * (lean ? W * .13 : u * .2), bx = x + p.b.side * (lean ? W * .13 : u * .2), ay = yOf(p.a.up) + H * (p.hi - p.lo > 1 ? .5 : .56), by = yOf(p.b.up) + H * (p.hi - p.lo > 1 ? .5 : .42);
  const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux, w = u * .5, r = u * .13;
  const bar = (q: number) => { const P = (d: number, z: number) => `${f(ax + ux * d + nx * (q * w + z))} ${f(ay + uy * d + ny * (q * w + z))}`; return `<path class="lad-rail" d="M${P(0, -r)}L${P(len, -r)}A${f(r)} ${f(r)} 0 0 1 ${P(len, r)}L${P(0, r)}A${f(r)} ${f(r)} 0 0 1 ${P(0, -r)}Z"/>`; };
  const n = Math.max(3, Math.round(len / (u * .78))), rungs = Array.from({ length: n }, (_, i) => { const d = (len * (i + .5)) / n, P = (z: number, o: number) => `${f(ax + ux * (d + o) + nx * z)} ${f(ay + uy * (d + o) + ny * z)}`; return `<path class="lad-rung" d="M${P(-w, -r * .75)}L${P(w, -r * .75)}L${P(w, r * .75)}L${P(-w, r * .75)}Z"/>`; }).join('');
  return `<g class="ladder"><path class="lad-gap" d="M${f(ax - nx * w)} ${f(ay - ny * w)}L${f(bx - nx * w)} ${f(by - ny * w)}L${f(bx + nx * w)} ${f(by + ny * w)}L${f(ax + nx * w)} ${f(ay + ny * w)}Z"/>${rungs}${bar(-1)}${bar(1)}</g>`;
}

export type Clear = { l: number; r: number; t: number; b: number };
/** How far the snakes and ladders reach into each square, in mm, so its words, number and picture keep clear. */
export function laddersClear(count: number, W: number, u: number): Clear[] {
  const { cells } = laddersLayout(count), clear = cells.map(() => ({ l: 0, r: 0, t: 0, b: 0 }));
  for (const p of laddersPieces(count)) for (let up = p.lo; up <= p.hi; up++) for (const side of [-1, 1] as const) {
    const n = cells.findIndex(c => c.up === up && c.col === (side < 0 ? p.g - 1 : p.g)); if (n < 0) continue;
    let need = u * .95;
    if (p.kind === 'snake') { if (n === p.from) clear[n].t = u * 2.35; if (n === p.to) clear[n].b = u * 2; }
    else need = p.a.side !== p.b.side ? (n === p.from || n === p.to ? W * .13 + u * .72 : W * .065 + u * .78) : p.a.side === side ? u * .95 : u * .6;
    const key = side < 0 ? 'r' : 'l'; clear[n][key] = Math.max(clear[n][key], need);
  }
  return clear;
}
/** The grid with its rounded edge, and a small arrow where the way turns up to the next row. Finish has what is left of the last row. */
export function laddersGrid(count: number, W: number, H: number): string {
  const { rows, cols, cells } = laddersLayout(count), right = cols * W, bottom = rows * H, full = count % cols === 0, last = cells[count - 1].col, back = (rows - 1) % 2 === 1;
  const lines = Array.from({ length: rows - 1 }, (_, r) => `<path class="ln" d="M0 ${f((r + 1) * H)}H${f(right)}"/>`);
  for (let c = 1; c < cols; c++) lines.push(`<path class="ln" d="M${f(c * W)} ${f(full || (back ? c > last : c <= last) ? 0 : H)}V${f(bottom)}"/>`);
  for (let n = 1; n < count; n++) if (cells[n].up !== cells[n - 1].up) { const x = (cells[n].col + .5) * W, y = (rows - cells[n].up) * H; lines.push(`<path class="turn" d="M${f(x - 2.1)} ${f(y + 1.1)}L${f(x)} ${f(y - 1.5)}L${f(x + 2.1)} ${f(y + 1.1)}Z"/>`); }
  return `<rect class="edge" x="0" y="0" width="${f(right)}" height="${f(bottom)}" rx="3"/>${lines.join('')}`;
}
/** All the snakes and ladders of a board, ladders under snakes. */
export function laddersArt(count: number, W: number, H: number, u: number): string {
  const { rows } = laddersLayout(count);
  return [...laddersPieces(count)].sort((a, b) => Number(a.kind === 'snake') - Number(b.kind === 'snake')).map(p => p.kind === 'snake' ? snakeArt(p, W, H, rows, u) : ladderArt(p, W, H, rows, u * .98)).join('');
}
