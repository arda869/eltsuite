// Where everything in a card game stands on the screen, in pixels of the room the game has. The 3D table and what is
// read and pressed over it both follow this, so a card is always under its button. One of three ways: on a computer,
// on a phone held upright, and on a phone on its side. Nothing ever scrolls.
//
// What is asked is the largest thing, on a card across the top; then the players, your cards side by side, and the buttons.
export type Box = { x: number; y: number; w: number; h: number };
export type TableLayout = {
  how: 'wide' | 'tall' | 'low'; w: number; h: number;
  /** One part of a hundred: letters, buttons and corners grow with it. */ u: number;
  /** Your hand: the middle of the first card, the step to the next, a card's size, and how many stand in a row. */
  hand: { x: number; y: number; step: number; w: number; h: number; per: number };
  /** The part of the picture the other players sit in. */ seats: Box;
  /** What is asked and said; whose turn it is; and the buttons, in one row. */ ask: Box; turn: Box; acts: Box;
};

/** `cards`: how many are in the hand; 0 for a teacher, who sees the whole table. */
export function tableLayout(w: number, h: number, cards: number): TableLayout {
  const how = w < 620 && h > w * 1.02 ? 'tall' : h < 430 ? 'low' : 'wide', v = h / 100, bw = how === 'wide' ? Math.min(w, h * 1.4) : w, u = how === 'wide' ? Math.min(v, bw / 128) : v, X = (w - bw) / 2, m = how === 'wide' ? bw * 0.03 : 10, I = bw - 2 * m;
  const box = (x: number, y: number, W: number, H: number): Box => ({ x: Math.round(X + x), y: Math.round(y), w: Math.round(W), h: Math.round(H) }), some = cards > 0, side = Math.max(w * 0.36, 260);
  const [ask, seats, held, acts, turn] = how === 'wide' ? [box(m, 12 * v, I, (some ? 28 : 16) * v), { x: 0, y: (some ? 41 : 30) * v, w, h: (some ? 22.5 : 54) * v }, box(m, 64.5 * v, I, 22 * v), box(m, 88 * v, I, 9.8 * v), box(bw / 2, 3 * v, bw / 2 - m, 7.4 * u)]
    : how === 'tall' ? [box(m, 58, I, h * 0.225), { x: 0, y: 58 + h * 0.225 + 6, w, h: h * (some ? 0.14 : 0.4) }, box(m, 58 + h * 0.375 + 10, I, h - 58 - h * 0.375 - 10 - 132), box(m, h - 122, I, 112), box(w / 2, 10, w / 2 - m, 40)]
      : [box(m, 56, side, h - 66), { x: side + 14, y: 6, w: w - side - 14, h: h * 0.31 }, box(side + 22, h * 0.345, w - side - 32, h * 0.42), box(side + 22, h * 0.79, w - side - 32, h * 0.21 - 10), box(m + 150, 10, side - 150, 38)];
  const n = Math.max(1, cards), gap = how === 'wide' ? 1.6 * u : 7; let per = n, cw = 0;
  for (let rows = 1; rows <= 3; rows++) { const k = Math.ceil(n / rows), c = Math.min((held.w - gap * (k - 1)) / k, (held.h - gap * (rows - 1)) / rows / 1.4); if (c > cw * 1.1) { cw = c; per = k; } }
  const rows = Math.ceil(n / per), ch = cw * 1.4;
  return { how, w, h, u, ask, seats, acts, turn, hand: { x: held.x + held.w / 2 - ((per - 1) * (cw + gap)) / 2, y: held.y + (held.h - rows * ch - (rows - 1) * gap) / 2 + ch / 2, step: cw + gap, w: cw, h: ch, per } };
}
/** Where each card of a hand is: its middle and width. None covers another; the chosen one stands a little higher and larger. */
export function handPlaces(l: TableLayout, n: number, chosen: number): { x: number; y: number; w: number }[] {
  const { per, step, w, h } = l.hand;
  return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / per), k = Math.min(per, n - r * per), on = i === chosen; return { x: l.hand.x + ((i % per) + (per - k) / 2) * step, y: l.hand.y + r * (h + step - w) - (on && l.how === 'wide' ? h * 0.03 : 0), w: on ? w * (l.how === 'wide' ? 1.05 : 1.02) : w }; });
}
