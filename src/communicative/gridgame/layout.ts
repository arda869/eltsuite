// Where everything in a game on a grid stands, in pixels of the room the game has: the large board with its headings,
// the small one, the line at the top, and the controls. The 3D picture and what is read and pressed over it both follow
// this. One of three ways: on a computer, on a phone held upright, and on a phone on its side. Nothing ever scrolls.
export type Box = { x: number; y: number; w: number; h: number };
export type BoardBox = Box & { cell: number };
export type GridLayout = {
  how: 'wide' | 'tall' | 'low'; w: number; h: number;
  /** The squares of each board, without the headings. */ big: BoardBox; small: BoardBox;
  /** The headings: down the side, and along the top (or the bottom, when `foot`). */ side: Box; top: Box; /** Turned to read upwards: they don't fit across. */ turned: boolean; /** How large the headings along the top are written. */ topType: number; /** How large headings of three letters or fewer are written. */ few: number; foot: boolean;
  plate: Box; acts: Box; tools: Box;
};
/** A square is a little less high than wide, because the board leans away. */
export const LEAN = 0.95;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How long the longest heading is, in letters, and its longest word: what the room for them is worked out from. */
export const longest = (all: readonly string[]) => ({ all: Math.max(1, ...all.map(wide)), word: Math.max(1, ...all.flatMap((x) => x.split(/\s+/).map(wide))) });
/** A word's length, with an m or a w counted as more than one letter: “swimming” is a long word. */
const wide = (x: string) => [...x].reduce((n, c) => n + (/[mwMW@%]/.test(c) ? 1.55 : /[A-Z]/.test(c) ? 1.2 : /[iljtf'’.,: ]/.test(c) ? 0.65 : 1), 0);

/** Letters, numbers and dates are written larger, and the right way up wherever they fit. */
export const isFew = (all: readonly string[], foot: boolean) => all.every((x) => x.length <= (foot ? 4 : 3));
/** On a phone, held either way, long headings are read down the side, where there is room for them, and the short ones along the top. */
export const turnsOver = (w: number, h: number, sideText: readonly string[], topText: readonly string[]) => w > 0 && (w < 700 || h < 430) && longest(topText).all > longest(sideText).all;
export function gridLayout(w: number, h: number, rows: number, cols: number, sideText: readonly string[], topText: readonly string[], foot = false, even = false): GridLayout {
  const how = w < h * 0.95 ? 'tall' : h < 430 || w < 700 ? 'low' : 'wide', edge = how === 'wide' ? 14 : 8, letter = how === 'wide' ? 9.4 : 7.6, line = how === 'wide' ? 20 : 15;
  const s = longest(sideText), t = longest(topText), few = (all: readonly string[]) => isFew(all, foot), short = few(sideText), tiny = few(topText), type = how === 'wide' ? 17 : 14;
  // Two lines at most down the side.
  const big = how === 'wide' ? 24 : 17, sideW = short ? Math.max(how === 'wide' ? 44 : 30, s.all * 0.62 * big + 16) : clamp(Math.max(s.word, Math.ceil(s.all / 2) + 1) * letter + 14, 44, how === 'wide' ? 150 : how === 'tall' ? w * 0.26 : 96);
  const tools: Box = how === 'wide' ? { x: edge, y: 12, w: 100, h: 48 } : { x: edge, y: 6, w: 92, h: 44 };
  // The headings along the top get a little smaller before they are turned to read upwards.
  const pad = how === 'low' ? 11 : 17, fits = (cell: number) => Math.min(type, (cell - pad) / (t.word * 0.56));
  const make = (roomW: number, roomH: number) => {
    const across = (cell: number) => { const fs = fits(cell); return (tiny && (cell >= 27 || topText.every((x) => x.length <= 3))) || (fs >= (w >= 600 ? 14 : 11) && t.all <= 2 * ((cell - pad) / (fs * 0.56)) - 1); };
    let cell = (roomW - sideW) / cols, turned = !across(cell);
    const headH = (c: number, up: boolean) => (up ? clamp((c >= line * 2 + 4 ? Math.max(t.word, Math.ceil(t.all / 2) + 1) : t.all) * 0.57 * Math.max(10.5, Math.min(type, c * 0.36)) + 17, 40, how === 'wide' ? 140 : 96) : tiny ? line + 12 : line * 2 + 8);
    for (let i = 0; i < 3; i++) { cell = Math.min((roomW - sideW) / cols, (roomH - headH(cell, turned)) / (rows * LEAN)); turned = !across(cell); }
    cell = Math.min(cell, how === 'wide' ? 96 : 76);
    return { cell, turned, few: Math.max(10.5, Math.min(big, cell * 0.52, ...(foot ? topText.map((x) => (cell - 3) / (x.length * 0.6)) : []))), head: headH(cell, turned), topType: tiny || turned ? type : fits(cell) };
  };
  const place = (x: number, y: number, roomW: number, roomH: number, m: ReturnType<typeof make>, middle: number) => {
    const bw = m.cell * cols, bh = m.cell * rows * LEAN, left = x + (roomW - sideW - bw) / 2, up = y + (roomH - m.head - bh) * middle;
    const big = { x: left + sideW, y: foot ? up : up + m.head, w: bw, h: bh, cell: m.cell };
    return { big, side: { x: left, y: big.y, w: sideW, h: bh }, top: { x: big.x, y: foot ? big.y + bh : up, w: bw, h: m.head }, turned: m.turned, topType: m.topType, few: m.few };
  };
  // At the end of Secret picture both pictures stand side by side, the same size, where the screen is wide enough.
  const pair = (l: GridLayout): GridLayout => {
    if (!even || l.how === 'tall') return l;
    const from = l.how === 'wide' ? l.plate.y + l.plate.h + 34 : edge + 24, gap = l.how === 'wide' ? 44 : 26, roomW = w - l.plate.w * (l.how === 'low' ? 1 : 0) - (l.how === 'wide' ? l.acts.w : 0) - 3 * edge - sideW - gap;
    const cell = Math.min(roomW / (2 * cols), (h - from - l.top.h - edge - 6) / (rows * LEAN)), bw = cell * cols, bh = cell * rows * LEAN, x = edge + sideW + Math.max(0, roomW - 2 * bw) / 2, y = from + (h - from - l.top.h - edge - 6 - bh) / 2, big = { x, y, w: bw, h: bh, cell };
    return { ...l, big, side: { ...l.side, x: x - sideW, y, h: bh }, top: { ...l.top, x, y: foot ? y + bh : y - l.top.h, w: bw }, small: { ...big, x: x + bw + gap }, few: Math.min(l.few, Math.max(12, cell * 0.52)), acts: { ...l.acts, y: l.plate.y + l.plate.h + 6, h: h - l.plate.y - l.plate.h - 6 - edge } };
  };
  const little = (x: number, y: number, roomW: number, roomH: number): BoardBox => { const cell = Math.min(roomW / cols, roomH / (rows * LEAN)); return { x: x + (roomW - cell * cols) / 2, y: y + (roomH - cell * rows * LEAN) / 2, w: cell * cols, h: cell * rows * LEAN, cell }; };
  if (how === 'tall') {
    const plate = h < 640 ? { x: tools.x + tools.w + 6, y: 6, w: w - tools.x - tools.w - 6 - edge, h: 46 } : { x: edge, y: tools.y + tools.h + 4, w: w - 2 * edge, h: 58 }, from = plate.y + plate.h + 4, foots = clamp(h * 0.32, 192, 260);
    const m = make(w - 2 * edge - 8, h - from - foots - 8), used = m.head + m.cell * rows * LEAN, spare = h - from - foots - 8 - used, b = place(edge, from, w - 2 * edge - 8, used + Math.max(0, spare) * 0.5, m, 0.5);
    const y = from + used + Math.max(0, spare) * 0.5 + 10, sw = clamp(Math.min(w * 0.45, (h - y - 40) / (LEAN * rows / cols) ), 96, 210), smallH = ((sw - 12) * LEAN * rows) / cols, low = Math.max(y + 18, h - edge - 8 - smallH);
    return { how, w, h, plate, tools, foot, ...b, small: little(edge + 6, low, sw - 12, h - low - edge - 4), acts: { x: edge + sw + 8, y, w: w - 2 * edge - sw - 8, h: h - y - edge } };
  }
  if (how === 'low') {
    const right = clamp(w * 0.36, 206, 300), roomW = w - right - 3 * edge, m = make(roomW, h - 2 * edge), b = place(edge, edge, roomW, h - 2 * edge, m, 0.5), x = w - edge - right;
    // The small board sits beside the controls' heading, so both fit in a low room.
    const plate = { x, y: tools.h + 10, w: right, h: 48 }, sw = Math.min(104, right * 0.4);
    return pair({ how, w, h, plate, tools: { ...tools, x: w - edge - tools.w }, foot, ...b, small: little(x + 4, plate.y + plate.h + 20, sw - 8, Math.min(foot ? 150 : 96, h - plate.y - plate.h - 28)), acts: { x: x + sw + 6, y: plate.y + plate.h + 6, w: right - sw - 6, h: h - plate.y - plate.h - 6 - edge } });
  }
  const right = clamp(w * 0.27, 250, 330), plate = { x: 128, y: 12, w: w - 2 * 128, h: 56 }, from = plate.y + plate.h + 8, roomW = w - right - 3 * edge - 12, m = make(roomW, h - from - edge - 6), b = place(edge, from, roomW, h - from - edge - 6, m, 0.5), x = w - edge - right;
  const smallH = Math.min(right * LEAN * (rows / cols) * 0.8, (h - from) * 0.42);
  return pair({ how, w, h, plate, tools, foot, ...b, small: little(x + 10, from + 30, right - 20, smallH - 10), acts: { x, y: from + smallH + 34, w: right, h: h - from - smallH - 34 - edge } });
}
/** Where a crossing of the lines is when nothing leans: for the plain version, and before the 3D picture is there. */
export const flatAt = (b: Box, rows: number, cols: number, r: number, c: number) => ({ x: b.x + (b.w * c) / cols, y: b.y + (b.h * r) / rows });
