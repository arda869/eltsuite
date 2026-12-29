import type { MiniGame } from './model';
import { breathOf, heldBack, optionsOf, quizAt } from './prizeRules';
import type { Edges, Shape } from './shape';
import { momentOf, type MiniPlay } from './rules';

// Where everything stands in Top prize and Double or nothing. The question comes first, then the answers, and the scene lies along the floor.
// In Top prize the scene has the whole frame after a right answer, once it has been looked at. In Double or nothing the table comes up over the answers.

/** How many steps of the strip go across its width: the ground they start from, ten steps, the last one wider. */
export const ACROSS = 11.5;
/** How high the strip is, as a part of its width. */
export const STRIP = 0.152;
/** Seconds the answer is looked at before the whole scene opens. */
const LOOKED = 0.9;
/** Answers with more letters than this stand in rows as wide as the screen, not two and two. */
const LONG = 20;

export type Box = { x: number; y: number; w: number; h: number };
export type Spots = { ask: Box; note: Box; answers: Box; helps: Box; tools: Box; /** The time, and the coins. */ time: Box; /** The strip along the floor. */ climb: Box; /** What lies behind the words. */ ground: Box[]; /** The words that come with the scene. */ told: Box;
  cols: number; ctl: number; /** A hundredth of the height the parts are measured in. */ u: number; ask1: number; ans1: number; small: number; /** Only the next prize is written on the strip. */ few: boolean; /** Whether the helps have their icons. */ icons: boolean;
  /** The computer, on a strip of its own on a phone held upright. Elsewhere it stands beside the coins. */ versus?: Box; /** Double or nothing: how many are left, the button that keeps the coins, and where the coins stand. */ pips?: Box; keep?: Box; stand?: Box };
/** What of this moment changes where things stand. */
export type Now = { /** Double or nothing. */ coins: boolean; /** The scene has the whole frame. */ open: boolean; /** The table is up, over the answers. */ rise: boolean; pic: boolean; long: boolean; pics: boolean; /** The learner plays against the computer (rival.ts). */ rival?: boolean };

/** drawn: there is a scene to open. Without one, the words stay. */
export function planNow(game: MiniGame, play: MiniPlay | null, g: number, playing: boolean, drawn = true): Now {
  const coins = game.game === 'double', p = playing && play ? heldBack(game, play, g)?.play ?? play : null, m = p && momentOf(game, p, g);
  if (!play || !p || !m) return { coins, open: true, rise: false, pic: false, long: false, pics: false };
  const it = quizAt(game, play, m.i), all = optionsOf(game, it, ''), up = drawn && opened(game, play, m, g);
  return { coins, rise: coins && up, open: !coins && up, pic: !!it.cp?.some(Boolean), long: Math.max(...all.map((a) => a.w.length)) > LONG, pics: all.length > 0 && all.every((a) => a.p) };
}
/** A right answer has been looked at for long enough. */
export function opened(game: MiniGame, play: MiniPlay, m: { i: number; ended: boolean }, g: number) {
  const k = play.a[m.i]; return m.ended && !!k?.r && g - (k.t ?? 0) > breathOf(game, play, m.i) + LOOKED;
}

export type PrizeShape = Shape & { spots: Spots } & Pick<Now, 'open' | 'coins' | 'rise'>;
/** Where everything stands. wide: a frame of 4 by 3 in the middle, with the scene or its colours at its sides. */
export function prizeShape(w: number, h: number, safe: Edges, now: Now, /** On a phone, as an app: every button is large enough for a thumb. */ app = false): PrizeShape {
  const X = safe.left, Y = safe.top, W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, tall = W < 620 && H > W * 1.02, side = !tall && H < 430 && W > 560;
  const how: Shape['how'] = tall ? 'tall' : side ? 'side' : 'wide', bw = how === 'wide' ? Math.min(W, H * 1.9) : W, bx = X + (W - bw) / 2, u = H / 100;
  const box = (x: number, y: number, bw2: number, bh: number): Box => ({ x: Math.round(bx + (x * bw) / 100), y: Math.round(Y + y * u), w: Math.round((bw2 * bw) / 100), h: Math.round(bh * u) });
  const px = (x: number, y: number, bw2: number, bh: number): Box => ({ x: Math.round(X + x), y: Math.round(Y + y), w: Math.round(bw2), h: Math.round(bh) });
  const s = tall ? tallSpots(W, H, now, px, app) : side ? sideSpots(W, H, now, px, app) : wideSpots(bw, H, now, box, Math.min(u, bw * 0.0084));
  if (now.coins) purse(s, how, W, H, now, how === 'wide' ? box : px);
  // The frame the scene is drawn in, 4 by 3. As a strip, it is as wide as the strip and its middle is the strip's.
  const mid = (b: Box, wide: number): Box => { const fh = (wide * 3) / 4; return { x: Math.round(b.x + (b.w - wide) / 2), y: Math.round(b.y + b.h / 2 - fh / 2), w: Math.round(wide), h: Math.round(fh) }; };
  const whole = how === 'wide' ? mid(px(0, 0, W, H), Math.min(W, (H * 4) / 3)) : tall ? now.coins ? mid(px(0, H * 0.4, W, H * 0.6), W) : mid(px(0, H * 0.2, W, H * 0.8), H * 0.66) : mid(px(0, 0, W, H), (H * 4) / 3);
  const frame = now.open ? whole : now.coins ? mid(s.stand!, s.stand!.w) : mid(s.climb, s.climb.w);
  return { how, w, h, frame, spots: s, open: now.open, coins: now.coins, rise: now.rise, plate: { w: W, h: 0 }, text: 20, pic: 0, col: 0, low: H < 330 };
}
type Make = (x: number, y: number, w: number, h: number) => Box;

/** `u` is what the words and buttons are measured in: a hundredth of the height, or less where the box is narrow. */
function wideSpots(W: number, H: number, { pic, long, pics, rival }: Now, b: Make, u: number): Spots {
  const ctl = Math.round(Math.max(38, 7.4 * u)), rows = long && !pic && !pics;
  // In a wide box the words use the width, and the strip stays in the middle, no higher than it was.
  const k = Math.min(1, (H * 1.42) / W), t = ((ctl * 3 + 16) / W) * 100, r = ((ctl * ((W > H ? 5.2 : 4.5) + (rival ? 2.9 : 0))) / W) * 100, s = 100 * STRIP * (W / H) * k, top = 100 - s;
  // A picture beside the question takes its room from the rows of answers, and four rows take theirs from the question.
  const q = pic ? 33 : rows ? 21 : 27, a = 12.5 + q + (pic ? 3.2 : 2.5), foot = top - 6.2;
  return { ctl, u, small: Math.max(15, 3 * u), few: W < 600, icons: W >= 800 && W > H && !rival, cols: pics ? 4 : rows ? 1 : 2, tools: b(4, 3, 20, 7.4), helps: b(4 + t, 3, 92 - t - r, 7.4), time: b(46, 3, 50, 7.4), ask: b(5, 12.5, 90, q), answers: b(4, a, 92, foot - a), note: b(4, foot + 0.4, 92, 5.4), climb: b(50 - 50 * k, top, 100 * k, s), ground: [b(-200, -20, 500, top + 20)], told: b(10, 12, 80, 13), ask1: (pic ? 8 : 9.6) * u, ans1: (rows ? 4.9 : 6.9) * u };
}
/** What Double or nothing has in other places: the button that keeps the coins is on the table, beside its pile. */
function purse(s: Spots, how: Shape['how'], W: number, H: number, { rise, pic, pics, rival }: Now, b: Make) {
  if (how === 'wide') {
    const c = s.climb, bx = (x: number, w: number) => b(x, 0, w, 0), full = (k: { x: number; w: number }, y: number, h: number): Box => ({ x: k.x, y: Math.round(y), w: k.w, h: Math.round(h) });
    s.pips = s.helps; s.keep = full(bx(4, 35), c.y + c.h * 0.19, c.h * 0.62); s.stand = full(bx(40, 59), c.y, c.h);
    if (rise) { const t = b(0, 53, 100, 47); s.climb = t; s.ground = [{ ...s.ground[0], h: t.y - s.ground[0].y }]; s.note = b(4, 43, 92, 7.5); s.keep = b(4, 78, 35, 12.6); s.stand = b(40, 54, 58, 45); }
    return;
  }
  if (how === 'tall') {
    const m = W < 360 ? 12 : 16, I = W - m * 2, top = 10 + s.ctl + 8 + (rival ? 40 : 0), h = Math.max(118, H * 0.17), foot = H - h, end = foot - 12, all = end - top, a = pics ? all * 0.6 : Math.min(all * (pic ? 0.5 : 0.6), 4 * 80), q = all - a - 10 - 24;
    s.ask = b(m, top, I, q); s.pips = b(m, top + q + 4, I, 18); s.answers = b(m, top + q + 34, I, a); s.climb = b(0, foot, W, h); s.ground = [b(-100, -50, W + 200, foot + 50)];
    s.keep = b(m, foot + (h - 58) / 2 + 4, I * 0.49, 58); s.stand = b(m + I * 0.5, foot, I * 0.52, h);
    s.note = b(m, top + q - 14, I, 42);
    if (rise) { const y = H * 0.5; s.climb = b(0, y, W, H - y); s.ground = [b(-100, -50, W + 200, y + 50)]; s.note = b(m, y - 70, I, 60); s.keep = b(m, H - 84, I, 58); s.stand = b(10, y + 6, W - 20, H - y - 96); }
    return;
  }
  const m = 14, L = Math.round(W * 0.47), I = L - m * 2 - 4, over = 16 + s.ctl, h = Math.max(78, H * 0.24), foot = H - h; s.climb = b(0, foot, L - 8, h); s.ground = [b(-60, -20, W + 200, foot + 20), b(L - 8, -20, W, H + 60)];
  s.ask = b(m, over, I, foot - over - 30); s.pips = b(m, foot - 25, I, 18); s.note = { ...s.pips, y: s.pips.y - 8, h: 32 };
  s.answers = { ...s.answers, h: s.answers.h + s.ctl + 8 }; s.keep = b(m, foot + (h - 50) / 2 + 2, I * 0.46, 50); s.stand = b(m + I * 0.48, foot, I * 0.53, h);
  if (rise) { const y = H * 0.52; s.climb = b(0, y, L - 8, H - y); s.ground = [b(-60, -20, W + 200, y + 20), s.ground[1]]; s.ask = b(m, over - 4, I, y - over - 32); s.note = b(m, y - 34, I, 30); s.stand = b(m + I * 0.48, y, I * 0.53, H - y); s.keep = b(m, H - 64, I * 0.47, 50); }
}
function tallSpots(W: number, H: number, { pic, pics, rival }: Now, b: Make, app: boolean): Spots {
  const m = W < 360 ? 12 : 16, I = W - m * 2, ctl = app ? 48 : H < 600 ? 40 : 44, s = Math.max(W * STRIP * 1.08, Math.min(H * 0.105, 96)), cols = pics ? 2 : 1, foot = H - s, h = foot - 12 - ctl, y0 = 10 + ctl + 8 + (rival ? 40 : 0), high = h - 10 - y0;
  // The question has what four rows leave.
  const a = Math.min(cols === 2 ? high * 0.6 : high * (pic ? 0.5 : 0.6), 4 * 78), q = high - a - 10;
  return { ctl, u: H / 100, small: 15, cols, few: true, icons: false, ask1: Math.min(W * 0.1, H * 0.066), ans1: Math.min(W * 0.074, 32), tools: b(m, 10, I, ctl), time: b(m, 10, I, ctl), ...(rival ? { versus: b(m, 10 + ctl + 8, I, 32) } : {}), ask: b(m, y0, I, q), answers: b(m, y0 + q + 10, I, a), helps: b(m, h, I, ctl), note: b(m, h - 4, I, ctl + 8), climb: b(0, foot, W, s), ground: [b(-100, -50, W + 200, foot + 50)], told: b(m, rival ? Math.max(H * 0.12, y0 + 4) : H * 0.12, I, H * 0.12) };
}
function sideSpots(W: number, H: number, { pics }: Now, b: Make, app: boolean): Spots {
  const m = 14, ctl = app ? 46 : 38, L = Math.round(W * 0.47), R = W - L - m, s = L * STRIP + 4, I = L - m * 2 - 4, y = 10 + ctl + 8;
  return { ctl, u: H / 100, small: 15, cols: pics ? 2 : 1, few: true, icons: true, ask1: H * 0.105, ans1: H * 0.078, told: b(W * 0.15, 14, W * 0.7, 60), answers: b(L, y, R, H - y * 2 + 2), helps: b(L, H - 10 - ctl, R, ctl), note: b(L, H - 12 - ctl, R, ctl + 4), time: b(L, 10, R, ctl), tools: b(m, 10, L, ctl), ask: b(m, y, I, H - s - y - 6), climb: b(0, H - s, L - 8, s), ground: [b(-60, -20, W + 200, H - s + 20), b(L - 8, -20, W, H + 60)] };
}
