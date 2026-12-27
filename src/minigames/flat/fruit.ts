import { alongBy, BASKET, catchAt, caughtBy, dropOf, DROPS, fallsFor, fruitAt, fruitGone } from '../more';
import type { World } from '../world';
import { bloom, fruitCut, grass } from './parts';
import { CARD, inView, onSheet, picking, U } from './pick';
import { C, scatter, shake, type Cutter, type Sheet } from './sheet';

// Fruit catch, simple: an orchard of paper. Fruit is tossed up with a word under it, and the right one drops into the basket.

const OVER = 1.62 * U, FOOT = 742, RIM = onSheet({ x: 0, y: BASKET })[1] + 34;
export function fruit(s: Sheet): World {
  const { api } = s, { calm } = api; let glad = 9, landed = false; const inside: number[] = [], up: boolean[] = [], kick = [9, 9], spill = [0, 1, 2, 3].map(() => ({ q: 9, x: 0 }));
  /** Where a fruit that falls bursts, in more.ts's field: on the grass at the foot. */
  const DOWN = -4.55, GROUND = onSheet({ x: 0, y: DOWN })[1];
  const pick = (i: number) => s.piece('fruit' + i, [-120, -170, 120, 110], (c) => fruitCut(c, i)), word = (w: string, how: 'plain' | 'right' | 'wrong' | 'faint') => s.label(w, CARD.w - 6, 100, { how, most: 54, snug: true });
  /** The basket: the inside and what is in it, then the front, woven from strips. */
  const back = () => s.piece('back' + inside.join(''), [-190, -140, 190, 60], (c) => { c.disc(0, 0, 172, C.brick, 2, 34); inside.map((k, i) => ({ k, i })).reverse().forEach(({ k, i }) => c.at([-92, -30, 34, 94, -62, 4, 66][i], [-26, -38, -36, -24, -70, -80, -68][i], () => fruitCut(c, k, 1), { size: 0.42, turn: [-0.3, 0.12, -0.1, 0.34][i % 4] })); });
  /** What the fruit is thrown out of: its slats, with fruit showing over them. */
  const crate = (k: number) => s.piece('crate' + k, [-124, -100, 124, 70], (c) => { for (let i = 0; i < 5; i++) c.at(-84 + i * 42, -34 - (i % 2) * 8, () => fruitCut(c, k ? 1 : 0, 1), { size: 0.3, turn: (i - 2) * 0.12 }); for (const y of [-26, 12, 50]) c.rect(-108, y - 15, 216, 30, y === 12 ? C.kraft : C.clay, 4, 2); for (const x of [-92, 92]) c.rect(x - 11, -46, 22, 114, C.brick, 3, 2); });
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
  const box = (k: number) => { const q = kick[k], give = q < 0.3 ? Math.sin((q / 0.3) * Math.PI) * 8 : 0; s.put(crate(k), 500 + (k ? 1 : -1) * 3.38 * U, FOOT - 48 + give); };
  return picking(s, {
    at: (t, i, calm) => { const p = fruitAt(t, i, calm), out = !!p && onSheet(p)[1] - OVER < FOOT - 90; if (!calm && out && up[i] === false) { kick[i % 2] = 0; api.sound('throw'); } up[i] = out; return p; },
    gone: (from, q, i, wrong) => { if (wrong && spill[i].q > 3 && q >= fallsFor(from.y + 1.62, DOWN) && q < 0.8) { spill[i].q = 0; spill[i].x = onSheet(from)[0]; api.sound('splat'); } return fruitGone(from, q); }, got: 'hop', near: [120, 240, 80], fresh: () => { landed = false; up.length = 0; },
    draw: (i, w, p, how, shown) => { const [x, y] = onSheet(p), alpha = shown * inView(y); if (y - OVER < GROUND || calm || how === 'plain') s.put(pick(i), x - Math.sin(p.lean) * OVER, y - OVER, { turn: p.lean * 5, size: calm ? 0.9 : 1.02, alpha }); s.put(word(w, how), x, y, { turn: p.lean, alpha }); if (how === 'plain' && !calm && y - OVER > FOOT - 240) box(i % 2); },
    won: (i, w, from, q, right) => {
      const k = caughtBy(q, calm), e = alongBy(q, calm), p = catchAt(from, q, calm), [x, y] = onSheet(p);
      if (k < 1) { s.put(pick(i), x, y - OVER * (1 - e * 0.7), { turn: calm ? 0 : q * 5, size: 1 - k * 0.45 }); if (y > RIM - 60) s.put(front(), 500, RIM); }
      else if (!landed) { landed = true; if (inside.length < 7) inside.push(i); glad = 0; api.sound('word'); }
      s.put(word(w, 'right'), x, y, { turn: p.lean, size: Math.max(0.72, p.size) });
      if (right && landed) s.bits(500, RIM - 60, glad, { r: 260 });
    },
    back: (dt, now, { sad }) => {
      glad += dt; s.scene('sky:' + s.tall, (c) => { c.fill(C.sky).sun(500, 250, 74); });
      [[1, 190, 90, 0.8], [2, 800, 150, 0.9], [3, 700, -150, 0.9], [4, 90, -260, 0.8], [5, 860, -330, 1]].forEach(([n, x, y, k]) => { if (y > s.all.t - 60) s.drift(n, x, y, k, 5 + (n % 3) * 2, now); });
      s.scene('orchard:' + s.tall, land);
      kick[0] += dt; kick[1] += dt; box(0); box(1);
      spill.forEach((o, i) => { o.q += dt; if (o.q > 2.6) return; const dye = [C.red, C.peach, C.wood, C.purple][i]; s.at(o.x, GROUND, () => { s.g.fillStyle = dye; s.g.beginPath(); s.g.ellipse(0, 0, 84 * Math.min(1, 0.4 + o.q * 6), 20 * Math.min(1, 0.4 + o.q * 6), 0, 0, 6.2832); s.g.fill(); }, { alpha: 0.85 * Math.min(1, (2.6 - o.q) / 1.4) }); for (let n = 0; n < DROPS; n++) { const d = dropOf(n, o.q); if (d) s.put(s.piece('drip' + i + (n % 3), [-14, -14, 14, 14], (c) => c.disc(0, 0, 7 + (n % 3) * 2.5, dye, 1)), o.x + d[0] * U, GROUND - d[1] * U + d[2] * 8); } });
      const hop = glad < 0.9 && !calm ? (glad < 0.22 ? -Math.sin((glad / 0.22) * Math.PI) * 12 : Math.abs(Math.sin(glad * 8)) * 14 * (1 - glad / 0.9)) : 0, jog = shake(sad, calm) * 12;
      s.put(back(), 500 + jog, RIM - hop); s.put(front(), 500 + jog, RIM - hop); s.put(s.face(api.me, 44), 500 + jog, RIM + 96 - hop);
    },
  });
}
