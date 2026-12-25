import type { Editor, JSONContent } from '@tiptap/core';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { addColumn, addRow, CellSelection, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables';
import { columnWidths, lineText, resolveTable, SIDES, tableGrid, type Fit, type GridCell, type Line } from '../lib/tableModel';
import { zoomOf } from '../lib/zoom';
import { renewed } from './clipboard';

// Everything that can be done to a table, once for lessons and Collab documents. The settings tab
// (TablePanel.tsx), the Table menu, the right-click menu and the handles on the page all call these.

type Attrs = Record<string, unknown>;
type Cell = GridCell<PMNode>;
export type Rect = { top: number; left: number; bottom: number; right: number };
export type TableHere = { pos: number; node: PMNode; rect: Rect };

/** The table the selection is in, and which of its cells are chosen (the cursor's own cell when none are). */
export function tableHere(state: EditorState): TableHere | null {
  if (!isInTable(state)) return null;
  const r = selectedRect(state);
  return { pos: r.tableStart - 1, node: r.table, rect: { top: r.top, left: r.left, bottom: r.bottom, right: r.right } };
}
const grid = (node: PMNode) => tableGrid(node as unknown as { attrs: Attrs }) as unknown as { rows: number; cols: number; cells: Cell[]; at: (r: number, c: number) => Cell | undefined };
const posOf = (t: { pos: number; node: PMNode }, x: { r: number; c: number }) => { const m = TableMap.get(t.node); return t.pos + 1 + m.map[x.r * m.width + x.c]; };
const inRect = (x: Cell, r: Rect) => x.r < r.bottom && x.r + x.rs > r.top && x.c < r.right && x.c + x.cs > r.left;
export const chosenCells = (t: TableHere) => grid(t.node).cells.filter((x) => inRect(x, t.rect));
const send = (editor: Editor, tr: Transaction) => { editor.view.dispatch(tr); if (!editor.view.hasFocus()) editor.view.focus(); return true; };

// ------------------------------------------------------------------ making one

/** A new table: heading row, the width of the page, equal columns, in the house look. */
export const newTable = (rows: number, cols: number): JSONContent => ({
  type: 'table', attrs: { fit: 'page', look: 'simple' },
  content: Array.from({ length: Math.max(1, Math.min(100, Math.round(rows))) }, (_, r) => ({ type: 'tableRow', content: Array.from({ length: Math.max(1, Math.min(20, Math.round(cols))) }, () => ({ type: r === 0 && rows > 1 ? 'tableHeader' : 'tableCell', content: [{ type: 'paragraph' }] })) })),
});
export const MAX_ROWS = 100, MAX_COLS = 20;
export function insertTable(editor: Editor, rows = 3, cols = 3) {
  return editor.chain().focus().command(({ tr, dispatch, state }) => {
    const node = state.schema.nodeFromJSON(newTable(rows, cols));
    if (dispatch) {
      const at = tr.selection.from + 1;
      tr.replaceSelectionWith(node).scrollIntoView();
      // The cursor goes in the first cell, wherever the table landed.
      let first = -1;
      tr.doc.nodesBetween(Math.max(0, at - 3), Math.min(tr.doc.content.size, at + 6), (n, p) => { if (first < 0 && n.type.name === 'table' && n.eq(node)) first = p; return first < 0; });
      tr.setSelection(TextSelection.near(tr.doc.resolve(first < 0 ? at : first + 3)));
      // There is always a line after it to write on.
      if (tr.doc.lastChild?.type.name === 'table') tr.insert(tr.doc.content.size, state.schema.nodes.paragraph.create());
    }
    return true;
  }).run();
}

// ------------------------------------------------------------------ settings

export function setTable(editor: Editor, attrs: Attrs) {
  const t = tableHere(editor.state);
  return !!t && send(editor, editor.state.tr.setNodeMarkup(t.pos, undefined, { ...t.node.attrs, ...attrs }));
}
export function setCells(editor: Editor, attrs: Attrs | ((x: Cell) => Attrs | null), all = false) {
  const t = tableHere(editor.state);
  if (!t) return false;
  const tr = editor.state.tr;
  for (const x of all ? grid(t.node).cells : chosenCells(t)) {
    const patch = typeof attrs === 'function' ? attrs(x) : attrs;
    if (patch) tr.setNodeMarkup(posOf(t, x), undefined, { ...x.cell.attrs, ...patch });
  }
  return tr.docChanged && send(editor, tr);
}
/** The value every chosen cell has, or undefined when they differ. */
export function cellValue(t: TableHere, name: string): unknown {
  const list = chosenCells(t).map((x) => x.cell.attrs[name] ?? null);
  return list.every((v) => v === list[0]) ? list[0] : undefined;
}
/** Choose a style. Lines set by hand go, so the style shows; colours set on cells stay. */
export function setLook(editor: Editor, look: string) {
  const t = tableHere(editor.state);
  if (!t) return false;
  const tr = editor.state.tr.setNodeMarkup(t.pos, undefined, { ...t.node.attrs, look, lines: 'all' });
  for (const x of grid(t.node).cells) if (SIDES.some((s) => x.cell.attrs[s])) tr.setNodeMarkup(posOf(t, x), undefined, { ...x.cell.attrs, bt: null, br: null, bb: null, bl: null });
  return send(editor, tr);
}
/** Back to the plain house look: style, lines, colours, padding and alignment go. Widths and merges stay. */
export function clearLook(editor: Editor) {
  const t = tableHere(editor.state);
  if (!t) return false;
  const tr = editor.state.tr.setNodeMarkup(t.pos, undefined, { ...t.node.attrs, look: 'simple', lines: 'all', striped: false, bandCols: null, firstCol: null, lastCol: null, padX: null, padY: null });
  for (const x of grid(t.node).cells) tr.setNodeMarkup(posOf(t, x), undefined, { ...x.cell.attrs, bg: '', align: '', ink: null, valign: null, bt: null, br: null, bb: null, bl: null });
  return send(editor, tr);
}
export type BorderPart = 'all' | 'none' | 'outside' | 'inside' | 'top' | 'bottom' | 'left' | 'right' | 'insideH' | 'insideV';
export function setBorders(editor: Editor, part: BorderPart, pen: Line) {
  const t = tableHere(editor.state);
  if (!t) return false;
  const g = grid(t.node), value = part === 'none' ? 'none' : lineText(pen), patches = new Map<Cell, Attrs>();
  const put = (x: Cell | undefined, side: string) => { if (x) patches.set(x, { ...(patches.get(x) ?? {}), [side]: value }); };
  const every = part === 'all' || part === 'none';
  for (const x of chosenCells(t)) {
    const edge = [x.r <= t.rect.top, x.c + x.cs >= t.rect.right, x.r + x.rs >= t.rect.bottom, x.c <= t.rect.left];
    const outer = ['top', 'right', 'bottom', 'left'], opposite = ['bb', 'bl', 'bt', 'br'];
    SIDES.forEach((s, i) => {
      const inner = i % 2 ? 'insideV' : 'insideH';
      if (!(every || (edge[i] ? part === 'outside' || part === outer[i] : part === 'inside' || part === inner))) return;
      put(x, s);
      // The cell over the line keeps the same line, so the two never disagree.
      if (i % 2) for (let r = x.r; r < x.r + x.rs; r++) put(g.at(r, i === 1 ? x.c + x.cs : x.c - 1), opposite[i]);
      else for (let c = x.c; c < x.c + x.cs; c++) put(g.at(i === 2 ? x.r + x.rs : x.r - 1, c), opposite[i]);
    });
  }
  const tr = editor.state.tr;
  for (const [x, patch] of patches) tr.setNodeMarkup(posOf(t, x), undefined, { ...x.cell.attrs, ...patch });
  return tr.docChanged && send(editor, tr);
}

// ------------------------------------------------------------------ choosing parts

export type Part = 'cell' | 'row' | 'column' | 'table';
/** What the chosen cells make: one cell, whole rows, whole columns or the whole table (null: some cells). */
export function partChosen(state: EditorState): Part | null {
  const t = tableHere(state);
  if (!t) return null;
  if (!(state.selection instanceof CellSelection)) return 'cell';
  const g = grid(t.node), wide = t.rect.left === 0 && t.rect.right === g.cols, tall = t.rect.top === 0 && t.rect.bottom === g.rows;
  return wide && tall ? 'table' : wide ? 'row' : tall ? 'column' : chosenCells(t).length === 1 ? 'cell' : null;
}
export function choose(editor: Editor, part: Part, at?: { pos: number; r: number; c: number; extend?: boolean }) {
  const here = tableHere(editor.state);
  const node = at ? editor.state.doc.nodeAt(at.pos) : here?.node;
  if (!node || node.type.name !== 'table' || (!at && !here)) return false;
  const pos = at?.pos ?? here!.pos, g = grid(node), t = { pos, node };
  const same = here && here.pos === pos ? here.rect : null;
  let r0 = at?.r ?? same!.top, r1 = at?.r ?? same!.bottom - 1, c0 = at?.c ?? same!.left, c1 = at?.c ?? same!.right - 1;
  if (at?.extend && same) { r0 = Math.min(r0, same.top); r1 = Math.max(r1, same.bottom - 1); c0 = Math.min(c0, same.left); c1 = Math.max(c1, same.right - 1); }
  if (part === 'row' || part === 'table') { c0 = 0; c1 = g.cols - 1; }
  if (part === 'column' || part === 'table') { r0 = 0; r1 = g.rows - 1; }
  const doc = editor.state.doc;
  if (part === 'cell' && !at) return send(editor, editor.state.tr.setSelection(TextSelection.near(doc.resolve(posOf(t, { r: r0, c: c0 }) + 1))));
  return send(editor, editor.state.tr.setSelection(CellSelection.create(doc, posOf(t, { r: r0, c: c0 }), posOf(t, { r: r1, c: c1 })) as never));
}

// ------------------------------------------------------------------ rows and columns

const LOOKS = ['bg', 'align', 'ink', 'valign', ...SIDES] as const;
/** Add rows or columns beside the chosen ones: as many as are chosen, dressed like them. */
export function addLines(editor: Editor, kind: 'row' | 'column', after: boolean, count?: number) {
  const t = tableHere(editor.state);
  if (!t) return false;
  const row = kind === 'row', g = grid(t.node), widths = columnWidths(g as never);
  const chosen = row ? t.rect.bottom - t.rect.top : t.rect.right - t.rect.left;
  const n = count ?? (editor.state.selection instanceof CellSelection ? chosen : 1);
  const at = row ? (after ? t.rect.bottom : t.rect.top) : after ? t.rect.right : t.rect.left;
  const ref = after ? at - 1 : at, end = row ? g.rows : g.cols, edge = at === 0 || at === end;
  const tr = editor.state.tr;
  for (let i = 0; i < n; i++) {
    const table = tr.doc.nodeAt(t.pos)!, map = TableMap.get(table), before = tr.mapping.maps.length;
    // Each is added to the table as the last one left it, so places move only by what this one changes.
    const step = { insert: (p: number, n: PMNode) => tr.insert(p, n), setNodeMarkup: (p: number, type: null, attrs: Attrs) => tr.setNodeMarkup(p, type, attrs), mapping: { map: (p: number, side?: number) => tr.mapping.slice(before).map(p, side) } } as unknown as Transaction;
    if (row) addRow(step, { map, tableStart: t.pos + 1, table } as never, at);
    else addColumn(step, { map, tableStart: t.pos + 1, table } as never, at);
  }
  // The new cells look like the ones they stand beside. At the table's edge the outer line moves out with them.
  const [far, near, back] = row ? (after ? ['bb', 'bt', 'bt'] : ['bt', 'bb', 'bb']) : after ? ['br', 'bl', 'bl'] : ['bl', 'br', 'br'];
  const now = tr.doc.nodeAt(t.pos)!, g2 = grid(now), here = { pos: t.pos, node: now };
  const inner = (x: Cell | undefined) => (end > 1 ? x?.cell.attrs[back] ?? null : null);
  for (const x of g2.cells) {
    const line = row ? x.r : x.c;
    if (line >= at && line < at + n && (row ? x.rs : x.cs) === 1) {
      const old = row ? g.at(ref, x.c) : g.at(x.r, ref);
      const like = old && old.cell.type === x.cell.type;
      const attrs: Attrs = { ...x.cell.attrs, ...(like ? Object.fromEntries(LOOKS.map((k) => [k, old.cell.attrs[k] ?? null])) : {}) };
      if (like && edge) { attrs[near] = inner(old); if (line !== (after ? at + n - 1 : at)) attrs[far] = inner(old); }
      const w = row ? widths.slice(x.c, x.c + x.cs) : [widths[ref]];
      attrs.colwidth = w.some((v) => v !== null) ? w.map((v) => v ?? 0) : null;
      attrs.bg ??= ''; attrs.align ??= '';
      tr.setNodeMarkup(posOf(here, x), undefined, attrs);
    }
  }
  if (edge) for (const x of g.cells) {
    if (!(row ? x.r <= ref && x.r + x.rs > ref : x.c <= ref && x.c + x.cs > ref) || !x.cell.attrs[far]) continue;
    const moved = g2.cells.find((y) => y.cell === x.cell && y.r === x.r + (row && !after ? n : 0) && y.c === x.c + (!row && !after ? n : 0));
    if (moved) tr.setNodeMarkup(posOf(here, moved), undefined, { ...moved.cell.attrs, [far]: inner(x) });
  }
  return send(editor, tr);
}
export function deleteLines(editor: Editor, kind: 'row' | 'column' | 'table') {
  const c = editor.chain().focus();
  return (kind === 'row' ? c.deleteRow() : kind === 'column' ? c.deleteColumn() : c.deleteTable()).run();
}
/** Tab: the next cell; in the last one, a new row like it. */
export function tabCell(editor: Editor) {
  if (editor.commands.goToNextCell()) return true;
  if (!isInTable(editor.state) || !editor.can().addRowAfter()) return false;
  addLines(editor, 'row', true, 1);
  return editor.commands.goToNextCell();
}

/** A table put together again from its cells, each at its place. */
function build(table: PMNode, rows: Attrs[], cells: Cell[], attrs: Attrs = table.attrs): PMNode {
  const row = table.type.schema.nodes.tableRow;
  const list = rows.map((a, r) => row.create(a, Fragment.fromArray(cells.filter((x) => x.r === r).sort((a, b) => a.c - b.c).map((x) => (x.cell.attrs.colspan === x.cs && x.cell.attrs.rowspan === x.rs ? x.cell : x.cell.type.create({ ...x.cell.attrs, colspan: x.cs, rowspan: x.rs }, x.cell.content, x.cell.marks))))));
  return table.type.create(attrs, Fragment.fromArray(list));
}
const rowAttrs = (table: PMNode) => Array.from({ length: table.childCount }, (_, i) => table.child(i).attrs as Attrs);
// In Suggesting mode (src/collab/suggest.ts) a table's shape changes at once: its words are the same words, not new ones.
const swap = (editor: Editor, pos: number, old: PMNode, next: PMNode, go?: { r: number; c: number }) => {
  const tr = editor.state.tr.replaceWith(pos, pos + old.nodeSize, next);
  if (go) tr.setSelection(TextSelection.near(tr.doc.resolve(posOf({ pos, node: next }, go) + 1)));
  return send(editor, tr.setMeta('collab-ok', true));
};
/** Whether the line before row or column `i` runs clear of merged cells. */
const clear = (g: { cells: Cell[] }, row: boolean, i: number) => !g.cells.some((x) => (row ? x.r < i && x.r + x.rs > i : x.c < i && x.c + x.cs > i));
/** The rows or columns that move together with this one: merged cells keep theirs in one piece. */
export function movedWith(table: PMNode, kind: 'row' | 'column', i: number): [number, number] {
  const g = grid(table), row = kind === 'row', end = row ? g.rows : g.cols;
  let a = i, b = i + 1;
  while (a > 0 && !clear(g, row, a)) a--;
  while (b < end && !clear(g, row, b)) b++;
  return [a, b];
}
/** Move a row or column so it stands before `to` (0 to the number of them). */
export function moveLine(editor: Editor, pos: number, kind: 'row' | 'column', from: number, to: number) {
  const table = editor.state.doc.nodeAt(pos);
  if (!table) return false;
  const g = grid(table), row = kind === 'row', [a, b] = movedWith(table, kind, from);
  if ((to >= a && to <= b) || !clear(g, row, to)) return false;
  const n = b - a;
  const place = (i: number) => (i >= a && i < b ? (to > b ? to - n : to) + (i - a) : to > b ? (i >= b && i < to ? i - n : i) : i >= to && i < a ? i + n : i);
  const cells = g.cells.map((x) => (row ? { ...x, r: place(x.r) } : { ...x, c: place(x.c) }));
  const attrs = rowAttrs(table), rows = row ? attrs.map((_, i) => attrs[attrs.findIndex((__, j) => place(j) === i)]) : attrs;
  return swap(editor, pos, table, build(table, rows, cells), row ? { r: place(a), c: 0 } : { r: 0, c: place(a) });
}
export function duplicateLine(editor: Editor, pos: number, kind: 'row' | 'column', i: number) {
  const table = editor.state.doc.nodeAt(pos);
  if (!table) return false;
  const g = grid(table), row = kind === 'row', [a, b] = movedWith(table, kind, i), n = b - a;
  const cells = g.cells.flatMap((x) => { const at = row ? x.r : x.c; return at >= b ? [row ? { ...x, r: x.r + n } : { ...x, c: x.c + n }] : at >= a ? [x, { ...x, cell: renewed(x.cell), ...(row ? { r: x.r + n } : { c: x.c + n }) }] : [x]; });
  const rows = rowAttrs(table);
  if (row) rows.splice(b, 0, ...rows.slice(a, b));
  return swap(editor, pos, table, build(table, rows, cells), row ? { r: b, c: 0 } : { r: 0, c: b });
}

const wordsIn = (n?: PMNode) => (n ? n.textBetween(0, n.content.size, ' ', ' ').trim() : '');
const asNumber = (s: string) => { const m = /^[^\d\-−.,]*([-−]?[\d.,]*\d)\s*[^\d]*$/.exec(s); return m ? Number(m[1].replace('−', '-').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')) : NaN; };
/** Why the rows can't be sorted, or null. */
export const canSort = (t: TableHere) => { const g = grid(t.node), h = resolveTable(t.node as never).heads; return g.rows - h > 1 && !g.cells.some((x) => x.rs > 1 && x.r + x.rs > h); };
/** Sort the rows under the heading by the chosen column: numbers by size, words by the alphabet, empty ones last. */
export function sortRows(editor: Editor, down = false) {
  const t = tableHere(editor.state);
  if (!t || !canSort(t)) return false;
  const g = grid(t.node), heads = resolveTable(t.node as never).heads, col = t.rect.left;
  const key = (r: number) => wordsIn(g.at(r, col)?.cell), list = Array.from({ length: g.rows - heads }, (_, i) => heads + i);
  const nums = list.map(key).filter(Boolean), byNumber = nums.length > 0 && nums.every((s) => Number.isFinite(asNumber(s)));
  const order = [...list].sort((a, b) => {
    const x = key(a), y = key(b);
    if (!x || !y) return x ? -1 : y ? 1 : a - b;
    const d = byNumber ? asNumber(x) - asNumber(y) : x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
    return (down ? -d : d) || a - b;
  });
  const all = [...Array.from({ length: heads }, (_, i) => i), ...order], rows = rowAttrs(t.node);
  return swap(editor, t.pos, t.node, build(t.node, all.map((r) => rows[r]), g.cells.map((x) => ({ ...x, r: all.indexOf(x.r) }))), { r: t.rect.top, c: col });
}

// ------------------------------------------------------------------ merging and splitting

export const canMerge = (editor: Editor) => editor.state.selection instanceof CellSelection && editor.can().mergeCells();
export const merge = (editor: Editor) => editor.chain().focus().mergeCells().run();
/** Split the chosen cell into columns and rows. The cells around it stretch, as they do in a word processor. */
export function splitInto(editor: Editor, cols: number, rows: number) {
  const t = tableHere(editor.state);
  const cell = t && chosenCells(t)[0];
  if (!t || !cell || (cols < 2 && rows < 2)) return false;
  const g = grid(t.node), widths = columnWidths(g as never), attrs = rowAttrs(t.node);
  const moreC = Math.max(0, cols - cell.cs), moreR = Math.max(0, rows - cell.rs), lastC = cell.c + cell.cs - 1, lastR = cell.r + cell.rs - 1;
  const grown = g.cells.filter((x) => x.r !== cell.r || x.c !== cell.c).map((x) => ({
    ...x,
    c: x.c > lastC ? x.c + moreC : x.c, cs: x.c <= lastC && x.c + x.cs > lastC ? x.cs + moreC : x.cs,
    r: x.r > lastR ? x.r + moreR : x.r, rs: x.r <= lastR && x.r + x.rs > lastR ? x.rs + moreR : x.rs,
  }));
  const cut = (total: number, parts: number) => Array.from({ length: parts }, (_, i) => Math.floor(((i + 1) * total) / parts) - Math.floor((i * total) / parts));
  const cs = cut(cell.cs + moreC, Math.max(1, cols)), rs = cut(cell.rs + moreR, Math.max(1, rows));
  const empty = () => cell.cell.type.createAndFill(cell.cell.attrs)!;
  let r = cell.r;
  rs.forEach((h, i) => { let c = cell.c; cs.forEach((w, j) => { grown.push({ r, c, rs: h, cs: w, cell: i || j ? empty() : cell.cell }); c += w; }); r += h; });
  // The columns under the split cell share its width.
  const known = widths.slice(cell.c, cell.c + cell.cs), total = known.every((w) => w !== null) ? known.reduce<number>((s, w) => s + w!, 0) : null;
  const wide = [...widths.slice(0, cell.c), ...Array(cell.cs + moreC).fill(total === null ? null : Math.round(total / (cell.cs + moreC))), ...widths.slice(cell.c + cell.cs)];
  attrs.splice(lastR + 1, 0, ...Array.from({ length: moreR }, () => ({ height: null })));
  const sized = grown.map((x) => { const w = wide.slice(x.c, x.c + x.cs); return { ...x, cell: x.cell.type.create({ ...x.cell.attrs, colspan: x.cs, rowspan: x.rs, colwidth: w.every((v) => v !== null) ? w : null }, x.cell.content, x.cell.marks) }; });
  return swap(editor, t.pos, t.node, build(t.node, attrs, sized), { r: cell.r, c: cell.c });
}
export const canSplitTable = (t: TableHere) => t.rect.top > 0 && clear(grid(t.node), true, t.rect.top);
/** Two tables: the second starts with the chosen row. */
export function splitTable(editor: Editor) {
  const t = tableHere(editor.state);
  if (!t || !canSplitTable(t)) return false;
  const rows = Array.from({ length: t.node.childCount }, (_, i) => t.node.child(i)), cut = t.rect.top;
  const first = t.node.copy(Fragment.fromArray(rows.slice(0, cut))), second = t.node.copy(Fragment.fromArray(rows.slice(cut)));
  const between = editor.schema.nodes.paragraph.create();
  const tr = editor.state.tr.replaceWith(t.pos, t.pos + t.node.nodeSize, [first, between, second]);
  tr.setSelection(TextSelection.near(tr.doc.resolve(t.pos + first.nodeSize + between.nodeSize + 3)));
  return send(editor, tr.setMeta('collab-ok', true));
}
/** The table before or after the block beside it, or null when there is none that way. */
const beside = (editor: Editor, pos: number, by: -1 | 1) => { const $p = editor.state.doc.resolve(pos), i = $p.index() + by; return i >= 0 && i < $p.parent.childCount ? $p.parent.child(i) : null; };
export const canMoveTable = (editor: Editor, pos: number, by: -1 | 1) => !!beside(editor, pos, by);
export function moveTable(editor: Editor, pos: number, by: -1 | 1) {
  const { state } = editor, table = state.doc.nodeAt(pos), other = beside(editor, pos, by);
  if (!table || !other) return false;
  const inside = state.selection.from - pos, to = by < 0 ? pos - other.nodeSize : pos + other.nodeSize;
  const tr = state.tr.delete(pos, pos + table.nodeSize).insert(to, table);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(to + inside, to + table.nodeSize - 1))));
  return send(editor, tr.setMeta('collab-ok', true));
}
export function toggleHeading(editor: Editor) { return editor.chain().focus().toggleHeaderRow().run(); }
export const headingOn = (node: PMNode) => node.childCount > 0 && node.child(0).childCount > 0 && node.child(0).content.content.every((c) => c.type.name === 'tableHeader');

// ------------------------------------------------------------------ sizes (measured on the page, in px at 100%)

export const tableDom = (editor: Editor, pos: number) => { const n = editor.view.nodeDOM(pos) as HTMLElement | null; return (n?.tagName === 'TABLE' ? n : n?.querySelector?.('table') ?? null) as HTMLTableElement | null; };
/** Where each column starts and ends on the screen (one more than there are columns). */
export function columnEdges(table: HTMLTableElement): number[] {
  const taken: boolean[][] = [], edges: number[] = [];
  [...table.rows].forEach((row, r) => {
    let c = 0;
    for (const cell of [...row.cells]) {
      while (taken[r]?.[c]) c++;
      const b = cell.getBoundingClientRect();
      edges[c] = Math.min(edges[c] ?? Infinity, b.left);
      edges[c + cell.colSpan] = Math.max(edges[c + cell.colSpan] ?? -Infinity, b.right);
      for (let y = r; y < r + cell.rowSpan; y++) for (let x = c; x < c + cell.colSpan; x++) (taken[y] ??= [])[x] = true;
      c += cell.colSpan;
    }
  });
  for (let i = 1; i < edges.length; i++) if (edges[i] === undefined || !Number.isFinite(edges[i])) edges[i] = edges[i - 1];
  return edges;
}
const shownWidths = (table: HTMLTableElement) => { const e = columnEdges(table), z = zoomOf(table); return e.slice(1).map((x, i) => (x - e[i]) / z); };
/** The width a table may take: the text's own width. */
export function roomFor(table: HTMLTableElement) {
  const box = table.parentElement!, css = getComputedStyle(box);
  return box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
}
/** What each column and row needs for its contents alone. */
export function naturalSizes(table: HTMLTableElement): { cols: number[]; rows: number[] } {
  const z = zoomOf(table);
  table.classList.add('tbl-measure', 'is-wide');
  const cols = shownWidths(table).map(Math.ceil);
  table.classList.remove('is-wide');
  const rows = [...table.rows].map((r) => Math.ceil(r.getBoundingClientRect().height / z));
  table.classList.remove('tbl-measure');
  return { cols, rows };
}
export const LEAST = 24;
function putWidths(editor: Editor, t: { pos: number; node: PMNode }, widths: number[], fit: Fit, tr = editor.state.tr) {
  tr.setNodeMarkup(t.pos, undefined, { ...t.node.attrs, fit, ...(fit === 'page' ? { tableAlign: null } : {}) });
  for (const x of grid(t.node).cells) tr.setNodeMarkup(posOf(t, x), undefined, { ...x.cell.attrs, colwidth: widths.slice(x.c, x.c + x.cs).map((w) => Math.max(LEAST, Math.round(w))) });
  return send(editor, tr);
}
const at = (editor: Editor, pos?: number) => {
  const p = pos ?? tableHere(editor.state)?.pos;
  if (p === undefined) return null;
  const node = editor.state.doc.nodeAt(p), dom = tableDom(editor, p);
  return node && dom ? { pos: p, node, dom } : null;
};
const fitNow = (node: PMNode): Fit => (node.attrs.fit as Fit) ?? 'content';
export function setFit(editor: Editor, fit: Fit) {
  const t = at(editor);
  if (!t) return false;
  if (fit === 'content') return setTable(editor, { fit });
  // The columns keep the shares they have on the page now.
  return putWidths(editor, t, shownWidths(t.dom), fit);
}
/** Drag a column's border: inside the table its two columns share the change; the outer edge makes the table wider. */
export function dragColumn(editor: Editor, pos: number, edge: number, by: number) {
  const t = at(editor, pos);
  if (!t || Math.abs(by) < 0.5) return false;
  const w = shownWidths(t.dom), last = edge === w.length, i = edge - 1;
  if (last) w[i] = Math.max(LEAST, Math.min(w[i] + by, w[i] + roomFor(t.dom) - w.reduce((s, x) => s + x, 0)));
  else { const d = Math.max(LEAST - w[i], Math.min(by, w[i + 1] - LEAST)); w[i] += d; w[i + 1] -= d; }
  return putWidths(editor, t, w, last ? 'fixed' : fitNow(t.node) === 'page' ? 'page' : 'fixed');
}
export function setColumnWidth(editor: Editor, px: number) {
  const t = at(editor), here = tableHere(editor.state);
  if (!t || !here) return false;
  const w = shownWidths(t.dom), room = roomFor(t.dom), rest = w.reduce((s, x, i) => s + (i >= here.rect.left && i < here.rect.right ? 0 : x), 0), n = here.rect.right - here.rect.left;
  const each = Math.max(LEAST, Math.min(px, (room - (w.length - n) * LEAST) / n)), squash = Math.min(1, (room - each * n) / Math.max(1, rest));
  return putWidths(editor, t, w.map((x, i) => (i >= here.rect.left && i < here.rect.right ? each : x * squash)), 'fixed');
}
export const columnWidthNow = (editor: Editor) => { const t = at(editor), here = tableHere(editor.state); if (!t || !here) return null; const w = shownWidths(t.dom).slice(here.rect.left, here.rect.right); return w.every((x) => Math.abs(x - w[0]) < 1.5) ? w[0] : null; };
export const tableWidthNow = (editor: Editor) => { const t = at(editor); return t ? t.dom.getBoundingClientRect().width / zoomOf(t.dom) : null; };
export function setTableWidth(editor: Editor, px: number, pos?: number, tall = 1) {
  const t = at(editor, pos);
  if (!t) return false;
  const w = shownWidths(t.dom), sum = w.reduce((s, x) => s + x, 0), to = Math.max(LEAST * w.length, Math.min(px, roomFor(t.dom)));
  const tr = editor.state.tr;
  if (Math.abs(tall - 1) > 0.02) {
    const least = naturalSizes(t.dom).rows, z = zoomOf(t.dom);
    let p = t.pos + 1;
    t.node.forEach((r, _o, i) => { const h = (t.dom.rows[i]?.getBoundingClientRect().height ?? 0) / z * tall; tr.setNodeMarkup(p, undefined, { ...r.attrs, height: h > (least[i] ?? 0) + 1 ? Math.round(h) : null }); p += r.nodeSize; });
  }
  return putWidths(editor, t, w.map((x) => (x * to) / sum), Math.abs(to - sum) < 1 ? fitNow(t.node) === 'content' ? 'fixed' : fitNow(t.node) : 'fixed', tr);
}
/** Double-click on a border: the column is as wide as its longest line. */
export function fitColumn(editor: Editor, pos: number, col: number) {
  const t = at(editor, pos);
  if (!t) return false;
  const w = shownWidths(t.dom), room = roomFor(t.dom), need = Math.max(LEAST, Math.min(naturalSizes(t.dom).cols[col] ?? w[col], room - (w.length - 1) * LEAST));
  const page = fitNow(t.node) === 'page' && w.length > 1, rest = w.reduce((s, x, i) => s + (i === col ? 0 : x), 0), share = page ? (room - need) / rest : Math.min(1, (room - need) / Math.max(1, rest));
  return putWidths(editor, t, w.map((x, i) => (i === col ? need : x * share)), page ? 'page' : 'fixed');
}
export function evenColumns(editor: Editor) {
  const t = at(editor), here = tableHere(editor.state);
  if (!t || !here) return false;
  const w = shownWidths(t.dom), some = here.rect.right - here.rect.left > 1, a = some ? here.rect.left : 0, b = some ? here.rect.right : w.length;
  const each = w.slice(a, b).reduce((s, x) => s + x, 0) / (b - a);
  return putWidths(editor, t, w.map((x, i) => (i >= a && i < b ? each : x)), fitNow(t.node) === 'page' ? 'page' : 'fixed');
}
function putHeights(editor: Editor, t: { pos: number; node: PMNode }, height: (i: number) => number | null | undefined) {
  const tr = editor.state.tr;
  let p = t.pos + 1;
  t.node.forEach((r, _o, i) => { const h = height(i); if (h !== undefined) tr.setNodeMarkup(p, undefined, { ...r.attrs, height: h === null ? null : Math.round(h) }); p += r.nodeSize; });
  return tr.docChanged && send(editor, tr);
}
/** null: as tall as its contents. */
export function setRowHeight(editor: Editor, px: number | null, only?: { pos: number; row: number }) {
  const t = at(editor, only?.pos), here = only ? null : tableHere(editor.state);
  if (!t) return false;
  const least = px === null ? [] : naturalSizes(t.dom).rows;
  return putHeights(editor, t, (i) => ((only ? i === only.row : i >= here!.rect.top && i < here!.rect.bottom) ? (px === null || px <= (least[i] ?? 0) + 1 ? null : px) : undefined));
}
export const rowHeightNow = (editor: Editor) => { const t = at(editor), here = tableHere(editor.state); if (!t || !here) return null; const z = zoomOf(t.dom), h = [...t.dom.rows].slice(here.rect.top, here.rect.bottom).map((r) => r.getBoundingClientRect().height / z); return h.length && h.every((x) => Math.abs(x - h[0]) < 1.5) ? h[0] : null; };
export function evenRows(editor: Editor) {
  const t = at(editor), here = tableHere(editor.state);
  if (!t || !here) return false;
  const some = here.rect.bottom - here.rect.top > 1, a = some ? here.rect.top : 0, b = some ? here.rect.bottom : t.node.childCount, z = zoomOf(t.dom);
  const total = [...t.dom.rows].slice(a, b).reduce((s, r) => s + r.getBoundingClientRect().height / z, 0), tallest = Math.max(...naturalSizes(t.dom).rows.slice(a, b));
  const each = Math.max(tallest, total / (b - a));
  return putHeights(editor, t, (i) => (i >= a && i < b ? each : undefined));
}
export const CM = 96 / 2.54;
export const toCm = (px: number) => Math.round((px / CM) * 20) / 20;
