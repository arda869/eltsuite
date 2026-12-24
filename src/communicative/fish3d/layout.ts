// Where everything in a card game stands on the screen, in pixels of the room the game has. The 3D table and what is
// read and pressed over it both follow this, so a card is always under its button. One of three ways: on a computer,
// on a phone held upright, and on a phone on its side. Nothing ever scrolls.
export type Box = { x: number; y: number; w: number; h: number };
export type TableLayout = {
  how: 'wide' | 'tall' | 'low'; w: number; h: number;
  /** Your hand, laid side by side: the middle of the first card, the step to the next, and a card's size. */
  hand: { x: number; y: number; step: number; w: number; h: number };
  /** The chosen card, large enough to press its small pictures. x, y: its middle; it stays over its place on a computer. */
  big: { x: number | null; y: number; w: number; h: number };
  /** The part of the picture the other players sit in. */
  seats: Box;
  /** The line at the top that says whose turn it is; the words people say; and the buttons. */
  plate: Box; talk: Box; acts: Box;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** `cards`: how many are in the hand; 0 for a teacher, who sees the whole table. `chosen`: one of them is held up. */
export function tableLayout(w: number, h: number, cards: number, chosen = false): TableLayout {
  const how = w < h * 0.95 ? 'tall' : h < 430 || w < 700 ? 'low' : 'wide', n = Math.max(1, cards), edge = how === 'wide' ? 16 : 8;
  if (how === 'tall') {
    const cw = Math.min((w - 2 * edge - (n - 1) * 3) / n, (h * 0.2) / 1.4, 120), ch = cw * 1.4, step = cw + 3;
    const y = cards ? h - edge - ch / 2 : h, top = cards ? y - ch / 2 : h - 8;
    const bw = clamp(Math.min(w * 0.47, (top - 190) / 1.4), 120, 210), bh = bw * 1.4, plate = { x: edge, y: 60, w: w - 2 * edge, h: 52 };
    const actsH = 116, acts = chosen ? { x: edge + bw + 8, y: top - 8 - bh, w: w - 2 * edge - bw - 8, h: bh } : { x: edge, y: top - 8 - actsH, w: w - 2 * edge, h: actsH };
    const talk = { x: edge, y: (cards ? top - 8 - actsH : top) - 96, w: w - 2 * edge, h: 92 }, from = plate.y + plate.h + 6;
    return { how, w, h, plate, talk, acts, hand: { x: w / 2 - ((n - 1) * step) / 2, y, step, w: cw, h: ch }, big: { x: edge + bw / 2, y: top - 8 - bh / 2, w: bw, h: bh }, seats: { x: 0, y: from, w, h: Math.max(110, talk.y - from - 4) } };
  }
  const low = how === 'low', side = low ? clamp(w * 0.25, 170, 220) : 232;
  const cw = Math.min((h * (low ? 0.36 : 0.32)) / 1.4, (w - side - 3 * edge - (n - 1) * 4) / n, 190), ch = cw * 1.4, step = cw + (low ? 4 : 6), wide = (n - 1) * step + cw;
  const cx = Math.min(w / 2, w - side - 2 * edge - wide / 2), y = h - edge - ch / 2, top = cards ? y - ch / 2 : h - edge;
  const bw = clamp(cw * 1.42, 158, Math.min(250, (h - 2 * edge) / 1.4)), bh = bw * 1.4;
  const plate = low ? { x: 160, y: 8, w: w - 320, h: 44 } : { x: 190, y: 12, w: w - 380, h: 52 }, talkH = low ? 58 : 92;
  const talk = { x: edge, y: top - (low ? 4 : 10) - talkH, w: w - 2 * edge, h: talkH }, from = plate.y + plate.h + (low ? 0 : 6);
  return { how, w, h, plate, talk, acts: { x: w - edge - side, y: top - (low ? 34 : 10), w: side, h: h - edge - top + (low ? 34 : 10) }, hand: { x: cx - wide / 2 + cw / 2, y, step, w: cw, h: ch }, big: { x: null, y: h - edge - bh / 2, w: bw, h: bh }, seats: { x: 0, y: from, w, h: Math.max(90, talk.y - from + (low ? 26 : 8)) } };
}
/** Where each card of a hand is: its middle and width. The chosen one stands large, and the others make room for it. */
export function handPlaces(l: TableLayout, n: number, chosen: number): { x: number; y: number; w: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const x = l.hand.x + i * l.hand.step;
    if (chosen < 0) return { x, y: l.hand.y, w: l.hand.w };
    if (l.big.x !== null) return i === chosen ? { x: l.big.x, y: l.big.y, w: l.big.w } : { x, y: l.hand.y, w: l.hand.w };
    // On a computer it grows where it is, and the others close up a little on both sides of it.
    const left = l.hand.x - l.hand.w / 2, right = l.hand.x + (n - 1) * l.hand.step + l.hand.w / 2;
    const cx = clamp(l.hand.x + chosen * l.hand.step, left + l.big.w / 2, right - l.big.w / 2);
    if (i === chosen) return { x: cx, y: l.big.y, w: l.big.w };
    const before = i < chosen, room = before ? cx - l.big.w / 2 - 4 - left : right - (cx + l.big.w / 2 + 4), count = before ? chosen : n - 1 - chosen, k = before ? i : i - chosen - 1;
    const step = count > 1 ? Math.min(l.hand.step, (room - l.hand.w) / (count - 1)) : 0, start = before ? cx - l.big.w / 2 - 4 - l.hand.w / 2 - (count - 1) * step : cx + l.big.w / 2 + 4 + l.hand.w / 2;
    return { x: start + k * step, y: l.hand.y, w: l.hand.w };
  });
}
/** Where the three small pictures are on a card, as fractions of it: the middle and width of each, and how far down. */
export const MINI = { y: 0.845, w: 0.285, x: [0.2, 0.5, 0.8], line: 0.715 } as const;
