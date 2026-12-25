import { C, clamp, scatter, tilt, type Cutter, type Sheet } from './sheet';

// What more than one game of the simple look is made with: animals, buildings, fruit and flowers, all cut from flat paper.

type Dye = [string, string];
export type Friend = 'fox' | 'bear' | 'rabbit' | 'frog' | 'cat' | 'owl';
export const FRIENDS: Friend[] = ['fox', 'owl', 'rabbit', 'frog', 'bear', 'cat'];
export const COAT: Record<Friend, [string, string, string]> = { fox: [C.peach, C.hot, C.cream], bear: [C.clay, C.brick, C.card], rabbit: [C.lilac, C.purple, C.cream], frog: [C.leaf, C.wood, C.moss], cat: [C.yellow, C.gold, C.card], owl: [C.teal, C.pine, C.card] };
/** The head of a friend, about 60 to each side, and its body under it, down to here. */
export function friend(c: Cutter, who: Friend, foot = 260) {
  const [coat, dark, pale] = COAT[who];
  const both = (d: (k: 1 | -1) => void) => { d(-1); d(1); }, eye = (x: number, y: number, r = 6.5) => both((k) => c.disc(k * x, y, r, C.ink, 0).disc(k * x + r * 0.3, y - r * 0.35, r * 0.3, C.cream, 0));
  if (foot) c.inside((g) => g.rect(-90, -200, 180, foot + 200), () => { c.cut('M-54 34C-66 96-70 170-74 280H74C70 170 66 96 54 34Z', coat, 2).cut('M-32 58C-42 120-44 190-46 280H46C44 190 42 120 32 58Z', pale, 0); });
  if (who === 'fox' || who === 'cat') both((k) => c.poly([[k * 60, -16], [k * 58, -86], [k * 12, -52]], coat, 1).poly([[k * 50, -34], [k * 50, -68], [k * 26, -48]], dark, 0));
  if (who === 'bear') both((k) => c.disc(k * 46, -46, 23, coat, 1).disc(k * 46, -46, 12, dark, 0));
  if (who === 'rabbit') both((k) => c.at(k * 25, -78, () => c.disc(0, 0, 17, coat, 1, 46).disc(0, 4, 8, dark, 0, 32), { turn: k * 0.16 }));
  if (who === 'frog') both((k) => c.disc(k * 34, -48, 25, coat, 1));
  if (who === 'owl') both((k) => c.poly([[k * 58, -30], [k * 60, -80], [k * 14, -56]], dark, 1));
  if (who === 'fox') c.cut('M-68-18C-62-70 62-70 68-18 60 22 26 50 0 58-26 50-60 22-68-18Z', coat, 2).cut('M-67-8C-40-4-18 14 0 50-26 48-58 24-67-8Z', pale, 0).cut('M67-8C40-4 18 14 0 50 26 48 58 24 67-8Z', pale, 0).cut('M-9 46Q0 38 9 46 6 58 0 58-6 58-9 46Z', C.ink, 0);
  else c.disc(0, 0, who === 'frog' ? 68 : 63, coat, 2, who === 'frog' ? 52 : 58);
  if (who === 'frog') { both((k) => c.disc(k * 34, -48, 15, C.cream, 0)); eye(34, -47, 7.5); both((k) => c.disc(k * 46, 6, 8, C.peach, 0)); c.strip('M-30 10Q0 36 30 10', C.ink, 4.5, 0); return; }
  if (who === 'owl') { both((k) => c.disc(k * 25, -6, 27, pale, 1).disc(k * 25, -6, 17, C.yellow, 0)); eye(25, -6, 9); c.poly([[-10, 12], [10, 12], [0, 32]], C.hot, 1); return; }
  if (who === 'bear') c.disc(0, 22, 27, pale, 0, 21).disc(0, 12, 9, C.ink, 0, 7).strip('M-9 27Q0 35 9 27', C.ink, 3.6, 0);
  if (who === 'rabbit') { both((k) => c.disc(k * 34, 18, 10, C.peach, 0)); c.rect(-8, 27, 7.4, 13, C.cream, 2, 0).rect(0.6, 27, 7.4, 13, C.cream, 2, 0).disc(0, 16, 8, C.hot, 0, 6).strip('M-14 25Q-6 31 0 23 6 31 14 25', C.ink, 3.4, 0); }
  if (who === 'cat') { for (const y of [-50, -36]) c.strip(`M-9 ${y}L9 ${y}`, dark, 6, 0); c.disc(0, 20, 24, pale, 0, 17).poly([[-7, 10], [7, 10], [0, 18]], C.hot, 0).strip('M-9 25Q-4 31 0 23 4 31 9 25', C.ink, 3.4, 0); both((k) => c.strip(`M${k * 34} 20L${k * 62} 14M${k * 34} 28L${k * 62} 30`, C.ink, 2.4, 0)); }
  eye(26, -9);
}

export type Fruit = 'apple' | 'orange' | 'pear' | 'plum';
export const FRUITS: { k: Fruit; dye: Dye }[] = [{ k: 'apple', dye: [C.red, C.rust] }, { k: 'orange', dye: [C.yellow, C.gold] }, { k: 'pear', dye: ['#a8c66c', '#86a84f'] }, { k: 'plum', dye: [C.purple, C.plum] }];
const SKIN: Record<Fruit, string> = {
  apple: 'M0-78C-20-98-92-104-98-28-102 38-54 96 0 86 54 96 102 38 98-28 92-104 20-98 0-78Z', orange: 'M0-92A92 92 0 1 1-.1-92Z',
  pear: 'M0-128C34-128 44-92 50-56 58-20 94 0 92 42 90 80 48 96 0 96-48 96-90 80-92 42-94 0-58-20-50-56-44-92-34-128 0-128Z', plum: 'M0-92C56-96 86-50 86 0 86 56 46 96 0 94-46 96-86 56-86 0-86-50-56-96 0-92Z',
};
/** About 95 to each side. */
export function fruitCut(c: Cutter, i: number, sh = 2) {
  const { k, dye } = FRUITS[i % 4], d = SKIN[k], top = k === 'pear' ? -124 : k === 'apple' ? -78 : -90;
  c.strip(`M0 ${top + 8}Q-2 ${top - 18} 8 ${top - 36}`, C.brick, 9, 1).cut(d, dye[0], sh).inside(d, () => { c.g.globalAlpha = 0.6; c.rect(0, -140, 120, 260, dye[1], 0, 0); c.g.globalAlpha = 1; });
  c.cut(`M8 ${top - 14}Q30 ${top - 58} 74 ${top - 40} 58 ${top + 2} 8 ${top - 14}Z`, C.wood, 1).cut(`M8 ${top - 14}Q42 ${top - 26} 74 ${top - 40} 58 ${top + 2} 8 ${top - 14}Z`, C.deep, 0); c.disc(-44, -30, 10, C.cream, 0, 16);
}

export function flower(c: Cutter, x: number, y: number, r: number, dye: string, sh = 1) { c.cut((g) => { for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.moveTo(x + Math.cos(a) * r + r * 0.6, y + Math.sin(a) * r); g.arc(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, r * 0.62, 0, 6.2832); } }, dye, sh).disc(x, y, r * 0.5, dye === C.yellow ? C.cream : C.yellow, 0); }
/** A flower on its stalk, whose foot stands here. */
export function bloom(c: Cutter, x: number, y: number, s: number, dye: string) { c.at(x, y, () => { c.strip('M0 4Q3-20 0-42', C.deep, 5, 0).cut('M0-8Q-26-14-24-34-4-28 0-8Z', C.deep, 0); flower(c, 0, -48, 11, dye, 1); }, { size: s }); }
export function grass(c: Cutter, x: number, y: number, s: number, fill: string) { c.at(x, y, () => { c.cut('M-26 6Q-22-22-34-40-10-28-8 0-6-34 0-56 8-34 8 0 12-26 34-38 22-18 26 6Z', fill, 1); }, { size: s }); }

/** A building that stands on this line. n picks its shape. */
export function house(c: Cutter, x: number, y: number, w: number, h: number, dye: Dye, n: number) {
  const pane = [C.cream, C.yellow];
  c.rect(x - w / 2, y - h, w, h + 6, dye[0], 3, 2); c.g.globalAlpha = 0.45; c.rect(x, y - h, w / 2, h + 6, dye[1], 0, 0); c.g.globalAlpha = 1;
  if (n % 3 === 0) c.poly([[x - w * 0.58, y - h + 2], [x, y - h - w * 0.46], [x + w * 0.58, y - h + 2]], dye[1], 1); else if (n % 3 === 1) c.rect(x - w * 0.56, y - h - 10, w * 1.12, 18, dye[1], 4, 1); else c.cut((g) => { g.moveTo(x - w * 0.5, y - h + 2); g.quadraticCurveTo(x - w * 0.5, y - h - w * 0.42, x, y - h - w * 0.42); g.quadraticCurveTo(x + w * 0.5, y - h - w * 0.42, x + w * 0.5, y - h + 2); g.closePath(); }, dye[1], 1);
  const cols = w > 130 ? 3 : 2, gap = w / cols, rows = Math.max(1, Math.floor((h - 78) / 58));
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) c.rect(x - w / 2 + gap * (q + 0.5) - 12, y - h + 26 + r * 58, 24, 32, pane[Math.floor(scatter(n * 13 + r * 5 + q) * 2)], n % 2 ? 12 : 3, 0);
  c.rect(x - 15, y - 44, 30, 50, dye[1] === C.brick ? C.card : C.brick, n % 2 ? 15 : 3, 0);
}
export const WALLS: Dye[] = [[C.peach, C.hot], [C.yellow, C.gold], [C.moss, C.hill], [C.lilac, C.purple], [C.card, C.dune], [C.clay, C.brick], ['#9fd0d6', C.sea]];
/** A row of buildings along this line, as wide as the page. */
export function town(c: Cutter, y: number, s: number, seed: number) { const { l, r } = c.all; let x = l - 60, n = seed; while (x < r + 120) { const w = (100 + scatter(n) * 60) * s, h = (170 + scatter(n + 40) * 150) * s; house(c, x + w / 2, y, w, h, WALLS[(n * 3) % 7], n); x += w + 8 * s; n++; } }
/** Clouds that stand still, high up, for the page a tall phone shows. */
export function high(c: Cutter, from: number) { for (let i = 0, y = from; y > c.all.t - 40; i++, y -= 120) c.cloud(500 + tilt(i + 3, 380), y, 0.7 + scatter(i) * 0.4); }
/** A wooden table top seen from above. */
export function boards(c: Cutter, fill = C.kraft, seam = '#c9a172', step = 130) { const { l, t, r, b } = c.all; c.fill(fill); for (let y = Math.floor(t / step) * step + 20; y < b; y += step) c.strip((g) => { g.moveTo(l - 5, y); g.lineTo(r + 5, y); }, seam, 3, 0); }
/** A clock whose coloured part shrinks as the time goes. left: 1 to 0. */
export function clockAt(s: Sheet, x: number, y: number, R: number, left: number, over: boolean, now: number) {
  const soon = left < 0.22 && !over, k = clamp(left, 0, 1);
  s.at(x, y, () => {
    s.put(s.piece('clock' + R, [-R, -R, R, R], (c) => c.disc(0, 0, R, C.red, 3).disc(0, 0, R * 0.83, C.cream, 1)), 0, 0); const { g } = s;
    g.fillStyle = soon ? C.peach : '#fbdf9b'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 0.72, -Math.PI / 2 - k * 6.2832, -Math.PI / 2); g.closePath(); g.fill();
    s.put(s.piece('ticks' + R, [-R, -R, R, R], (c) => { for (let i = 0; i < 12; i++) c.at(0, 0, () => c.rect(-1.6, -R * 0.76, 3.2, i % 3 ? 5 : 11, C.ink, 1, 0), { turn: (i * Math.PI) / 6 }); }), 0, 0);
    s.put(s.piece('hand' + R, [-6, -R, 6, 10], (c) => c.rect(-4, -R * 0.66, 8, R * 0.72, C.rust, 4, 1).disc(0, 0, 8, C.rust, 1)), 0, 0, { turn: -k * 6.2832 });
  }, { turn: soon && !s.api.calm ? Math.sin(now * 16) * 0.05 : 0 });
}
