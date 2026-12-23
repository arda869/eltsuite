import { boardSpecialLabel, type ActivityConfig, type ActivityItem } from './model';
import { SPECIAL_ICONS, cornerOf, oval, ownWords, ring, ringScore, roadLines, roadsOf, shapeOf, winding, type Room } from './boardPlan';
import { laddersArt, laddersClear, laddersGrid, laddersLayout, laddersPieces } from './ladders';

// A board game on paper: a winding path, a ring, or snakes and ladders. They have one dress: white rounded squares
// on an outlined road with a dashed middle, Start and Finish as double rings, a number in the corner and a dashed
// ring for a counter. Special squares have a thicker line and a small drawing. Nothing is filled, so a board costs
// little ink. The squares, roads and drawings are made in boardPlan.ts and ladders.ts, which the screen uses too
// (BoardDrawing.tsx). In the lesson the board is compact, about half a page; on a sheet of its own it fills the page, turned.

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
// The room for a board, in mm, only to choose how many squares go in a row. The page sets its real size.
const room = (sheet: boolean): Room => sheet ? { w: 271, h: 166, tall: 50 } : { w: 178, h: 118, tall: 29 };
/** What stands in one square: a ring for Start or Finish, a drawing for a special square, else its words. */
export function squareInside(item: ActivityItem, n: number, words: string): string {
  if (item.special === 'start' || item.special === 'finish') return `<span class="pa-ring"><b>${item.special === 'start' ? 'Start' : 'Finish'}</b>${ownWords(item) ? `<small>${esc(ownWords(item))}</small>` : ''}</span>`;
  return `<div class="pa-up"><b class="n">${n + 1}</b>${item.special ? SPECIAL_ICONS[item.special] ?? '' : '<i class="pa-counter-slot"></i>'}${item.special ? `<span class="pa-special-word">${esc(boardSpecialLabel(item))}</span>` : words}</div>`;
}

/** Snakes and ladders: one grid drawn in mm for A4, then shown as large as the paper has room for. */
function ladderBoard(c: ActivityConfig, sheet: boolean, words: (item: ActivityItem) => string): string {
  const count = c.items.length, { rows, cols, cells } = laddersLayout(count), W = 178 / cols, H = sheet ? Math.min(44, 236 / rows) : Math.min(27, 214 / rows);
  const u = (1.9 + 0.117 * H) * Math.min(1, W / 33), clear = laddersClear(count, W, u), right = 178, bottom = rows * H, pc = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  // Where a snake's neck comes in from the left, the number stands on the right; in a small square, under the head.
  const heads = new Set(laddersPieces(count).filter(p => p.kind === 'snake' && p.a.side === 1).map(p => p.from));
  const squares = c.items.map((item, n) => {
    const cell = cells[n], k = clear[n], last = n === count - 1, back = cell.up % 2 === 1;
    // Finish has the rest of the last row.
    const from = last && back ? 0 : cell.col, to = last && !back ? cols : cell.col + 1, wide = (to - from) * W, cq = (mm: number) => `${((mm / wide) * 100).toFixed(2)}cqw`;
    const place = `left:${pc(from * W, right)};top:${pc((rows - 1 - cell.up) * H, bottom)};width:${pc(wide, right)};height:${pc(H, bottom)}`;
    const left = Math.max(Math.min(2.2, W * 0.07), k.l + 1), edge = Math.max(1.8, k.r + 0.8), under = !!k.t && W < 30, head = (k.t || 6) + (under ? 4 : 0);
    return `<div class="pa-sq${item.special ? ` special ${esc(item.special)}` : ''}${under ? ' n-u' : heads.has(n) ? ' n-r' : ''}" style="${place};--l:${cq(left)};--r:${cq(edge)};--t:${cq(head)};--b:${cq(k.b || 1.8)};--ring:${cq(Math.min(23, H * 0.8, W - k.l - k.r - 2))};--shift:${cq((k.l - k.r) / 2)}">${squareInside(item, n, words(item))}</div>`;
  }).join('');
  const svg = (cls: string, inside: string) => `<svg class="${cls}" viewBox="0 0 ${right} ${bottom.toFixed(2)}" aria-hidden="true">${inside}</svg>`;
  return `<div class="pa-board-page"><div class="pa-board pa-ladders${sheet ? ' is-sheet' : ''}" style="aspect-ratio:${right}/${bottom.toFixed(2)};--pa-ratio:${(right / bottom).toFixed(4)};--pa-board-font:${sheet ? '12.6pt' : '10.2pt'}">${svg('pa-lad-grid', laddersGrid(count, W, H))}${squares}${svg('pa-lad-art', laddersArt(count, W, H, u))}</div></div>`;
}

export function printBoard(c: ActivityConfig, sheet: boolean, words: (item: ActivityItem) => string): string {
  const type = sheet ? '15pt' : '10.4pt', shape = shapeOf(c.settings.boardStyle), count = c.items.length, centre = c.settings.boardCentre?.trim() ?? '';
  if (shape === 'ladders') return ladderBoard(c, sheet, words);
  const round = shape === 'ring' ? (sheet ? oval(count, 271, 166, 29, 0.92) : oval(count, 178, count > 10 ? 124 : 112, 25.5, 0.86)) : null;
  if (round) {
    const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(2)}%`;
    const squares = c.items.map((item, n) => `<div class="pa-sq${item.special ? ` special ${esc(item.special)}` : ''}" style="position:absolute;left:${pct(round.at[n].x - round.w / 2, round.W)};top:${pct(round.at[n].y - round.h / 2, round.H)};width:${pct(round.w, round.W)};height:${pct(round.h, round.H)}">${squareInside(item, n, words(item))}</div>`).join('');
    return `<div class="pa-board-page"><div class="pa-ct pa-board-ring${sheet ? ' is-sheet' : ''}" style="aspect-ratio:${round.W}/${round.H};--pa-ct-ratio:${(round.W / round.H).toFixed(4)};--pa-ct-font:11pt">${roadLines(round.road, round.W, round.H)}${squares}${centre ? `<div class="pa-board-centre">${esc(centre)}</div>` : ''}</div></div>`;
  }
  const plan = (shape === 'ring' ? ring(count, !!centre, ringScore(room(sheet), 40)) : null) ?? winding(count, room(sheet));
  // The road from each square to the next, under both.
  const roads = roadsOf(plan).map(r => `<i class="pa-road ${r.way}" style="grid-row:${r.row}${r.rows > 1 ? `/span ${r.rows}` : ''};grid-column:${r.col}/${r.way === 'h' ? r.end : `span ${r.end - r.col}`}"></i>`).join('');
  const squares = c.items.map((item, n) => { const x = plan.cells[n]; return `<div class="pa-sq${item.special ? ` special ${esc(item.special)}` : ''}${cornerOf(x, plan, shape)}" style="grid-row:${x.row};grid-column:${x.col}/span ${x.span}">${squareInside(item, n, words(item))}</div>`; }).join('');
  const h = plan.hole;
  const middle = centre && h ? `<div class="pa-board-centre" style="grid-row:${h.row}/span ${h.rows};grid-column:${h.col}/span ${h.cols}">${esc(centre)}</div>` : '';
  return `<div class="pa-board-page"><div class="pa-board pa-board-${shape}${sheet ? ' is-sheet' : ''}" style="grid-template-columns:repeat(${plan.tracks},minmax(0,1fr));grid-template-rows:repeat(${plan.rows},minmax(0,1fr));--pa-cols-n:${plan.cols};--pa-rows-n:${plan.rows};--pa-board-font:${type}">${roads}${squares}${middle}</div></div>`;
}
