// A language maze on paper: a house of rooms. Bold walls, a doorway in the middle of each side learners can pass,
// and only the rooms that exist, so the outline follows them. Drawn in mm for A4, then shown as large as there is room.
import { neighbours, openKey } from './maze';
import { mazeFinish, mazeStart, type ActivityConfig, type ActivityItem } from './model';

const f = (n: number) => n.toFixed(2);
const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // above, right, below, left: the order of neighbours()

export function printMaze(c: ActivityConfig, sheet: boolean, words: (item: ActivityItem) => string): string {
  const m = c.settings.maze, cols = m?.cols ?? c.settings.mazeCols ?? 5, rows = m?.rows ?? Math.ceil(c.items.length / cols);
  const rooms: (ActivityItem | undefined)[] = Array.from({ length: rows * cols }, (_, i) => m ? c.items.find(item => item.id === m.cells[i]) : c.items[i]);
  const opened = new Set(m?.open ?? []), next = (i: number) => neighbours(i, rows, cols);
  // An older maze has no walls: learners can pass every side, and corners too when the teacher allows it.
  const passes = (a: number, b: number) => b >= 0 && !!rooms[a] && !!rooms[b] && (!m || opened.has(openKey(a, b)));
  const corners = !m && !!c.settings.mazeDiagonal;
  const start = rooms.findIndex(r => r && r.id === mazeStart(c)), finish = rooms.findIndex(r => r && r.id === mazeFinish(c));
  // Start and Finish are doorways in the outer wall, when their room has one.
  const gate = (i: number, prefer: number[]) => i < 0 ? -1 : prefer.find(s => next(i)[s] < 0) ?? -1;
  const inSide = gate(start, [3, 0, 1, 2]), outSide = gate(finish, [1, 2, 3, 0].filter(s => start !== finish || s !== inSide));
  const size = sheet ? 1 : 0.76, room = 16 * size, edge = [0, 1, 2, 3].map(s => s === inSide || s === outSide ? room : 1);
  // As large as the rooms there are, in the middle of the page: empty rows and columns at the side take no room.
  const there = rooms.flatMap((item, i) => item ? [i] : []), xs = there.map(i => i % cols), ys = there.map(i => Math.floor(i / cols)), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0 + 1, tall = Math.max(...ys) - y0 + 1;
  const W = Math.min((178 - edge[1] - edge[3]) / wide, sheet ? 44 : 38), H = sheet ? Math.min(40, (234 - edge[0] - edge[2]) / tall) : 18, high = tall * H + edge[0] + edge[2];
  const X = (i: number) => (178 - wide * W + edge[3] - edge[1]) / 2 + (i % cols - x0) * W, Y = (i: number) => edge[0] + (Math.floor(i / cols) - y0) * H;
  let walls = '';
  rooms.forEach((item, i) => next(i).forEach((n, s) => {
    // Each wall once: from the room on its left or above it, or from the only room there is.
    if (!item || n >= 0 && rooms[n] && n < i) return;
    const upright = s % 2 === 1, x = X(i) + (s === 1 ? W : 0), y = Y(i) + (s === 2 ? H : 0), long = upright ? H : W, at = (d: number) => upright ? `${f(x)} ${f(y + d)}` : `${f(x + d)} ${f(y)}`;
    const door = passes(i, n) || i === start && s === inSide || i === finish && s === outSide;
    // Where learners can go from corner to corner, the wall stops short of the corner.
    const free = corners && n >= 0 && rooms[n] ? long * 0.13 : 0, gap = long * 0.2;
    walls += door ? `<path class="wall" d="M${at(free)}L${at(long / 2 - gap)}M${at(long / 2 + gap)}L${at(long - free)}"/>` : `<path class="wall" d="M${at(0)}L${at(long)}"/>`;
  }));
  const arrows = ([[start, inSide, 'Start'], [finish, outSide, 'Finish']] as const).map(([i, s, word]) => {
    if (s < 0) return '';
    const [dx, dy] = OUT[s], x = X(i) + W / 2 + dx * (W / 2 + 9 * size), y = Y(i) + H / 2 + dy * (H / 2 + 9 * size), turn = [-90, 0, 90, 180][s] + (word === 'Start' ? 180 : 0), beside = dy !== 0;
    return `<path class="arrow" transform="translate(${f(x)} ${f(y)}) rotate(${turn}) scale(${size})" d="M-6 -2.2H.8V-5.4L7 0L.8 5.4V2.2H-6Z"/><text x="${f(x + (beside ? 7.5 * size : 0))}" y="${f(y - (beside ? 0 : 8.4 * size))}" font-size="${f(4.1 * (sheet ? 1 : 0.85))}" text-anchor="${beside ? 'start' : 'middle'}">${word}</text>`;
  }).join('');
  const pc = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  const inside = rooms.map((item, i) => {
    if (!item) return '';
    const label = i === start && inSide < 0 ? 'Start' : i === finish && outSide < 0 ? 'Finish' : '';
    const facing = i === start && m?.kind === 'sounds' ? `<i class="pa-mz-facing h${m.heading ?? 0}" aria-hidden="true"></i>` : '';
    return `<div class="pa-sq" style="left:${pc(X(i), 178)};top:${pc(Y(i), high)};width:${pc(W, 178)};height:${pc(H, high)}"><div class="pa-up">${facing}${label ? `<b>${label}</b>` : ''}${words(item)}</div></div>`;
  }).join('');
  return `<div class="pa-board pa-rooms${sheet ? ' is-sheet' : ''}" style="aspect-ratio:178/${f(high)};--pa-ratio:${(178 / high).toFixed(4)};--pa-board-font:${sheet ? '15pt' : '10.2pt'}"><svg viewBox="0 0 178 ${f(high)}" aria-hidden="true">${walls}${arrows}</svg>${inside}</div>`
    // The sounds are the code of the puzzle, so learners need them on the page.
    + (m?.kind === 'sounds' ? '<p class="pa-soft">/j/ turn left · /w/ go straight on · /r/ turn right</p>' : '');
}
