import { C, clamp, ease, scatter, tilt, type Cutter, type Sheet } from '../../minigames/flat/sheet';
import { cellId } from '../gridgame/sentences';
import type { GridApi } from '../gridgame/three/boards';
import { WHICH, type LineView, type Which } from '../gridgame/three/view';
import { drop, PaperBoards, Since, type PaperBoard, type PaperGrid } from './boards';

// Secret picture in the simple look: two frames on the wall of a paper gallery, each covered with small sheets of paper. The sheet of
// every square that has been said comes off, and a strip of coloured paper joins them. When the picture is finished the others fall too.

const DYE: Record<Which, { thread: string; dark: string; under: string; fill: string }> = { mine: { thread: C.teal, dark: C.pine, under: '#8fcdd6', fill: C.yellow }, theirs: { thread: C.red, dark: C.rust, under: '#f7bba5', fill: C.yellow } };
type XY = [number, number];
export function wallOfPaper(s: Sheet<GridApi>): PaperGrid {
  const { api } = s, { calm } = api, b = new PaperBoards(api), off = new Map<string, number>(), done: Record<Which, number> = { mine: -1, theirs: -1 }, grown: Record<Which, { n: number; q: number }> = { mine: { n: 0, q: 9 }, theirs: { n: 0, q: 9 } }, marks = new Since<{ on: Which; cell: string }>();
  let news = '', first = true, t = 0;

  const gallery = (c: Cutter) => {
    const { w, h } = s, { l } = b; if (!l) return; const u = clamp(w / 1200, 0.45, 1), wide = 46 * Math.max(u, 0.7), foot = l.how === 'wide' ? h - 58 : h - 34; c.fill('#cdbdea'); for (let x = 0, i = 0; x < w; x += wide, i++) if (i % 2) c.rect(x, -10, wide, h + 20, '#c5b3e4', 0, 0);
    c.rect(-10, foot, w + 20, h, C.kraft, 0, 0).rect(-10, foot - 13, w + 20, 16, C.cream, 0, 1); for (let i = 0; i < 9; i++) c.strip((g) => { const x = (i + 0.5) * (w / 9); g.moveTo(x, foot + 5); g.lineTo(w / 2 + (x - w / 2) * 1.25, h + 10); }, '#c9a172', 2, 0);
    const pot = (x: number, y: number, k: number, d: string) => c.at(x, y, () => { for (const [a, z, e] of [[-0.75, 74, C.wood], [0.72, 78, C.wood], [-0.32, 98, C.deep], [0.34, 94, C.leaf], [0, 108, C.wood]] as const) c.at(0, -40, () => c.cut((g) => { g.moveTo(0, 0); g.quadraticCurveTo(-22, -z * 0.55, 0, -z); g.quadraticCurveTo(22, -z * 0.55, 0, 0); }, e, 1).strip((g) => { g.moveTo(0, -4); g.lineTo(0, -z * 0.8); }, C.moss, 2, 0), { turn: a }); c.poly([[-32, -50], [32, -50], [23, 4], [-23, 4]], d, 2).rect(-37, -58, 74, 17, C.brick, 4, 1); }, { size: k });
    if (l.how === 'wide' && !b.v?.even) { if (l.side.x > 112 * u) pot(52 * u + 6, h - 20, 0.86 * u, C.clay); const x = l.big.x + l.big.w + (l.acts.x - l.big.x - l.big.w) / 2; if (l.acts.x - l.big.x - l.big.w > 90) pot(x, h - 20, 0.7 * u, C.yellow); }
    // Paper flags along the top.
    const y0 = l.how === 'wide' ? 4 : 2, n = Math.max(6, Math.round(w / (72 * Math.max(u, 0.6)))), z = w / n, sag = (x: number) => y0 + Math.sin((x / w) * Math.PI * 2 - 0.4) * 5 + 4; c.strip((g) => { for (let x = -10; x <= w + 10; x += 20) g[x < 0 ? 'moveTo' : 'lineTo'](x, sag(x)); }, C.cream, 2.4, 1); for (let i = 0; i < n; i++) { const x = (i + 0.5) * z, y = sag(x); c.poly([[x - z * 0.27, y], [x + z * 0.27, y], [x, y + z * 0.5]], [C.red, C.yellow, C.teal, C.peach, C.wood][i % 5], 1); }
  };
  /** The frame, and the sheet that is under the small ones. */
  const frame = (w: Which, p: PaperBoard) => { const { rows, cols } = b.v!, W = p.cw * cols, H = p.ch * rows, m = clamp(p.cw * 0.14, 4, 8); return s.piece(`frame|${w}|${rows}x${cols}|${Math.round(W)}`, [-W / 2 - m, -H / 2 - m, W / 2 + m, H / 2 + m], (c) => { c.rect(-W / 2 - m, -H / 2 - m, W + m * 2, H + m * 2, C.brick, m * 0.8, 3).rect(-W / 2 - m * 0.45, -H / 2 - m * 0.45, W + m * 0.9, H + m * 0.9, C.clay, m * 0.4, 0).rect(-W / 2, -H / 2, W, H, DYE[w].under, 2, 0); }); };
  const sheet = (p: PaperBoard, n: number) => { const g = Math.max(1, p.cw * 0.03); return s.piece(`tile|${n}|${Math.round(p.cw * 4)}`, [-p.cw / 2, -p.ch / 2, p.cw / 2, p.ch / 2], (c) => c.rect(-p.cw / 2 + g / 2, -p.ch / 2 + g / 2, p.cw - g, p.ch - g, n ? '#fbf1df' : C.cream, p.cw * 0.07, 1).disc(0, 0, Math.max(1.1, p.cw * 0.045), '#b8ab94', 0)); };
  const knot = (w: Which, p: PaperBoard) => { const r = p.cw * 0.2; return s.piece(`knot|${w}|${Math.round(p.cw * 4)}`, [-r, -r, r, r], (c) => c.disc(0, 0, r, DYE[w].dark, 1).disc(0, 0, r * 0.5, C.cream, 0)); };
  const around = (p: PaperBoard) => s.piece(`pick|${Math.round(p.cw)}`, [-p.cw / 2, -p.ch / 2, p.cw / 2, p.ch / 2], (c) => c.strip((g) => g.roundRect(-p.cw * 0.45, -p.ch * 0.45, p.cw * 0.9, p.ch * 0.9, p.cw * 0.1), C.yellow, p.cw * 0.11, 2));
  /** A strip of paper along these points, with the shadow it throws. */
  const strip = (at: XY[], colour: string, wide: number, dash?: number[]) => {
    if (at.length < 2) return; const { g } = s, path = () => { g.beginPath(); at.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); }; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash ?? []);
    if (!dash) for (const [d, a] of [[3.2, 0.1], [1.2, 0.13]]) { g.save(); g.translate(0, wide * 0.24); path(); g.strokeStyle = `rgba(43,33,24,${a})`; g.lineWidth = wide + d; g.stroke(); g.restore(); } path(); g.strokeStyle = colour; g.lineWidth = wide; g.stroke(); g.setLineDash([]);
  };
  const lines = (w: Which, l: LineView, p: PaperBoard) => {
    const { rows, foot } = b.v!, { g } = s, z = p.cw * p.size, thick = Math.max(2.4, z * 0.17), at = l.cells.map((c) => b.cell(c, p)), rest = l.guide.map((c) => b.cell(c, p)), dye = DYE[w], end = done[w], k = grown[w];
    if (rest.length > at.length) { strip(rest.slice(Math.max(0, at.length - 1)), '#7a8794', Math.max(1.6, z * 0.06), [z * 0.12, z * 0.16]); for (const [x, y] of rest.slice(at.length)) { g.fillStyle = '#7a8794'; g.beginPath(); g.arc(x, y, z * 0.08, 0, 6.2832); g.fill(); } }
    const draw = () => {
      // A picture that ends where it began is a shape, and has its own paper.
      if (end > 0.1 && at.length > 3 && l.cells[0] === l.cells[l.cells.length - 1]) { g.globalAlpha = calm ? 1 : ease((end - 0.1) / 0.5); g.fillStyle = dye.fill; g.beginPath(); at.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.globalAlpha = 1; }
      const grow = calm || k.q > 0.45 || at.length < 2 ? 1 : ease(k.q / 0.45), path = at.slice(); if (grow < 1) { const [a, c] = path.slice(-2); path[path.length - 1] = [a[0] + (c[0] - a[0]) * grow, a[1] + (c[1] - a[1]) * grow]; } strip(path, dye.thread, thick);
      if (l.done && end > 0.3) for (const m of l.more) strip(m.split(' ').map((q) => { const [a, c] = q.split(',').map(Number); return [p.x + (a + 0.5) * p.cw * p.size, p.y + ((foot ? rows - 1 - c : c) + 0.5) * p.ch * p.size] as XY; }), C.ink, thick * 0.6);
      if (!l.done) new Set(l.cells).forEach((c) => { const [x, y] = b.cell(c, p), last = c === l.cells[l.cells.length - 1]; s.put(knot(w, p), x, y, { size: p.size * (last ? drop(k.q - 0.12, calm, 0.3) : 1) }); });
    };
    if (end >= 0 && !calm) { const e = clamp(end / 0.8, 0, 1), X = p.x + p.w / 2, Y = p.y + p.h / 2; g.save(); g.translate(X, Y - Math.sin(ease(e) * Math.PI) * p.h * 0.03); g.rotate(Math.sin(t * 1.1) * 0.012 * e); g.scale(1 + 0.05 * Math.sin(ease(e) * Math.PI), 1 + 0.05 * Math.sin(ease(e) * Math.PI)); g.translate(-X, -Y); draw(); g.restore(); } else draw();
  };

  return {
    lay: (l) => { b.lay(l); },
    show: (v) => {
      const was = b.v, size = !was || was.rows !== v.rows || was.cols !== v.cols; b.v = v; if (size) { off.clear(); b.seat(true); } else if (was.big !== v.big || !!was.even !== !!v.even) b.seat(false);
      for (const w of WHICH) {
        const l = v.lines![w]; if (l.done && done[w] < 0) done[w] = first ? 9 : 0; if (!l.done) done[w] = -1; if (l.cells.length > grown[w].n && !first) grown[w].q = 0; grown[w].n = l.cells.length;
        // The sheets that are off. A new game puts them all back.
        const gone = new Set(l.cells); for (let r = 0; r < v.rows; r++) for (let c = 0; c < v.cols; c++) { const id = cellId(r, c), key = `${w}:${id}`; if (l.done || gone.has(id)) { if (!off.has(key)) off.set(key, first ? 9 : l.done && !gone.has(id) ? -0.1 - scatter(r * 9 + c) * 0.7 : 0); } else off.delete(key); }
      }
      if (v.news && v.news.key !== news) { news = v.news.key; const n = v.news; if (!first) { api.sound(n.is === 'mark' ? 'coin' : n.is === 'wrong' ? 'wrong' : n.is === 'win' || n.is === 'lost' ? 'end' : 'tap'); if (n.is === 'mark' && n.cell) marks.add({ on: n.on, cell: n.cell }); } }
      first = false;
    },
    tick: (dt, now) => {
      const { v, l } = b; if (!v || !l || !v.lines) return; t += dt; b.tick(dt); marks.tick(dt, 1.7); for (const [k, q] of off) if (q < 3) off.set(k, q + dt); for (const w of WHICH) { grown[w].q += dt; if (done[w] >= 0) done[w] += dt; }
      s.scene(`gallery:${s.w}x${s.h}|${Math.round(l.big.x)}|${!!v.even}`, gallery);
      for (const w of [...WHICH].sort((a) => (a === v.big ? 1 : -1))) {
        const p = b.board(w), view = v.lines[w], X = p.x + p.w / 2, z = p.cw * p.size, high = clamp(p.w * 0.07, 12, 26); const { g } = s;
        g.strokeStyle = '#8a7a9f'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X - p.w * 0.16, p.y - 4); g.lineTo(X, p.y - high); g.lineTo(X + p.w * 0.16, p.y - 4); g.stroke(); s.put(s.piece('nail', [-5, -5, 5, 5], (c) => c.disc(0, 0, 4.5, C.gold, 1)), X, p.y - high);
        s.put(frame(w, p), X, p.y + p.h / 2, { size: p.size }); const flying: [number, number, number, number][] = [];
        for (let r = 0; r < v.rows; r++) for (let c = 0; c < v.cols; c++) { const id = cellId(r, c), q = off.get(`${w}:${id}`), [x, y] = b.cell(id, p); if (q === undefined || q < 0) s.put(sheet(p, (r + c) % 2), x, y, { size: p.size }); else if (q < 0.8 && !calm) flying.push([x, y, q, r * 9 + c]); }
        if (!v.lines[w].done) lines(w, view, p);
        // A sheet comes up, turns over and falls.
        for (const [x, y, q, n] of flying) { const k = q / 0.8; s.put(sheet(p, n % 2), x + tilt(n, 1.2) * z * k, y - Math.sin(Math.min(1, k * 1.7) * Math.PI) * z * 0.7 + k * k * z * 2.4, { size: p.size * (1 + Math.sin(k * Math.PI) * 0.25), turn: tilt(n + 3, 1.6) * k, sx: Math.cos(k * 5), alpha: clamp((1 - k) * 3, 0, 1) }); }
        if (v.lines[w].done) lines(w, view, p);
        const beat = calm ? 1 : 1 + 0.12 * Math.sin(now * 5); if (view.next) { const [x, y] = b.cell(view.next, p), r = z * 0.3; g.strokeStyle = C.cream; g.lineWidth = z * 0.15; g.beginPath(); g.arc(x, y, r * beat, 0, 6.2832); g.stroke(); g.strokeStyle = C.rust; g.lineWidth = z * 0.085; g.stroke(); }
        if (view.wrong) { const [x, y] = b.cell(view.wrong, p); s.put(s.piece('no' + Math.round(p.cw), [-p.cw * 0.36, -p.cw * 0.36, p.cw * 0.36, p.cw * 0.36], (c) => { for (const a of [-1, 1]) c.at(0, 0, () => c.rect(-p.cw * 0.34, -p.cw * 0.075, p.cw * 0.68, p.cw * 0.15, a < 0 ? C.rust : C.red, p.cw * 0.03, 1), { turn: a * 0.785 }); }), x, y, { size: p.size, turn: calm ? 0 : Math.sin(t * 9) * 0.1 }); }
        if (w === v.big && v.pick) { const [x, y] = b.cell(v.pick, p); s.put(around(p), x, y, { size: p.size * (calm ? 1 : 1 + 0.03 * Math.sin(now * 4)) }); }
        for (const m of marks.all) if (m.on === w) { const [x, y] = b.cell(m.cell, p); s.bits(x, y, m.q, { n: 12, r: z * 1.6, size: clamp(z * 0.16, 5, 11), seed: m.cell.charCodeAt(0) }); }
        if (done[w] >= 0 && done[w] < 9) s.bits(X, p.y + p.h * 0.4, done[w] - 0.2, { n: 34, r: p.w * 0.8, size: clamp(z * 0.24, 6, 13), seed: w === 'mine' ? 3 : 5 });
      }
    },
  };
}
