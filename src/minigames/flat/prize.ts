import { full, short, stepsFor } from '../prizeRules';
import { between, landed, type climber } from '../prizeScene';
import type { World } from '../world';
import { friend } from './parts';
import { C, type Cutter, type Sheet } from './sheet';

// The mountain of Top prize in cut paper, seen whole. climb.ts has its long ridge.

/** A small star at the point of a flag: these coins are safe. */
export const STAR = Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * 6.2832 - 1.5708, r = i % 2 ? 4 : 9.5; return [55 + Math.cos(a) * r, -44 + Math.sin(a) * r]; });
export const cup = (c: Cutter, x: number, y: number, k: number) => c.at(x, y, () => { c.strip('M-34-86C-74-92-66-40-22-40M34-86C74-92 66-40 22-40', C.gold, 9, 1).cut('M-40-96H40C40-50 26-26 8-20V-6H26V8H-26V-6H-8V-20C-26-26-40-50-40-96Z', C.yellow, 2).cut('M0-96H40C40-50 26-26 8-20V-6H26V8H0Z', C.gold, 0).rect(-34, 8, 68, 18, C.plum, 4, 1); }, { size: k });

/** A mountain with a path. Flags show the prizes, and a fox climbs to the cup. */
export function ladder(s: Sheet, climb: ReturnType<typeof climber>): World {
  const { v, steps, prizes, safe, world } = climb, START: [number, number] = [104, 346], ALL: [number, number][] = [[232, 330], [372, 334], [512, 326], [652, 308], [556, 262], [428, 250], [322, 224], [440, 186], [560, 172], [532, 128]], at = stepsFor(steps), place = (i: number) => (i < 0 ? START : ALL[at[Math.min(steps - 1, i)]]);
  const scene = (c: Cutter) => {
    c.fill(C.sky).sun(858, 116, 40).cloud(300, 84, 0.55).cloud(740, 70, 0.5).cloud(940, 210, 0.6);
    c.poly([[640, 400], [860, 176], [1100, 400]], C.dusk, 1).poly([[-160, 400], [60, 210], [290, 400]], C.dusk, 1).poly([[-20, 400], [60, 210], [290, 400]], '#97c3cb', 0);
    const peak: [number, number][] = [[90, 420], [270, 262], [360, 206], [486, 104], [584, 116], [680, 200], [770, 270], [930, 420]];
    c.rect(c.all.l - 10, 400, c.all.r - c.all.l + 20, c.all.b, C.leaf, 0, 0).poly(peak, C.leaf, 3).poly([[570, 420], [606, 300], [548, 214], [574, 115], [584, 116], [680, 200], [770, 270], [930, 420]], C.wood, 0);
    c.poly([[424, 154], [486, 104], [584, 116], [636, 161], [600, 152], [572, 176], [534, 152], [496, 180], [464, 152]], C.cream, 1);
    const way = (g: Path2D | CanvasRenderingContext2D) => ALL.forEach(([x, y], i) => { if (!i) { g.moveTo(START[0], START[1] + 8); return g.quadraticCurveTo(170, 352, x, y); } const [a, b] = ALL[i - 1]; g.quadraticCurveTo((a + x) / 2 + (i === 4 ? 70 : i === 7 ? -50 : 0), (b + y) / 2 + 7, x, y); });
    c.strip(way, C.sand, 17, 1).strip(way, C.clay, 2.5, 0, [2, 10]);
    for (const [x, y, k] of [[172, 350, 0.55], [790, 336, 0.6], [838, 352, 0.7], [712, 270, 0.4], [300, 292, 0.4]]) c.pine(x, y, k);
    cup(c, 532, 106, 0.62);
  };
  return { ...world, tick: (_, now) => {
    s.scene('mountain', scene); const calm = s.api.calm, stand = Math.round(v.on);
    prizes.forEach((p, i) => {
      if (i === stand && i === v.to) return; const [x, y] = place(i), got = i < v.done, next = i === v.at && !got, star = safe.includes(i), top = i === steps - 1;
      if (top) { if (next) s.put(s.label(full(p), 150, 40, { snug: true, most: 24, fill: C.yellow, sh: 2 }), x + 112, y - 28); return; }
      s.put(s.piece(['flag', p, got, next].join(), [-50, -66, 66, 14], (c) => { c.disc(0, 2, 15, C.kraft, 1, 8).strip('M0 0V-58', C.brick, 5, 1).cut('M0-62H78L66-44 78-26H0Z', got || next ? C.yellow : star ? C.lilac : C.cream, 1).words(short(p), star ? 26 : 32, -44, star ? 38 : 52, 28, { sans: true, most: 21, lines: 1 }); if (star) c.poly(STAR, C.hot, 0); }), x - 4, y, { size: next ? 0.86 + (calm ? 0 : Math.sin(now * 3) * 0.03) : 0.68 });
    });
    const [x, y0] = between(place, v.on, v.falling ? 0 : -34), y = y0 - 40 + landed(v.land) * 26 - (calm || v.falling || v.held || v.out || v.land < 0.3 ? 0 : Math.abs(Math.sin(now * 2.6)) * 6);
    s.put(s.piece('fox', [-100, -110, 100, 130], (c) => { friend(c, 'fox', 116); c.cut('M-48 52Q0 78 48 52L44 74Q0 96-44 74Z', C.teal, 1); }), x, y, { size: 0.36 * (1 - landed(v.land) * 0.6), turn: v.falling ? -0.25 : v.out ? -0.09 : 0 });
    if (v.money) s.put(s.label(full(v.money), 150, 44, { snug: true, most: 25, fill: C.yellow, sh: 2 }), x + 82, y - 8); if (v.won < 2) s.bits(x, y, v.won);
  } };
}
