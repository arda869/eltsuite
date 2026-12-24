// Where the 4 by 3 frame stands on a screen, and where what goes round it goes. The frame is the same for everyone;
// only what is beside it changes: over and under the frame on a tall screen, at its left on a low one, and in one bar
// over it on a large one.
export type Shape = {
  how: 'tall' | 'side' | 'wide'; w: number; h: number;
  frame: { x: number; y: number; w: number; h: number };
  /** Room for the plate with the clue, and the size of its words. */
  plate: { w: number; h: number }; text: number; col: number; low: boolean;
};
export type Edges = { top: number; right: number; bottom: number; left: number };
const NONE: Edges = { top: 0, right: 0, bottom: 0, left: 0 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The largest size, of those that are easy to read, that holds the longest clue; and how high it stands then. */
function plateFor(letters: number, w: number, most: number, largest: number) {
  for (let size = largest; ; size -= 1) {
    const line = Math.max(6, Math.floor((w - 32) / (size * 0.53))), lines = Math.ceil((letters * 1.08) / line), h = Math.round(lines * size * 1.2 + 20);
    if (h <= most || size <= 14) return { size, h: Math.min(h, Math.max(most, 46)) };
  }
}
export function shapeOf(w: number, h: number, letters: number, safe: Edges = NONE): Shape {
  const W = w - safe.left - safe.right, H = h - safe.top - safe.bottom, big = W >= 900;
  const tallPlate = plateFor(letters, W - 16, clamp(H * 0.2, 60, 130), W < 400 ? 20 : 26), top = 60 + tallPlate.h + 14, foot = 60;
  const tw = Math.min(W, ((H - top - foot) * 4) / 3);
  const col = Math.round(clamp(W * 0.27, 168, 320)), sidePlate = plateFor(letters, col - 16, H - 176, W < 760 ? 20 : 28), sw = Math.min(W - col, (H * 4) / 3);
  const widePlate = plateFor(letters, W - 660, 104, 30), over = Math.max(68, widePlate.h + 30), ww = big ? Math.min(W, ((H - over) * 4) / 3) : 0;
  const how = ww >= Math.max(tw, sw) * 0.94 ? 'wide' : sw >= tw ? 'side' : 'tall';
  const fw = Math.floor(how === 'wide' ? ww : how === 'side' ? sw : tw), fh = Math.floor((fw * 3) / 4);
  const x = safe.left + Math.round(how === 'side' ? col + (W - col - fw) / 2 : (W - fw) / 2);
  const y = safe.top + Math.round(how === 'side' ? (H - fh) / 2 : how === 'wide' ? over + (H - over - fh) / 2 : top + (H - top - foot - fh) / 2);
  const p = how === 'wide' ? { w: W - 660, ...widePlate } : how === 'side' ? { w: col - 16, ...sidePlate } : { w: W - 16, ...tallPlate };
  return { how, w, h, frame: { x, y, w: fw, h: fh }, plate: { w: p.w, h: p.h }, text: p.size, col, low: H < 330 };
}
/** How high a game stands in a page this wide, so all of it is on the screen at once. `room`: how high the part of the
 *  page it stands in is, when that part scrolls on its own (a lesson's task). `under`: room for answers under the picture, on a narrow one. */
export function naturalHeight(w: number, letters: number, screen: number, room = 0, under = 0) {
  if (w < 620) { const p = plateFor(letters, w - 16, 130, w < 400 ? 20 : 26); return Math.round(Math.min(w * 0.75 + 60 + p.h + 14 + 60 + under * 2, room ? Math.max(260, room) : Math.max(300, screen - 24))); }
  return Math.round(clamp(w * 0.64, room ? 260 : 300, room ? Math.max(260, Math.min(760, room)) : Math.min(680, Math.max(300, screen - (screen < 500 ? 16 : 150)))));
}
