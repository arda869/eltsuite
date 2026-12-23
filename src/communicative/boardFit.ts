import type { ActivityItem, BoardStyle } from './model';
import { cornerOf, oval, ownWords, ring, ringScore, roadsOf, windingOf, windingScore, type Plan } from './boardPlan';
import { laddersArt, laddersClear, laddersGrid, laddersLayout, laddersPieces } from './ladders';

// A board on screen: the drawing from paper (boardPlan.ts, ladders.ts), laid out in px in the room it has, so it is
// never scrolled. Every square keeps a place for counters, clear of its number, its drawing and its words. The words
// have one size on the whole board, the largest that fits every square, and are never cut: when 12 px is too large
// for a long board, its squares show their numbers and the square whose turn it is opens (openSquare).

export const LEAST_FONT = 12, LINE = 1.22;
const FONTS = Array.from({ length: 17 }, (_, n) => 20 - n / 2); // 20 to 12
export type Box = { x: number; y: number; w: number; h: number };
/** Where counters stand in a square. from: the end they start at. down: one above the other. most: the room for a crowd. */
export type Slot = Box & { from: 'right' | 'middle'; down?: boolean; most?: number };
export type FitSquare = Box & {
  shape: string; // extra class names: round corners of a ring
  number?: { x: number; y: number }; icon?: Box; slot: Slot; words?: Box; middle?: boolean; // words in the middle of their room, not at its foot
  spot?: boolean; // the dashed ring for a counter is drawn
  round?: { d: number; x: number; y: number; font: number; up: number; small: boolean }; // Start and Finish
};
export type FitBoard = {
  shape: BoardStyle; W: number; H: number; full: boolean; font: number; numberFont: number; piece: number; squares: FitSquare[];
  roads: (Box & { way: 'h' | 'v' })[]; road: number; path?: { d: string; W: number; H: number };
  ladders?: { grid: string; art: string; H: number }; centre?: Box & { font: number };
};
/** How wide some words are, at a font size. */
export type Measure = (text: string, font: 'words' | 'label') => number; // at 1 px
export type FitRoom = { w: number; h: number; phone?: boolean };
type Look = { text: string; special?: ActivityItem['special']; picture: boolean };

const clamp = (least: number, n: number, most: number) => Math.max(least, Math.min(most, n));
/** How many lines some words take. Infinity when one word is wider than the line. */
export function linesOf(text: string, wide: number, size: number, font: 'words' | 'label', measure: Measure): number {
  let lines = 0;
  for (const part of text.split('\n')) {
    let used = 0; lines++;
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const w = measure(word, font) * size * 1.02, space = measure('a a', font) * size - 2 * measure('a', font) * size;
      if (w > wide) return Infinity;
      if (used && used + space + w > wide) { lines++; used = w; } else used += (used ? space : 0) + w;
    }
  }
  return lines;
}
const LABEL = 1.06; // “Roll again” is a little larger than the words, as on paper
const EDGE = 1.5, BOLD = 2.6; // a square's line, and a special square's

/** Start or Finish: a double ring, its word above the counters that stand in it. */
function roundSquare(box: Box, item: Look, own: string, d: number, piece: number, measure: Measure, shift = 0): FitSquare {
  const word = item.special === 'start' ? 'Start' : 'Finish', x = box.w / 2 + shift, y = box.h / 2;
  const font = clamp(d < 42 ? 10 : 12, Math.min(Math.max(d * 0.2, Math.min(14, d * 0.25)), (d * 0.76) / measure(word, 'label')), 26), up = d * 0.3;
  const top = y - d / 2 + up + font * 0.55 + 1, low = Math.min(top + piece, y + d * 0.42), half = d * 0.42, off = low - y;
  const wide = Math.max(piece, 2 * Math.sqrt(Math.max(0, half * half - off * off)));
  return { ...box, shape: '', slot: { x: x - wide / 2, y: top, w: wide, h: piece, from: 'middle', most: Math.max(wide, box.w - 4) }, round: { d, x, y, font, up, small: !!own && d >= 92 && linesOf(own, d * 0.68, 12, 'label', measure) <= 2 } };
}

/** A square of the path or the ring: null when its words don't fit. */
function plainSquare(box: Box, corner: string, item: Look, own: string, n: number, font: number, piece: number, measure: Measure): FitSquare | null {
  if (item.special === 'start' || item.special === 'finish') return roundSquare(box, item, own, Math.max(46, Math.min(box.w, box.h)), piece, measure);
  const line = item.special ? BOLD : EDGE, w = box.w - 2 * line, h = box.h - 2 * line;
  const at = (c: string) => corner.includes(c), left = at(' t l') ? w * 0.2 : 7, right = at(' t r') ? w * 0.17 : 3, size = numberFor(font, box.h), num = numberWide(n, measure) * size;
  const number = { x: left, y: 6 }, foot = corner.includes(' b') ? 5 : 0, x = at(' b l') ? w * 0.15 : 7, wide = w - x - (at(' b r') ? w * 0.15 : 5);
  if (!full(font)) {
    // Its number, and the counters under it or beside it.
    const icon = item.special ? { x: Math.max(left + num + 3, w - right - size - 5), y: 2, w: size + 2, h: size + 2 } : undefined;
    const under = h - size - 4 >= piece - 6;
    return { ...box, shape: corner, number: { x: left, y: 3 }, icon, slot: under ? { x: 2, y: size + (h >= size + 9 + piece ? 8 : 3), w: w - 4, h: piece, from: 'right' } : { x: left + num + 2, y: (h - piece) / 2, w: Math.max(piece, w - left - num - 4), h: piece, from: 'right' } };
  }
  if (item.special) {
    const size = clamp(18, h * 0.3, 32), icon = { x: w - right - size - 3, y: 4, w: size, h: size }, label = font * LABEL;
    const tall = linesOf(item.text, wide, label, 'label', measure) * label * 1.15;
    const beside = { x: left + num + 3, y: 2, w: icon.x - left - num - 5, h: piece, from: 'right' as const };
    const under = { x: 4, y: Math.max(21, 7 + size), w: w - 8, h: piece, from: 'right' as const };
    const slot = beside.w >= piece + 18 && 2 + piece + tall + 6 + foot <= h ? beside : under.y + piece + tall + 5 + foot <= h ? under : beside.w >= piece && 2 + piece + tall + 6 + foot <= h ? beside : null;
    return slot && { ...box, shape: corner, number, icon, slot, words: { x, y: h - tall - 6 - foot, w: wide, h: tall + 1 } };
  }
  const slot: Slot = { x: left + num + 4, y: 2, w: w - left - num - 4 - right, h: piece, from: 'right' }, y = 3 + piece, tall = h - y - 5 - foot;
  if (slot.w < piece || linesOf(item.text, wide, font, 'words', measure) * font * LINE + (item.picture ? 30 : 0) > tall) return null;
  return { ...box, shape: corner, number, spot: true, slot, words: { x, y, w: wide, h: tall } };
}
/** A number's width at 1 px: its figures are all as wide as a nought. */
const numberWide = (n: number, measure: Measure) => measure('0'.repeat(String(n + 1).length), 'label');
const full = (font: number) => font >= LEAST_FONT;
const numberFor = (font: number, h: number) => full(font) ? 14 : clamp(14, h * 0.22, 18);
const pieceFor = (font: number, w: number, h: number) => full(font) ? clamp(28, h * 0.28, 38) : h >= 40 && w >= 52 ? 28 : clamp(20, Math.max(h - 22, Math.min(h - 6, w - 34)), 28);

type Try = { fit: FitBoard; font: number };
const looks = (items: ActivityItem[], textOf: (item: ActivityItem) => string): Look[] => items.map(i => ({ text: textOf(i).trim(), special: i.special, picture: !!i.picture?.src && !i.special }));

/** The largest size at which `make` can place every square; 0 (numbers only) when 12 px is too large. */
function largest(make: (font: number) => (FitSquare | null)[], most: number): { font: number; squares: FitSquare[] } {
  for (const font of FONTS) { if (font > most) continue; const squares = make(font); if (squares.every(Boolean)) return { font, squares: squares as FitSquare[] }; }
  return { font: 0, squares: make(0) as FitSquare[] };
}

/** The squares and roads of a plan (a path or a ring), in px. */
function planFit(...a: PlanFit): Try | null {
  const [plan, , , , W, , most] = a, usual = Math.min(clamp(8, W * 0.024, 20), (0.16 * W) / plan.cols), tried = planWith(usual, ...a);
  // Closer together when that keeps the words, or makes small ones larger.
  if (!tried || most < LEAST_FONT || tried.font >= 14 || usual <= 9) return tried;
  const close = planWith(8, ...a);
  return close && close.font > tried.font + (tried.font ? 0.9 : 0) ? close : tried;
}
type PlanFit = [plan: Plan, shape: BoardStyle, items: Look[], own: string[], W: number, H: number, most: number, tallest: number, measure: Measure];
function planWith(g: number, ...[plan, shape, items, own, W, H, most, tallest, measure]: PlanFit): Try | null {
  const h = Math.min((H - g * (plan.rows - 1)) / plan.rows, ((W - g * (plan.cols - 1)) / plan.cols) * tallest);
  if (h < 24) return null;
  const boxes = plan.cells.map(c => { const m = plan.tracks / c.span, w = (W - g * (m - 1)) / m; return { x: ((c.col - 1) / c.span) * (w + g), y: (c.row - 1) * (h + g), w, h }; });
  const small = Math.min(...boxes.map(b => b.w));
  const { font, squares } = largest(size => boxes.map((b, n) => plainSquare(b, cornerOf(plan.cells[n], plan, shape), items[n], own[n], n, size, pieceFor(size, small, h), measure)), most);
  const roads = roadsOf(plan).map((r, n) => {
    const a = boxes[n], b = boxes[n + 1];
    if (r.way === 'h') { const l = a.x < b.x ? a : b, e = l === a ? b : a; return { way: r.way, x: l.x, y: a.y, w: e.x + e.w - l.x, h }; }
    const s = a.w <= b.w ? a : b, y = Math.min(a.y, b.y); return { way: r.way, x: s.x, y, w: s.w, h: 2 * h + g };
  });
  const hole = plan.hole, cell = (W + g) / plan.cols;
  return { font, fit: { shape, W, H: plan.rows * (h + g) - g, full: full(font), font: font || 14, numberFont: numberFor(font, h), piece: pieceFor(font, small, h), squares, roads, road: Math.min(clamp(12, W * 0.043, 34), h * 0.36),
    ...(hole ? { centre: { x: (hole.col - 1) * cell, y: (hole.row - 1) * (h + g), w: hole.cols * cell - g, h: hole.rows * (h + g) - g, font: 0 } } : {}) } };
}

function pathFit(items: Look[], own: string[], room: FitRoom, most: number, measure: Measure): FitBoard {
  const count = items.length, mm = { w: room.phone ? 178 : 271, h: ((room.phone ? 178 : 271) * room.h) / room.w, tall: 50 };
  let best: Try | null = null, top = -Infinity;
  for (let cols = Math.min(count, room.phone ? 3 : 4); cols <= Math.min(room.phone ? 8 : 14, count); cols++) {
    const plan = windingOf(count, cols), last = plan.cells.filter(c => c.row === plan.cells[count - 1].row);
    if (last.length === 1 && plan.rows > 1 && cols > 3) continue; // Finish alone in a row stands away from its road
    const tried = planFit(plan, 'snake', items, own, room.w, room.h, most, 1.05, measure); if (!tried) continue;
    const score = Math.min(tried.font, 17) * 10 + windingScore(count, cols, mm);
    if (score > top) { top = score; best = tried; }
  }
  return (best ?? planFit(windingOf(count, 8), 'snake', items, own, room.w, 40 * Math.ceil(count / 8), 0, 2, measure)!).fit;
}

function ringFit(items: Look[], own: string[], centre: string, room: FitRoom, most: number, measure: Measure): FitBoard {
  const count = items.length, W = 271 * Math.min(1, room.w / 700), k = room.w / W, H = room.h / k;
  // Round, as long as its words can be read; else along the edge of the board, with round corners.
  const round = oval(count, W, H, Math.max(16, 60 / k), 0.88);
  let rounded: Try | null = null;
  if (round) {
    const w = round.w * k, h = round.h * k, boxes = round.at.map(p => ({ x: p.x * k - w / 2, y: p.y * k - h / 2, w, h }));
    const { font, squares } = largest(size => boxes.map((b, n) => plainSquare(b, '', items[n], own[n], n, size, pieceFor(size, w, h), measure)), most);
    rounded = { font, fit: { shape: 'ring', W: room.w, H: room.h, full: full(font), font: font || 14, numberFont: numberFor(font, h), piece: pieceFor(font, w, h), squares, roads: [], road: 0, path: { d: round.road, W, H }, centre: { x: room.w * 0.3, y: room.h * 0.3, w: room.w * 0.4, h: room.h * 0.4, font: 0 } } };
  }
  let edge: Try | null = null;
  if (!rounded?.font) {
    const judge = ringScore({ w: 271, h: (271 * room.h) / room.w, tall: 50 }, 40), tries = new Map<Plan, Try>();
    const plan = ring(count, !!centre, (made, turns, spare) => {
      const tried = spare > 5 ? null : planFit(made, 'ring', items, own, room.w, room.h, most, 1.1, measure);
      if (!tried) return -Infinity;
      tries.set(made, tried);
      return Math.min(tried.font, 17) * 10 + judge(made, turns, spare);
    });
    edge = (plan && tries.get(plan)) ?? null;
  }
  const chosen = rounded?.font ? rounded : edge?.font ? edge : rounded ?? edge;
  const fit = chosen?.fit ?? pathFit(items, own, room, most, measure);
  if (centre && fit.centre) for (let size = 38; size >= 14; size--) { fit.centre.font = size; if (linesOf(centre, fit.centre.w - 16, size, 'words', measure) * size * 1.14 <= fit.centre.h - 8) break; }
  return fit;
}

function laddersFit(items: Look[], own: string[], room: FitRoom, most: number, measure: Measure): FitBoard {
  const count = items.length, { rows, cols, cells } = laddersLayout(count);
  const h = Math.min(room.h / rows, (room.w / cols) * (room.phone ? 1.6 : 1.1)), w = Math.min(room.w / cols, h * 2), k = (w * cols) / 178, W = 178 / cols, H = h / k;
  const pieces = laddersPieces(count), heads = new Map(pieces.filter(p => p.kind === 'snake').map(p => [p.from, p.a.side]));
  const numberSize = (font: number) => full(font) ? 14 : Math.max(11, Math.min(numberFor(font, h), w * 0.18));
  const make = (u: number, font: number): (FitSquare | null)[] => {
    const clear = laddersClear(count, W, u), piece = pieceFor(font, w, h);
    return items.map((item, n) => {
      const c = cells[n], last = n === count - 1, back = c.up % 2 === 1, x = (last && back ? 0 : c.col) * w, wide = (last && !back ? cols : c.col + 1) * w - x;
      const box = { x, y: (rows - 1 - c.up) * h, w: wide, h }, q = clear[n], L = Math.max(7, q.l * k + 3), R = Math.max(5, q.r * k + 3), B = Math.max(5, q.b * k + 1), T = q.t * k;
      if (item.special === 'start' || item.special === 'finish') return roundSquare(box, item, own[n], Math.min(h * 0.86, wide - L - R + 6, 23 * k), piece, measure, (q.l - q.r) * k / 2);
      const size = numberSize(font), num = numberWide(n, measure) * size, onRight = heads.get(n) === 1; // the snake's neck comes in from the left
      const low = !full(font) && T > 0 && num + (onRight ? R : L) > wide / 2 - 1.75 * u * k - 3; // a snake's head reaches the number, so it stands under the head
      const number = { x: onRight ? wide - R - num : L, y: full(font) ? 6 : low ? T + 1 : 3 };
      if (!full(font)) {
        const icon = item.special ? { x: onRight ? number.x : L + num + 5, y: onRight ? size + 5 : 2, w: size + 1, h: size + 1 } : undefined;
        const y = low ? T + size + 3 : Math.max(size + 3, T), under = h - y - Math.max(1, q.b * k) >= piece - 3;
        const slot: Slot = under ? { x: L - 4, y, w: Math.max(piece, wide - L - R + 6), h: piece, from: 'right' } : { x: L + num + (icon ? size + 8 : 2), y: Math.max(1, Math.min(h - piece - 1, T + (h - T - q.b * k - piece) / 2)), w: Math.max(piece, wide - R - L - num - (icon ? size + 6 : 0)), h: piece, from: 'right' };
        return { ...box, shape: '', number, icon, slot };
      }
      let slot: Slot, words: Box;
      if (T) {
        // A snake's head has the top of the square: the counters stand under the number, beside the words.
        const free = wide / 2 - 1.75 * u * k - (onRight ? R : L), y = free >= piece ? 21 : Math.max(21, T + 1), x0 = onRight ? wide - R - piece : L - 3;
        slot = { x: x0, y, w: piece, h: h - y - 4, from: 'right', down: true };
        const head = Math.max(20, T + 1), under = { x: L, y: head + 1 + piece, w: wide - L - R, h: h - head - 1 - piece - B }, lines = (at: Box) => linesOf(item.text, at.w, font, 'words', measure) * font * LINE + (item.picture ? 30 : 0) <= at.h;
        words = onRight ? { x: L, y: T + 2, w: x0 - L - 3, h: h - T - 2 - B } : { x: x0 + piece + 4, y: T + 2, w: wide - R - x0 - piece - 4, h: h - T - 2 - B };
        // Or, in a narrow square, over the words.
        if (slot.h < piece || !lines(words)) { if (!lines(under)) return null; slot = { x: L - 3, y: head, w: wide - L - R + 3, h: piece, from: 'right' }; words = under; }
      } else {
        slot = { x: L + num + 4, y: 4, w: wide - R - L - num - 4, h: piece, from: 'right' };
        words = { x: L, y: 5 + piece, w: wide - L - R, h: h - 5 - piece - B };
        if (slot.w < piece) return null;
      }
      if (!item.special) return linesOf(item.text, words.w, font, 'words', measure) * font * LINE + (item.picture ? 30 : 0) <= words.h ? { ...box, shape: '', number, slot, words, middle: true } : null;
      // Its drawing above its words, or beside them in a low square.
      const label = font * LABEL, tall = (at: number) => linesOf(item.text, at, label, 'label', measure) * label * 1.15, art = clamp(18, h * 0.24, 30);
      if (art + 3 + tall(words.w) <= words.h) { const from = words.y + (words.h - art - 3 - tall(words.w)) / 2; return { ...box, shape: '', number, slot, icon: { x: words.x, y: from, w: art, h: art }, words: { ...words, y: from + art + 3, h: tall(words.w) + 1 } }; }
      const beside = words.w - 23;
      return tall(beside) <= words.h ? { ...box, shape: '', number, slot, icon: { x: words.x, y: words.y + (words.h - 18) / 2, w: 18, h: 18 }, words: { x: words.x + 23, y: words.y, w: beside, h: words.h }, middle: true } : null;
    });
  };
  // The snakes and ladders are as thick as on paper where there is room, and thinner before the words get small.
  const paper = (1.9 + 0.117 * H) * Math.min(1, W / 33);
  let best = { u: paper * 0.5, font: 0, squares: [] as FitSquare[] };
  for (const by of [1, 0.86, 0.74, 0.62, 0.5]) { const { font, squares } = largest(size => make(paper * by, size), most); if (font > best.font + (best.font ? 0.9 : 0) || (!best.squares.length && !font && by === 0.5)) best = { u: paper * by, font, squares }; }
  return { shape: 'ladders', W: w * cols, H: h * rows, full: full(best.font), font: best.font || 14, numberFont: numberSize(best.font), piece: pieceFor(best.font, w, h), squares: best.squares, roads: [], road: 0,
    ladders: { grid: laddersGrid(count, W, H), art: laddersArt(count, W, H, best.u), H: rows * H } };
}

/** A board laid out in its room. most: the largest size its words may have (a browser that draws them wider asks for less). */
export function fitBoard(items: ActivityItem[], shape: BoardStyle, centre: string, textOf: (item: ActivityItem) => string, room: FitRoom, measure: Measure, most = 20): FitBoard {
  const all = looks(items, textOf), own = items.map(ownWords);
  const at = (r: FitRoom) => shape === 'ladders' ? laddersFit(all, own, r, most, measure) : shape === 'ring' ? ringFit(all, own, centre, r, most, measure) : pathFit(all, own, r, most, measure);
  if (!room.phone) return at(room);
  // A phone's page scrolls, so the board is as high as its words need, and never higher than the screen.
  let best: FitBoard | null = null;
  for (let h = Math.min(room.h, room.w * 0.8); ; h = Math.min(room.h, h + 24)) {
    const fit = at({ ...room, h });
    if (fit.full && (!best || !best.full || fit.font > best.font + 0.9)) best = fit;
    if (best && best.font >= 14) break;
    if (h >= room.h) break;
  }
  return best ?? at({ ...room, h: Math.min(room.h, room.w * 1.15) });
}

/** Where each counter stands: side by side in its square's place, closer together when there are many, the one playing in front. */
/** How large the counters are on a square: a little smaller when many stand close together, so each face shows. */
export const pieceOn = (slot: Slot, count: number, size: number) => slot.down ? Math.min(size, slot.w) : count > 2 && size > 28 && (slot.w - size) / (count - 1) < size * 0.7 ? 28 : size;
export function placePieces(slot: Slot, count: number, size: number): { x: number; y: number }[] {
  const s = slot.down ? Math.min(size, slot.w) : size, long = slot.down ? slot.h : slot.w;
  const step = (room: number) => count > 1 ? Math.max(0, Math.min(s * 0.8, (room - s) / (count - 1))) : 0;
  // Many counters in a narrow place overlap more; they never reach the number. Only Start and Finish let them stand wider than the ring.
  const room = step(long) < (slot.from === 'middle' ? 15 : 7) ? Math.max(long, slot.most ?? 0) : long, by = step(room), used = by * (count - 1);
  return Array.from({ length: count }, (_, k) => {
    if (slot.down) return { x: slot.x + slot.w / 2, y: slot.y + s / 2 + k * by };
    const middle = slot.x + slot.w / 2, first = slot.from === 'middle' ? middle - used / 2 : slot.x + slot.w - s / 2 - used;
    return { x: first + k * by, y: slot.y + slot.h / 2 };
  });
}

/** The square whose turn it is, opened large over a board that shows numbers: on its own square, clear of the other counters where it can be. */
export function openSquare(fit: FitBoard, n: number, item: Look, others: Box[], measure: Measure): Box & { font: number; label: number } {
  const sq = fit.squares[n], w = clamp(Math.min(168, fit.W), fit.W * 0.3, 260), special = !!item.special;
  let font = 18, h = 0;
  for (; font >= LEAST_FONT; font--) { h = 42 + linesOf(item.text, w - 28, font, special ? 'label' : 'words', measure) * font * 1.26 + 14 + (item.picture ? 76 : 0) + (special ? 34 : 0); if (h <= fit.H * 0.8) break; }
  h = Math.max(104, Math.min(h, fit.H));
  const cx = sq.x + sq.w / 2, cy = sq.y + sq.h / 2, keep = (at: number, size: number, all: number) => clamp(0, at, Math.max(0, all - size));
  let best = { x: 0, y: 0 }, least = Infinity;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const x = keep(cx - w * (0.12 + 0.095 * i), w, fit.W), y = keep(cy - h * (0.12 + 0.095 * j), h, fit.H);
    const hidden = others.filter(o => o.x < x + w && o.x + o.w > x && o.y < y + h && o.y + o.h > y).length;
    const cost = hidden * 1e4 + Math.hypot(x + w / 2 - cx, y + h / 2 - cy);
    if (cost < least) { least = cost; best = { x, y }; }
  }
  return { ...best, w, h, font: Math.max(font, LEAST_FONT), label: 14 };
}
export const lookOf = (item: ActivityItem, text: string): Look => ({ text: text.trim(), special: item.special, picture: !!item.picture?.src && !item.special });
