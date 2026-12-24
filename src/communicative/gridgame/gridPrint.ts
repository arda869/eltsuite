// Battleships and Secret picture on paper: a real game for pen and paper, drawn in millimetres. Nothing to cut out.
import type { ActivityConfig } from '../model';
import { gridWords, type GridConfig } from './game';
import { picturesFor, type SecretPicture } from './secret';
import { cellAt, cellId, sentenceAt, shortAnswer, type GridWords } from './sentences';
import { fleetOf } from './ships';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!), n = (v: number) => Math.round(v * 100) / 100;
const bare = (x: string) => x.replace(/\s*\([^)]*\)/, '');
/** Words in lines no longer than `most` letters. */
function wrap(text: string, most: number): string[] { const out: string[] = []; for (const word of text.split(/\s+/)) { const last = out[out.length - 1]; if (last !== undefined && last.length + word.length + 1 <= most) out[out.length - 1] = `${last} ${word}`; else out.push(word); } return out; }
/** Where the squares are for a grid of this size in this much room. */
function frame(w: GridWords, wide: number, high: number, foot: boolean, square: boolean) {
  const rows = w.side.length, cols = w.top.length, side = w.side.map(bare), short = side.every((x) => x.length <= 3), tiny = w.top.every((x) => x.length <= 5);
  const sideW = short ? 8 : Math.min(wide * 0.24, Math.max(...side.flatMap((x) => wrap(x, 14).map((l) => l.length))) * 1.75 + 4);
  let cell = (wide - sideW) / cols;
  const headH = (c: number) => (tiny ? 7 : Math.max(...w.top.map((x) => wrap(x, Math.max(6, Math.floor(c / 1.65))).length)) * 3.6 + 3);
  let row = (high - headH(cell)) / rows; if (square) { cell = row = Math.min(cell, row); row = Math.min(row, (high - headH(cell)) / rows); cell = row; } else row = Math.min(row, cell);
  return { rows, cols, side, sideW, cell, row, head: headH(cell), foot, w: sideW + cell * cols, h: headH(cell) + row * rows };
}
type Frame = ReturnType<typeof frame>;
const spot = (f: Frame, id: string): [number, number] => { const [r, k] = cellAt(id); return [f.sideW + (k + 0.5) * f.cell, (f.foot ? 0 : f.head) + ((f.foot ? f.rows - 1 - r : r) + 0.5) * f.row]; };
function heads(w: GridWords, f: Frame) {
  const text = (lines: string[], x: number, y: number, anchor: string, size: number) => lines.map((l, i) => `<text x="${n(x)}" y="${n(y + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.35)}" text-anchor="${anchor}" font-size="${size}">${esc(l)}</text>`).join('');
  const size = (all: string[]) => (all.every((x) => x.length <= 3) ? 4.2 : 3.1);
  return f.side.map((x, r) => text(wrap(x, 14), x.length <= 3 ? f.sideW / 2 : f.sideW - 1.6, spot(f, cellId(r, 0))[1], x.length <= 3 ? 'middle' : 'end', size(f.side))).join('')
    + w.top.map((x, k) => text(wrap(x, Math.max(6, Math.floor(f.cell / 1.65))), f.sideW + (k + 0.5) * f.cell, f.foot ? f.rows * f.row + f.head / 2 : f.head / 2, 'middle', size(w.top))).join('');
}
const svg = (f: Frame, body: string, label: string) => `<svg class="pa-gg" viewBox="0 0 ${n(f.w)} ${n(f.h)}" style="width:${n(f.w)}mm;height:${n(f.h)}mm" role="img" aria-label="${esc(label)}">${body}</svg>`;

function sea(c: GridConfig, wide: number, high: number, label: string) {
  const w = gridWords(c), f = frame(w, wide, high, false, false), x0 = f.sideW, y0 = f.head, x1 = x0 + f.cell * f.cols, y1 = y0 + f.row * f.rows;
  const rules = Array.from({ length: f.cols - 1 }, (_, i) => `M${n(x0 + (i + 1) * f.cell)} ${n(y0)}V${n(y1)}`).join('') + Array.from({ length: f.rows - 1 }, (_, i) => `M${n(x0)} ${n(y0 + (i + 1) * f.row)}H${n(x1)}`).join('');
  const shut = w.not.map((id) => { const [r, k] = cellAt(id); if (r >= f.rows || k >= f.cols) return ''; const [x, y] = spot(f, id), a = f.cell / 2, b = f.row / 2; return `M${n(x - a)} ${n(y - b)}L${n(x + a)} ${n(y + b)}M${n(x + a)} ${n(y - b)}L${n(x - a)} ${n(y + b)}`; }).join('');
  return svg(f, `<path class="r" d="${rules}"/>${shut ? `<path class="r" d="${shut}"/>` : ''}<rect class="b" x="${n(x0)}" y="${n(y0)}" width="${n(x1 - x0)}" height="${n(y1 - y0)}" rx="1"/>${heads(w, f)}`, label);
}
/** A short talk between two players, in this game's own words. */
function talk(c: GridConfig): [string, string][] {
  const w = gridWords(c), all = w.side.flatMap((_, r) => w.top.map((_, k) => cellId(r, k))).filter((x) => !w.not.includes(x)), one = all[Math.min(all.length - 1, w.top.length + 1)] ?? '0:0', two = all[Math.min(all.length - 1, 2 * w.top.length + 3)] ?? one, at = (id: string) => sentenceAt(w, ...cellAt(id));
  if (c.kind === 'ships') return [['A', at(one)], ['B', shortAnswer(w, ...cellAt(one), false) ?? 'Miss.'], ['B', at(two)], ['A', shortAnswer(w, ...cellAt(two), true) ?? 'Hit.']];
  return [['A', at(one)], ['B', 'Can you say that again, please?'], ['A', at(one)], ['B', at(two)], ['A', 'Is it a boat?'], ['B', 'No, it isn’t. Your turn.']];
}
const said = (all: [string, string][]) => `<div class="pa-gg-talk"><b>You can say</b><dl>${all.map(([who, x]) => `<div><dt>${who}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl></div>`;

/** Two seas for each learner: their own ships, and the shots they fire. */
export function printShips(c: ActivityConfig, sheet: boolean): string {
  const high = sheet ? 82 : 56, ships = fleetOf(c).map((k) => `<li><span class="pa-gg-ship">${'<i></i>'.repeat(k.long)}</span>${esc(k.name)}</li>`).join('');
  return `<div class="pa-gg-game"><section><h3>My ships</h3>${sea(c, 174, high, 'A grid for your own ships')}</section><section><h3>Their ships</h3>${sea(c, 174, high, 'A grid for the shots you fire')}</section>
    <div class="pa-gg-foot"><div class="pa-gg-list"><b>Your ships</b><ul>${ships}</ul></div>${said(talk(c))}</div></div>`;
}

/** Two pictures for a pair, the same ones each time the sheet is printed. */
export function paperPictures(c: ActivityConfig, random: () => number): [SecretPicture, SecretPicture] | null {
  const all = picturesFor(c); if (all.length < 2) return null;
  const one = all[Math.floor(random() * all.length)], rest = all.filter((p) => p.name !== one.name).sort((a, b) => Math.abs(a.cells.length - one.cells.length) - Math.abs(b.cells.length - one.cells.length)).slice(0, 5), two = rest[Math.floor(random() * rest.length)];
  return two ? [one, two] : null;
}
/** One half: a picture nobody else may see, and an empty grid for the other's. */
export function printSecret(c: ActivityConfig, p: SecretPicture | null, letter: 'A' | 'B'): string {
  const w = gridWords(c), f = frame(w, 84, 88, true, true), dots = Array.from({ length: f.rows * f.cols }, (_, i) => spot(f, cellId(Math.floor(i / f.cols), i % f.cols))).map(([x, y]) => `<circle class="d" cx="${n(x)}" cy="${n(y)}" r=".42"/>`).join('');
  const at = p?.cells.map((x) => spot(f, x)) ?? [], line = at.length ? `<polyline class="l" points="${at.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}"/>${at.map(([x, y]) => `<circle class="p" cx="${n(x)}" cy="${n(y)}" r=".95"/>`).join('')}<circle class="s" cx="${n(at[0][0])}" cy="${n(at[0][1])}" r="1.9"/>` : '';
  const grid = (body: string, label: string) => svg(f, dots + body + heads(w, f), label);
  return `<div class="pa-gg-half"><section><h3>Your secret picture${p && !c.settings.gridDraw ? `: ${esc(p.name)}` : ''}</h3>${grid(c.settings.gridDraw ? '' : line, 'Your secret picture on a grid of points')}</section><section><h3>Their picture</h3>${grid('', 'An empty grid of points')}</section></div>
    <p class="pa-gg-do">${c.settings.gridDraw ? 'Draw a picture in one line. Don’t show it.' : 'Don’t show your picture. Start at the ring.'} Take turns: say the next point of your picture. ${letter === 'A' ? 'B' : 'A'} marks it and draws the line. What is it?</p>${said(talk(c))}`;
}
