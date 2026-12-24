import { BASKET, catchAt, caughtBy, fruitAt, fruitGone } from '../more';
import type { World } from '../world';
import { bloom, fruitCut, grass } from './parts';
import { CARD, inView, onSheet, picking, U } from './pick';
import { C, scatter, shake, type Cutter, type Sheet } from './sheet';

// Fruit catch, simple: an orchard of paper. Fruit is tossed up with a word under it, and the right one drops into the basket.

const OVER = 1.62 * U, FOOT = 742, RIM = onSheet({ x: 0, y: BASKET })[1] + 34;
export function fruit(s: Sheet): World {
  const { api } = s, { calm } = api; let glad = 9, landed = false, inside = 0;
  const pick = (i: number) => s.piece('fruit' + i, [-120, -170, 120, 110], (c) => fruitCut(c, i)), word = (w: string, how: 'plain' | 'right' | 'wrong' | 'faint') => s.label(w, CARD.w - 6, 100, { how, most: 54, snug: true });
  /** The basket: the inside and what is in it, then the front, woven from strips. */
  const back = (n: number) => s.piece('back' + n, [-190, -90, 190, 60], (c) => { c.disc(0, 0, 172, C.brick, 2, 34); for (let i = 0; i < n; i++) c.at([-92, -30, 34, 94][i], [-26, -38, -36, -24][i], () => fruitCut(c, i, 1), { size: 0.42, turn: [-0.3, 0.12, -0.1, 0.34][i] }); });
  const front = () => s.piece('front', [-190, -30, 190, 190], (c) => {
    const shape = (g: CanvasRenderingContext2D) => { g.moveTo(-172, 0); g.quadraticCurveTo(0, 46, 172, 0); g.lineTo(132, 158); g.quadraticCurveTo(0, 190, -132, 158); g.closePath(); };
    c.cut(shape, C.clay, 3).inside(shape, () => { for (let y = 0; y < 6; y++) for (let x = -7; x <= 7; x++) if ((x + y) % 2) c.rect(x * 27 - 13, y * 30 + 8 + Math.cos(x / 5.4) * 17 - 12, 27, 27, C.brick, 3, 1); });
    c.strip('M-172 2Q0 50 172 2', C.yellow, 20, 1);
  });
  const land = (c: Cutter) => {
    c.land(C.hill, (x) => 520 + Math.sin(x / 170 + 1) * 34); for (let i = -4; i < 14; i++) c.tree(i * 118 + 20, 556 + Math.sin((i * 118) / 170 + 1) * 30, 0.56, i % 3 ? [C.leaf, C.wood] : [C.yellow, C.gold]);
    c.land(C.wood, (x) => 600 + Math.sin(x / 210 + 3.4) * 24);
    // Two old trees with fruit on them, at the sides.
    for (const [x, k, d] of [[-38, 1, 0], [1046, -1, 2], [-420, 1, 1], [1450, -1, 3]] as const) c.at(x, 690, () => {
      const leaf = (n: number, r: number) => (g: CanvasRenderingContext2D) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, X = Math.cos(a) * r * 1.1, Y = -330 + Math.sin(a) * r * 0.86; g.moveTo(X + 74, Y); g.arc(X, Y, 74, 0, 6.2832); } g.rect(-r, -330 - r * 0.7, r * 2, r * 1.4); };
      c.cut('M-34 20C-18-60-20-150-30-230H30C20-150 22-60 40 20Z', C.brick, 2).cut(leaf(8, 118), C.deep, 3).cut(leaf(7, 66), C.wood, 1); for (const [a, b] of [[-96, -300], [-30, -400], [70, -350], [30, -270], [110, -260]]) c.at(a, b, () => fruitCut(c, d, 1), { size: 0.23 });
    }, { sx: k });
    for (let n = 0, y = FOOT - 34; y < c.all.b + 60; n++, y += 150) { c.land([C.leaf, C.hill, C.wood, C.deep][Math.min(3, n)], (x) => y + Math.sin(x / 190 + n * 2) * 10); for (let i = 0; i < 16; i++) { const x = c.all.l + scatter(i + n * 20) * (c.all.r - c.all.l), Y = y + 24 + scatter(i * 3 + n) * 90; if (Math.abs(x - 500) < 230 && !n) continue; if (i % 3) grass(c, x, Y, 0.6, [C.wood, C.leaf, C.hill, C.wood][Math.min(3, n)]); else bloom(c, x, Y, 0.9, [C.peach, C.cream, C.yellow][(i % 9) / 3]); } }
  };
  return picking(s, {
    at: fruitAt, gone: fruitGone, got: 'hop', near: [120, 240, 80], fresh: () => { landed = false; },
    draw: (i, w, p, how, shown) => { const [x, y] = onSheet(p), alpha = shown * inView(y); s.put(pick(i), x - Math.sin(p.lean) * OVER, y - OVER, { turn: p.lean * 5, size: calm ? 0.9 : 1.02, alpha }); s.put(word(w, how), x, y, { turn: p.lean, alpha }); },
    won: (i, w, from, q, right) => {
      const k = caughtBy(q, calm), e = k * k * (2 - k), p = catchAt(from, q, calm), [x, y] = onSheet(p);
      if (k < 1) { s.put(pick(i), x, y - OVER * (1 - e * 0.7), { turn: calm ? 0 : q * 5, size: 1 - k * 0.45 }); if (y > RIM - 60) s.put(front(), 500, RIM); }
      else if (!landed) { landed = true; inside = Math.min(4, inside + 1); glad = 0; api.sound('word'); }
      s.put(word(w, 'right'), x, y, { turn: p.lean, size: Math.max(0.72, p.size) });
      if (right && landed) s.bits(500, RIM - 60, glad, { r: 260 });
    },
    back: (dt, now, { sad }) => {
      glad += dt; s.scene('sky:' + s.tall, (c) => { c.fill(C.sky).sun(500, 250, 74); });
      [[1, 190, 90, 0.8], [2, 800, 150, 0.9], [3, 700, -150, 0.9], [4, 90, -260, 0.8], [5, 860, -330, 1]].forEach(([n, x, y, k]) => { if (y > s.all.t - 60) s.drift(n, x, y, k, 5 + (n % 3) * 2, now); });
      s.scene('orchard:' + s.tall, land);
      const hop = glad < 0.9 && !calm ? Math.abs(Math.sin(glad * 8)) * 14 * (1 - glad / 0.9) : 0, jog = shake(sad, calm) * 12;
      s.put(back(inside), 500 + jog, RIM - hop); s.put(front(), 500 + jog, RIM - hop); s.put(s.face(api.me, 44), 500 + jog, RIM + 96 - hop);
    },
  });
}
