import { PRIZES, SAFE, full, quiz, short, type Quiz } from '../prize';
import type { World } from '../world';
import { friend } from './parts';
import { C, scatter, shake, type Cutter, type Sheet } from './sheet';

// Top prize and Double or nothing, simple: cut paper.

const CHIP = [C.red, C.teal, C.yellow, C.purple];
/** The four answers on strips of paper, along the front. */
function answers(s: Sheet, q: Quiz) {
  q.options.forEach((o, i) => {
    const x = (i % 2 ? 0.735 : 0.265) * 1000, y = (i > 1 ? 0.92 : 0.785) * 750, bad = q.tried.includes(o), good = q.over && o === q.answer;
    s.put(s.piece('ans' + good + bad, [-222, -45, 222, 45], (c) => c.rect(-220, -43, 440, 86, good ? C.moss : bad ? '#f3c4b1' : C.cream, 12, 2)), x, y); s.words(o, x + 26, y, 340, 66, { most: 34, lines: 2, struck: bad });
    s.put(s.piece('chip' + i, [-26, -26, 26, 26], (c) => c.disc(0, 0, 25, CHIP[i], 1).words('abcd'[i], 0, -1, 40, 40, { sans: true, most: 30, colour: i === 2 ? C.ink : C.cream })), x - 180, y);
  });
}
const helps = (s: Sheet) => ['50:50', 'Ask the class', 'Clue'].forEach((w, i) => s.put(s.piece('help' + i, [-78, -24, 78, 24], (c) => c.rect(-76, -23, 152, 46, [C.purple, C.pine, C.hot][i], 23, 2).words(w, 0, 0, 128, 34, { sans: true, most: 21, colour: C.cream, lines: 1 })), 96, 140 + i * 58));
const cup = (c: Cutter, x: number, y: number, k: number) => c.at(x, y, () => { c.strip('M-34-86C-74-92-66-40-22-40M34-86C74-92 66-40 22-40', C.gold, 9, 1).cut('M-40-96H40C40-50 26-26 8-20V-6H26V8H-26V-6H-8V-20C-26-26-40-50-40-96Z', C.yellow, 2).cut('M0-96H40C40-50 26-26 8-20V-6H26V8H0Z', C.gold, 0).rect(-34, 8, 68, 18, C.plum, 4, 1); }, { size: k });

/** A mountain with a path. Flags show the prizes, and a fox climbs to the cup. */
export function ladder(s: Sheet): World {
  const { q, world } = quiz(s.api), P: [number, number][] = [[262, 520], [408, 530], [552, 514], [690, 482], [592, 430], [452, 404], [340, 358], [456, 304], [580, 282], [548, 204]];
  const scene = (c: Cutter) => {
    c.fill(C.sky).sun(830, 190, 62).cloud(150, 60, 0.8).cloud(720, 90, 0.7).cloud(930, 330, 0.9).cloud(90, 390, 0.8);
    c.poly([[600, 640], [840, 250], [1140, 640]], C.dusk, 1).poly([[-190, 640], [70, 300], [330, 640]], C.dusk, 1).poly([[-40, 640], [70, 300], [330, 640]], '#97c3cb', 0);
    c.poly([[90, 660], [300, 400], [380, 330], [505, 168], [600, 190], [700, 330], [780, 420], [930, 660]], C.leaf, 3).poly([[560, 660], [610, 470], [560, 330], [590, 188], [700, 330], [780, 420], [930, 660]], C.wood, 0);
    c.poly([[430, 264], [505, 168], [600, 190], [664, 280], [620, 262], [590, 300], [548, 262], [506, 306], [474, 262]], C.cream, 1);
    c.strip((g) => { P.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = P[i - 1]; g.quadraticCurveTo((a + x) / 2 + (i === 4 || i === 7 ? (i === 4 ? 70 : -50) : 0), (b + y) / 2 + 12, x, y); }); }, C.sand, 24, 1); c.strip((g) => { P.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = P[i - 1]; g.quadraticCurveTo((a + x) / 2 + (i === 4 || i === 7 ? (i === 4 ? 70 : -50) : 0), (b + y) / 2 + 12, x, y); }); }, C.clay, 3, 0, [2, 13]);
    for (const [x, y, k] of [[180, 612, 0.9], [232, 636, 0.7], [790, 560, 0.9], [842, 604, 1], [726, 440, 0.6], [330, 470, 0.6], [640, 390, 0.5]]) c.pine(x, y, k);
    c.land(C.deep, (x) => 636 + Math.sin(x / 90) * 8, 2); cup(c, 548, 172, 0.98);
  };
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; const at = Math.min(9, q.at + (q.over && q.won < 9 ? 1 : 0)); s.scene('mountain', scene);
    P.slice(0, 9).forEach(([x, y], i) => { if (i === at) return; const got = i < at, safe = SAFE.includes(i), dye = got ? C.yellow : safe ? C.lilac : C.cream; s.put(s.piece('flag' + i + got, [-50, -66, 60, 14], (c) => { c.disc(0, 2, 15, C.kraft, 1, 8).strip('M0 0V-58', C.brick, 5, 1).cut('M0-62H72L60-44 72-26H0Z', dye, 1).words(short(PRIZES[i]), 32, -44, 52, 28, { sans: true, most: 21, lines: 1 }); }), x - 6, y); });
    const [x, y] = P[at], Y = y - 62 - (s.api.calm ? 0 : Math.abs(Math.sin(now * 2.6)) * 6);
    s.put(s.piece('fox', [-100, -110, 100, 130], (c) => { friend(c, 'fox', 116); c.cut('M-48 52Q0 78 48 52L44 74Q0 96-44 74Z', C.teal, 1); }), x, Y, { size: 0.5 });
    s.put(s.label(full(PRIZES[at]), 150, 44, { snug: true, most: 27, fill: C.yellow, sh: 2 }), x + 98, y - 74); helps(s); answers(s, q); q.won += dt; if (q.over) s.bits(x, y - 50, q.won);
  } };
}

/** Jars on a shelf. The coins in them double. */
export function double(s: Sheet): World {
  const { q, world } = quiz(s.api), LINE = 524, J = [[88, 78, 1], [186, 96, 2], [300, 118, 4], [440, 144, 8], [614, 178, 16], [850, 226, 32]] as const;
  const jar = (w: number, h: number) => (g: CanvasRenderingContext2D) => { const r = w * 0.16; g.roundRect(-w / 2, -h, w, h, [r * 1.5, r * 1.5, r, r]); };
  const piece = (c: Cutter, w: number, n: number, ghost: boolean) => {
    const h = w * 1.3, R = 14.5; if (ghost) { c.strip(jar(w, h), C.cream, 5, 0, [14, 13]); c.strip((g) => g.roundRect(-w * 0.36, -h - 24, w * 0.72, 22, 6), C.cream, 5, 0, [12, 11]); }
    else { c.cut(jar(w, h), '#e2f1f0', 2); }
    c.inside(jar(w, h), () => { const cols = Math.max(1, Math.floor((w - 12) / (R * 1.95))); for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), k = i % cols, x = (k - (Math.min(cols, n) - 1) / 2) * R * 1.95 + (row % 2) * 7 + (scatter(i + n) - 0.5) * 4, y = -R - 5 - row * R * 1.66; if (ghost) c.strip((g) => g.arc(x, y, R - 3, 0, 6.3), '#fbe6b0', 3, 0, [6, 6]); else c.disc(x, y, R, C.yellow, 1).disc(x, y, R * 0.68, C.gold, 0).disc(x, y, R * 0.55, C.yellow, 0); } });
    if (!ghost) { c.g.globalAlpha = 0.55; c.rect(-w * 0.4, -h * 0.86, w * 0.09, h * 0.62, C.cream, 8, 0); c.g.globalAlpha = 1; c.rect(-w * 0.38, -h - 22, w * 0.76, 24, C.red, 6, 1).rect(-w * 0.38, -h - 6, w * 0.76, 8, C.rust, 2, 0); }
  };
  const scene = (c: Cutter) => {
    const { l, r, t, b } = c.all; c.fill('#3f93a0'); for (let x = Math.floor(l / 90) * 90; x < r; x += 90) for (let y = Math.floor(t / 90) * 90; y < 560; y += 90) c.disc(x + (Math.round(y / 90) % 2 ? 45 : 0), y, 7, '#5aa6b0', 0);
    c.rect(l - 10, LINE, r - l + 20, 30, C.clay, 0, 3).rect(l - 10, LINE + 22, r - l + 20, 9, C.brick, 0, 0).rect(l - 10, LINE + 31, r - l + 20, b - LINE, C.pine, 0, 0);
    // Paper bunting along the top.
    c.strip((g) => { g.moveTo(l, 96); for (let x = l; x < r; x += 250) g.quadraticCurveTo(x + 125, 150, x + 250, 96); }, C.cream, 4, 1);
    for (let x = l, n = 0; x < r; x += 250) for (let k = 0; k < 5; k++, n++) { const t = (k + 0.5) / 5, X = x + 250 * t, Y = 96 + 2 * t * (1 - t) * 54; c.poly([[X - 19, Y], [X + 19, Y], [X, Y + 40]], [C.red, C.yellow, C.purple, C.cream, C.peach][n % 5], 1); }
    // A shelf above: books, a plant and a clock.
    c.rect(40, 292, 500, 20, C.clay, 5, 2).rect(40, 306, 500, 7, C.brick, 3, 0);
    [[62, 92, C.red], [92, 108, C.yellow], [122, 84, C.cream], [152, 100, C.purple]].forEach(([x, h, f]) => c.rect(x as number, 292 - (h as number), 27, h as number, f as string, 4, 1).rect((x as number) + 6, 308 - (h as number), 15, 5, C.ink, 1, 0));
    c.at(258, 292, () => { for (const [a, k] of [[-0.8, 0.9], [-0.3, 1.1], [0.25, 1.1], [0.75, 0.9]]) c.at(0, -40, () => c.cut('M0 0C-22-26-14-56 0-70 14-56 22-26 0 0Z', a < 0 ? C.leaf : C.wood, 1), { turn: a, size: k }); c.poly([[-28, -44], [28, -44], [20, 0], [-20, 0]], C.peach, 1); });
    c.disc(372, 242, 48, C.cream, 2).disc(372, 242, 39, C.card, 0).strip('M372 242V214M372 242L390 252', C.ink, 5, 0).disc(372, 242, 5, C.red, 0); c.rect(446, 250, 72, 42, C.yellow, 6, 1).rect(456, 216, 52, 34, C.hot, 6, 1);
  };
  return { ...world, tick: (dt, now) => {
    if (!q.ready) return; s.scene('shelf', scene); const lost = q.tried.length > 0 && !q.over, n = 100 * 2 ** q.at;
    J.forEach(([x, w, k], i) => { const ghost = i === 5, h = w * 1.3; s.put(s.piece('jar' + i + lost, [-w / 2 - 8, -h - 34, w / 2 + 8, 10], (c) => piece(c, w, lost && !ghost ? 0 : k, ghost)), x, LINE, { turn: i === 4 ? shake(q.won, s.api.calm) * 0.03 : 0 }); if (i < 4) s.put(s.label(full(n / 2 ** (4 - i)), w * 0.92, 32, { snug: true, most: 21, sh: 1 }), x, LINE - h * 0.6); });
    s.put(s.label(full(n), 160, 50, { snug: true, most: 34, fill: C.yellow, sh: 2 }), J[4][0], LINE - J[4][1] * 1.3 * 0.72); s.put(s.label(full(n * 2), 190, 54, { snug: true, most: 36, sh: 2 }), J[5][0], LINE - J[5][1] * 1.3 * 0.72);
    s.put(s.piece('by2', [-34, -34, 34, 34], (c) => c.disc(0, 0, 32, C.red, 2).words('×2', 0, -1, 50, 50, { sans: true, most: 32, colour: C.cream })), 722, 470, { size: s.api.calm ? 1 : 1 + Math.sin(now * 3) * 0.04 });
    answers(s, q); q.won += dt; if (q.over) s.bits(J[4][0], 380, q.won, { colours: [C.yellow, C.gold] });
  } };
}
