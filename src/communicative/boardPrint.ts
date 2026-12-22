import { boardArt, boardLayout, boardSpecialLabel, boardStyleOf, type ActivityConfig, type ActivityItem } from './model';

// A board game on paper: a winding path, a ring, or snakes and ladders. They have one dress: white rounded squares
// on an outlined road with a dashed middle, Start and Finish as double rings, a number in the corner and a dashed
// ring for a counter. Special squares have a thicker line and a small drawing. Nothing is filled, so a board costs
// little ink. In the lesson the board is upright and as wide as the text; on a sheet of its own it is landscape.

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
type Cell = { row: number; col: number; span: number };
type Plan = { cols: number; rows: number; tracks: number; cells: Cell[]; hole?: { row: number; col: number; rows: number; cols: number } };

// Boards saved in a shape we no longer make print in the nearest one we do.
const shapeOf = (style?: string): 'snake' | 'ring' | 'ladders' => {
  const shape: string = boardStyleOf(style);
  return shape === 'ladders' ? 'ladders' : ['ring', 'track', 'circles', 'border'].includes(shape) ? 'ring' : 'snake';
};
// The room for a board, in mm, only to choose how many squares go in a row. The page sets its real size.
const room = (sheet: boolean) => sheet ? { w: 271, h: 150, tall: 50 } : { w: 184, h: 214, tall: 40 };
const squareSize = (cols: number, rows: number, sheet: boolean) => { const r = room(sheet); return Math.min(r.w / cols, Math.min(r.tall, r.h / rows) * 1.2); };

// A winding path: rows from the bottom up, left to right and back. The last row's squares are wider when it has
// fewer, so no corner is left empty.
function winding(count: number, sheet: boolean): Plan {
  let cols = 4, best = -Infinity;
  for (let n = Math.min(4, count); n <= Math.min(12, count); n++) {
    const last = count % n || n, score = squareSize(n, Math.ceil(count / n), sheet) - (1 - last / n) * 6;
    if (score > best) { best = score; cols = n; }
  }
  const rows = Math.ceil(count / cols), last = count - (rows - 1) * cols;
  const cells = Array.from({ length: count }, (_, n) => {
    const row = Math.floor(n / cols), top = row === rows - 1, size = top ? last : cols, span = top ? cols : last, k = n % cols;
    return { row: rows - row, col: (row % 2 === 0 ? k : size - 1 - k) * span + 1, span };
  });
  return { cols, rows, tracks: cols * last, cells };
}

// A ring round the board's question, from the top left. A long game goes round twice, so its words can still be read.
function ring(count: number, sheet: boolean, centre: boolean): Plan {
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
    const score = Math.min(squareSize(cols, rows, sheet), 40) - (cells.length - count) * 1.4 + (turns === 1 ? 4 : 0);
    if (score <= top) continue;
    top = score;
    best = { cols, rows, tracks: cols, cells: cells.slice(0, count), hole: { row: turns + 1, col: turns + 1, rows: high, cols: wide } };
  }
  return best ?? winding(count, sheet);
}

const line = (d: string) => `<svg class="pa-special-icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS: Record<string, string> = {
  back: line('<path d="M21 18.5V13q0-4-4-4H4M9.5 3.5 4 9l5.5 5.5"/>'),
  miss: line('<circle cx="12" cy="12" r="9"/><path d="M9.3 8.500v7M14.7 8.500v7"/>'),
  again: line('<g transform="rotate(-9 12 12)"><rect x="3.5" y="3.5" width="17" height="17" rx="3.6"/><path class="dots" d="M8.3 8.300h.01M15.7 8.300h.01M12 12h.01M8.3 15.700h.01M15.7 15.700h.01"/></g>'),
};
// The teacher's own words for Start or Finish, when they wrote some.
const ownWords = (item: ActivityItem) => /^(start|finish)?$/i.test((item.title ?? '').trim()) ? '' : item.title.trim();
/** What stands in one square: a ring for Start or Finish, a drawing for a special square, else its words. */
export function squareInside(item: ActivityItem, n: number, words: string): string {
  if (item.special === 'start' || item.special === 'finish') return `<span class="pa-ring"><b>${item.special === 'start' ? 'Start' : 'Finish'}</b>${ownWords(item) ? `<small>${esc(ownWords(item))}</small>` : ''}</span>`;
  return `<div class="pa-up"><b class="n">${n + 1}</b>${item.special ? ICONS[item.special] ?? '' : '<i class="pa-counter-slot"></i>'}${item.special ? `<span class="pa-special-word">${esc(boardSpecialLabel(item))}</span>` : words}</div>`;
}

export function printBoard(c: ActivityConfig, sheet: boolean, words: (item: ActivityItem) => string): string {
  const shape = shapeOf(c.settings.boardStyle), count = c.items.length, centre = c.settings.boardCentre?.trim() ?? '';
  const ladders = boardLayout(count, 'snake');
  const plan: Plan = shape === 'ladders' ? { ...ladders, tracks: ladders.cols, cells: ladders.cells.map(x => ({ ...x, span: 1 })) } : shape === 'ring' ? ring(count, sheet, !!centre) : winding(count, sheet);
  // The road from each square to the next, under both.
  const roads = plan.cells.slice(1).map((b, i) => {
    const a = plan.cells[i];
    if (a.row === b.row) { const l = a.col < b.col ? a : b, r = l === a ? b : a; return `<i class="pa-road h" style="grid-row:${a.row};grid-column:${l.col}/${r.col + r.span}"></i>`; }
    const n = a.span <= b.span ? a : b;
    return `<i class="pa-road v" style="grid-row:${Math.min(a.row, b.row)}/span 2;grid-column:${n.col}/span ${n.span}"></i>`;
  }).join('');
  // The ring's outer corners are round.
  const corner = (x: Cell) => shape === 'ring' ? `${x.row === 1 ? ' t' : x.row === plan.rows ? ' b' : ''}${x.col === 1 ? ' l' : x.col === plan.cols ? ' r' : ''}` : '';
  const squares = c.items.map((item, n) => { const x = plan.cells[n]; return `<div class="pa-sq${item.special ? ` special ${esc(item.special)}` : ''}${corner(x)}" style="grid-row:${x.row};grid-column:${x.col}/span ${x.span}">${squareInside(item, n, words(item))}</div>`; }).join('');
  const h = plan.hole;
  const middle = centre && h ? `<div class="pa-board-centre" style="grid-row:${h.row}/span ${h.rows};grid-column:${h.col}/span ${h.cols}">${esc(centre)}</div>` : '';
  const art = shape === 'ladders' ? `<div class="pa-board-art">${boardArt(count, 'ladders')}</div>` : '';
  return `<div class="pa-board-page"><div class="pa-board pa-board-${shape}${sheet ? ' is-sheet' : ''}" style="grid-template-columns:repeat(${plan.tracks},minmax(0,1fr));grid-template-rows:repeat(${plan.rows},minmax(0,1fr));--pa-cols-n:${plan.cols};--pa-rows-n:${plan.rows};--pa-board-font:13pt">${roads}${squares}${middle}${art}</div></div>`;
}
