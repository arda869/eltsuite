import type { JSONContent } from '@tiptap/core';
import { marginsOf, type Align, type Layout } from './documentLayout';

// Headers and footers: rich text like the document's own, one for the whole document (every tab),
// with places of their own for a different first page, for even pages, and for a section that does not
// follow the one before. This file is the plain logic the Pages view, Print, the PDF and the Word file
// share: which one a page shows, its fields filled in, how much room it takes, and reading the
// plain-word headers and footers older documents have. The shared text itself is in runningStore.ts.

export type Part = 'header' | 'footer';
export type Slot = Part | 'headerFirst' | 'footerFirst' | 'headerEven' | 'footerEven';
// A slot, with the section it belongs to in front when a section has its own: 'k3f9:header'.
export type Running = Record<string, JSONContent>;
export type RunIds = { header: string; footer: string };
export const NO_IDS: RunIds = { header: '', footer: '' };
export const runKey = (slot: Slot, id = '') => (id ? `${id}:${slot}` : slot);
export const slotOf = (key: string) => key.split(':').pop() as Slot;
export const partOf = (key: string): Part => (slotOf(key).startsWith('header') ? 'header' : 'footer');

// ------------------------------------------------------------------ fields
export type FieldKind = 'page' | 'pages' | 'date' | 'title' | 'author' | 'logo';
export const FIELDS: { k: FieldKind; label: string }[] = [
  { k: 'page', label: 'Page number' }, { k: 'pages', label: 'Number of pages' }, { k: 'date', label: 'Date' },
  { k: 'title', label: 'Document title' }, { k: 'author', label: 'Author' }, { k: 'logo', label: 'Organisation logo' },
];
export type RunCtx = { title?: string; date?: string; author?: string; logo?: { url: string; w: number; h: number } | null };
export const LOGO_HEIGHT = 28;
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export type NumberFormat = 'n' | 'a' | 'A' | 'i' | 'I';
export const NUMBER_FORMATS: { k: NumberFormat; label: string }[] = [
  { k: 'n', label: '1, 2, 3' }, { k: 'a', label: 'a, b, c' }, { k: 'A', label: 'A, B, C' }, { k: 'i', label: 'i, ii, iii' }, { k: 'I', label: 'I, II, III' },
];
export function formatNumber(n: number, format: NumberFormat = 'n'): string {
  if (n < 1 || format === 'n') return String(n);
  let out = '';
  if (format === 'a' || format === 'A') out = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.floor((n - 1) / 26) + 1);
  else for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (n >= v) { out += r; n -= v; }
  return format === 'A' || format === 'I' ? out.toUpperCase() : out;
}
// The first page's number. In older documents a start of 0 meant 1; now a cover can be page 0.
export const startOf = (l: Layout) => (l.hfRich ? l.pageNumberStart ?? 1 : l.pageNumberStart || 1);

export function fieldText(kind: FieldKind, layout: Layout, page: number, pages: number, ctx: RunCtx): string {
  if (kind === 'page') return formatNumber(page + startOf(layout), layout.numberFormat);
  if (kind === 'pages') return String(pages);
  if (kind === 'date') return ctx.date ?? today();
  if (kind === 'title') return ctx.title ?? '';
  if (kind === 'author') return ctx.author ?? '';
  return '';
}

type Mark = NonNullable<JSONContent['marks']>[number];
// A field's own bold, colour and size travel with it as `fmt` (RunField.ts says why).
export const fieldMarks = (n: JSONContent): Mark[] => { try { const m = n.attrs?.fmt ? JSON.parse(String(n.attrs.fmt)) : null; return Array.isArray(m) ? m : n.marks ?? []; } catch { return n.marks ?? []; } };
const kindOf = (n: JSONContent) => n.attrs?.kind as FieldKind;
const mapNodes = (n: JSONContent, f: (c: JSONContent) => JSONContent[]): JSONContent => (n.content ? { ...n, content: n.content.flatMap((c) => f(c).map((x) => mapNodes(x, f))) } : n);

// A header or footer as page `page` (from 0) shows it: every field written out as words.
export function fillRunning(json: JSONContent, layout: Layout, page: number, pages: number, ctx: RunCtx = {}): JSONContent {
  return mapNodes(json, (n) => {
    if (n.type !== 'runField') return [n];
    if (kindOf(n) === 'logo') return ctx.logo ? [{ type: 'image', attrs: { src: logoFrame(ctx.logo), alt: '' } }] : [];
    const text = fieldText(kindOf(n), layout, page, pages, ctx), marks = fieldMarks(n);
    return text ? [{ type: 'text', text, ...(marks.length ? { marks } : {}) }] : [];
  });
}
const walk = (n: JSONContent, f: (n: JSONContent) => void) => { f(n); n.content?.forEach((c) => walk(c, f)); };
export function hasField(json: JSONContent | undefined, ...kinds: FieldKind[]): boolean {
  let has = false;
  if (json) walk(json, (n) => { if (n.type === 'runField' && kinds.includes(kindOf(n))) has = true; });
  return has;
}
const ATOMS = new Set(['runField', 'picture', 'image', 'table', 'horizontalRule', 'ipa', 'stress', 'icon', 'sym', 'dateChip', 'personChip']);
// Empty paragraphs alone are no header: they take no room and print nothing.
export function isEmptyRun(json: JSONContent | undefined): boolean {
  let empty = true;
  if (json) walk(json, (n) => { if ((n.type === 'text' && n.text?.trim()) || ATOMS.has(n.type ?? '')) empty = false; });
  return empty;
}
export const runText = (json: JSONContent | undefined): string => (!json ? '' : json.type === 'text' ? json.text ?? '' : json.type === 'docTab' ? '\t' : (json.content ?? []).map(runText).join(['doc', 'table'].includes(json.type ?? '') ? '\n' : ''));

// ------------------------------------------------------------------ which one a page shows
export function slotFor(layout: Layout, part: Part, page: number): Slot {
  if (page === 0 && layout.firstDifferent) return `${part}First`;
  if (layout.evenDifferent && (page + startOf(layout)) % 2 === 0) return `${part}Even`;
  return part;
}
export const keyFor = (layout: Layout, part: Part, page: number, ids: RunIds = NO_IDS) => runKey(slotFor(layout, part, page), ids[part]);
// The sections a place on the page is in: the nearest one with a header (or footer) of its own.
export const idsAt = (el: Element | null | undefined): RunIds => ({
  header: el?.closest<HTMLElement>('[data-header-id]')?.dataset.headerId ?? '',
  footer: el?.closest<HTMLElement>('[data-footer-id]')?.dataset.footerId ?? '',
});
// What a document says, wherever its layout came from. `running` is put on the layout by whoever read
// the shared text; an older document's words are read from its settings.
export const runningIn = (layout: Layout): Running => layout.running ?? (layout.hfRich ? {} : legacyRunning(layout));
export const anyRunning = (r: Running) => Object.values(r).some((j) => !isEmptyRun(j));

// ------------------------------------------------------------------ the room it takes
export const DISTANCE = 48; // 1.27 cm from the edge of the paper
export const RUN_GAP = 8; // between a tall header and the text it pushes down
const old = (layout: Layout, v: number) => (layout.hfRich || !anyRunning(legacyRunning(layout)) ? DISTANCE : v);
export const headerDistance = (l: Layout) => l.headerDistance ?? old(l, Math.max(12, marginsOf(l).top / 2 - 11));
export const footerDistance = (l: Layout) => l.footerDistance ?? old(l, Math.max(11, marginsOf(l).bottom / 2 - 6));
// Where the text starts and ends on a page `height` px tall, given how tall its header and footer are.
export function roomFor(layout: Layout, height: number, header: number, footer: number): { top: number; bottom: number } {
  const m = marginsOf(layout), most = height / 2 - 48;
  return {
    top: Math.min(Math.max(m.top, header ? headerDistance(layout) + header + RUN_GAP : 0), Math.max(most, m.top)),
    bottom: Math.min(Math.max(m.bottom, footer ? footerDistance(layout) + footer + RUN_GAP : 0), Math.max(most, m.bottom)),
  };
}

// ------------------------------------------------------------------ left, centre and right
// A tab moves to the middle of the line and a second one to its right edge, as in a word processor.
export const hasTabs = (n: JSONContent) => n.type === 'paragraph' && !!n.content?.some((c) => c.type === 'docTab');
export function tabCells(n: JSONContent): [JSONContent, JSONContent, JSONContent] {
  const cells: JSONContent[][] = [[], [], []];
  let at = 0;
  for (const c of n.content ?? []) { if (c.type === 'docTab') at = Math.min(2, at + 1); else cells[at].push(c); }
  return cells.map((content, i) => ({ type: 'paragraph', attrs: { textAlign: (['left', 'center', 'right'] as const)[i] }, content })) as unknown as [JSONContent, JSONContent, JSONContent];
}

// ------------------------------------------------------------------ page numbers on and off
const para = (content: JSONContent[], textAlign: Align = 'left'): JSONContent => ({ type: 'paragraph', attrs: { textAlign }, content });
export const field = (kind: FieldKind, marks: Mark[] = []): JSONContent => ({ type: 'runField', attrs: { kind, ...(marks.length ? { fmt: JSON.stringify(marks) } : {}) }, ...(marks.length ? { marks } : {}) });
export const isNumbered = (r: Running) => Object.values(r).some((j) => hasField(j, 'page'));
export function withPageNumber(json: JSONContent | undefined): JSONContent {
  if (hasField(json, 'page')) return json!;
  const kept = json && !isEmptyRun(json) ? json.content ?? [] : [];
  return { type: 'doc', content: [...kept, para([field('page')], 'center')] };
}
// Takes the page number away with the words around it that make no sense alone (“Page … of …”).
export function withoutPageNumber(json: JSONContent): JSONContent {
  const strip = (n: JSONContent): JSONContent => {
    const kids = n.content;
    if (!kids?.some((c) => c.type === 'runField' && kindOf(c) === 'page')) return kids ? { ...n, content: kids.map(strip) } : n;
    const out = kids.map((c) => ({ ...c }));
    for (let i = 0; i < out.length; i++) {
      if (out[i].type !== 'runField' || kindOf(out[i]) !== 'page') continue;
      const before = out[i - 1], after = out[i + 1], last = out[i + 2];
      if (after?.type === 'text' && /^\s*(of|\/)\s*$/.test(after.text ?? '') && last?.type === 'runField' && kindOf(last) === 'pages') out.splice(i, 3);
      else out.splice(i, 1);
      if (before?.type === 'text') before.text = (before.text ?? '').replace(/(\s*·)?\s*\bPage\s*$|\s*·\s*$/i, '');
      i--;
    }
    return { ...n, content: out.filter((c) => c.type !== 'text' || c.text) };
  };
  return strip(json);
}

// ------------------------------------------------------------------ older documents
// Before rich headers and footers, a document kept one line of plain words for each, with {title},
// {date}, {page} and {pages} in it, one alignment, bold and italic for both, and the page number apart.
const OLD_LOOK = (l: Layout): Mark[] => [...(l.runBold ? [{ type: 'bold' }] : []), ...(l.runItalic ? [{ type: 'italic' }] : []), { type: 'fontStyle', attrs: { family: null, pt: 9 } }, { type: 'textColor', attrs: { color: '#66615b' } }];
function legacyLine(cells: Record<Align, JSONContent[]>): JSONContent | null {
  const used = (['left', 'center', 'right'] as const).filter((a) => cells[a].length);
  if (!used.length) return null;
  if (used.length === 1) return { type: 'doc', content: [para(cells[used[0]], used[0])] };
  const tab = { type: 'docTab' };
  return { type: 'doc', content: [para([...cells.left, tab, ...cells.center, ...(cells.right.length ? [tab, ...cells.right] : [])])] };
}
export function legacyRunning(l: Layout): Running {
  const marks = OLD_LOOK(l), text = (t: string): JSONContent => ({ type: 'text', text: t, marks });
  const words = (t: string) => t.split(/(\{(?:title|date|page|pages)\})/).filter(Boolean).map((x) => { const k = /^\{(title|date|page|pages)\}$/.exec(x)?.[1] as FieldKind | undefined; return k ? field(k, marks) : text(x); });
  const number = !l.pageNumbers ? [] : l.numberStyle === 'page' ? [text('Page '), field('page', marks)] : l.numberStyle === 'of' ? [field('page', marks), text(' of '), field('pages', marks)] : [field('page', marks)];
  const head = (t: string) => {
    const cells: Record<Align, JSONContent[]> = { left: [], center: [], right: [] }, at = l.headerAlign ?? 'center';
    cells[at] = words(t);
    if (l.runLogo) cells[at === 'right' ? 'left' : 'right'].push(field('logo'));
    return legacyLine(cells);
  };
  const foot = (t: string) => {
    const cells: Record<Align, JSONContent[]> = { left: [], center: [], right: [] }, n = l.numberAlign ?? 'center';
    if (t) cells[l.footerAlign ?? 'center'] = words(t);
    if (number.length) cells[n] = [...cells[n], ...(cells[n].length ? [text(' · ')] : []), ...number];
    return legacyLine(cells);
  };
  const first = l.firstDifferent || !!l.headerFirst || !!l.footerFirst;
  const all: [Slot, JSONContent | null][] = [['header', head(l.header ?? '')], ['footer', foot(l.footer ?? '')], ...(first ? [['headerFirst', head(l.headerFirst ?? '')], ['footerFirst', foot(l.footerFirst ?? '')]] as [Slot, JSONContent | null][] : [])];
  return Object.fromEntries(all.filter((x): x is [Slot, JSONContent] => !!x[1]));
}

// ------------------------------------------------------------------ page margins in print CSS
// Print draws each page itself (printPages.ts), so a header there looks exactly as on screen. Where it
// can't (a document in columns, or the browser's own Print), the browser writes these in the margins:
// the words, fields and logo in their places, with one look for each place.
export function logoFrame(l: { url: string; w: number; h: number }) {
  const h = LOGO_HEIGHT, w = Math.max(1, Math.round((l.w / Math.max(1, l.h)) * h));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" href="${l.url}" xlink:href="${l.url}" preserveAspectRatio="xMidYMid meet"/></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}
const CSS_NUMBER: Record<NumberFormat, string> = { n: 'counter(page)', a: 'counter(page, lower-alpha)', A: 'counter(page, upper-alpha)', i: 'counter(page, lower-roman)', I: 'counter(page, upper-roman)' };
const cssStr = (t: string) => JSON.stringify(t).replace(/\\n/g, '\\A ').replace(/</g, '\\3c ');
type Piece = { css?: string; text?: string };
function linesByPlace(json: JSONContent, layout: Layout, ctx: RunCtx) {
  const out: Record<Align, Piece[][]> = { left: [], center: [], right: [] };
  let look: Mark[] | null = null;
  const pieces = (n: JSONContent): Piece[] => {
    if (n.type === 'text') { look ??= n.marks ?? []; return [{ text: n.text ?? '' }]; }
    if (n.type === 'hardBreak') return [{ text: '\n' }];
    if (n.type === 'runField') {
      const k = kindOf(n);
      if (k !== 'logo') look ??= fieldMarks(n);
      return k === 'page' ? [{ css: CSS_NUMBER[layout.numberFormat ?? 'n'] }] : k === 'pages' ? [{ css: 'counter(pages)' }] : k === 'logo' ? (ctx.logo ? [{ css: `url("${logoFrame(ctx.logo)}")` }] : []) : [{ text: fieldText(k, layout, 0, 1, ctx) }];
    }
    return (n.content ?? []).flatMap(pieces);
  };
  const blocks = (n: JSONContent): JSONContent[] => (n.type === 'paragraph' || n.type === 'heading' ? [n] : (n.content ?? []).flatMap(blocks));
  for (const b of blocks(json)) {
    const cells: [Align, JSONContent][] = hasTabs(b) ? (['left', 'center', 'right'] as const).map((a, i) => [a, tabCells(b)[i]]) : [[['center', 'right'].includes(b.attrs?.textAlign) ? b.attrs!.textAlign : 'left', b]];
    for (const [a, c] of cells) { const p = pieces(c); if (p.length || cells.length === 1) out[a].push(p); }
  }
  return { out, look: (look ?? []) as Mark[] };
}
function placeCss(lines: Piece[][]): string {
  const all = lines.flatMap((l, i) => (i ? [{ text: '\n' }, ...l] : l)), merged: Piece[] = [];
  for (const p of all) { const last = merged[merged.length - 1]; if (p.text !== undefined && last?.text !== undefined) last.text += p.text; else merged.push({ ...p }); }
  return merged.filter((p) => p.css || p.text).map((p) => p.css ?? cssStr(p.text!)).join(' ') || 'none';
}
export function marginBoxesCss(layout: Layout, ctx: RunCtx = {}, colour: (c: string) => string = (c) => c): string {
  const all = runningIn(layout);
  const boxes = (part: Part, slot: Slot) => {
    const { out, look } = linesByPlace(all[slot] ?? { type: 'doc' }, layout, ctx), at = part === 'header' ? 'top' : 'bottom';
    const mark = (t: string) => look.find((m) => m.type === t);
    const font = mark('fontStyle')?.attrs, col = mark('textColor')?.attrs?.color;
    const style = `font: ${mark('italic') ? 'italic ' : ''}${mark('bold') ? '700' : '400'} ${Number(font?.pt) || layout.pt || 12}pt ${JSON.stringify(font?.family || layout.font || 'Georgia')}; color: ${col ? colour(String(col)) : '#262420'}; white-space: pre-line;`;
    return (['left', 'center', 'right'] as const).map((a) => `@${at}-${a} { content: ${placeCss(out[a])}; ${style} }`).join(' ');
  };
  // Pages on the right are odd ones, unless the numbering starts at an even number.
  const even = startOf(layout) % 2 === 0 ? ':right' : ':left';
  return [
    `@page { ${boxes('header', 'header')} ${boxes('footer', 'footer')} }`,
    layout.evenDifferent ? `@page ${even} { ${boxes('header', 'headerEven')} ${boxes('footer', 'footerEven')} }` : '',
    layout.firstDifferent ? `@page :first { ${boxes('header', 'headerFirst')} ${boxes('footer', 'footerFirst')} }` : '',
  ].filter(Boolean).join(' ');
}
