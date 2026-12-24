import { balloonAt, balloonGone, dropAt, dropped } from '../more';
import type { World } from '../world';
import { CARD, onSheet, picking, U } from './pick';
import { clamp, ease, type Sheet } from './sheet';

// Balloon pop, simple: four balloons rise with a word on a card under each. The right one bursts, and its word comes down
// under a small parachute.

const R = 1.5 * U, UP = 3.55 * U; // a balloon, and how far over its card it is
export function balloon(s: Sheet): World {
  const { api } = s, { calm } = api, clouds = [[0.12, 0.2, 58, 5], [0.86, 0.34, 74, -4], [0.5, 0.62, 48, 6], [0.2, 0.86, 80, -5], [0.95, 0.8, 52, 4], [-0.2, 0.5, 66, 5], [1.22, 0.14, 60, -4]] as const;
  // Four strengths of the one colour, so nothing but the words tells them apart.
  const dye = (i: number) => { const { c } = s; return [c.accent, c.pale, c.mid, c.wash][i % 4]; };
  const bag = (i: number, y: number, size: number) => s.at(0, y, () => {
    const { g, c } = s; g.beginPath(); g.moveTo(0, 1.24); g.bezierCurveTo(-0.5, 1.02, -1, 0.42, -1, -0.12); g.bezierCurveTo(-1, -0.72, -0.56, -1.12, 0, -1.12); g.bezierCurveTo(0.56, -1.12, 1, -0.72, 1, -0.12); g.bezierCurveTo(1, 0.42, 0.5, 1.02, 0, 1.24); g.closePath();
    g.fillStyle = dye(i); g.fill(); s.pen(c.strong, 1.5 / (R * size)); g.stroke();
    g.beginPath(); g.moveTo(-0.1, 1.38); g.lineTo(0, 1.22); g.lineTo(0.1, 1.38); g.closePath(); g.fillStyle = c.strong; g.fill();
    g.beginPath(); g.arc(-0.12, -0.2, 0.68, 3.5, 4.35); s.pen(i === 0 ? c.wash : c.paper, 4 / (R * size)); g.stroke();
  }, { size: R * size });
  const string = (from: number, to: number, bend: number) => { const { g } = s; g.beginPath(); g.moveTo(0, from); g.bezierCurveTo(bend, from + (to - from) * 0.35, -bend, from + (to - from) * 0.65, 0, to); s.pen(s.c.muted, 1.25); g.stroke(); };
  return picking(s, {
    at: balloonAt, gone: balloonGone, got: 'burst',
    draw: (i, w, p, how, shown) => { const [x, y] = onSheet(p); s.at(x, y, () => { string(-UP + R * 1.36, -CARD.h / 2, 7); bag(i, -UP, calm ? 0.56 : 1); s.card(w, 0, 0, CARD.w, CARD.h, { how }); }, { turn: -p.lean, size: calm ? 1 : p.size, alpha: shown }); },
    won: (i, w, from, q, right) => {
      const d = dropAt(from, q, calm), [x, y] = onSheet(d), [bx, by] = onSheet(from), open = calm ? 0 : ease((q - 0.05) * 5), shut = 1 - ease((dropped(q, calm) - 0.9) * 10);
      if (!calm && q < 0.09) { s.at(bx, by, () => { string(-UP + R * 1.36, -CARD.h / 2, 7); bag(i, -UP, 1 + q * 1.4); s.card(w, 0, 0, CARD.w, CARD.h, { how: 'right' }); }, { turn: -from.lean }); return; }
      if (!calm) s.burst(bx, by - UP, R * 0.8, (q - 0.09) / 0.55, s.c.strong, 14);
      s.at(x, y, () => {
        const W = CARD.w * 0.36, top = -CARD.h / 2 - 1.35 * U, k = open * shut;
        if (k > 0.02) { const { g, c } = s; for (const v of [-1, -0.34, 0.34, 1]) s.path([[v * W * k, top], [v * CARD.w * 0.3, -CARD.h / 2]], c.muted, 1); g.beginPath(); g.moveTo(-W * k, top); g.bezierCurveTo(-W * k, top - 88 * k, W * k, top - 88 * k, W * k, top); for (let n = 0; n < 3; n++) g.quadraticCurveTo(W * k * (0.667 - n * 0.667), top - 15 * k, W * k * (0.333 - n * 0.667), top); g.closePath(); g.fillStyle = c.pale; g.fill(); s.pen(c.strong, 1.5); g.stroke(); }
        s.card(w, 0, 0, CARD.w, CARD.h, { how: 'right' });
      }, { turn: -d.lean, size: 1 + (d.size - 1) * 0.6 });
      if (right && !calm) s.burst(x, y, CARD.w * 0.42, clamp((dropped(q) - 1 + (q - 1.35)) / 0.6, 0, 1), s.c.rightLine, 16);
    },
    back: (_, now) => clouds.forEach(([x, y, size, v]) => { const long = s.all.r - s.all.l + 300; const X = calm ? x * 1000 : ((((x * 1000 + now * v - s.all.l + 150) % long) + long) % long) + s.all.l - 150; s.cloud(X, y * 750, size); }),
  });
}
