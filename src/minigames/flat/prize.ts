import { CARD, PRIZES, SAFE, SPOT, full, quiz, short, type Quiz } from '../prize';
import type { World } from '../world';
import { friend } from './parts';
import { C, scatter, shake, type Cutter, type Sheet } from './sheet';

// Top prize and Double or nothing, simple: cut paper.

const CHIP = [C.red, C.teal, C.yellow, C.purple];
/** The four answers on strips of paper, along the front. */
function answers(s: Sheet, q: Quiz) {
  s.put(s.piece('card', [-900, -10, 900, 900], (c) => c.rect(-890, 0, 1780, 890, C.card, 0, 3)), 500, CARD * 750);
  q.options.forEach((o, i) => {
    const x = SPOT(i).x * 1000, y = SPOT(i).y * 750, bad = q.tried.includes(o), good = q.over && o === q.answer;
    s.put(s.piece('ans' + good + bad, [-230, -50, 230, 50], (c) => c.rect(-226, -46, 452, 92, good ? C.moss : bad ? '#f3c4b1' : C.cream, 14, 2)), x, y); s.words(o, x + 26, y, 356, 78, { most: 46, lines: 2, struck: bad });
    s.put(s.piece('chip' + i, [-26, -26, 26, 26], (c) => c.disc(0, 0, 25, CHIP[i], 1).words('abcd'[i], 0, -1, 40, 40, { sans: true, most: 30, colour: i === 2 ? C.ink : C.cream })), x - 184, y);
  });
}
const helps = (s: Sheet) => ['50:50', 'Ask the class', 'Clue'].forEach((w, i) => s.put(s.piece('help' + i, [-78, -24, 78, 24], (c) => c.rect(-76, -23, 152, 46, [C.purple, C.pine, C.hot][i], 23, 2).words(w, 0, 0, 128, 34, { sans: true, most: 21, colour: C.cream, lines: 1 })), 78, 96 + i * 42, { size: 0.76 }));
const cup = (c: Cutter, x: number, y: number, k: number) => c.at(x, y, () => { c.strip('M-34-86C-74-92-66-40-22-40M34-86C74-92 66-40 22-40', C.gold, 9, 1).cut('M-40-96H40C40-50 26-26 8-20V-6H26V8H-26V-6H-8V-20C-26-26-40-50-40-96Z', C.yellow, 2).cut('M0-96H40C40-50 26-26 8-20V-6H26V8H0Z', C.gold, 0).rect(-34, 8, 68, 18, C.plum, 4, 1); }, { size: k });

/** A mountain with a path. Flags show the prizes, and a fox climbs to the cup. */
export function ladder(s: Sheet): World {
  const { q, world } = quiz(s.api), P: [number, number][] = [[232, 330], [372, 334], [512, 326], [652, 308], [556, 262], [428, 250], [322, 224], [440, 186], [560, 172], [532, 128]];
  const scene = (c: Cutter) => {
    c.fill(C.sky).sun(858, 116, 40).cloud(300, 84, 0.55).cloud(740, 70, 0.5).cloud(940, 210, 0.6);
    c.poly([[640, 400], [860, 176], [1100, 400]], C.dusk, 1).poly([[-160, 400], [60, 210], [290, 400]], C.dusk, 1).poly([[-20, 400], [60, 210], [290, 400]], '#97c3cb', 0);
    const peak: [number, number][] = [[90, 420], [270, 262], [360, 206], [486, 104], [584, 116], [680, 200], [770, 270], [930, 420]];
    c.poly(peak, C.leaf, 3).poly([[570, 420], [606, 300], [548, 214], [574, 115], [584, 116], [680, 200], [770, 270], [930, 420]], C.wood, 0);
    c.poly([[424, 154], [486, 104], [584, 116], [636, 161], [600, 152], [572, 176], [534, 152], [496, 180], [464, 152]], C.cream, 1);
    const way = (g: Path2D | CanvasRenderingContext2D) => P.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = P[i - 1]; g.quadraticCurveTo((a + x) / 2 + (i === 4 ? 70 : i === 7 ? -50 : 0), (b + y) / 2 + 7, x, y); });
    c.strip(way, C.sand, 17, 1).strip(way, C.clay, 2.5, 0, [2, 10]);
    for (const [x, y, k] of [[172, 350, 0.55], [790, 336, 0.6], [838, 352, 0.7], [712, 270, 0.4], [300, 292, 0.4]]) c.pine(x, y, k);
    cup(c, 532, 106, 0.62);
  };
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; const at = Math.min(9, q.at + (q.over && q.won < 9 ? 1 : 0)); s.scene('mountain', scene);
    P.slice(0, 9).forEach(([x, y], i) => { if (i === at) return; const got = i < at, safe = SAFE.includes(i), dye = got ? C.yellow : safe ? C.lilac : C.cream; s.put(s.piece('flag' + i + got, [-50, -66, 60, 14], (c) => { c.disc(0, 2, 15, C.kraft, 1, 8).strip('M0 0V-58', C.brick, 5, 1).cut('M0-62H72L60-44 72-26H0Z', dye, 1).words(short(PRIZES[i]), 32, -44, 52, 28, { sans: true, most: 21, lines: 1 }); }), x - 4, y, { size: 0.68 }); });
    const [x, y] = P[at], Y = y - 40 - (s.api.calm ? 0 : Math.abs(Math.sin(now * 2.6)) * 6);
    s.put(s.piece('fox', [-100, -110, 100, 130], (c) => { friend(c, 'fox', 116); c.cut('M-48 52Q0 78 48 52L44 74Q0 96-44 74Z', C.teal, 1); }), x, Y, { size: 0.36 });
    s.put(s.label(full(PRIZES[at]), 150, 44, { snug: true, most: 25, fill: C.yellow, sh: 2 }), x + 82, y - 48); helps(s); answers(s, q); q.won += dt; if (q.over) s.bits(x, y - 50, q.won);
  } };
}

/** Jars on a shelf. The coins in them double. */
export function double(s: Sheet): World {
  const { q, world } = quiz(s.api), LINE = 338, J = [[196, 56, 1], [270, 66, 2], [354, 80, 4], [456, 100, 8], [582, 126, 16], [776, 164, 32]] as const;
  const jar = (w: number, h: number) => (g: CanvasRenderingContext2D) => { const r = w * 0.16; g.roundRect(-w / 2, -h, w, h, [r * 1.5, r * 1.5, r, r]); };
  const piece = (c: Cutter, w: number, n: number, ghost: boolean) => {
    const h = w * 1.3, R = 10.2; if (ghost) { c.strip(jar(w, h), C.cream, 5, 0, [14, 13]); c.strip((g) => g.roundRect(-w * 0.36, -h - 18, w * 0.72, 16, 5), C.cream, 5, 0, [12, 11]); }
    else { c.cut(jar(w, h), '#e2f1f0', 2); }
    c.inside(jar(w, h), () => { const cols = Math.max(1, Math.floor((w - 12) / (R * 1.95))); for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), k = i % cols, x = (k - (Math.min(cols, n) - 1) / 2) * R * 1.95 + (row % 2) * 7 + (scatter(i + n) - 0.5) * 4, y = -R - 5 - row * R * 1.66; if (ghost) c.strip((g) => g.arc(x, y, R - 3, 0, 6.3), '#fbe6b0', 3, 0, [6, 6]); else c.disc(x, y, R, C.yellow, 1).disc(x, y, R * 0.68, C.gold, 0).disc(x, y, R * 0.55, C.yellow, 0); } });
    if (!ghost) { c.g.globalAlpha = 0.55; c.rect(-w * 0.4, -h * 0.86, w * 0.09, h * 0.62, C.cream, 8, 0); c.g.globalAlpha = 1; c.rect(-w * 0.38, -h - 16, w * 0.76, 18, C.red, 5, 1).rect(-w * 0.38, -h - 4, w * 0.76, 6, C.rust, 2, 0); }
  };
  const scene = (c: Cutter) => {
    const { l, r, t, b } = c.all; c.fill('#3f93a0'); for (let x = Math.floor(l / 90) * 90; x < r; x += 90) for (let y = Math.floor(t / 90) * 90; y < 560; y += 90) c.disc(x + (Math.round(y / 90) % 2 ? 45 : 0), y, 7, '#5aa6b0', 0);
    c.rect(l - 10, LINE, r - l + 20, 30, C.clay, 0, 3).rect(l - 10, LINE + 22, r - l + 20, 9, C.brick, 0, 0).rect(l - 10, LINE + 31, r - l + 20, b - LINE, C.pine, 0, 0);
    // Paper bunting along the top.
    c.strip((g) => { g.moveTo(l, 66); for (let x = l; x < r; x += 250) g.quadraticCurveTo(x + 125, 104, x + 250, 66); }, C.cream, 4, 1);
    for (let x = l, n = 0; x < r; x += 250) for (let k = 0; k < 5; k++, n++) { const t = (k + 0.5) / 5, X = x + 250 * t, Y = 66 + 2 * t * (1 - t) * 38; c.poly([[X - 15, Y], [X + 15, Y], [X, Y + 30]], [C.red, C.yellow, C.purple, C.cream, C.peach][n % 5], 1); }
  };
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; s.scene('shelf', scene); const lost = q.tried.length > 0 && !q.over, n = 100 * 2 ** q.at;
    J.forEach(([x, w, k], i) => { const ghost = i === 5, h = w * 1.3; s.put(s.piece('jar' + i + lost, [-w / 2 - 8, -h - 34, w / 2 + 8, 10], (c) => piece(c, w, lost && !ghost ? 0 : k, ghost)), x, LINE, { turn: i === 4 ? shake(q.won, s.api.calm) * 0.03 : 0 }); if (i < 4) s.put(s.label(full(n / 2 ** (4 - i)), w * 0.92, 25, { snug: true, most: 17, sh: 1 }), x, LINE - h * 0.6); });
    s.put(s.label(full(n), 118, 38, { snug: true, most: 27, fill: C.yellow, sh: 2 }), J[4][0], LINE - J[4][1] * 1.3 * 0.72); s.put(s.label(full(n * 2), 140, 40, { snug: true, most: 28, sh: 2 }), J[5][0], LINE - J[5][1] * 1.3 * 0.72);
    s.put(s.piece('by2', [-34, -34, 34, 34], (c) => c.disc(0, 0, 32, C.red, 2).words('×2', 0, -1, 50, 50, { sans: true, most: 32, colour: C.cream })), 676, 286, { size: s.api.calm ? 0.74 : 0.74 + Math.sin(now * 3) * 0.04 });
    answers(s, q); q.won += dt; if (q.over) s.bits(J[4][0], 200, q.won, { colours: [C.yellow, C.gold] });
  } };
}
