import { balloonAt, balloonGone, dropAt, dropped } from '../more';
import type { World } from '../world';
import { CARD, inView, onSheet, picking } from './pick';
import { C, clamp, DYES, ease, type Sheet } from './sheet';

// Balloon pop, simple: four paper balloons rise over the hills, each with its word on a strip. The right one bursts into bits of paper,
// and its word swings down like a leaf.

const BAL = 'M0-128C74-128 116-74 116-12 116 56 52 104 0 134-52 104-116 56-116-12-116-74-74-128 0-128Z', SIZE = 1.24, UP = 16; // how large, and how far its middle is over its word
export function balloon(s: Sheet): World {
  const { api } = s, { calm } = api, dye = (i: number) => DYES[[0, 1, 2, 3][i % 4]];
  const bag = (i: number) => s.piece('bag' + i, [-150, -165, 150, 340], (c) => {
    const [light, dark] = dye(i); c.at(0, 0, () => {
      c.strip('M0 146Q-16 176 2 204T0 262', C.cream, 5, 1).cut(BAL, light, 2).inside(BAL, () => { c.g.globalAlpha = 0.5; c.rect(0, -140, 130, 290, dark, 0, 0); c.g.globalAlpha = 1; }).cut('M-16 150 0 128 16 150Z', dark, 1);
    }, { size: SIZE });
  });
  const word = (w: string, how: 'plain' | 'right' | 'wrong' | 'faint') => s.label(w, CARD.w - 6, 92, { how, most: 54, snug: true });
  return picking(s, {
    at: balloonAt, gone: balloonGone, got: 'burst', near: [140, 170, 170],
    draw: (i, w, p, how, shown) => { const [x, y] = onSheet(p), turn = -p.lean * 1.6 + [-0.05, 0.045, -0.03, 0.05][i % 4], size = calm ? 0.8 : 1, alpha = shown * inView(y); s.put(bag(i), x, y - UP, { turn, alpha, size }); s.put(word(w, how), x, y, { turn, alpha }); },
    won: (i, w, from, q, right) => {
      const d = dropAt(from, q, calm), [x, y] = onSheet(d), [bx, by] = onSheet(from), sway = calm ? 0 : Math.sin(q * 4.4) * 0.22 * (1 - dropped(q));
      if (!calm && q < 0.09) s.put(bag(i), bx, by - UP, { size: 1 + q * 1.6 }); else s.bits(bx, by - UP, q - 0.08, { n: 30, r: 300, size: 30, colours: [...dye(i), dye(i)[0], C.cream], seed: i + 1 });
      s.put(word(w, 'right'), x, y, { turn: sway - d.lean, size: 1 + 0.35 * ease(dropped(q)) });
      if (right) s.bits(x, y, clamp(dropped(q) - 0.99, 0, 1) ? q - 1.35 : 0, { seed: 9 });
    },
    back: (_, now) => {
      s.scene('sky:' + s.tall, (c) => { c.fill(C.sky).sun(120, 150); if (c.all.b > 1000) c.land(C.dusk, (x) => 1020 + Math.sin(x / 160) * 30); });
      [[1, 300, 214, 0.95], [2, 850, 120, 0.8], [3, -190, 330, 0.8], [4, 1220, 300, 1], [5, 560, -150, 0.8], [6, 140, -290, 1]].forEach(([n, x, y, k]) => { if (y > s.all.t - 60) s.drift(n, x, y, k, 5 + (n % 3) * 2, now); });
      s.scene('land:' + s.tall, (c) => {
        c.land(C.hill, (x) => 618 + Math.sin(x / 165 + 2) * 40 + Math.sin(x / 70) * 5).land(C.wood, (x) => 690 + Math.sin(x / 190 + 0.4) * 30);
        for (let n = 0, y = 880; y < c.all.b + 60; n++, y += 150) { c.land([C.deep, C.hill, C.wood][n % 3], (x) => y + Math.sin(x / 180 + n * 2.1) * 34); for (let i = 0; i < 9; i++) { const x = (i - 2) * 170 + n * 60; if (i % 2) c.tree(x, y + 24 + Math.sin(x / 180 + n * 2.1) * 34, 0.8, [[C.leaf, C.wood], [C.yellow, C.gold], [C.peach, C.hot]][(i + n) % 3] as [string, string]); else c.pine(x, y + 24 + Math.sin(x / 180 + n * 2.1) * 34, 0.9); } }
      });
    },
  });
}
