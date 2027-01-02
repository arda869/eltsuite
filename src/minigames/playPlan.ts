import type { MiniKind, MiniLook } from './model';
import type { Edges, Shape } from './shape';

// Where everything stands in the minigames whose clue goes first: across the top, growing with the screen, then what learners answer with, and
// the scene last. The drawn worlds ask for their own places in it (`WorldApi.zones`), so what is pressed and what is drawn are planned together.

export type Box = { x: number; y: number; w: number; h: number };
export type How = 'wide' | 'tall' | 'side';
/** What the drawn world is told: how the screen stands, how many pixels the frame is across and down, and the places in it, as parts of the frame. */
export type Zones = { how: How; px: number; high: number; /** Where the scene of the game stands. */ field: Box; /** Where the things that are pressed stand. */ tray: Box };
export type PlaySpots = { /** The height of a button in the bar. */ ctl: number; /** A hundredth of the height. */ u: number; small: number; /** The three parts of the bar: its buttons, how far, and the time and stars. */ tools: Box; /** Room for one heart and a number only. */ one?: boolean; /** On a phone on its side, two rows under the clue, both from its left. */ two?: boolean; mid: Box; right: Box; clue: Box; /** The largest its words may be. */ most: number; /** Where the answers to choose from stand, where they are not in the scene. */ panel?: Box; /** The computer, where it has a place of its own: a strip on a phone held upright, a small card on one on its side. On a wide screen it stands beside the score. */ versus?: Box };
export type PlayShape = Shape & { play: PlaySpots; zones: Zones };
export type Wanted = { /** Some clues are pictures. */ pic: boolean; /** A question is asked, with its answers in the panel. */ asking?: boolean; look?: MiniLook; /** The learner plays against the computer (rival.ts). */ rival?: boolean; /** Each question has a time, which stands with the stars. */ timed?: boolean; /** On a phone, as an app: Pause is the only button, and large enough for a thumb. */ app?: boolean };

/** What a game's places are worked out from. The boxes are in pixels, from the middle 4 by 3 of a wide screen, or from the whole of a phone. */
type Stand = Wanted & { W: number; H: number; /** The space at its sides. */ m: number; /** Under the bar. */ c: number; /** Under the clue. */ y: number; /** Where the picture starts, beside the clue. */ x: number; /** Where the buttons end. */ b: number; /** So many hundredths down, under the bar. */ v: (n: number) => number; box: (x: number, y: number, w: number, h: number) => Box };
type Places = Pick<Zones, 'field' | 'tray'> & Partial<Pick<PlaySpots, 'clue' | 'mid' | 'right' | 'most' | 'panel' | 'versus' | 'one' | 'two'>> & { /** The whole picture, 4 by 3, where it is not as high as the screen. */ frame?: Box };
/** One place for everything, as large as there is. */
const all = (b: Box): Places => ({ field: b, tray: b });
/** A picture of its own size: 4 by 3, or 3 by 4. */
const wideOf = (h: number) => (h * 4) / 3, highOf = (w: number) => (w * 4) / 3;
/** The clue on a wide screen, so many hundredths high. */
const clueOf = ({ W, m, v, box }: Stand, n: number) => box(m, v(12.5), W - m * 2, v(12.5 + n) - v(12.5));
/** How wide the computer’s card is on a phone on its side, and how high its strip is on one held upright. */
const CARD = 84, STRIP = 32;
/** How wide the two sides of Noughts and crosses are beside each other, in full: “Crosses (you) 2” and “Noughts 1”. */
export const SIDES_W = 300;
/** On a phone on its side: how wide the hearts are, and how wide the stars are, with the time beside them if there is one. */
const HEARTS = 84, starsOf = (timed?: boolean) => (timed ? 132 : 74);
/** There, a short clue between the buttons and what has been done, so all the rest is the game's. Nothing in the row lies on anything else. */
const short = ({ W, m, b, app, rival, timed, box }: Stand, h: number) => {
  const own = starsOf(timed), one = !!rival && !!timed && W < 640, wide = one ? 50 : HEARTS, hearts = Math.min(W * 0.71, W - m - own - 8 - wide), end = hearts - 8 - (rival ? CARD + 8 : 0), from = app ? b : m + Math.min(140, Math.max(94, end - 340));
  return { two: false, clue: box(from, 10, end - from, h), ...(rival ? { versus: box(end + 8, 10, CARD, 38) } : {}), one, mid: box(hearts, 10, wide, 38), right: box(W - m - own, 10, own, 38) };
};
/** The picture stands at the foot, no wider than the screen. */
const low = (W: number, H: number, b: Box, box: Stand['box']): Places => { const w = Math.min(W, (b.h * 4) / 3); return { ...all(box(b.x, b.y, b.w, b.h)), frame: box(b.x + (b.w - w) / 2, H - w * 0.75, w, w * 0.75) }; };
const PASSING: Record<How, (s: Stand) => Places> = {
  wide: ({ W, H, m, y, box }) => low(W, H, { x: m * 0.5, y: y - 6, w: W - m, h: H - y + 6 }, box),
  tall: ({ W, H, y, box }) => low(W, H, { x: 0, y: y - 4, w: W, h: H - y + 4 }, box),
  side: ({ W, H, x, box }) => low(W - x, H, { x: x - 8, y: 0, w: W - x + 8, h: H }, box),
};
const PLACES: Partial<Record<MiniKind, Record<How, (s: Stand) => Places>>> = {
  // The bridge, and the loose letters under it.
  bridge: {
    wide: ({ W, m, y, v, pic, box }) => { const t = v(pic ? 69.5 : 69); return { field: box(W * 0.015, y, W * 0.97, v(pic ? 68.5 : 68) - y), tray: box(m, t, W - m * 2, v(95.5) - t) }; },
    tall: ({ W, H, y, box }) => { const all = H - 12 - y, b = all * 0.42; return { field: box(4, y, W - 8, b), tray: box(8, y + b + 8, W - 16, all - b - 8) }; },
    side: ({ W, H, m, x, box }) => ({ field: box(x, 8, W - x - 8, H * 0.5), tray: box(x, H * 0.55, W - x - m, H * 0.45 - 8) }),
  },
  popup: {
    wide: ({ W, m, y, v, box }) => all(box(m * 0.6, y - 4, W - m * 1.2, v(97.5) - y + 4)),
    tall: ({ W, H, y, box }) => all(box(6, y - 4, W - 12, H - 8 - y)),
    side: ({ W, H, x, box }) => all(box(x, 6, W - x - 8, H - 12)),
  },
  // The three answers in a row, and the tracks under them.
  track: {
    wide: ({ W, H, m, y, v, box }) => ({ field: box(m, y, W - m * 2, v(57) - y), tray: box(0, v(58), W, H - v(58)) }),
    tall: ({ W, H, y, box }) => { const w = W * 1.3; return { field: box(8, y + 22, W - 16, H * 0.15), tray: box(0, y + H * 0.15, W, H - y - H * 0.15), frame: box((W - w) / 2, H - 128 - w * 0.75, w, w * 0.75) }; },
    side: ({ W, H, m, c, x, box }) => { const l = x - 12; return { clue: box(l * 0.62, 10, W - l * 0.62 - m, H * 0.2), mid: box(m, c, l, 34), right: box(m, c + 42, l * 0.62, 34), versus: box(m, c + 84, CARD, 34), field: box(W * 0.2, H * 0.27, W * 0.6, H * 0.23), tray: box(0, H * 0.5, W, H * 0.5) }; },
  },
  // Balloons and fruit go by under the clue, two by two: the picture is as high as their part, and more of it is seen at its sides.
  balloon: PASSING, fruit: PASSING,
  // The board; and once a square is chosen, its question across the top and the answers beside the board or under it.
  noughts: {
    wide: ({ W, m, pic, asking, look, v, box }) => {
      const I = W - m * 2, t = asking ? v(pic ? 45 : 41) : v(21.5), s = Math.min(v(97.5) - t, W * (asking ? 0.42 : 0.7)), b = box(asking ? m : (W - s) / 2, t, s, s);
      return { ...all(b), frame: round(b, look), clue: asking ? box(m, v(12.5), I, v(pic ? 42.5 : 37.5) - v(12.5)) : box(m, v(12), I, v(19.5) - v(12)), most: (v(asking ? 21.5 : 17.4) - v(12.5)), panel: box(m + s + W * 0.035, t, I - s - W * 0.035, v(97.5) - t) };
    },
    // The two sides stand beside the buttons where both names fit there, and in a row of their own under them where they don't.
    tall: ({ W, H, m, c: top, y: under, b: end, asking, look, box }) => {
      const row = W - m - end < SIDES_W, c = top + (row ? 40 : 0), y = under + (row ? 40 : 0), I = W - m * 2, s = asking ? Math.min(W * 0.72, H * 0.31) : Math.min(W - (look === 'adult' ? 62 : 34), H * 0.5), t = asking ? y : c + 58 + Math.max(20, (H - c - 58 - s) * 0.36), b = box((W - s) / 2, t, s, s), p = t + s + 22;
      return { ...all(b), frame: round(b, look), ...(asking ? (row ? { clue: box(m, c, I, y - c - 10) } : {}) : { clue: box(m, c, I, 58), most: 24 }), mid: row ? box(m, top - 2, I, 34) : box(end, 10, W - m - end, 40), panel: box(m, p, I, Math.min(H - 12 - p, 3 * 82)) };
    },
    side: ({ W, H, m, x, asking, look, box }) => {
      const s = (H - 34) * (asking ? 0.86 : 1), l = asking ? x + 14 : x - 12 + (W - x + 12 - s) / 2, b = box(l, (H - s) / 2, s, s);
      return { ...all(b), frame: round(b, look), panel: box(l + s + 26, 14, W - l - s - 26 - m, H - 28) };
    },
  },
  // The savannah, with the animals across all of it.
  safari: {
    wide: (s) => ({ ...all(s.box(s.m * 0.6, s.v(29), s.W - s.m * 1.2, s.v(97.5) - s.v(29))), clue: clueOf(s, 15) }),
    tall: ({ W, H, m, c, box }) => { const q = H * 0.125, y = c + q + 10, f = W * 1.1; return { clue: box(m, c, W - m * 2, q), ...all(box(0, y, W, H - y)), frame: box((W - f) / 2, H - highOf(f), f, highOf(f)) }; },
    side: ({ W, H, m, c, x, box }) => { const f = W * 0.69; return { clue: box(W * 0.25, 10, W * 0.73 - m, H * 0.17), mid: box(m, c, x - 12, 34), right: box(m, c + 42, W * 0.24, 34), versus: box(m, c + 84, CARD, 34), ...all(box(0, H * 0.2, W, H * 0.8)), frame: box((W - f) / 2 + 46, H - f * 0.735, f, f * 0.75) }; },
  },
  // The players, and the button to pass it on under them.
  potato: {
    wide: (s) => ({ ...all(s.box(s.m * 0.6, s.v(42), s.W - s.m * 1.2, s.v(97.5) - s.v(42))), clue: clueOf(s, 28), most: s.v(21.5) - s.v(12.5), panel: s.box(s.W * 0.3, s.v(88), s.W * 0.4, s.v(97.8) - s.v(88)) }),
    tall: ({ W, H, m, c, box }) => { const q = H * 0.24, y = c + q + 10, b = Math.max(56, H * 0.08); return { clue: box(m, c, W - m * 2, q), ...all(box(6, y - 4, W - 12, H - 8 - y)), panel: box(m + 20, H - 14 - b, W - m * 2 - 40, b), frame: box(0, H - 26 - b - highOf(W), W, highOf(W)) }; },
    side: ({ W, H, m, c, box }) => { const l = W * 0.42, f = W - l - 4, b = 52, foot = box(m, H - 44, l - m, 34); return { two: false, mid: foot, right: foot, clue: box(m, c, l - m, H - 52 - c), most: H * 0.16, ...all(box(l, 6, f, H - 12)), panel: box(l + f * 0.2, H - 10 - b, f * 0.6, b), frame: box(l, H - 24 - b - f * 0.75 * 0.985, f, f * 0.75) }; },
  },
  // The board with the sentence, and the wagons under it.
  train: {
    wide: (s) => { const { W, m, pic, v, box } = s, q = pic ? 25 : 16, a = q + 17; return { clue: clueOf(s, q), most: v(18.9) - v(12.5), field: box(m, v(a), W - m * 2, v(a + 20) - v(a)), tray: box(m * 0.5, v(a + 22.5), W - m, v(98) - v(a + 22.5)) }; },
    tall: ({ W, H, m, c, pic, box }) => { const q = H * (pic ? 0.2 : 0.14), y = c + q + 14, g = Math.max(highOf(W), H * 0.8), f = g * 0.75; return { clue: box(m, c, W - m * 2, q), field: box(8, y, W - 16, H * 0.155), tray: box(6, y + H * 0.172, W - 12, H * 0.828 - 8 - y), frame: box((W - f) / 2, H - g, f, g) }; },
    side: (s) => { const { W, H, m, box } = s, g = W * 0.75; return { ...short(s, H * 0.2), field: box(m, H * 0.25, W - m * 2, H * 0.22), tray: box(8, H * 0.5, W - 16, H * 0.49), frame: box(0, (H - g) * 0.55, W, g) }; },
  },
  // The cards; in one row while a reason is chosen under them.
  odd: {
    wide: (s) => { const { W, m, asking, v, box } = s, I = W - m * 2; return { clue: clueOf(s, 13), most: v(19.3) - v(12.5), ...all(box(m, v(28), I, v(asking ? 43 : 97.5) - v(28))), panel: box(m, v(46), I, v(97.5) - v(46)) }; },
    tall: ({ W, H, m, c, asking, box }) => { const I = W - m * 2, q = H * (asking ? 0.12 : 0.095), y = c + q + (asking ? 22 : 12), b = asking ? H * 0.235 : H - 16 - y, f = wideOf(H * 0.86); return { clue: box(m, c, I, q), ...all(box(m, y, I, b)), panel: box(m, y + b + 14, I, Math.min(H - y - b - 28, 288)), frame: box((W - f) / 2, H * 0.14, f, H * 0.86) }; },
    side: ({ W, H, m, x, asking, box }) => ({ most: H * 0.105, ...all(box(x, 12, W - x - m, asking ? H * 0.2 : H - 24)), panel: box(x, H * 0.2 + 24, W - x - m, H * 0.8 - 36), frame: box(0, (H - W * 0.75) / 2, W, W * 0.75) }),
  },
  // The things on their shelves, and the answers under them or beside them.
  missing: {
    wide: (s) => { const { W, m, v, box } = s, I = W - m * 2; return { clue: clueOf(s, 11), most: v(18.7) - v(12.5), ...all(box(m, v(26), I, v(69) - v(26))), panel: box(m, v(71.2), I, v(97.8) - v(71.2)) }; },
    tall: ({ W, H, m, c, box }) => { const I = W - m * 2, p = H * 0.27, f = wideOf(H * 0.88); return { clue: box(m, c, I, 54), most: 26, ...all(box(m, c + 66, I, H - 94 - p - c)), panel: box(m, H - 14 - p, I, p), frame: box((W - f) / 2, H * 0.12, f, H * 0.88) }; },
    side: (s) => { const { W, H, m, box } = s, g = W * 0.75; return { ...short(s, 46), most: 26, ...all(box(m, 66, W * 0.62 - m, H - 78)), panel: box(W * 0.62 + 18, 66, W * 0.38 - 18 - m, H - 78), frame: box(0, (H - g) / 2, W, g) }; },
  },
  drums: {
    wide: (s) => ({ clue: clueOf(s, 19), most: s.v(23.5) - s.v(12.5), ...all(s.box(s.m, s.v(34), s.W - s.m * 2, s.v(97.5) - s.v(34))) }),
    tall: ({ W, H, m, c, box }) => { const q = H * 0.14, t = c + q, g = highOf(W); return { clue: box(m, c, W - m * 2, q), most: 54, ...all(box(0, t, W, H - t)), frame: box(0, t + Math.max(0, H - t - g) * 0.7, W, g) }; },
    side: ({ W, H, m, c, x, box }) => { const l = x - 12, g = H * 1.1, f = wideOf(g); return { clue: box(m, c, l - m, H * 0.45), most: H * 0.11, ...all(box(l, 0, W - l, H)), frame: box(l + (W - l - f) / 2, H - g, f, g) }; },
  },
  // The page with the sentence, and the words to choose from.
  bugs: {
    wide: (s) => { const { W, m, v, box } = s, I = W - m * 2; return { clue: clueOf(s, 9), most: v(17.5) - v(12.5), field: box(m, v(23.5), I, v(69.5) - v(23.5)), tray: box(m, v(71), I, v(98.5) - v(71)) }; },
    tall: ({ W, H, m, c, box }) => { const b = H * 0.46; return { clue: box(m, c, W - m * 2, 48), most: 26, field: box(8, c + 58, W - 16, b), tray: box(8, c + 70 + b, W - 16, H * 0.2), frame: box(0, H - highOf(W), W, highOf(W)) }; },
    side: (s) => { const { W, H, m, box } = s, g = W * 0.75; return { ...short(s, 44), most: 24, field: box(m, 62, W - m * 2, H * 0.5), tray: box(W * 0.14, 70 + H * 0.5, W * 0.72, H * 0.5 - 78), frame: box(0, (H - g) / 2, W, g) }; },
  },
  maze: {
    wide: (s) => ({ clue: clueOf(s, 21), ...all(s.box(0, s.v(35.5), s.W, s.v(98) - s.v(35.5))) }),
    tall: ({ W, H, m, c, box }) => { const q = H * 0.17, y = c + q + 10; return { clue: box(m, c, W - m * 2, q), ...all(box(6, y - 4, W - 12, H - 8 - y)), frame: box(0, (y + H) / 2 - W * 0.375, W, W * 0.75) }; },
    side: ({ W, H, x, box }) => { const f = wideOf(H); return { most: H * 0.105, ...all(box(x, 6, W - x - 8, H - 12)), frame: box(x + (W - x - f) / 2, 0, f, H) }; },
  },
  // The stone with the sentence, and the words over the water.
  echo: {
    wide: (s) => { const { W, m, v, box } = s, I = W - m * 2; return { clue: clueOf(s, 9), most: v(17.5) - v(12.5), field: box(m, v(22.5), I, v(39.5) - v(22.5)), tray: box(m, v(61), I, v(98) - v(61)) }; },
    tall: ({ W, H, m, c, box }) => ({ clue: box(m, c, W - m * 2, 56), most: 25, field: box(8, c + 64, W - 16, H * 0.13), tray: box(8, H * 0.5, W - 16, H * 0.485), frame: box(0, H - highOf(W), W, highOf(W)) }),
    side: (s) => { const { W, H, m, box } = s, g = W * 0.75; return { ...short(s, 44), most: 24, field: box(m, 60, W - m * 2, H * 0.21), tray: box(W * 0.25, 60 + H * 0.23, W * 0.75 - m, H * 0.77 - 68), frame: box(0, (H - g) / 2, W, g) }; },
  },
};
/** The frame a board in this place stands in: the board is the middle of it. */
function round(b: Box, look?: MiniLook): Box { const [high, off] = look === 'simple' ? [0.84, 0.064] : [0.94, 0.03], h = b.h / high, w = (h * 4) / 3; return { x: Math.round(b.x + (b.w - w) / 2), y: Math.round(b.y - h * off), w: Math.round(w), h: Math.round(h) }; }

/** Whether a game is arranged here. The others stand as shape.ts says. */
export const arranged = (kind: MiniKind) => !!PLACES[kind];

/** All that is under or beside the clue, in pixels: where a game stands that is not drawn. */
export function placeIn({ frame: f, zones: { field: a, tray: b } }: PlayShape): Box {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), r = Math.max(a.x + a.w, b.x + b.w), low = Math.max(a.y + a.h, b.y + b.h);
  return { x: f.x + x * f.w, y: f.y + y * f.h, w: (r - x) * f.w, h: (low - y) * f.h };
}
/** The same places in a picture with nothing round it: before Play, and on the cover of a downloaded game. */
export function filled(kind: MiniKind, tall = false): Zones {
  const W = tall ? 750 : 1000, H = tall ? 1000 : 750, how = tall ? 'tall' : 'wide', part = (b: Box): Box => ({ x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H });
  const own = PLACES[kind]?.[how]({ W, H, m: tall ? 24 : 40, c: 24, y: 24, x: 0, b: 0, v: (n) => (n * H) / 100, pic: false, box: (x, y, w, h) => ({ x, y, w, h }) }) ?? all({ x: 0, y: 0, w: W, h: H });
  return { how, px: W, high: H, field: part(own.field), tray: part(own.tray) };
}

export function playShape(kind: MiniKind, w: number, h: number, safe: Edges, { pic, asking, look, rival = false, timed = false, app }: Wanted): PlayShape {
  const X = safe.left, Y = safe.top, W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, tall = W < 620 && H > W * 1.02, side = !tall && H < 430 && W > 560, how: How = tall ? 'tall' : side ? 'side' : 'wide';
  const fw = (H * 4) / 3, u = (how === 'wide' ? Math.min(H, W * 0.9) : H) / 100, bw = how === 'wide' ? Math.min(W, fw) : W, bx = X + (W - bw) / 2, m = how === 'wide' ? bw * 0.04 : tall ? 12 : 14, I = bw - m * 2;
  const box = (x: number, y: number, a: number, b: number): Box => ({ x: Math.round(bx + x), y: Math.round(Y + y), w: Math.round(a), h: Math.round(b) });
  const ctl = app ? 48 : Math.round(how === 'wide' ? Math.max(38, 7.4 * u) : side ? 38 : 40), end = m + (app ? 1 : 3) * ctl + (app ? 10 : 14), top = how === 'wide' ? 3 * u : 10, bar = Math.max(12.5 * u, top + ctl + 6), v = (n: number) => bar + ((n - 12.5) / 87.5) * (H - bar);
  // On a screen that is higher than wide, such as a tablet held upright, the picture is as wide as the screen and has more sky over it.
  const f = how === 'wide' && W < H ? W * 1.03 : fw, whole = { x: Math.round(X + (W - f) / 2), y: Math.round(Y + (H - f * 0.75) * (f < fw ? 0.9 : 1)), w: Math.round(f), h: Math.round(f * 0.75) }, L = Math.round(W * 0.31), low = H - 10 - 34, c0 = top + ctl + (how === 'wide' ? 0 : how === 'tall' ? 8 : 10), c = c0 + (rival && tall ? STRIP + 8 : 0), q = how === 'wide' ? v(12.5 + (pic ? 30 : 21)) - bar : H * (pic ? 0.25 : 0.17);
  // On its side, the hearts have a row of their own where the time or the computer stands with them.
  const two = side && (rival || timed);
  const clue = how === 'wide' ? box(m, bar, I, q) : tall ? box(m, c, I, q) : box(m, c, L - m, low - 8 - c - (two ? 42 : 0)), tools = box(m, top, side ? L : I, ctl);
  const play: PlaySpots = { ctl, u, small: how === 'wide' ? Math.max(15, 3 * u) : side ? 14 : 15, tools, clue, two, most: how === 'wide' ? 7.6 * u : tall ? Math.min(W * 0.085, H * 0.045) : H * 0.075,
    mid: how === 'wide' ? (rival ? box(m + 3 * ctl + 28, top, I - 3 * ctl - 28, ctl) : tools) : tall ? box(end, top, W - m - end - 118, ctl) : box(m + (rival ? CARD + 8 : 0), low - (two ? 42 : 0), two && rival ? L - m - CARD - 8 : L - m, 34), right: side ? box(m, low, L - m, 34) : tools, ...(!rival || how === 'wide' ? {} : { versus: tall ? box(m, c0, I, STRIP) : box(m, low - 42, CARD, 34) }) };
  const { field, tray, frame = whole, ...own } = PLACES[kind]![how]({ W: bw, H, m, c, y: how === 'wide' ? bar + q + 2.5 * u : c + q + 10, x: L + 12, b: end, v, pic, asking, look, rival, timed, app, box }), part = (b: Box): Box => ({ x: (b.x - frame.x) / frame.w, y: (b.y - frame.y) / frame.h, w: b.w / frame.w, h: b.h / frame.h });
  const asks = own.clue ?? clue;
  return { how, w, h, frame, play: { ...play, ...own, ...(rival ? {} : { versus: undefined }) }, zones: { how, px: frame.w, high: frame.h, field: part(field), tray: part(tray) }, plate: { w: asks.w, h: asks.h }, text: 20, pic: Math.round(Math.min(asks.h - 16, asks.w * 0.3)), col: 0, low: false };
}

/** How large the words of a clue can be in its place: as large as fits, no larger than the short ones are. */
export function clueSize(text: string, w: number, h: number, most: number) {
  const longest = Math.max(1, ...text.split(/\s+/).map((x) => x.length));
  for (let n = Math.round(most); ; n--) { const across = Math.max(4, Math.floor(w / (n * 0.51))), lines = text.length * n * 0.51 <= w ? 1 : Math.ceil((text.length * 1.12) / across); if (n <= 14 || (lines * n * 1.24 <= h && longest * n * 0.58 <= w)) return n; }
}

/** Cards of one size in this place: as many rows as make them the largest, the last row in the middle. Their middles and sizes, in parts of the frame. */
export function cellsOf(n: number, z: Zones, b: Box = z.tray, gap = 0.018): Box[] {
  const W = b.w * z.px, H = b.h * z.high, g = gap * Math.min(z.high, z.px); let rows = 1, most = 0;
  for (let r = 1; r <= Math.min(4, n); r++) { const s = Math.min(W / Math.ceil(n / r) - g, (H / r - g) * 2.2); if (s > most * 1.04) { most = s; rows = r; } }
  const per = Math.ceil(n / rows), w = (W - g * (per - 1)) / per, h = (H - g * (rows - 1)) / rows;
  return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / per), k = Math.min(per, n - r * per); return { x: b.x + (W / 2 + (i % per - (k - 1) / 2) * (w + g)) / z.px, y: b.y + (h / 2 + r * (h + g)) / z.high, w: w / z.px, h: h / z.high }; });
}

/** The loose letters: rows of them in this place, as large as they fit. In parts of the frame. */
export function trayCells(n: number, z: Zones) {
  const W = z.tray.w * z.px, H = z.tray.h * z.high, cap = z.how === 'tall' ? W * 0.19 : z.high * 0.165; let best = { rows: 1, cols: n, size: 0, w: 0, h: 0 };
  for (let rows = 1; rows <= 4; rows++) { const cols = Math.ceil(n / rows), size = Math.min(cap, (W / cols) * (z.how === 'side' ? 0.84 : 0.9), (H / rows) * 0.88); if (size > best.size * 1.08) best = { rows, cols, size, w: Math.min(W / cols, size * 1.16), h: Math.min(H / rows, size * 1.2) }; }
  const { rows, cols, size, w, h } = best, top = z.tray.y * z.high + (H - rows * h) * (z.how === 'tall' ? 0.3 : 0.5);
  return { rows, cols, /** One block across. */ size: size / z.px, cell: { w: w / z.px, h: h / z.high }, at: (i: number) => { const row = Math.floor(i / cols), here = Math.min(cols, n - row * cols); return { x: z.tray.x + z.tray.w / 2 + (((i % cols) - (here - 1) / 2) * w) / z.px, y: (top + (row + 0.5) * h) / z.high }; } };
}
/** The verb stays whole where a sign breaks its words: “turn down / an invitation”. */
export const whole = (s: string) => s.replace(/^(\S+) (up|down|on|off|out|in|over|back|away|along|forward|after|for)( with| to| of)?(?= )/i, (all) => all.replace(/ /g, '\u00a0'));
