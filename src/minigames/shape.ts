// Where the frame stands on a screen, and where what goes round it goes. It is 4 by 3 for everyone, except in the games
// that also have a 3 by 4 frame for a phone held upright (`tall` in kinds.ts). What is beside it changes: over
// and under the frame on a tall screen, at its left on a low one, and in one bar over it on a large one.
export type Shape = {
  how: 'tall' | 'side' | 'wide'; w: number; h: number;
  frame: { x: number; y: number; w: number; h: number };
  /** Room for the plate with the clue, and the size of its words. */
  plate: { w: number; h: number }; text: number; col: number; low: boolean;
  /** The white sheet round the frame, in the simple look. */
  sheet?: { x: number; y: number; w: number; h: number; r: number };
};
export type Edges = { top: number; right: number; bottom: number; left: number };
const NONE: Edges = { top: 0, right: 0, bottom: 0, left: 0 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The largest size, of those that are easy to read, that holds the longest clue; and how high it stands then. */
function plateFor(letters: number, w: number, most: number, largest: number, word = 0) {
  // A long word on its own (“photographer”) is never broken in two: its letters are smaller instead.
  for (let size = Math.max(14, Math.min(largest, Math.floor((w - 34) / (word * 0.62 || 0.01)))); ; size -= 1) {
    const line = Math.max(6, Math.floor((w - 32) / (size * 0.53))), lines = Math.ceil((letters * 1.08) / line), h = Math.round(lines * size * 1.2 + 20);
    if (h <= most || size <= 14) return { size, h: Math.min(h, Math.max(most, 46)) };
  }
}
/** What a game asks for. upright: its 3 by 4 frame. ear: room on the plate for the button to hear a word again. */
export type Wants = { upright?: boolean; ear?: boolean; /** How long the longest word of the clues is. */ word?: number; /** Room for answers under the picture, on a narrow page. */ under?: number; /** The simple look: the frame stands on a white sheet, with a margin where there is room for one. */ flat?: boolean };
/** The plate over the frame. */
const overPlate = (letters: number, w: number, most: number, ear: boolean) => { const p = plateFor(letters, w - 16 - (ear ? 54 : 0), most, w < 400 ? 20 : 26); return { ...p, h: ear ? Math.max(68, p.h) : p.h }; };
export function shapeOf(w: number, h: number, letters: number, safe: Edges = NONE, { upright = false, ear = false, word = 0, flat = false }: Wants = {}): Shape {
  const rim = flat ? 8 : 0, W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, big = W >= 900;
  const tallPlate = overPlate(letters, W, clamp(H * 0.2, 60, 130), ear), top = 60 + tallPlate.h + 14, foot = 60;
  const tw = Math.min(W, ((H - top - foot) * 4) / 3), uw = upright ? Math.min(W, ((H - top - foot) * 3) / 4) : 0;
  const col = Math.round(clamp(W * 0.27, 168, 320)), sidePlate = plateFor(letters, col - 16, H - 176, W < 760 ? 20 : 28, word), sw = Math.min(W - col - rim * 2, ((H - rim * 2) * 4) / 3);
  const widePlate = plateFor(letters, W - 660, 104, 30), over = Math.max(80, widePlate.h + 42), ww = big ? Math.min(W, ((H - over - rim * 2) * 4) / 3) : 0;
  // The upright frame, where more of the game is seen in it than in the other one.
  const up = uw * uw * (4 / 3) > Math.max(tw, sw, ww) ** 2 * (3 / 4);
  const how = up ? 'tall' : ww >= Math.max(tw, sw) * 0.94 ? 'wide' : sw >= tw ? 'side' : 'tall';
  const fw = Math.floor(up ? uw : how === 'wide' ? ww : how === 'side' ? sw : tw), fh = Math.floor(up ? (fw * 4) / 3 : (fw * 3) / 4);
  const x = safe.left + Math.round(how === 'side' ? col + (W - col - fw) / 2 : (W - fw) / 2);
  const y = safe.top + Math.round(how === 'side' ? (H - fh) / 2 : how === 'wide' ? over + (H - over - fh - rim) / 2 : top + (H - top - foot - fh) / 2);
  const p = how === 'wide' ? { w: W - 660, ...widePlate } : how === 'side' ? { w: col - 16, ...sidePlate } : { w: W - 16, ...tallPlate };
  const sheet = how === 'tall' ? { x: 0, y: safe.top + top - 6, w, h: H - top - foot + 12, r: 0 } : how === 'side' ? { x: safe.left + col, y: safe.top + rim, w: W - col - rim, h: H - rim * 2, r: 14 } : { x: safe.left + 16, y: safe.top + over - rim, w: W - 32, h: H - over - rim, r: 14 };
  return { how, w, h, frame: { x, y, w: fw, h: fh }, plate: { w: p.w, h: p.h }, text: p.size, col, low: H < 330, ...(flat ? { sheet } : {}) };
}
/** How high a game stands in a page this wide, so all of it is on the screen at once. `room`: how high the part of the
 *  page it stands in is, when that part scrolls on its own (a lesson's task). `under`: room for answers under the picture, on a narrow one. */
export function naturalHeight(w: number, letters: number, screen: number, room = 0, { upright = false, ear = false, under = 0 }: Wants = {}) {
  if (w < 620) { const p = overPlate(letters, w, 130, ear); return Math.round(Math.min(w * (upright ? 4 / 3 : 3 / 4) + 60 + p.h + 14 + 60 + under * 2, room ? Math.max(260, room) : Math.max(300, screen - 24))); }
  return Math.round(clamp(w * 0.64, room ? 260 : 300, room ? Math.max(260, Math.min(760, room)) : Math.min(680, Math.max(300, screen - (screen < 500 ? 16 : 150)))));
}
