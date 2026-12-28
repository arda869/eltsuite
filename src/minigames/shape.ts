// Where the frame stands on a screen, and where what goes round it goes. It is 4 by 3 for everyone, except in the games
// that also have a 3 by 4 frame for a phone held upright (`tall` in kinds.ts). What is beside it changes: over
// and under the frame on a tall screen, at its left on a low one, and in one bar over it on a large one.
export type Shape = {
  how: 'tall' | 'side' | 'wide'; w: number; h: number;
  frame: { x: number; y: number; w: number; h: number };
  /** Room for the plate with the clue, and the size of its words. */
  plate: { w: number; h: number }; text: number; /** How high the clue's picture is on it. */ pic: number; col: number; low: boolean;
  /** A game whose question stands on a card of its own: where that is, what is left for the scene, and for the helps. */
  card?: Box; scene?: Box; helps?: Box;
};
type Box = { x: number; y: number; w: number; h: number };
export type Edges = { top: number; right: number; bottom: number; left: number };
const NONE: Edges = { top: 0, right: 0, bottom: 0, left: 0 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The largest size, of those that are easy to read, that holds the longest clue; and how high it stands then. */
function plateFor(letters: number, w: number, most: number, largest: number, word = 0, line = 1.2) {
  // A long word on its own (“photographer”) is never broken in two: its letters are smaller instead.
  for (let size = Math.max(14, Math.min(largest, Math.floor((w - 34) / (word * 0.62 || 0.01)))); ; size -= 1) {
    const long = Math.max(6, Math.floor((w - 32) / (size * 0.53))), lines = Math.ceil((letters * 1.08) / long), h = Math.round(lines * size * line + 20);
    if (h <= most || size <= 14) return { size, h: Math.min(h, Math.max(most, 46)) };
  }
}
/** What a game asks for. upright: its 3 by 4 frame. ear: room on the plate for the button to hear a word again. */
export type Wants = { /** The question is on a card with its answers (cardShape). */ own?: boolean; upright?: boolean; ear?: boolean; /** How long the longest word of the clues is. */ word?: number; /** Room for answers under the picture, on a narrow page. */ under?: number; /** The simple look: one row over the picture in every game, and the clue under it (paperShape). */ flat?: boolean; /** The part of the frame's height that nothing stands in at its top: the clue may hang over it. */ air?: number; /** Some clues are pictures. */ pic?: boolean; /** How high a line of a clue is, where it has marks over or under it. */ line?: number };
/** The room a clue's picture takes beside its words: as wide as it may be, and the space between them. */
const beside = (pic: number) => (pic ? pic * 1.6 + 12 : 0);
/** The plate over the frame. */
const overPlate = (letters: number, w: number, most: number, ear: boolean, pic = 0, line = 1.2) => { const p = plateFor(letters, w - 16 - (ear ? 54 : 0) - beside(pic), most, w < 400 ? 20 : 26, 0, line); return { ...p, h: Math.max(p.h, ear ? 68 : 0, pic ? pic + 16 : 0) }; };
/** On a phone held upright a picture has a fifth of the way across, or as much again where the screen is high. */
const picOver = (W: number, H: number) => Math.round(clamp(Math.min(W * 0.24, H * 0.15), 56, 130));
export function shapeOf(w: number, h: number, letters: number, safe: Edges = NONE, { upright = false, ear = false, word = 0, flat = false, air = 0, pic = false, line = 1.2, own = false }: Wants = {}): Shape {
  if (own) return cardShape(w, h, safe);
  if (flat) return paperShape(w, h, letters, safe, { upright, ear, word, air, pic, line });
  const W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, big = W >= 900 + (pic ? 180 : 0);
  const pt = pic ? picOver(W, H) : 0, tallPlate = overPlate(letters, W, clamp(H * 0.2, 60, 130), ear, pt, line), top = 60 + tallPlate.h + 14, foot = 60;
  const tw = Math.min(W, ((H - top - foot) * 4) / 3), uw = upright ? Math.min(W, ((H - top - foot) * 3) / 4) : 0;
  const col = Math.round(clamp(W * 0.27, 168, 320)), ps = pic ? Math.round(clamp(H * 0.26, 56, col - 40)) : 0, sidePlate = plateFor(letters, col - 16, H - 176 - (ps ? ps + 8 : 0), W < 760 ? 20 : 28, word, line), sw = Math.min(W - col, (H * 4) / 3);
  const pw = pic ? Math.round(clamp(H * 0.15, 64, 120)) : 0, wideWords = plateFor(letters, W - 660 - beside(pw), 104, 30, 0, line), widePlate = { ...wideWords, h: Math.max(wideWords.h, pw ? pw + 16 : 0) }, over = Math.max(80, widePlate.h + 42), ww = big ? Math.min(W, ((H - over) * 4) / 3) : 0;
  // The upright frame, where more of the game is seen in it than in the other one.
  const up = uw * uw * (4 / 3) > Math.max(tw, sw, ww) ** 2 * (3 / 4);
  const how = up ? 'tall' : ww >= Math.max(tw, sw) * 0.94 ? 'wide' : sw >= tw ? 'side' : 'tall';
  const fw = Math.floor(up ? uw : how === 'wide' ? ww : how === 'side' ? sw : tw), fh = Math.floor(up ? (fw * 4) / 3 : (fw * 3) / 4);
  const x = safe.left + Math.round(how === 'side' ? col + (W - col - fw) / 2 : (W - fw) / 2);
  const y = safe.top + Math.round(how === 'side' ? (H - fh) / 2 : how === 'wide' ? over + (H - over - fh) / 2 : top + (H - top - foot - fh) / 2);
  const p = how === 'wide' ? { w: W - 660, ...widePlate } : how === 'side' ? { w: col - 16, ...sidePlate } : { w: W - 16, ...tallPlate };
  return { how, w, h, frame: { x, y, w: fw, h: fh }, plate: { w: p.w, h: p.h }, text: p.size, pic: how === 'wide' ? pw : how === 'side' ? ps : pt, col, low: H < 330 };
}
/** The simple look is laid out one way everywhere: pause, sound, how far, stars and tries in a row at the top, the clue on a strip of paper
 * under it, and the frame below. On a low screen the clue stands in the row itself. */
function paperShape(w: number, h: number, letters: number, safe: Edges, { upright = false, ear = false, word = 0, air = 0, pic = false, line = 1.2 }: Wants): Shape {
  const W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, tall = W < 620 || H > W, low = !tall && H < 470, pad = W < 560 ? 8 : 16, row = pad + 44;
  const wide = low ? Math.max(200, W - 2 * (H < 360 ? 236 : 260)) : Math.min(W - pad * 2, 860), pc = !pic ? 0 : low ? 52 : tall ? picOver(W, H) : Math.round(clamp(H * 0.16, 72, 140)), p = plateFor(letters, wide - (ear ? 54 : 0) - beside(pc), low ? 60 : clamp(H * 0.2, 56, 140), W < 400 ? 21 : W < 620 ? 23 : low ? 22 : clamp(Math.round(H / 21), 24, 40), word, line), ph = Math.max(p.h, ear ? 60 : 46, pc ? pc + 16 : 0);
  const over = low ? Math.max(row, pad + ph) + 6 : row + (tall ? 30 : 12) + ph + 10, foot = 8;
  const fit = (r: number) => Math.min(W, ((H - over - foot) / (1 - air)) * r), uw = upright ? fit(3 / 4) : 0, sw = fit(4 / 3), up = uw * uw * (4 / 3) > sw * sw * (3 / 4);
  const fw = Math.floor(up ? uw : sw), fh = Math.floor(up ? (fw * 4) / 3 : (fw * 3) / 4), hang = fh * air;
  return { how: tall ? 'tall' : 'wide', w, h, frame: { x: safe.left + Math.round((W - fw) / 2), y: safe.top + Math.round(over - hang + Math.max(0, H - over - foot - fh + hang) / 2), w: fw, h: fh }, plate: { w: wide, h: ph }, text: p.size, pic: pc, col: 0, low };
}
/** How high a game stands in a page this wide, so all of it is on the screen at once. `room`: how high the part of the
 *  page it stands in is, when that part scrolls on its own (a lesson's task). `under`: room for answers under the picture, on a narrow one. */
export function naturalHeight(w: number, letters: number, screen: number, room = 0, { upright = false, ear = false, under = 0, pic = false, line = 1.2, own = false }: Wants = {}) {
  if (own) return Math.round(w < 620 ? Math.min(Math.max(560, w * 1.6), room ? Math.max(420, room) : Math.max(300, screen - 24)) : clamp(w * 0.72, room ? 300 : 340, room ? Math.max(300, Math.min(800, room)) : Math.min(760, Math.max(300, screen - (screen < 500 ? 16 : 130)))));
  if (w < 620) { const p = overPlate(letters, w, 130, ear, pic ? picOver(w, screen) : 0, line); return Math.round(Math.min(w * (upright ? 4 / 3 : 3 / 4) + 60 + p.h + 14 + 60 + under * 2, room ? Math.max(260, room) : Math.max(300, screen - 24))); }
  return Math.round(clamp(w * 0.64, room ? 260 : 300, room ? Math.max(260, Math.min(760, room)) : Math.min(680, Math.max(300, screen - (screen < 500 ? 16 : 150)))));
}

/** At the end of a game played on a board: the board beside the result, or over it on a tall screen, so the winning line is seen.
 * `card`: how large the result is; `board`: how much of the frame the board takes, across and down. */
export function besideResult(s: Shape, card: { w: number; h: number }, board = { w: 0.62, h: 0.96 }) {
  const side = s.w - card.w >= 190, W = side ? s.w - card.w - 24 : s.w - 16, H = side ? s.h - 16 : s.h - card.h - 28;
  if (W < 150 || H < 120) return s.frame;
  const w = Math.floor(Math.min(W / board.w, (H / board.h) * (4 / 3), Math.max(s.frame.w, 320))), h = Math.floor(w * 0.75);
  return { x: Math.round((side ? 12 : 8) + (W - w) / 2), y: Math.round(8 + (H - h) / 2), w, h };
}
/** Before Play: the frame between the game's name over it and its Play button under it, or beside both on a low screen. `head` and
 * `foot`: how high those two stand. */
export function beforePlay(s: Shape, head: number, foot: number) {
  const beside = s.h < 440 && s.w >= 560, col = beside ? Math.round(clamp(s.w * 0.34, 210, 340)) : 0;
  const area = beside ? { x: col, y: 8, w: s.w - col - 8, h: s.h - 16 } : { x: 4, y: head + 4, w: s.w - 8, h: s.h - head - foot - 8 }, r = s.frame.w / s.frame.h;
  if (area.h < 90 || area.w < 120) return s.frame;
  const w = Math.floor(Math.min(area.w, area.h * r)), h = Math.floor(w / r);
  return { x: Math.round(area.x + (area.w - w) / 2), y: Math.round(area.y + (area.h - h) / 2), w, h };
}

/** The part of the frame, from its top, that the scene of such a game stands in. */
export const SCENE_FOOT = 0.475;
/** The question and its answers have the larger part of every screen, and the scene what is left: over them, or beside them on a low one.
 * The frame is as wide as that part, and its lower half lies behind the card. */
function cardShape(w: number, h: number, safe: Edges): Shape {
  const W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, x = safe.left, y = safe.top, tall = W < 620 && H > W * 1.02, side = !tall && H < 430 && W > 560;
  const frame = (left: number, foot: number, wide: number, high: number) => { const fh = high / SCENE_FOOT, fw = (fh * 4) / 3; return { x: Math.round(left + (wide - fw) / 2), y: Math.round(foot - high), w: Math.round(fw), h: Math.round(fh) }; };
  const made = (how: Shape['how'], card: Box, scene: Box, f: Box, helps: Box, col = 0): Shape => ({ how, w, h, card, scene, frame: f, helps, plate: { w: card.w, h: card.h }, text: 20, pic: 0, col, low: H < 330 });
  if (tall) {
    const s = Math.round(Math.min(W * 0.356, H * 0.22)), foot = 50 + s, row = 60;
    return made('tall', { x, y: y + foot, w: W, h: H - foot }, { x, y: y + 52, w: W, h: s }, frame(x, y + foot, W, s), { x, y: y + H - row, w: W, h: row });
  }
  if (side) {
    // The scene stands a little up from the helps, on its own ground.
    const col = Math.round(clamp(W * 0.33, 190, 360)), s = Math.round(Math.min(col * 0.356, H - 160)), foot = H - 56;
    return made('side', { x: x + col, y, w: W - col, h: H }, { x, y: y + 52, w: col, h: H - 52 }, frame(x, y + foot - Math.max(0, Math.round((foot - 52 - s) * 0.4)), col, Math.max(60, s)), { x, y: y + foot, w: col, h: 56 }, col);
  }
  const s = Math.round(Math.max(110, Math.min(W / 2.807, H * SCENE_FOOT, H - 300)));
  return made('wide', { x, y: y + s, w: W, h: H - s }, { x, y, w: W, h: s }, frame(x, y + s, W, s), { x: x + 16, y: y + 68, w: 160, h: Math.max(44, s - 76) });
}
