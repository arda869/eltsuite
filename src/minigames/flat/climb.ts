import { full } from '../prizeRules';
import { ACROSS, STRIP, type PrizeShape } from '../prizePlan';
import { climber, landed } from '../prizeScene';
import type { World } from '../world';
import { friend } from './parts';
import { cup, ladder, STAR } from './prize';
import { C, type Cutter, type Sheet } from './sheet';

// Top prize in cut paper: a long ridge with flags while there is something to read, and the mountain itself after a right answer (prizePlan.ts).

export function ladderClimb(s: Sheet): World {
  const climb = climber(s.api), { v, steps, prizes, safe, world, tick } = climb, hill = ladder(s, climb), K = 1000 / ACROSS, FOOT = 375 + (STRIP * 1000) / 2; let seen: PrizeShape | null = null;
  const wide = (ACROSS - 0.95 - 1.15) / (steps - 1), xs = Array.from({ length: steps }, (_, i) => (i < steps - 1 ? 0.95 + (i + 0.5) * wide : ACROSS - 0.62) * K), high = (x: number) => FOOT - 30 - (x / 1000) * 44 - Math.sin(x / 47) * 2.5;
  const spotAt = (i: number): [number, number] => (i < 0 ? [38, high(38)] : [xs[Math.min(steps - 1, i)], high(xs[Math.min(steps - 1, i)])]);
  const hop = (at: (i: number) => [number, number], up: number): [number, number] => { const a = Math.floor(v.on), t = v.on - a; if (t < 0.002) return at(a); const p = at(a), q = at(a + 1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - Math.sin(t * Math.PI) * up]; };
  const fox = (x: number, y: number, size: number, now: number) => { const calm = s.api.calm, k = landed(v.land), up = calm || v.falling || v.held || v.out || v.land < 0.3 ? 0 : Math.abs(Math.sin(now * 2.6)) * 12 * size; s.put(s.piece('fox', [-100, -110, 100, 130], (c) => { friend(c, 'fox', 116); c.cut('M-48 52Q0 78 48 52L44 74Q0 96-44 74Z', C.teal, 1); }), x, y - 112 * size - up + k * 40 * size, { size: size * (1 - k * 0.6), turn: v.falling ? -0.25 : v.out ? -0.09 : 0 }); };
  const flag = (p: number, w: number, h: number, most: number, fill: string, star: boolean, pole: number) => s.piece(['flag', p, w, h, fill, star].join(), [-w / 2 - 6, -pole - h, w / 2 + 14, 8], (c) => {
    c.strip(`M${-w / 2 + 3} 0V${-pole - h + 4}`, C.brick, Math.max(4, h * 0.13), 1).cut(`M${-w / 2 + 3} ${-pole - h}H${w / 2 + 6}L${w / 2 - 2} ${-pole - h / 2} ${w / 2 + 6} ${-pole}H${-w / 2 + 3}Z`, fill, 1);
    if (most) c.words(full(p), 1, -pole - h / 2, w - 6, h * 0.94, { sans: true, weight: 800, most, lines: 1 });
    if (star) c.at(-w / 2 + 3, -pole - h, () => c.at(-55 * 1.1, 44 * 1.1, () => c.poly(STAR, C.hot, 1), { size: 1.1 }));
  });
  const ridge = (c: Cutter) => {
    c.fill(C.sky).sun(905, FOOT - 122, 20); for (const [x, y, k] of [[150, -118, 0.3], [470, -128, 0.24], [700, -120, 0.28]]) c.cloud(x, FOOT + y, k);
    c.land(C.dusk, (x) => FOOT - 62 - Math.sin(x / 150) * 20 - Math.sin(x / 61) * 7, 1).land('#97c3cb', (x) => FOOT - 40 - Math.sin(x / 120 + 2) * 16, 0);
    c.land(C.leaf, (x) => high(x), 2).land(C.wood, (x) => high(x) + 26 + Math.sin(x / 80) * 5, 0);
    c.strip((g) => { for (let x = -400; x <= 1400; x += 10) if (x === -400) g.moveTo(x, high(x) + 9); else g.lineTo(x, high(x) + 9); }, C.sand, 13, 1).strip((g) => { for (let x = -400; x <= 1400; x += 10) if (x === -400) g.moveTo(x, high(x) + 9); else g.lineTo(x, high(x) + 9); }, C.clay, 2, 0, [2, 9]);
  };
  const strip = (now: number, few: boolean) => {
    s.scene('ridge', ridge); const last = steps - 1, [X, Y] = spotAt(last);
    prizes.forEach((p, i) => {
      if (i === v.to || i === last) return; const [x, y] = spotAt(i), next = i === v.at && i >= v.done, fill = next ? C.yellow : i < v.done ? '#f3dfae' : C.cream;
      if (few) s.put(flag(p, 46, 30, 0, fill, safe.includes(i), 22), x, y + 6); else s.put(flag(p, 82, next ? 36 : 32, next ? 24 : 21.5, fill, safe.includes(i), next ? 26 : 24), x, y + 6, { size: next && !s.api.calm ? 1 + Math.sin(now * 3) * 0.02 : 1 });
    });
    s.put(s.piece('cup', [-50, -80, 50, 20], (c) => cup(c, 0, -14, 0.62)), X + (v.to === last ? 26 : 6), Y + 8);
    if (!few) s.put(s.label(full(prizes[last]), 96, 27, { most: 20, fill: v.at === last ? C.yellow : C.cream, r: 6 }), X - 2, Y + 34);
    if (few && v.at >= v.done && v.at >= 0) { const [x, y] = spotAt(v.at); s.put(s.label(full(prizes[v.at]), 210, 56, { snug: true, most: 42, fill: C.yellow, sh: 2 }), v.at === last ? x - 260 : Math.min(x + 66, 880), y - 62); }
    const [x, y] = hop(spotAt, 40); fox(x - (v.to === last ? 20 : 0), y + 10, 0.38, now);
  };
  return { ...world, resize: (r: unknown) => { const x = r as PrizeShape; if (x.spots) seen = x; }, tick: (dt, now) => {
    if (!tick(dt)) return;
    if (!seen || seen.open) {
      const size = seen?.how === 'tall' ? 0.8 : 1.16, dx = 500 * (1 - size), dy = seen?.how === 'tall' ? 150 : 145, was = s.all, { g } = s; s.all = { l: (was.l - dx) / size, r: (was.r - dx) / size, t: (was.t - dy) / size, b: (was.b - dy) / size };
      g.save(); g.translate(dx, dy); g.scale(size, size); hill.tick(dt, now); g.restore(); s.all = was; return;
    }
    strip(now, seen.spots.few);
  } };
}
