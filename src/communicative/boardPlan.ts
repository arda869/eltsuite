import { boardStyleOf, type ActivityItem, type BoardStyle } from './model';

// The drawing of a board game, shared by paper (boardPrint.ts) and the screen (BoardDrawing.tsx): where the squares
// of a winding path and a ring stand, the road between them, and the drawings on special squares. Snakes and ladders
// are in ladders.ts, and how the shapes look is in boardShapes.css.

export type Cell = { row: number; col: number; span: number };
export type Plan = { cols: number; rows: number; tracks: number; cells: Cell[]; hole?: { row: number; col: number; rows: number; cols: number } };

/** Boards saved in a shape we no longer make are drawn in the nearest one we do. */
export const shapeOf = (style?: string): BoardStyle => {
  const shape: string = boardStyleOf(style);
  return shape === 'ladders' ? 'ladders' : ['ring', 'track', 'circles', 'border'].includes(shape) ? 'ring' : 'snake';
};
/** The room for a board, only to choose how many squares go in a row. tall: the most a row needs. */
export type Room = { w: number; h: number; tall: number };
export const squareSize = (cols: number, rows: number, r: Room) => Math.min(r.w / cols, Math.min(r.tall, r.h / rows) * 1.2);

/** A winding path of n squares a row: from the bottom up, left to right and back. The last row's squares are wider
 *  when it has fewer, so no corner is left empty. */
export function windingOf(count: number, cols: number): Plan {
  const rows = Math.ceil(count / cols), last = count - (rows - 1) * cols;
  const cells = Array.from({ length: count }, (_, n) => {
    const row = Math.floor(n / cols), top = row === rows - 1, size = top ? last : cols, span = top ? cols : last, k = n % cols;
    return { row: rows - row, col: (row % 2 === 0 ? k : size - 1 - k) * span + 1, span };
  });
  return { cols, rows, tracks: cols * last, cells };
}
/** How well n squares a row suit the room: large squares, and a last row that is nearly full. */
export const windingScore = (count: number, cols: number, r: Room) => squareSize(cols, Math.ceil(count / cols), r) - (1 - (count % cols || cols) / cols) * 6;
export function winding(count: number, r: Room): Plan {
  let cols = 4, best = -Infinity;
  for (let n = Math.min(4, count); n <= Math.min(12, count); n++) { const score = windingScore(count, n, r); if (score > best) { best = score; cols = n; } }
  return windingOf(count, cols);
}

/** A ring round the board's question, clockwise from the top. In a drawing of the board's room: where each square's
 *  middle stands, and how big they are so that no two touch. Null when they would be too small to read. */
export type Oval = { W: number; H: number; w: number; h: number; at: { x: number; y: number }[]; road: string };
export function oval(count: number, W: number, H: number, least: number, shape: number): Oval | null {
  for (let w = 46; w >= least; w -= 0.5) {
    const h = w * shape, a = (W - w) / 2 - 0.5, b = (H - h) / 2 - 0.5;
    const points = Array.from({ length: 721 }, (_, k) => { const t = (k / 360 - 0.5) * Math.PI; return { x: W / 2 + a * Math.cos(t), y: H / 2 + b * Math.sin(t) }; });
    // Each square just clear of the last one, sideways or up and down, all along the ring.
    const far = [0];
    for (let k = 1; k < points.length; k++) far.push(far[k - 1] + Math.max(Math.abs(points[k].x - points[k - 1].x) / (w + 2.4), Math.abs(points[k].y - points[k - 1].y) / (h + 2.4)));
    const spots = Array.from({ length: count }, (_, n) => far.findIndex(d => d >= (far[720] * n) / count)), at = spots.map(k => points[k]);
    if (at.some((p, n) => at.some((q, m) => m > n && Math.abs(p.x - q.x) < w + 1 && Math.abs(p.y - q.y) < h + 1))) continue;
    return { W, H, w, h, at, road: points.slice(0, spots[count - 1] + 1).map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') };
  }
  return null;
}
/** With more squares, the ring follows the edge of the board, with round corners. A long game goes round twice, so
 *  its words can still be read. score: how well a plan of these squares suits its room, with `spare` cells left over. */
export function ring(count: number, centre: boolean, score: (plan: Plan, turns: number, spare: number) => number): Plan | null {
  let best: Plan | null = null, top = -Infinity;
  for (let cols = 3; cols <= 13; cols++) for (let rows = 3; rows <= 13; rows++) for (const turns of [1, 2]) {
    const wide = cols - 2 * turns, high = rows - 2 * turns;
    if (high < 1 || wide < (centre && count > 10 ? 2 : 1)) continue;
    const cells: Cell[] = [];
    for (let turn = 0; turn < turns; turn++) {
      const l = 1 + turn, r = cols - turn, t = 1 + turn, b = rows - turn;
      for (let c = l; c <= r; c++) cells.push({ row: t, col: c, span: 1 });
      for (let y = t + 1; y <= b; y++) cells.push({ row: y, col: r, span: 1 });
      for (let c = r - 1; c >= l; c--) cells.push({ row: b, col: c, span: 1 });
      for (let y = b - 1; y > t; y--) cells.push({ row: y, col: l, span: 1 });
    }
    if (cells.length < count) continue;
    const plan = { cols, rows, tracks: cols, cells: cells.slice(0, count), hole: { row: turns + 1, col: turns + 1, rows: high, cols: wide } };
    const fits = score(plan, turns, cells.length - count);
    if (fits <= top) continue;
    top = fits; best = plan;
  }
  return best;
}
export const ringScore = (r: Room, most: number) => (plan: Plan, turns: number, spare: number) => Math.min(squareSize(plan.cols, plan.rows, r), most) - spare * 1.4 + (turns === 1 ? 4 : 0);

/** The road from each square to the next, under both: along a row (h) or up a column (v). */
export type Road = { way: 'h' | 'v'; row: number; rows: number; col: number; end: number };
export const roadsOf = (plan: Plan): Road[] => plan.cells.slice(1).map((b, i) => {
  const a = plan.cells[i];
  if (a.row === b.row) { const l = a.col < b.col ? a : b, r = l === a ? b : a; return { way: 'h', row: a.row, rows: 1, col: l.col, end: r.col + r.span }; }
  const n = a.span <= b.span ? a : b;
  return { way: 'v', row: Math.min(a.row, b.row), rows: 2, col: n.col, end: n.col + n.span };
});
/** The ring's outer corners are round. */
export const cornerOf = (x: Cell, plan: Plan, shape: BoardStyle) => shape === 'ring' ? `${x.row === 1 ? ' t' : x.row === plan.rows ? ' b' : ''}${x.col === 1 ? ' l' : x.col === plan.cols ? ' r' : ''}` : '';

/** The road, drawn along a path: its two edges, its surface and its dashed middle. */
export const roadPaths = (d: string) => `<path class="edge" d="${d}"/><path class="road" d="${d}"/><path class="mid" d="${d}"/>`;
export const roadLines = (d: string, W: number, H: number) => `<svg class="pa-ct-lines" viewBox="0 0 ${W} ${H.toFixed(2)}" aria-hidden="true">${roadPaths(d)}</svg>`;
const line = (d: string) => `<svg class="pa-special-icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
/** The drawings on special squares. */
export const SPECIAL_ICONS: Record<string, string> = {
  back: line('<path d="M21 18.5V13q0-4-4-4H4M9.5 3.5 4 9l5.5 5.5"/>'),
  miss: line('<circle cx="12" cy="12" r="9"/><path d="M9.3 8.500v7M14.7 8.500v7"/>'),
  again: line('<g transform="rotate(-9 12 12)"><rect x="3.5" y="3.5" width="17" height="17" rx="3.6"/><path class="dots" d="M8.3 8.300h.01M15.7 8.300h.01M12 12h.01M8.3 15.700h.01M15.7 15.700h.01"/></g>'),
};
/** The teacher's own words for Start or Finish, when they wrote some. */
export const ownWords = (item: Pick<ActivityItem, 'title'>) => /^(start|finish)?$/i.test((item.title ?? '').trim()) ? '' : item.title.trim();
