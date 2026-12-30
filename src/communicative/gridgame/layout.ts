import { clueSize } from '../../minigames/playPlan';

// Where everything in a game on a grid stands, in pixels of the room the game has. What to say goes across the top, the board with its
// headings takes most of the room, and the small board, the note and the buttons stand in one column beside it. The 3D picture and what is
// read and pressed over it both follow this. One of three ways: on a computer, on a phone held upright, and on a phone on its side. Nothing
// ever scrolls. No heading is turned on its side: where they don’t fit next to each other they stand on two or three levels.
export type Box = { x: number; y: number; w: number; h: number };
export type BoardBox = Box & { cell: number };
export type GridLayout = {
  how: 'wide' | 'tall' | 'low'; w: number; h: number;
  /** The squares of each board, without the headings. */ big: BoardBox; small: BoardBox;
  /** The headings: down the side, and along the top (or the bottom, when `foot`). */ side: Box; top: Box; /** How large the letters and numbers down the side are written, and those along the board. */ few: number; topType: number; foot: boolean;
  plate: Box; acts: Box; tools: Box; /** Whose turn it is, and the time. */ turn: Box;
  /** A hundredth of the height, the height of a button in the bar and the size of its words. */ u: number; ctl: number; bar: number;
  /** Levels of headings along the board, how high one is, where each stands, and how large the headings are written. */ levels: number; level: number; heads: { x: number; w: number; level: number; need: number }[]; topFs: number; sideFs: number;
  /** How large the line at the top is written. */ plateFs: (says: string, /** Who said it is over it, and a button to hear it is beside it. */ heard?: boolean) => number;
};
/** A square is a little less high than wide, because the board leans away. */
export const LEAN = 0.95;
/** How long the longest heading is, in letters, and its longest word: what the room for them is worked out from. */
export const longest = (all: readonly string[]) => ({ all: Math.max(1, ...all.map(wide)), word: Math.max(1, ...all.flatMap((x) => x.split(/\s+/).map(wide))) });
/** A word's length, with an m or a w counted as more than one letter: “swimming” is a long word. */
export const letters = (x: string) => wide(x);
const wide = (x: string) => [...x].reduce((n, c) => n + (/[mwMW@%]/.test(c) ? 1.55 : /[A-Z]/.test(c) ? 1.2 : /[iljtf'’.,: ]/.test(c) ? 0.65 : 1), 0);

/** Letters, numbers and dates are written larger, and the right way up wherever they fit. */
export const isFew = (all: readonly string[], foot: boolean) => all.every((x) => x.length <= (foot ? 4 : 3));
/** The long headings are read down the side, where there is room for them, and the short ones along the top. */
export const turnsOver = (sideText: readonly string[], topText: readonly string[]) => longest(topText).all > longest(sideText).all;

/** How many lines this heading needs in this width. */
function lines(text: string, width: number, fs: number) { let n = 1, at = 0; for (const word of text.split(/\s+/)) { const w = letters(word) * fs * 0.57; if (w > width) return 9; if (at && at + fs * 0.3 + w > width) { n++; at = w; } else at += (at ? fs * 0.3 : 0) + w; } return n; }

export function gridLayout(w: number, h: number, rows: number, cols: number, sideText: readonly string[], topText: readonly string[], foot = false, even = false, /** How high the note and the buttons are, where that is more than their place. */ need = 0): GridLayout {
  /* A phone held upright; and a tablet, where everything is written larger. */ const tall = h > w * (w < 620 ? 1.02 : 1.15), k = tall ? Math.max(1, Math.min(1.7, w / 480)) : 1, low = !tall && h < 430, how = tall ? 'tall' : low ? 'low' : 'wide', roomy = how === 'wide' && w > h * 1.55, bw = how === 'wide' ? Math.min(w, h * (roomy ? 1.7 : 1.36)) : w, bx = (w - bw) / 2, u = h / 100, m = how === 'wide' ? bw * 0.035 : 12;
  const ctl = Math.round(how === 'wide' ? Math.max(38, 7.4 * u) : low ? 38 : 40 * k), small = how === 'wide' ? Math.max(15, 3 * u) : 15 * k, px = (x: number, y: number, W: number, H: number): Box => ({ x: Math.round(bx + x), y: Math.round(y), w: Math.round(W), h: Math.round(H) });
  let tools: Box, turn: Box, plate: Box, room: Box, mini: Box, acts: Box;
  if (how === 'wide') {
    const c = bw * (roomy ? 0.27 : 0.205), x = bw - m - c, top = 28.5 * u;
    tools = px(m, 3 * u, ctl * 2 + 8, ctl); turn = px(bw / 2, 3 * u, bw / 2 - m, ctl); plate = px(m, 12.5 * u, bw - 2 * m, 13 * u); room = px(m, top, x - m - bw * 0.025, 97.5 * u - top); const a = Math.max(top + 6 * u, Math.min(top + 27 * u, 97.5 * u - need)); mini = px(x + c * 0.06, top + 5 * u, c * 0.88, a - top - 6 * u); acts = px(x, a, c, 97.5 * u - a);
  } else if (tall) {
    const c = ctl + 18, p = Math.max(64, h * 0.095), y = c + p + 12, low2 = h - Math.max(196 * k, h * 0.275, need + 14);
    tools = px(m, 10, ctl * 2 + 8, ctl); turn = px(w / 2, 10, w / 2 - m, ctl); plate = px(m, c, w - 2 * m, p); room = px(6, y, w - 14, low2 - y - 8); mini = px(m + 4, low2 + 26, w * 0.35 - 8, h - low2 - 40); acts = px(m + w * 0.35 + 12, low2, w - 2 * m - w * 0.35 - 12, h - low2 - 12);
  } else {
    const x = w * 0.6, W = w - x - m, p = h * 0.2;
    tools = px(x, 10, ctl * 2 + 8, ctl); turn = px(x + 90, 10, W - 90, ctl); plate = px(x, 56, W, p); room = px(8, 10, x - 24, h - 20); const a = h - 56 - p - 18; mini = px(x + 2, 56 + p + 28, W * 0.36, Math.max(36, h * 0.27 - Math.max(0, need - a))); acts = px(x, 56 + p + 8, W, a);
  }
  // At the end of Secret picture both pictures stand side by side, the same size, where the screen is wide enough.
  const pair = even && !tall, gap = pair ? (low ? 20 : 4 * u) : 0, n2 = pair ? 2 : 1, /* Room for whose board it is, over the board. */ over = pair && !low ? 5 * u : foot && how !== 'wide' ? 24 * k : 0; room = { ...room, y: room.y + over, h: room.h - over }; if (pair) { if (how === 'wide') { const y = 97.5 * u - Math.max(10 * u, need); acts = px(m, y, bw - 2 * m, 97.5 * u - y); room = { ...room, w: bw - 2 * m, h: y - 2.5 * u - room.y }; } }
  const shortSide = isFew(sideText, foot), shortTop = isFew(topText, foot), s = longest(sideText), F = how === 'wide' ? Math.round(7.4 * u) / 2 : tall ? 15 * k : 16, comfy = how === 'wide' ? Math.max(14, 2.5 * u) : 14 * k, least = comfy, big = how === 'wide' ? Math.round(9.2 * u) / 2 : 19 * k;
  // The frame stands outside the squares. Upright, the board ends at the edge of the screen, so its frame needs room there.
  const rim = tall ? 0.45 : 0;
  let best = { score: -1, cell: 10, sideW: 40, fs: least, sfs: least, levels: 1, level: 20 };
  // Written smaller only where nothing larger fits.
  for (const least of [comfy, 12.5, 11, 10]) { if (best.score > 0) break; for (let fs = shortTop ? Math.min(big, room.w / cols / 1.6) : F; fs >= least - 0.01; fs -= 0.5) for (let levels = 1; levels <= 3; levels++) for (const rowsOf of shortSide ? [1] : [1, 2]) for (let sfs = shortSide ? big : fs; sfs >= Math.min(least, fs); sfs -= shortSide ? 99 : 0.5) {
    const sideW = !sideText.length ? 0 : shortSide ? Math.max(sfs * 1.5, s.all * 0.62 * sfs + 14) : Math.max(...sideText.map((x) => { const two = Math.min(...[rowsOf].map((n) => { let W = letters(x) * sfs * 0.6; while (n === 2 && lines(x, W - 2, sfs) <= 2) W -= 2; return W; })); return two; })) + sfs * 0.9;
    let level = sfs, cell = 0;
    for (const n of [1, 2, 3]) {
      const high = !topText.length ? 0 : shortTop ? fs * 1.15 + 8 : n * fs * 1.1 + 9, c = Math.min((room.w - sideW - gap) / (cols * n2 + rim), (room.h - 6 - levels * (high + 3)) / (rows * LEAN)), wide = levels * c - (levels > 1 ? 6 : 3) - fs * 0.95;
      if (shortTop ? topText.some((x) => letters(x) * 0.6 * fs + 4 > levels * c) : Math.max(...topText.map((x) => lines(x, wide, fs))) > n) continue;
      if (c > cell) { cell = c; level = high + 3; }
    }
    if (!shortSide && cell * LEAN < sfs * 1.08 * Math.max(...sideText.map((x) => lines(x, sideW - sfs * 0.8, sfs))) + 6) continue;
    const score = cell * Math.pow(fs * sfs, how === 'wide' ? 0.52 : 0.55) * Math.pow(0.88, levels - 1); if (cell > 8 && score > best.score) best = { score, cell, sideW, fs, sfs, levels, level };
    if (shortSide) break;
  } }
  if (shortSide) best.sfs = Math.min(best.sfs, best.cell * LEAN * 0.74);
  const { cell, sideW, levels, level } = best, W = cell * cols, H = cell * rows * LEAN, head = levels * level, left = room.x + Math.max(0, (room.w - sideW - W * n2 - rim * cell - gap) * (how === 'wide' && !pair ? 0.45 : 0.5)), up = room.y + Math.max(0, room.h - head - H) * (tall ? 0.5 : 0.15);
  const board: BoardBox = { x: left + sideW, y: foot ? up : up + head, w: W, h: H, cell }, end = pair ? left + sideW + W + gap / 2 : room.x + room.w;
  const heads = topText.map((x, i) => { const wide = levels > 1 ? levels * cell - 4 : cell, need = Math.min(wide, letters(x) * best.fs * 0.6 + best.fs * 0.9), mid = board.x + (i + 0.5) * cell, a = Math.min(mid - wide / 2, Math.max(mid - wide / 2 - (wide - cell) / 2, end - wide / 2 - need / 2)); return { x: a, w: wide, level: i % levels, need }; });
  // One that was moved in from the edge moves its neighbour on the same level too.
  if (!shortTop) for (let i = heads.length - 1 - levels; i >= 0; i--) heads[i].x = Math.min(heads[i].x, heads[i + levels].x - (heads[i].need + heads[i + levels].need) / 2 - 4);
  const c2 = Math.min(mini.w / cols, mini.h / (rows * LEAN)), little: BoardBox = pair ? { ...board, x: board.x + W + gap } : { x: mini.x + (mini.w - c2 * cols) / 2, y: mini.y + (how === 'wide' ? (mini.h - c2 * rows * LEAN) / 2 : 0), w: c2 * cols, h: c2 * rows * LEAN, cell: c2 };
  if (tall) little.y = h - 16 - little.h;
  return {
    how, w, h, big: board, small: little, side: { x: left, y: board.y, w: sideW, h: H }, top: { x: board.x, y: foot ? board.y + H : up, w: W, h: head }, few: shortSide ? best.sfs : best.fs, topType: best.fs, foot, plate, acts, tools, turn, u, ctl, bar: small, levels, level, heads, topFs: best.fs, sideFs: best.sfs,
    plateFs: (says, heard) => clueSize(says, plate.w - (how === 'wide' ? u * 6 : 30) - (heard ? 2 * Math.max(44, u * 8.5) : 0), plate.h - 12 - (heard ? 17 : 0), how === 'wide' ? 7.4 * u : tall ? 30 * k : 26),
  };
}
/** Where a crossing of the lines is when nothing leans: for the plain version, and before the 3D picture is there. */
export const flatAt = (b: Box, rows: number, cols: number, r: number, c: number) => ({ x: b.x + (b.w * c) / cols, y: b.y + (b.h * r) / rows });
