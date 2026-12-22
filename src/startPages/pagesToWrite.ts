import { A4, type PageDrawing, type PageTemplate, type PageWord } from './types';

// Pages to write on, for PDF. Each is drawn once as shapes: the preview and the PDF use the same ones.

const MM = 72 / 25.4;
const mm = (n: number) => n * MM;
const W = A4.w, H = A4.h;
type Line = PageDrawing['lines'][number];
const across = (y: number, x1 = mm(18), x2 = W - mm(18), more: Partial<Line> = {}): Line => ({ x1, x2, y1: y, y2: y, ...more });
const down = (x: number, y1: number, y2: number, more: Partial<Line> = {}): Line => ({ x1: x, x2: x, y1, y2, ...more });
/** Lines from `top` to `bottom`, `gap` apart, starting one gap down. */
const ruled = (top: number, bottom: number, gap: number, x1?: number, x2?: number) => Array.from({ length: Math.max(0, Math.floor((bottom - top) / gap + 1e-6)) }, (_, i) => across(top + (i + 1) * gap, x1, x2));
const word = (x: number, y: number, w: PageWord) => ({ x, y, word: w });
const GAP = mm(8);
const NAME_ROW = { lines: [across(mm(22), mm(31), mm(118), { ink: 'strong' }), across(mm(22), mm(140), W - mm(18), { ink: 'strong' })] as Line[], words: [word(mm(18), mm(21.4), 'Name'), word(mm(127), mm(21.4), 'Date')] };

const lined: PageDrawing = { lines: [...ruled(mm(24), H - mm(16), GAP), down(mm(30), 0, H, { ink: 'guide' })] };
const writing: PageDrawing = {
  words: [...NAME_ROW.words, word(mm(18), mm(35.4), 'Title')],
  lines: [...NAME_ROW.lines, across(mm(36), mm(31), W - mm(18), { ink: 'strong' }), ...ruled(mm(44), H - mm(16), GAP)],
};
const step = mm(5);
const cols = Math.floor((W - mm(20)) / step), rows = Math.floor((H - mm(20)) / step);
const left = (W - cols * step) / 2, top = (H - rows * step) / 2;
const squared: PageDrawing = { lines: [...Array.from({ length: rows + 1 }, (_, i) => across(top + i * step, left, left + cols * step)), ...Array.from({ length: cols + 1 }, (_, i) => down(left + i * step, top, top + rows * step))] };
const dotted: PageDrawing = { lines: Array.from({ length: rows + 1 }, (_, i) => across(top + i * step, left, left + cols * step, { dots: step, weight: 1.3, ink: 'strong' })) };
// Four lines a row, for learners who are new to the letters: the two middle ones hold the small letters.
const handwriting: PageDrawing = {
  words: NAME_ROW.words,
  lines: [...NAME_ROW.lines, ...Array.from({ length: 11 }, (_, r) => mm(34 + r * 22)).flatMap((y) => [across(y), across(y + mm(5), undefined, undefined, { dash: true }), across(y + mm(10), undefined, undefined, { ink: 'strong' }), across(y + mm(15))])],
};
const split = mm(66), foot = H - mm(58);
const notes: PageDrawing = {
  words: [...NAME_ROW.words, word(mm(18), mm(33), 'Main points'), word(split + mm(5), mm(33), 'Notes'), word(mm(18), foot + mm(7), 'Summary')],
  lines: [...NAME_ROW.lines, down(split, mm(28), foot, { ink: 'strong' }), across(foot, undefined, undefined, { ink: 'strong' }), ...ruled(mm(36), foot - mm(2), GAP, split + mm(5)), ...ruled(foot + mm(10), H - mm(14), GAP)],
};
const c1 = mm(64), c2 = mm(124), head = mm(36), rowH = mm(17);
const words: PageDrawing = {
  words: [...NAME_ROW.words, word(mm(18), head - mm(2.4), 'Word'), word(c1 + mm(4), head - mm(2.4), 'Meaning'), word(c2 + mm(4), head - mm(2.4), 'Example')],
  lines: [...NAME_ROW.lines, across(head, undefined, undefined, { ink: 'strong' }), ...Array.from({ length: 14 }, (_, i) => across(head + (i + 1) * rowH)), down(c1, head - mm(7), head + 14 * rowH), down(c2, head - mm(7), head + 14 * rowH)],
};

export const PAGE_TEMPLATES: PageTemplate[] = [
  { app: 'pdf', id: 'blank', group: 'Paper', name: 'Blank page', about: 'An empty A4 page', draw: { lines: [] } },
  { app: 'pdf', id: 'lined', group: 'Paper', name: 'Lined page', about: 'Lines 8 mm apart, with a margin', draw: lined },
  { app: 'pdf', id: 'squared', group: 'Paper', name: 'Squared page', about: '5 mm squares, for charts and grids', draw: squared },
  { app: 'pdf', id: 'dotted', group: 'Paper', name: 'Dotted page', about: 'Dots 5 mm apart, for diagrams', draw: dotted },
  { app: 'pdf', id: 'writing', group: 'For learners', name: 'Writing page', about: 'Name, date, title and lines', draw: writing },
  { app: 'pdf', id: 'handwriting', group: 'For learners', name: 'Handwriting page', about: 'Four lines for new writers', draw: handwriting },
  { app: 'pdf', id: 'notes', group: 'For learners', name: 'Notes page', about: 'Main points, notes and a summary', draw: notes },
  { app: 'pdf', id: 'words', group: 'For learners', name: 'Vocabulary page', about: 'Word, meaning and example', draw: words },
];
