import type { MiniKind } from './model';
import type { Edges, Shape } from './shape';

// Where everything stands in the minigames whose clue goes first: across the top, growing with the screen, then what learners answer with, and
// the scene last. The drawn worlds ask for their own places in it (`WorldApi.zones`), so what is pressed and what is drawn are planned together.

export type Box = { x: number; y: number; w: number; h: number };
export type How = 'wide' | 'tall' | 'side';
/** What the drawn world is told: how the screen stands, how many pixels the frame is across and down, and the places in it, as parts of the frame. */
export type Zones = { how: How; px: number; high: number; /** Where the scene of the game stands. */ field: Box; /** Where the things that are pressed stand. */ tray: Box };
export type PlaySpots = { /** The height of a button in the bar. */ ctl: number; /** A hundredth of the height. */ u: number; small: number; /** The three parts of the bar: its buttons, how far, and the time and stars. */ tools: Box; mid: Box; right: Box; clue: Box; /** The largest its words may be. */ most: number };
export type PlayShape = Shape & { play: PlaySpots; zones: Zones };
export type Wanted = { /** Some clues are pictures. */ pic: boolean };

/** What a game's places are worked out from. The boxes are in pixels, from the middle 4 by 3 of a wide screen, or from the whole of a phone. */
type Stand = Wanted & { W: number; H: number; /** The space at its sides. */ m: number; /** Under the clue. */ y: number; /** Where the picture starts, beside the clue. */ x: number; /** So many hundredths down, under the bar. */ v: (n: number) => number; box: (x: number, y: number, w: number, h: number) => Box };
type Places = Pick<Zones, 'field' | 'tray'>;
/** One place for everything, as large as there is. */
const all = (b: Box): Places => ({ field: b, tray: b });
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
};
/** Whether a game is arranged here. The others stand as shape.ts says. */
export const arranged = (kind: MiniKind) => !!PLACES[kind];

/** All that is under or beside the clue, in pixels: where a game stands that is not drawn. */
export function placeIn({ frame: f, zones: { field: a, tray: b } }: PlayShape): Box {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), r = Math.max(a.x + a.w, b.x + b.w), low = Math.max(a.y + a.h, b.y + b.h);
  return { x: f.x + x * f.w, y: f.y + y * f.h, w: (r - x) * f.w, h: (low - y) * f.h };
}
/** The same places in a picture with nothing round it: before Play, and on the cover of a downloaded game. */
export function filled(kind: MiniKind): Zones {
  const W = 1000, H = 750, part = (b: Box): Box => ({ x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H }), whole = { x: 0, y: 0, w: W, h: H };
  const own = PLACES[kind]?.wide({ W, H, m: 40, y: 24, x: 0, v: (n) => n * 7.5, pic: false, box: (x, y, w, h) => ({ x, y, w, h }) }) ?? all(whole);
  return { how: 'wide', px: W, high: H, field: part(own.field), tray: part(own.tray) };
}

export function playShape(kind: MiniKind, w: number, h: number, safe: Edges, { pic }: Wanted): PlayShape {
  const X = safe.left, Y = safe.top, W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, tall = W < 620 && H > W * 1.02, side = !tall && H < 430 && W > 560, how: How = tall ? 'tall' : side ? 'side' : 'wide';
  const fw = (H * 4) / 3, u = (how === 'wide' ? Math.min(H, W * 0.9) : H) / 100, bw = how === 'wide' ? Math.min(W, fw) : W, bx = X + (W - bw) / 2, m = how === 'wide' ? bw * 0.04 : tall ? 12 : 14, I = bw - m * 2;
  const box = (x: number, y: number, a: number, b: number): Box => ({ x: Math.round(bx + x), y: Math.round(Y + y), w: Math.round(a), h: Math.round(b) });
  const ctl = Math.round(how === 'wide' ? Math.max(38, 7.4 * u) : side ? 38 : 40), top = how === 'wide' ? 3 * u : 10, bar = Math.max(12.5 * u, top + ctl + 6), v = (n: number) => bar + ((n - 12.5) / 87.5) * (H - bar);
  // Where the box is higher than wide, the frame is about as wide as the box, and stands low in it.
  const fr = how === 'wide' && W < H ? W * 1.03 : fw, frame = { x: Math.round(X + (W - fr) / 2), y: Math.round(Y + (H - fr * 0.75) * (fr < fw ? 0.9 : 1)), w: Math.round(fr), h: Math.round(fr * 0.75) }, L = Math.round(W * 0.31), low = H - 10 - 34, c = top + ctl + (how === 'wide' ? 0 : how === 'tall' ? 8 : 10), q = how === 'wide' ? v(12.5 + (pic ? 30 : 21)) - bar : H * (pic ? 0.25 : 0.17);
  const clue = how === 'wide' ? box(m, bar, I, q) : tall ? box(m, c, I, q) : box(m, c, L - m, low - 8 - c), tools = box(m, top, side ? L : I, ctl);
  const play: PlaySpots = { ctl, u, small: how === 'wide' ? Math.max(15, 3 * u) : side ? 14 : 15, tools, clue, most: how === 'wide' ? 7.6 * u : tall ? Math.min(W * 0.085, H * 0.045) : H * 0.075,
    mid: how === 'wide' ? tools : tall ? box(m + 3 * ctl + 14, top, I - 3 * ctl - 14 - 118, ctl) : box(m, low, L - m, 34), right: side ? box(m, low, L - m, 34) : tools };
  const own = PLACES[kind]![how]({ W: bw, H, m, y: how === 'wide' ? bar + q + 2.5 * u : c + q + 10, x: L + 12, v, pic, box }), part = (b: Box): Box => ({ x: (b.x - frame.x) / frame.w, y: (b.y - frame.y) / frame.h, w: b.w / frame.w, h: b.h / frame.h });
  return { how, w, h, frame, play, zones: { how, px: frame.w, high: frame.h, field: part(own.field), tray: part(own.tray) }, plate: { w: clue.w, h: clue.h }, text: 20, pic: Math.round(Math.min(clue.h - 16, clue.w * 0.3)), col: 0, low: false };
}

/** How large the words of a clue can be in its place: as large as fits, no larger than the short ones are. */
export function clueSize(text: string, w: number, h: number, most: number) {
  const longest = Math.max(1, ...text.split(/\s+/).map((x) => x.length));
  for (let n = Math.round(most); ; n--) { const across = Math.max(4, Math.floor(w / (n * 0.51))), lines = text.length * n * 0.51 <= w ? 1 : Math.ceil((text.length * 1.12) / across); if (n <= 14 || (lines * n * 1.24 <= h && longest * n * 0.58 <= w)) return n; }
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
