import { strongAccent } from './lessonStyle';
import { textColor } from './textColours';

// Tables, once for the whole site: what a table's settings mean, as widths, lines, colours and padding.
// The editors (src/editor/tableKit.ts), the learner's page, print, PDF, Word downloads and the Paper view
// all ask here, so a table looks the same everywhere. No browser and no editor in this file.
//
// A table with none of the newer settings is drawn exactly as it always was (`set` is false).

// ------------------------------------------------------------------ colours

/** The palette of cell colours: eight colours, each in four steps from soft to strong. The first step of most
 * is one of the soft fills tables have always had, under its old name, so older tables keep their colour. */
export const HUES = [
  { key: 'accent', label: 'Class colour', strong: '' },
  { key: 'grey', label: 'Grey', strong: '#6b6862', soft: '#f1f1ef' },
  { key: 'sand', label: 'Sand', strong: '#8a6a2f', soft: '#f5efe3' },
  { key: 'sage', label: 'Sage', strong: '#3f7a4f', soft: '#e8f0e6' },
  { key: 'teal', label: 'Teal', strong: '#147d82', soft: '#e3f0f0' },
  { key: 'sky', label: 'Sky', strong: '#2f5fa8', soft: '#e6eef7' },
  { key: 'lilac', label: 'Lilac', strong: '#7a4a86', soft: '#ece6f4' },
  { key: 'rose', label: 'Rose', strong: '#a4473b', soft: '#f6e7e6' },
] as const;
export const STEPS = ['light', 'soft', 'medium', 'strong'] as const;
/** A colour of the palette by hue and step (0 to 3). */
export const toneKey = (hue: string, step: number) => (step === 0 ? hue : hue === 'grey' && step === 1 ? 'dark' : `${hue}-${step + 1}`);
export const PALETTE = STEPS.map((step, i) => HUES.map((h) => ({ key: toneKey(h.key, i), label: `${h.label}, ${step}` })));

const INK = '#262420';
const isHex = (k: unknown): k is string => typeof k === 'string' && /^#[0-9a-f]{6}$/i.test(k);
const mix = (a: string, b: string, share: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('');
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 255000 > 0.56; };
const MIX = [0.13, 0.26, 0.5];
const readTone = (k: string): { hue: string; step: number } | null => {
  if (k === 'dark') return { hue: 'grey', step: 1 };
  const m = /^([a-z]+)(?:-([2-4]))?$/.exec(k);
  return m && HUES.some((h) => h.key === m[1]) ? { hue: m[1], step: m[2] ? Number(m[2]) - 1 : 0 } : null;
};
/** A colour by its name in the palette (or #rrggbb), as CSS. With `accent` (a hex colour) the answer is plain
 * hex, for files; without it the class colour follows the page (`--accent`). */
export function tone(k: string | null | undefined, accent?: string): string | undefined {
  if (!k) return undefined;
  if (isHex(k)) return k;
  if (k === 'ink') return accent ? INK : `var(--ink, ${INK})`;
  if (k === 'line') return accent ? '#d6d3cd' : 'var(--hair-strong, #d6d3cd)';
  if (k === 'white') return '#ffffff';
  if (k === 'paper') return accent ? '#ffffff' : 'var(--tbl-paper, #fff)';
  const t = readTone(k);
  if (!t) return undefined;
  if (t.hue === 'accent') {
    if (accent) return t.step === 3 ? strongAccent(accent) : mix(strongAccentBase(accent), '#ffffff', MIX[t.step]);
    return t.step === 3 ? 'var(--tbl-strong, var(--accent-text, var(--accent)))' : `color-mix(in srgb, var(--accent) ${MIX[t.step] * 100}%, var(--tbl-paper, #fff))`;
  }
  const h = HUES.find((x) => x.key === t.hue)! as { strong: string; soft: string };
  if (t.step === 0) return h.soft;
  if (k === 'dark') return '#e2e2df';
  return t.step === 3 ? h.strong : mix(h.strong, '#ffffff', MIX[t.step]);
}
const strongAccentBase = (a: string) => (isHex(a) ? a : '#975f40');
/** Text that can be read on a cell colour. Soft class colours follow the page, so they keep its ink. */
export function inkOn(k: string): string | undefined {
  const t = readTone(k);
  if (t?.hue === 'accent') return t.step === 3 ? '#ffffff' : undefined;
  const hex = tone(k, '#000000');
  return isHex(hex) ? (light(hex) ? INK : '#ffffff') : undefined;
}
const inkCss = (k: string, accent?: string) => (accent && k === 'accent' ? strongAccent(accent) : textColor(k) ?? tone(k, accent));

// ------------------------------------------------------------------ lines

export type Line = { w: number; s: LineStyle; c: string };
export const LINE_STYLES = ['solid', 'dashed', 'dotted', 'double'] as const;
export type LineStyle = (typeof LINE_STYLES)[number];
export const LINE_WEIGHTS = [0.5, 0.75, 1, 1.5, 2.25, 3, 4.5];
export const lineText = (l: Line | null) => (l ? `${l.w} ${l.s} ${l.c}` : 'none');
/** A side as it is kept on a cell: `undefined` when the table's style decides, null for no line. */
export function readLine(v: unknown): Line | null | undefined {
  if (typeof v !== 'string' || !v) return undefined;
  if (v === 'none') return null;
  const [w, s, c] = v.split(' ');
  const n = Number(w);
  if (!(n > 0 && n <= 12) || !LINE_STYLES.includes(s as LineStyle) || !tone(c)) return undefined;
  return { w: n, s: s as LineStyle, c };
}
const lineCss = (l: Line | null, accent?: string) => (l ? `${l.s === 'double' ? Math.max(2.25, l.w) : l.w}pt ${l.s} ${tone(l.c, accent)}` : '0 none');

// ------------------------------------------------------------------ settings

export const FITS = [['page', 'Page width'], ['content', 'Content'], ['fixed', 'Fixed']] as const;
export type Fit = 'page' | 'content' | 'fixed';
export const SIDES = ['bt', 'br', 'bb', 'bl'] as const;
/** The settings of a table, a row and a cell beside the ones every table has had. Unset ones are null, so a
 * table saved before them reads the same, and nothing is written for it. */
export const TABLE_SETTINGS = ['fit', 'look', 'bandCols', 'firstCol', 'lastCol', 'tableAlign', 'padY', 'padX'] as const;
export const CELL_SETTINGS = ['ink', 'valign', ...SIDES] as const;

type Any = Record<string, unknown>;
/** A table as saved, or an editor's own node: both can be read. */
export type TableLike = { type?: unknown; attrs?: Any | null; content?: unknown };
const kids = (n: TableLike): TableLike[] => {
  const c = n.content as unknown;
  if (Array.isArray(c)) return c as TableLike[];
  const inner = (c as { content?: unknown })?.content;
  return Array.isArray(inner) ? (inner as TableLike[]) : [];
};
const typeName = (n: TableLike) => (typeof n.type === 'string' ? n.type : String((n.type as { name?: string })?.name ?? ''));
const num = (v: unknown, lo: number, hi: number): number | null => { const n = Number(v); return v === null || v === undefined || v === '' || !Number.isFinite(n) ? null : Math.max(lo, Math.min(hi, n)); };

export type GridCell<T = TableLike> = { r: number; c: number; rs: number; cs: number; cell: T };
/** Where each cell stands, with merged cells taking all their places. */
export function tableGrid<T extends TableLike>(table: T): { rows: number; cols: number; cells: GridCell<T>[]; at: (r: number, c: number) => GridCell<T> | undefined } {
  const rows = kids(table), taken: GridCell<T>[][] = rows.map(() => []), cells: GridCell<T>[] = [];
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of kids(row) as T[]) {
      while (taken[r][c]) c++;
      const cs = Math.max(1, Math.min(200, Math.round(Number(cell.attrs?.colspan) || 1))), rs = Math.max(1, Math.min(rows.length - r, Math.round(Number(cell.attrs?.rowspan) || 1)));
      const g = { r, c, rs, cs, cell };
      cells.push(g);
      for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) taken[y][x] ??= g;
      c += cs;
    }
  });
  return { rows: rows.length, cols: Math.max(0, ...taken.map((r) => r.length)), cells, at: (r, c) => taken[r]?.[c] };
}
/** The width of each column in px as saved, null where none is. */
export function columnWidths(g: { cols: number; cells: GridCell[] }): (number | null)[] {
  const out: (number | null)[] = Array(g.cols).fill(null);
  for (const x of g.cells) {
    const w = x.cell.attrs?.colwidth;
    if (Array.isArray(w)) for (let i = 0; i < x.cs; i++) if (out[x.c + i] === null) out[x.c + i] = num(w[i], 8, 4000) || null;
  }
  return out;
}

// ------------------------------------------------------------------ the styles

type At = { r: number; c: number; body: number; head: boolean; first: boolean; last: boolean; band: boolean; bandCol: boolean };
type Edge = { row?: number; col?: number; rows: number; cols: number; heads: number; lines: string };
export type TableStyle = { key: string; label: string; cell: (a: At) => { bg?: string; ink?: string; bold?: boolean }; edge: (e: Edge) => Line | null };
const L = (w: number, c: string, s: LineStyle = 'solid'): Line => ({ w, s, c });
const side = (a: At, soft: string) => (a.band || a.bandCol ? soft : undefined);
export const TABLE_STYLES: TableStyle[] = [
  { key: 'simple', label: 'Simple', cell: (a) => ({ bg: side(a, 'grey'), bold: a.first || a.last }), edge: (e) => {
    if (e.lines === 'none') return null;
    if (e.row !== undefined) return e.row === 0 ? L(1, 'ink') : e.row === e.rows || e.row === e.heads ? L(0.75, 'line') : L(0.75, '#e2e0db');
    return e.lines === 'all' && e.col! > 0 && e.col! < e.cols ? L(0.75, '#e2e0db') : null;
  } },
  { key: 'grid', label: 'Grid', cell: (a) => ({ bg: a.head ? 'grey' : side(a, 'grey'), bold: a.head || a.first || a.last }), edge: () => L(0.75, '#a9a49d') },
  { key: 'heading', label: 'Colour heading', cell: (a) => (a.head ? { bg: 'accent-4', ink: '#ffffff', bold: true } : { bg: a.first ? 'accent' : side(a, 'accent'), bold: a.first || a.last }), edge: (e) => (e.row !== undefined ? (e.row === 0 || e.row === e.rows ? L(1, 'accent-4') : L(0.5, 'accent-3')) : e.col === 0 || e.col === e.cols ? L(1, 'accent-4') : null) },
  { key: 'soft', label: 'Soft colour', cell: (a) => ({ bg: a.head ? 'accent-2' : a.band || a.bandCol || a.first ? 'accent' : undefined, bold: a.head || a.first || a.last }), edge: (e) => (e.row !== undefined && e.row === e.rows ? L(1, 'accent-2') : null) },
  { key: 'rules', label: 'Colour lines', cell: (a) => ({ ink: a.head ? 'accent' : undefined, bg: side(a, 'grey'), bold: a.head || a.first || a.last }), edge: (e) => (e.row === undefined ? null : e.row === 0 || e.row === e.rows || (e.heads > 0 && e.row === e.heads) ? L(1.5, 'accent-4') : L(0.5, 'line')) },
  { key: 'boxed', label: 'Boxed', cell: (a) => ({ bg: side(a, 'grey'), bold: a.head || a.first || a.last }), edge: (e) => (e.row !== undefined ? (e.row === 0 || e.row === e.rows || (e.heads > 0 && e.row === e.heads) ? L(1.5, 'ink') : L(0.5, 'line')) : e.col === 0 || e.col === e.cols ? L(1.5, 'ink') : L(0.5, 'line')) },
  { key: 'blocks', label: 'Blocks', cell: (a) => ({ bg: a.head ? 'accent-3' : a.band || a.bandCol || a.first ? 'accent-2' : 'accent', bold: a.head || a.first || a.last }), edge: (e) => ((e.row !== undefined ? e.row > 0 && e.row < e.rows : e.col! > 0 && e.col! < e.cols) ? L(3, 'paper') : null) },
  { key: 'dark', label: 'Dark heading', cell: (a) => (a.head ? { bg: '#3d3a35', ink: '#ffffff', bold: true } : { bg: side(a, 'grey'), bold: a.first || a.last }), edge: (e) => (e.row !== undefined ? (e.row === e.rows ? L(1, '#3d3a35') : e.row === 0 ? null : L(0.5, 'line')) : null) },
];
export const styleOf = (key: unknown) => TABLE_STYLES.find((s) => s.key === key) ?? TABLE_STYLES[0];

// ------------------------------------------------------------------ a table, worked out

export type ResolvedCell = { r: number; c: number; rs: number; cs: number; head: boolean; source: TableLike; bg?: string; ink?: string; bold: boolean; align: string; valign: string; lines: [Line | null, Line | null, Line | null, Line | null]; pad: [number, number, number, number] | null };
export type ResolvedTable = {
  /** Its style, lines or padding were chosen: they are drawn cell by cell. False: the house look, as ever. */
  set: boolean;
  style: string;
  /** null: a table from before widths could be set (as wide as what is in it, on screen). */
  fit: Fit | null;
  /** The table's own width in px (Fixed), or null. */
  width: number | null;
  /** Each column's share of the width in per cent, or null when the content decides. */
  cols: number[] | null;
  colPx: (number | null)[];
  align: 'left' | 'center' | 'right';
  striped: boolean;
  lines: string;
  /** How many rows at the top are heading rows (none when every row is). */
  heads: number;
  repeat: boolean;
  rows: { height: number | null; cells: ResolvedCell[]; source: TableLike }[];
};

export function resolveTable(table: TableLike): ResolvedTable {
  const a = table.attrs ?? {}, g = tableGrid(table), rowNodes = kids(table);
  const isHead = (n: TableLike) => typeName(n) === 'tableHeader';
  let heads = 0;
  while (heads < rowNodes.length && kids(rowNodes[heads]).length && kids(rowNodes[heads]).every(isHead)) heads++;
  if (heads === rowNodes.length) heads = 0;
  const own = g.cells.some((x) => SIDES.some((s) => x.cell.attrs?.[s]));
  const padY = num(a.padY, 0, 60), padX = num(a.padX, 0, 60), lines = String(a.lines ?? 'all'), striped = !!a.striped;
  const style = styleOf(a.look);
  const set = style.key !== 'simple' || own || !!a.bandCols || !!a.firstCol || !!a.lastCol || padY !== null || padX !== null;
  // Lines by their place in the grid, so two neighbours always agree on the line between them.
  const H = Array.from({ length: g.rows + 1 }, (_, r) => Array.from({ length: g.cols }, () => style.edge({ row: r, rows: g.rows, cols: g.cols, heads, lines })));
  const V = Array.from({ length: g.cols + 1 }, (_, c) => Array.from({ length: g.rows }, () => style.edge({ col: c, rows: g.rows, cols: g.cols, heads, lines })));
  if (own) for (const x of g.cells) {
    const [t, r, b, l] = SIDES.map((s) => readLine(x.cell.attrs?.[s]));
    for (let c = x.c; c < x.c + x.cs; c++) { if (t !== undefined) H[x.r][c] = t; if (b !== undefined) H[x.r + x.rs][c] = b; }
    for (let y = x.r; y < x.r + x.rs; y++) { if (l !== undefined) V[x.c][y] = l; if (r !== undefined) V[x.c + x.cs][y] = r; }
  }
  const rows: ResolvedTable['rows'] = rowNodes.map((n) => ({ height: num(n.attrs?.height, 4, 4000), cells: [], source: n }));
  for (const x of g.cells) {
    const at = x.cell.attrs ?? {}, head = isHead(x.cell);
    const look = style.cell({ r: x.r, c: x.c, body: x.r - heads, head, first: !!a.firstCol && x.c === 0 && !head, last: !!a.lastCol && x.c + x.cs === g.cols && !head, band: striped && !head && x.r >= heads && (x.r - heads) % 2 === 1, bandCol: !!a.bandCols && !head && x.c % 2 === 1 });
    const chosen = typeof at.bg === 'string' && tone(at.bg) ? at.bg : '';
    const bg = chosen || (set ? look.bg : undefined);
    const ink = typeof at.ink === 'string' && at.ink ? at.ink : chosen ? inkOn(chosen) : set ? look.ink ?? (look.bg ? inkOn(look.bg) : undefined) : undefined;
    const flush = style.key === 'simple' && x.c === 0 && !bg && !V[0][x.r] && padX === null;
    const py = padY ?? 7, px = padX ?? (style.key === 'simple' ? 14 : 10);
    rows[x.r].cells.push({
      r: x.r, c: x.c, rs: x.rs, cs: x.cs, head, source: x.cell, bg, ink, bold: set && !!look.bold,
      align: ['left', 'center', 'right', 'justify'].includes(String(at.align)) ? String(at.align) : '', valign: ['top', 'middle', 'bottom'].includes(String(at.valign)) ? String(at.valign) : '',
      lines: [H[x.r][x.c], V[x.c + x.cs][x.r], H[x.r + x.rs][x.c], V[x.c][x.r]], pad: set ? [py, px, py, flush ? 0 : px] : null,
    });
  }
  const colPx = columnWidths(g), known = colPx.filter((w): w is number => w !== null);
  const fit = (['page', 'content', 'fixed'] as const).find((f) => f === a.fit) ?? null;
  const mean = known.length ? known.reduce((s, w) => s + w, 0) / known.length : 100;
  const full = colPx.map((w) => w ?? mean), sum = full.reduce((s, w) => s + w, 0) || 1;
  return {
    set, style: style.key, fit, width: fit === 'fixed' ? Math.round(sum) : null, cols: fit === 'page' || fit === 'fixed' ? full.map((w) => Math.round((w / sum) * 1e4) / 100) : null, colPx,
    align: a.tableAlign === 'center' || a.tableAlign === 'right' ? a.tableAlign : 'left', striped, lines, heads, repeat: a.repeatHeader !== false, rows,
  };
}

// ------------------------------------------------------------------ as CSS

type Css = Record<string, string>;
/** The table's own size and place. `--tbl-w` is read by `.tbl-sized` (src/editor/table.css, worksheetHtml.ts). */
export function tableCss(t: ResolvedTable): Css {
  const s: Css = {};
  if (t.fit) s['--tbl-w'] = t.fit === 'page' ? '100%' : t.fit === 'fixed' ? `${t.width}px` : 'max-content';
  if (t.align !== 'left') { s['margin-left'] = 'auto'; s['margin-right'] = t.align === 'center' ? 'auto' : '0'; }
  return s;
}
export const tableClass = (t: ResolvedTable) => [t.cols ? 'tbl-sized' : t.fit === 'content' ? 'tbl-content' : '', t.set ? `tbl-set look-${t.style}` : ''].filter(Boolean).join(' ');
/** A cell's colours, lines, padding and alignment. `accent` (hex) for files that have no class colour of their own. */
export function cellCss(c: ResolvedCell, accent?: string): Css {
  const s: Css = {};
  if (c.bg) s['background-color'] = tone(c.bg, accent)!;
  if (c.ink) s.color = inkCss(c.ink, accent) ?? '';
  if (c.align) s['text-align'] = c.align;
  if (c.valign) s['vertical-align'] = c.valign;
  if (c.bold) s['font-weight'] = '700';
  if (c.pad) {
    s.padding = c.pad.map((p) => `${p}px`).join(' ');
    (['top', 'right', 'bottom', 'left'] as const).forEach((k, i) => { s[`border-${k}`] = lineCss(c.lines[i], accent); });
  }
  return s;
}
export const cssText = (s: Css) => Object.entries(s).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ');
/** The same for React, whose style names are in camel case (custom properties keep theirs). */
export const reactCss = (s: Css): Css => Object.fromEntries(Object.entries(s).filter(([, v]) => v).map(([k, v]) => [k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, x: string) => x.toUpperCase()), v]));
export const colgroupHtml = (t: ResolvedTable) => (t.cols ? `<colgroup>${t.cols.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '');
export const cellBg = (k?: string) => tone(k);
/** The CSS a page needs for sized and styled tables, whatever its own table rules (`at`: the tables it is for). */
export const tableBaseCss = (at: string) => `${at}.tbl-sized { width: var(--tbl-w) !important; max-width: 100%; table-layout: fixed; }
${at}.tbl-content { width: max-content !important; max-width: 100%; table-layout: auto; }
${at}.tbl-sized :is(td, th) { min-width: 0; overflow-wrap: anywhere; }
${at}.tbl-set { border-collapse: collapse; border: 0; }`;

/** The same for a Collab document's print and PDF, whose tables look as they do on its page. */
export const documentTableCss = (at: string) => `${tableBaseCss(at)}
${at}.tbl-set :is(td, th) { background: none; text-transform: none; letter-spacing: 0; font-size: inherit; color: inherit; }
${at}.tbl-set th { font-weight: 700; }
${at}.look-simple th { font: 600 .74em/1.4 Karla, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #66615b; }`;

/** A whole table as HTML for print and files. `inner` writes a cell's contents. */
export function tableHtml(t: ResolvedTable, inner: (cell: TableLike, c: ResolvedCell) => string, o: { accent?: string; className?: string; head?: boolean } = {}): string {
  const row = (r: ResolvedTable['rows'][number]) => `<tr${r.height ? ` style="height:${r.height}px"` : ''}>${r.cells.map((c) => {
    const tag = c.head ? 'th' : 'td', css = cssText(cellCss(c, o.accent)).replace(/"/g, "'");
    return `<${tag} colspan="${c.cs}" rowspan="${c.rs}"${css ? ` style="${css}"` : ''}>${inner(c.source, c)}</${tag}>`;
  }).join('')}</tr>`;
  const cls = [o.className ?? '', tableClass(t)].filter(Boolean).join(' '), css = cssText(tableCss(t));
  // A heading cell merged down into the body keeps its rows together, so nothing is split off.
  const split = o.head && t.repeat && !t.rows.slice(0, t.heads).some((r) => r.cells.some((c) => c.r + c.rs > t.heads)) ? t.heads : 0;
  return `<table${cls ? ` class="${cls}"` : ''}${css ? ` style="${css}"` : ''}${t.repeat ? '' : ' data-repeat-header="false"'}>${colgroupHtml(t)}${split ? `<thead>${t.rows.slice(0, split).map(row).join('')}</thead>` : ''}<tbody>${t.rows.slice(split).map(row).join('')}</tbody></table>`;
}

// ------------------------------------------------------------------ in a lesson's text file

type Kept = { t?: Any; h?: Record<string, number>; c?: Record<string, Any> };
const CELL_KEPT = ['bg', 'align', 'colwidth', 'colspan', 'rowspan', ...CELL_SETTINGS];
const TABLE_KEPT = ['striped', 'lines', 'repeatHeader', ...TABLE_SETTINGS];
const USUAL: Any = { striped: false, lines: 'all', repeatHeader: true, colspan: 1, rowspan: 1 };
const said = (a: Any | null | undefined, names: readonly string[]) => Object.fromEntries(names.filter((k) => a?.[k] !== undefined && a[k] !== null && a[k] !== '' && a[k] !== USUAL[k]).map((k) => [k, a![k]]));
/** What a table has beside its words, or null when it has nothing: written over it in the lesson's text file. */
export function tableKept(table: TableLike): Kept | null {
  const t = said(table.attrs, TABLE_KEPT), h: Record<string, number> = {}, c: Record<string, Any> = {};
  kids(table).forEach((row, r) => {
    if (row.attrs?.height) h[r] = Number(row.attrs.height);
    kids(row).forEach((cell, i) => {
      const a: Any = said(cell.attrs, CELL_KEPT), head = typeName(cell) === 'tableHeader';
      if (head !== (r === 0)) a.head = head;
      if (Object.keys(a).length) c[`${r} ${i}`] = a;
    });
  });
  const out: Kept = { ...(Object.keys(t).length ? { t } : {}), ...(Object.keys(h).length ? { h } : {}), ...(Object.keys(c).length ? { c } : {}) };
  return Object.keys(out).length ? out : null;
}
export function withKept<T extends TableLike>(table: T, k: Kept): T {
  return { ...table, attrs: { ...table.attrs, ...said(k.t, TABLE_KEPT) }, content: kids(table).map((row, r) => ({ ...row, ...(k.h?.[r] ? { attrs: { height: Number(k.h[r]) } } : {}), content: kids(row).map((cell, i) => { const a = k.c?.[`${r} ${i}`]; return a ? { ...cell, type: typeof a.head === 'boolean' ? (a.head ? 'tableHeader' : 'tableCell') : cell.type, attrs: said(a, CELL_KEPT) } : cell; }) })) };
}
