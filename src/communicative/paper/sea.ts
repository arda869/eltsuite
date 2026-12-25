import { C, clamp, DYES, ease, scatter, tilt, type Cutter, type Sheet } from '../../minigames/flat/sheet';
import { cellAt } from '../gridgame/sentences';
import type { GridApi } from '../gridgame/three/boards';
import { WHICH, type Which } from '../gridgame/three/view';
import { drop, PaperBoards, Since, type PaperBoard, type PaperGrid } from './boards';

// Battleships in the simple look: waves of blue paper with an island or two, and on them two sheets of lighter sea with paper boats.
// A shot that lands in the water leaves a ring, a hit leaves a flame, and a boat that sinks lies under the water.

type Boat = { x: number; y: number; turn: number; dip: number; q: number };
export function seaOfPaper(s: Sheet<GridApi>): PaperGrid {
  const { api } = s, { calm } = api, b = new PaperBoards(api), boats = new Map<string, Boat>(), marks = new Map<string, number>(), flown: Record<Which, { cell: string; k: number; gone: number } | null> = { mine: null, theirs: null }, splashes = new Since<{ on: Which; cell: string; hit: boolean }>();
  let news = '', first = true, won = 9, t = 0;

  const ocean = (c: Cutter) => {
    const { w, h } = s, u = clamp(w / 1200, 0.42, 1.05); c.fill('#a5dbe0');
    // Waves, one sheet behind the other, darker towards you.
    const n = Math.ceil(h / (74 * Math.max(u, 0.7))) + 1, dye = ['#93d0d9', '#7fc4d0', '#6bb6c6', '#58a7ba', '#4b9bb0', '#4090a6'];
    for (let i = 0; i < n; i++) { const y = 26 + i * (h / (n - 1)), z = 62 * Math.max(u, 0.62); c.cut((g) => { g.moveTo(-60, h + 60); g.lineTo(-60, y); for (let x = -60 - (i % 2) * z * 0.5; x < w + z; x += z) g.quadraticCurveTo(x + z / 2, y - z * 0.42, x + z, y); g.lineTo(w + 60, h + 60); g.closePath(); }, dye[Math.min(dye.length - 1, Math.floor((i / n) * dye.length))], 1); }
    const isle = (x: number, y: number, k: number, turn = 0) => c.at(x, y, () => {
      c.disc(0, 4, 104, '#a5dbe0', 0, 74).disc(0, 0, 90, C.sand, 1, 62).disc(6, -6, 58, C.moss, 1, 38).disc(22, 4, 24, C.hill, 1, 18);
      c.strip('M-24 6Q-34-14-22-38', C.brick, 9, 2); for (let i = 0; i < 6; i++) c.at(-22, -40, () => c.cut('M0 0Q22-22 50-6 26-2 0 0Z', i % 2 ? C.wood : C.deep, 1), { turn: (i / 6) * 6.2832 + 0.3 }); c.disc(-22, -40, 6, C.gold, 1); c.disc(52, 22, 8, C.peach, 1).disc(-58, 24, 6, C.off, 1);
    }, { size: k, turn });
    const fish = (x: number, y: number, k: number, turn: number, d: string) => c.at(x, y, () => c.poly([[17, 0], [36, -12], [36, 12]], d, 1).disc(0, 0, 23, d, 1, 12).disc(-13, -3, 2.4, C.ink, 0), { size: k, turn });
    const whale = (x: number, y: number, k: number) => c.at(x, y, () => { c.cut('M-74 6C-74-46-10-58 34-30 58-16 72-22 82-46L96-30 114-36C112-10 92 12 60 22 20 40-74 44-74 6Z', C.slate, 2).cut('M-74 8C-60 30-10 34 34 26-10 44-74 40-74 8Z', C.cream, 0).disc(-46, -4, 4, C.cream, 0).disc(-46, -4, 2.4, C.ink, 0).strip('M-36-50Q-40-66-52-66M-36-50Q-32-68-20-66', C.cream, 5, 1); }, { size: k });
    const { l } = b, how = l?.how; if (!l) return;
    if (how === 'wide') { isle(w - 74 * u, 62, 0.72 * u); fish(l.big.x + l.big.w + 40, h - 40, 0.8, 0.2, C.peach); if (l.side.x > 80) fish(36, h * 0.62, 0.8, -0.3, C.yellow); if (l.side.x > 176 * u) whale(74 * u, h - 44, 0.72 * u); }
    else if (how === 'tall') { isle(w - 34, 28, 0.52, 0.2); fish(w * 0.4, 30, 0.6, 0.15, C.peach); }
  };
  /** A sheet of the sea, with its squares. */
  const sheet = (p: PaperBoard) => { const { rows, cols } = b.v!, { cw, ch } = p, W = cw * cols, H = ch * rows, m = clamp(cw * 0.12, 4, 9); return s.piece(`sheet|${rows}x${cols}|${Math.round(W)}`, [-W / 2 - m, -H / 2 - m, W / 2 + m, H / 2 + m], (c) => {
    c.rect(-W / 2 - m, -H / 2 - m, W + m * 2, H + m * 2, C.cream, m * 1.4, 3).rect(-W / 2, -H / 2, W, H, '#5fb3c4', 3, 0); const gap = Math.max(1, cw * 0.022);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const x = -W / 2 + q * cw, y = -H / 2 + r * ch; c.rect(x + gap / 2, y + gap / 2, cw - gap, ch - gap, (r + q) % 2 ? '#a9dce2' : '#bbe5e8', cw * 0.05, 0); if (cw > 30 && scatter(r * 13 + q) > 0.62) c.strip((g) => { const X = x + cw * (0.24 + scatter(q * 7 + r) * 0.3), Y = y + ch * (0.3 + scatter(r + q * 3) * 0.4); g.moveTo(X, Y); g.quadraticCurveTo(X + cw * 0.07, Y - ch * 0.07, X + cw * 0.14, Y); g.quadraticCurveTo(X + cw * 0.21, Y + ch * 0.07, X + cw * 0.28, Y); }, '#d6f0f0', cw * 0.03, 0); }
  }); };
  /** Each kind of boat has a paper of its own, the same in both seas. */
  const dyed = new Map<string, [string, string]>(), dyeOf = (id: string) => { if (!dyed.has(id)) dyed.set(id, DYES[[0, 1, 3, 4, 5, 2][dyed.size % 6]]); return dyed.get(id)!; };
  /** A boat seen from above, its bow to the left: a hull, a deck, a cabin and what stands on it. */
  const boat = (id: string, long: number, L: number, H: number, how: '' | 'sunk' | 'bad') => s.piece(['boat', id, long, Math.round(L), Math.round(H), how].join('|'), [-L / 2, -H / 2, L / 2, H / 2], (c) => {
    const [dye, dark] = how === 'sunk' ? ['#6f99a6', '#5b8593'] : how === 'bad' ? ['#e9a193', C.rust] : dyeOf(id), deck = how === 'sunk' ? '#8fb3bd' : C.card, w = L * 0.92, h = H * 0.68, bow = Math.min(h * 0.95, w * 0.34), sh = how === 'sunk' ? 0 : 2;
    const hull = (k: number) => (g: CanvasRenderingContext2D) => { const W = w / 2 - k, T = h / 2 - k; g.moveTo(-W, 0); g.quadraticCurveTo(-W + bow * 0.4, -T, -W + bow, -T); g.lineTo(W - T * 0.5, -T); g.quadraticCurveTo(W, -T, W, -T * 0.4); g.lineTo(W, T * 0.4); g.quadraticCurveTo(W, T, W - T * 0.5, T); g.lineTo(-W + bow, T); g.quadraticCurveTo(-W + bow * 0.4, T, -W, 0); g.closePath(); };
    c.cut(hull(0), dye, sh).inside(hull(0), () => c.rect(-L / 2, 0, L, H, dark, 0, 0)).cut(hull(h * 0.17), deck, how === 'sunk' ? 0 : 1);
    const at = (i: number) => -w / 2 + bow * 0.86 + ((w - bow * 1.1) * (i + 0.5)) / long, z = how === 'sunk' ? 0 : 1; for (let i = 0; i < long; i++) { const x = at(i); if (long > 1 && i === long - 1) { c.disc(x, 0, h * 0.21, dark, z).disc(x, 0, h * 0.12, C.ink, 0); continue; } if (i % 2 === 0) c.rect(x - h * 0.27, -h * 0.23, h * 0.54, h * 0.46, dye, h * 0.09, z).rect(x - h * 0.17, -h * 0.13, h * 0.34, h * 0.26, how === 'sunk' ? '#a9c6cd' : '#cfe3ee', h * 0.05, 0); else c.disc(x, 0, h * 0.15, how === 'sunk' ? '#a9c6cd' : C.yellow, z).disc(x, 0, h * 0.07, deck, 0); }
    if (how === 'sunk') for (const [x, y] of [[-0.2, -0.16], [0.16, 0.14]]) c.strip((g) => { const X = x * w, Y = y * h, q = Math.min(w * 0.3, h * 0.8); g.moveTo(X - q / 2, Y); g.quadraticCurveTo(X - q / 4, Y - h * 0.12, X, Y); g.quadraticCurveTo(X + q / 4, Y + h * 0.12, X + q / 2, Y); }, '#bfe5e8', Math.max(1.4, h * 0.07), 0);
  });
  const S = (p: PaperBoard) => Math.min(p.cw, p.ch), cut = (name: string, p: PaperBoard, r: number, draw: (c: Cutter, r: number) => void) => s.piece(`${name}|${Math.round(S(p) * 2)}`, [-r, -r, r, r], (c) => draw(c, r));
  const ring = (p: PaperBoard) => cut('miss', p, S(p) * 0.3, (c, r) => c.disc(0, 0, r, C.cream, 1).disc(0, 0, r * 0.66, '#7cc6d2', 0).disc(0, 0, r * 0.3, C.cream, 0));
  /** A flame in two papers, with the dark cross that says “hit” without its colour. */
  const flame = (p: PaperBoard) => cut('hit', p, S(p) * 0.42, (c, r) => { const star = (R: number, q: number) => (g: CanvasRenderingContext2D) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832 + q, d = i % 2 ? R * 0.68 : R; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); }; c.cut(star(r, 0.1), C.red, 1).cut(star(r * 0.68, 0.34), C.yellow, 0); const k = r * 0.27; c.strip((g) => { g.moveTo(-k, -k); g.lineTo(k, k); g.moveTo(k, -k); g.lineTo(-k, k); }, C.ink, r * 0.17, 0); });
  const shut = (p: PaperBoard) => cut('shut', p, S(p) * 0.1, (c, r) => c.disc(0, 0, r, '#5fa9b9', 0));
  const ball = (p: PaperBoard) => cut('ball', p, S(p) * 0.24, (c, r) => c.disc(0, 0, r, C.slate, 2).disc(-r * 0.3, -r * 0.34, r * 0.24, '#8b97a3', 0));
  const aim = (p: PaperBoard) => s.piece(`aim|${Math.round(p.cw)}`, [-p.cw / 2, -p.ch / 2, p.cw / 2, p.ch / 2], (c) => c.strip((g) => g.roundRect(-p.cw * 0.44, -p.ch * 0.44, p.cw * 0.88, p.ch * 0.88, p.cw * 0.1), C.yellow, p.cw * 0.12, 2));

  return {
    lay: (l) => { b.lay(l); },
    show: (v) => {
      const was = b.v; b.v = v; if (!was || was.rows !== v.rows || was.cols !== v.cols) b.seat(true); else if (was.big !== v.big) b.seat(false);
      const seen = new Set<string>();
      for (const w of WHICH) {
        const sea = v.seas![w]; for (const x of sea.ships) { const key = `${w}:${x.id}`, [r, c] = cellAt(x.cell), X = c + (x.down ? 0.5 : x.long / 2), Y = r + (x.down ? x.long / 2 : 0.5); seen.add(key); if (!boats.has(key)) boats.set(key, { x: X, y: Y, turn: x.down ? Math.PI / 2 : 0, dip: x.sunk ? 1 : 0, q: first ? 9 : 0 }); }
        for (const [cell, is] of Object.entries(sea.shots)) { const key = `${w}:${cell}:${is}`; seen.add(key); if (!marks.has(key)) marks.set(key, first ? 9 : -0.3); }
        const f = flown[w]; if (sea.air && f?.cell !== sea.air) { flown[w] = { cell: sea.air, k: calm || first ? 1 : 0, gone: 0 }; if (!first) api.sound('hop'); } else if (!sea.air && f) flown[w] = null;
      }
      for (const m of [boats, marks] as Map<string, unknown>[]) for (const key of [...m.keys()]) if (!seen.has(key)) m.delete(key);
      if (v.news && v.news.key !== news) {
        news = v.news.key; const n = v.news; if (!first) { if (n.cell && n.is !== 'place') splashes.add({ on: n.on, cell: n.cell, hit: n.is !== 'miss' }, 0.2); if (n.is === 'win' || n.is === 'lost') { won = n.is === 'win' ? 0 : 9; api.sound('end'); } }
      }
      first = false;
    },
    tick: (dt, now) => {
      const { v, l } = b; if (!v || !l || !v.seas) return; t += dt; won += dt; b.tick(dt);
      s.scene(`ocean:${s.w}x${s.h}|${Math.round(l.big.x)}`, ocean);
      for (const x of splashes.all) if (x.q < 0 && x.q + dt >= 0) { api.sound(x.hit ? 'boom' : 'splash'); if (x.hit && v.news?.is === 'sunk') api.sound('word'); } splashes.tick(dt, 1.8);
      for (const w of [...WHICH].sort((a) => (a === v.big ? 1 : -1))) {
        const p = b.board(w), sea = v.seas[w], X = (c: number) => p.x + c * p.cw * p.size, Y = (r: number) => p.y + r * p.ch * p.size, lie = { size: p.size }; s.put(sheet(p), p.x + p.w / 2, p.y + p.h / 2, lie);
        for (const c of sea.shut) { const [x, y] = b.cell(c, p); s.put(shut(p), x, y, lie); }
        const decks = new Map<string, number>();
        // Those under the water first, and the one that is held last.
        for (const x of [...sea.ships].sort((m, n) => Number(n.sunk) - Number(m.sunk) || Number(!!m.held) - Number(!!n.held))) {
          const o = boats.get(`${w}:${x.id}`)!, [r, c] = cellAt(x.cell), k = calm ? 1 : Math.min(1, dt * 12), to = x.down ? Math.PI / 2 : 0; for (let i = 0; i < x.long; i++) decks.set(x.down ? `${r + i}:${c}` : `${r}:${c + i}`, x.long);
          o.q += dt; o.x += (c + (x.down ? 0.5 : x.long / 2) - o.x) * k; o.y += (r + (x.down ? x.long / 2 : 0.5) - o.y) * k; o.turn += (to - o.turn) * k; o.dip += ((x.sunk ? 1 : 0) - o.dip) * Math.min(1, dt * 1.8);
          const L = x.long * (x.down ? p.ch : p.cw), H = x.down ? p.cw : p.ch, n = x.id.length + x.long, rock = calm || x.sunk ? 0 : Math.sin(now * 1.3 + n) * 0.012, up = x.held ? p.ch * 0.1 : calm ? 0 : Math.sin(now * 1.7 + n * 2) * p.ch * 0.012, tip = o.dip * tilt(n, 0.1);
          if (o.dip > 0.02) s.put(boat(x.id, x.long, L, H, 'sunk'), X(o.x), Y(o.y), { size: p.size * (1 - o.dip * 0.05), turn: o.turn + tip }); if (o.dip < 0.98) s.put(boat(x.id, x.long, L, H, x.bad ? 'bad' : ''), X(o.x), Y(o.y) - up * p.size, { size: p.size * (x.held ? 1.06 : 1) * (o.q < 0.4 ? drop(o.q, calm) : 1), turn: o.turn + rock + tip, alpha: 1 - o.dip });
        }
        for (const [cell, is] of Object.entries(sea.shots)) { const key = `${w}:${cell}:${is}`, q = (marks.get(key) ?? 0) + dt, [x, y] = b.cell(cell, p); marks.set(key, q); const small = is === 'hit' && decks.has(cell) ? 0.82 : 1; s.put(is === 'hit' ? flame(p) : ring(p), x, y, { size: p.size * small * drop(q, calm), turn: tilt(cell.charCodeAt(0) * 7 + cell.charCodeAt(2), 0.2) + (is === 'hit' && !calm ? Math.sin(now * 3 + cell.charCodeAt(2)) * 0.05 : 0) }); }
        const f = flown[w]; if (f) {
          f.k = Math.min(1, f.k + dt / 0.8); const [x, y] = b.cell(f.cell, p), e = f.k, S0 = S(p) * p.size; if (w !== v.big || v.pick !== f.cell) s.put(aim(p), x, y, { size: p.size * 0.94 });
          s.put(s.piece('dark' + Math.round(S(p)), [-S(p) * 0.3, -S(p) * 0.3, S(p) * 0.3, S(p) * 0.3], (c) => c.disc(0, 0, S(p) * 0.22, '#3f8ea2', 0, S(p) * 0.15)), x, y + S0 * 0.24, { size: p.size * e, alpha: 0.5 }); s.put(ball(p), x - (1 - e) * S0 * 3, y + (1 - e) * S0 * 4 - Math.sin(e * Math.PI) * S0 * 1.8 - (calm ? 0 : Math.abs(Math.sin(t * 3)) * S0 * 0.1), { size: p.size * (1 + Math.sin(e * Math.PI) * 0.5) });
        }
        if (w === v.big && v.pick) { const [x, y] = b.cell(v.pick, p); s.put(aim(p), x, y, { size: p.size * (calm ? 1 : 1 + Math.sin(now * 4) * 0.03) }); }
        for (const x of splashes.all) if (x.on === w && x.q > 0) {
          const [cx, cy] = b.cell(x.cell, p), { g } = s; for (let i = 0; i < (calm ? 1 : 3); i++) { const k = clamp((x.q - i * 0.14) / 1, 0, 1); if (k <= 0 || k >= 1) continue; g.globalAlpha = 1 - k; g.strokeStyle = C.cream; g.lineWidth = p.cw * p.size * 0.07 * (1 - k) + 1; g.beginPath(); g.arc(cx, cy, p.cw * p.size * (0.2 + ease(k) * (0.9 - i * 0.12)), 0, 6.2832); g.stroke(); g.globalAlpha = 1; }
          s.bits(cx, cy, x.q, { n: 16, r: p.cw * p.size * 1.5, size: clamp(p.cw * p.size * 0.18, 6, 13), colours: x.hit ? [C.red, C.yellow, C.peach, C.cream] : [C.cream, '#d6f0f0', C.sea], seed: x.cell.charCodeAt(0) });
        }
      }
      s.bits(l.big.x + l.big.w / 2, l.big.y + l.big.h * 0.4, won - 0.2, { n: 44, r: Math.min(s.w, s.h) * 0.5, size: 13 });
    },
  };
}
