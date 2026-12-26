import type { ChartFigure } from './figures';

// The figures of a chart as teachers type and paste them. No screen here, so it can be tested alone.

/** A number as people write it: 1200, 1,200, 1 200, −5 or 1.5. Null when it isn't clearly one: “1,5” could be two things. */
export function readNumber(said: string): number | null {
  const s = said.replace(/\s/g, ' ').trim().replace(/^[−–]/, '-');
  if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^[+-]?\d{1,3}(?: \d{3})+(?:\.\d+)?$/.test(s)) return Number(s.replace(/[, ]/g, ''));
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) { const n = Number(s); return Number.isFinite(n) ? n : null; }
  return null;
}

/** Cells copied from a spreadsheet: rows of cells. Null for a single one, which is pasted as text. A cell with a line break in it comes in quotes. */
export function cellsIn(text: string): string[][] | null {
  const rows: string[][] = [['']];
  let quoted = false;
  const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i], row = rows[rows.length - 1];
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (t[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; }
    else if (c === '"' && !row[row.length - 1] && /"(?=\t|\n|$)/.test(t.slice(i + 1))) quoted = true;
    else if (c === '\t') row.push('');
    else if (c === '\n') rows.push(['']);
    else row[row.length - 1] += c;
  }
  const clean = rows.map((r) => r.map((x) => x.replace(/\s+/g, ' ').trim()));
  return clean.length > 1 || clean[0].length > 1 ? clean : null;
}

/** Puts pasted cells in a chart from one place on: `row` -1 is the names of the sets, `col` -1 the names of the groups. It
 * grows when there are more. What isn't a number leaves the figure there as it was, and is named in `unread`. */
export function pasteInto(f: ChartFigure, cells: string[][], row: number, col: number, colour: (set: number) => string): { categories: string[]; series: ChartFigure['series']; unread: string[] } {
  const [first] = cells;
  // A whole table, pasted on the first group: its top row is the names of the sets.
  if (row === 0 && col === -1 && cells.length > 1 && first.length > 1 && (!first[0] || first.slice(1).every((x) => readNumber(x) === null))) row = -1;
  const across = Math.max(...cells.map((r) => r.length)) + col, down = cells.length + row, unread: string[] = [];
  const categories = [...f.categories], series = f.series.map((s) => ({ ...s, values: f.categories.map((_, r) => s.values[r] || 0) }));
  while (categories.length < down) { categories.push(`Group ${categories.length + 1}`); series.forEach((s) => s.values.push(0)); }
  while (series.length < across) series.push({ name: `Set ${series.length + 1}`, values: categories.map(() => 0), color: colour(series.length) });
  cells.forEach((line, i) => line.forEach((said, j) => {
    const r = row + i, c = col + j;
    if (!said || (r < 0 && c < 0)) return;
    if (r < 0) series[c].name = said;
    else if (c < 0) categories[r] = said;
    else { const n = readNumber(said); if (n === null) unread.push(said); else series[c].values[r] = n; }
  }));
  return { categories, series, unread };
}
