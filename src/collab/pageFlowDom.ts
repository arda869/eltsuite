// Measuring a document's blocks for pagination.ts, on screen (Pages) and in the PDF download.
// Both read the same marks the text carries (data-keep-next, data-keep-lines, data-widow,
// data-break-before, data-repeat-header), so they break pages by the same rules.
import { flowOf, INSTRUCTION_MAX, lineGaps, linesOf, type Gap, type PageFlow } from './pagination';

export type FlowTarget =
  | { kind: 'block'; el: HTMLElement }
  | { kind: 'row'; el: HTMLTableRowElement; table: HTMLTableElement; header: HTMLTableRowElement[] }
  | { kind: 'line'; el: HTMLElement; line: number };
export type FlowMap = { gaps: Gap[]; targets: FlowTarget[]; total: number };
type Span = { top: number; bottom: number };
type Measure = (el: Element) => Span;
type Piece = { el: HTMLElement; target: HTMLElement; span: Span; flow: PageFlow; forced: boolean; inner: { gap: Gap; target: FlowTarget }[] };

const TEXT = /^(P|H[1-6])$/;
const isHeading = (el: Element) => /^H[1-6]$/.test(el.tagName);
// A paragraph's settings, as its element carries them.
export function flowOfEl(el: Element): PageFlow {
  const d = (el as HTMLElement).dataset ?? {};
  return flowOf(isHeading(el) ? 'heading' : 'paragraph', {
    keepNext: d.keepNext === 'true' ? true : d.keepNext === 'false' ? false : undefined,
    keepLines: d.keepLines === 'false' ? false : undefined,
    widowControl: d.widow === 'false' ? false : undefined,
    breakBefore: d.breakBefore === 'true',
  });
}
const PLAIN: PageFlow = { keepNext: false, keepLines: true, widowControl: true, breakBefore: false };
const visible = (el: Element) => el.getClientRects().length > 0 && !(el as HTMLElement).dataset?.noFlow && !el.matches('.pl-hidden') && !(el.matches('.pl-on [data-place]') && !(el as HTMLElement).matches('td *, th *'));

// The table inside a block (an editor's table sits in a wrapper).
const tableOf = (el: HTMLElement): HTMLTableElement | null => (el.tagName === 'TABLE' ? (el as HTMLTableElement) : el.querySelector<HTMLTableElement>(':scope > table'));
// Rows at the top whose cells are all headings.
export function headerRows(table: HTMLTableElement): HTMLTableRowElement[] {
  const rows = [...table.rows], out: HTMLTableRowElement[] = [];
  for (const r of rows) { if (r.cells.length && [...r.cells].every((c) => c.tagName === 'TH')) out.push(r); else break; }
  return out.length === rows.length ? [] : out;
}
export const repeatsHeader = (table: HTMLTableElement) => table.dataset.repeatHeader !== 'false';

// The line boxes of a paragraph, in flow coordinates.
export function textLines(el: HTMLElement, measure: (r: DOMRect) => Span): Span[] {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  const rects = [...range.getClientRects()].map((r) => ({ ...measure(r), width: r.width }));
  range.detach?.();
  return linesOf(rects);
}

// Every block in order, with the gaps between and inside them.
export function mapFlow(blocks: HTMLElement[], measureRect: (r: DOMRect) => Span, opts: { lines: boolean; rows: boolean }): FlowMap {
  const measure: Measure = (el) => measureRect(el.getBoundingClientRect());
  const pieces: Piece[] = [];
  const add = (el: HTMLElement, forcedBefore = false, as?: HTMLElement) => {
    // Viewing puts each paragraph in a box of its own; it breaks as the paragraph does in the editor.
    if (el.classList.contains('para') && el.children.length === 1 && TEXT.test(el.children[0].tagName)) el = el.children[0] as HTMLElement;
    if (!visible(el)) return;
    // A one-column section's blocks flow on their own; a section that starts a page moves as a whole
    // to the next page, so its first block goes with it.
    if (el.matches('.doc-section, section[data-doc-section]') && (Number(el.dataset.columns) || 1) === 1 && el.children.length) {
      let first = true;
      for (const c of [...el.children] as HTMLElement[]) { if (!visible(c)) continue; add(c, first && (forcedBefore || el.hasAttribute('data-new-page')), first ? as ?? el : undefined); first = false; }
      return;
    }
    // Endnotes go on from page to page, a note at a time.
    if (el.matches('.doc-ends')) { const parts = [...el.children].flatMap((c) => (c.tagName === 'OL' ? [...c.children] : [c])) as HTMLElement[]; parts.forEach((c, i) => add(c, i === 0 && forcedBefore, i ? undefined : as ?? el)); return; }
    const span = measure(el);
    const forced = forcedBefore || el.matches('.doc-page-break, [data-doc-page-break]');
    const inner: Piece['inner'] = [];
    const table = tableOf(el);
    let flow = PLAIN;
    if (TEXT.test(el.tagName)) {
      flow = flowOfEl(el);
      if (opts.lines && !flow.keepLines) {
        const lines = textLines(el, measureRect);
        lineGaps(lines, flow).forEach((gap, i) => inner.push({ gap, target: { kind: 'line', el, line: i + 1 } }));
      }
    } else if (table && opts.rows) {
      const rows = [...table.rows].filter(visible), head = headerRows(table);
      const spans = rows.map((r) => measure(r));
      const repeat = head.length && repeatsHeader(table) ? { top: measure(head[0]).top, height: measure(head[head.length - 1]).bottom - measure(head[0]).top } : undefined;
      for (let i = 0; i < rows.length - 1; i++) {
        const afterHead = i >= head.length;
        inner.push({ gap: { end: spans[i].bottom, start: spans[i + 1].top, ok: afterHead, ...(afterHead && repeat ? { repeat } : {}) }, target: { kind: 'row', el: rows[i + 1], table, header: head } });
      }
    } else if (el.matches('ul, ol')) {
      // Lists break between items; an item stays whole.
      const items = ([...el.children] as HTMLElement[]).filter((c) => c.tagName === 'LI' && visible(c));
      for (let i = 0; i < items.length - 1; i++) {
        const last = items[i].querySelector(':scope > p:last-child, :scope > h1, :scope > h2, :scope > h3');
        inner.push({ gap: { end: measure(items[i]).bottom, start: measure(items[i + 1]).top, ok: !(last && flowOfEl(last).keepNext) }, target: { kind: 'block', el: items[i + 1] } });
      }
    } else if (el.matches('.doc-worksheet, .studio-form')) {
      // A task stays on one page; one taller than a page breaks between its parts.
      const parts = ([...el.children] as HTMLElement[]).filter(visible);
      for (let i = 0; i < parts.length - 1; i++) inner.push({ gap: { end: measure(parts[i]).bottom, start: measure(parts[i + 1]).top, ok: false }, target: { kind: 'block', el: parts[i + 1] } });
    }
    pieces.push({ el, target: as ?? el, span, flow, forced, inner });
  };
  for (const b of blocks) add(b);
  const gaps: Gap[] = [], targets: FlowTarget[] = [];
  pieces.forEach((p, i) => {
    const before = pieces[i - 1];
    if (before) {
      gaps.push({ end: before.span.bottom, start: p.span.top, ok: !before.flow.keepNext && !leads(before.el, p.el) && !under(before.el, p.el), forced: p.forced || p.flow.breakBefore });
      targets.push({ kind: 'block', el: p.target });
    }
    for (const x of p.inner) { gaps.push(x.gap); targets.push(x.target); }
  });
  const total = pieces.length ? Math.max(...pieces.map((p) => p.span.bottom)) : 0;
  return { gaps, targets, total };
}

// A caption under a picture, chart or table stays with it.
const under = (el: HTMLElement, next: HTMLElement) => !!next.dataset.capKind && next.dataset.keepNext !== 'true' && !NOT_EXERCISE.test(el.tagName) && !el.matches('.para, .doc-section, section[data-doc-section], .toc, .doc-toc');
// A short paragraph just before a table, list, picture or task: its instructions (leadsExercise).
const NOT_EXERCISE = /^(P|H[1-6]|BLOCKQUOTE|HR)$/;
function leads(el: HTMLElement, next: HTMLElement) {
  const t = (el.textContent ?? '').trim().length;
  return el.tagName === 'P' && el.dataset.keepNext !== 'false' && t > 0 && t <= INSTRUCTION_MAX
    && !NOT_EXERCISE.test(next.tagName) && !next.matches('.doc-page-break, [data-doc-page-break], .doc-section, section[data-doc-section], .toc, [data-toc], .doc-footnotes');
}

// ------------------------------------------------------------------ the editor's pages
// Moving things to the next page on screen, without touching the shared text: classes and CSS
// properties on the rendered blocks, scoped to .pg-text so prints and copies never carry them.
const PUSHED = ['pg-push', 'pg-row-push', 'pg-split', 'pg-split-box'];
const bands = new WeakMap<HTMLElement, { at: number; h: number }[]>();
export function clearFlow(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.pg-push, .pg-row-push, .pg-split').forEach(clearFlowOf);
}
export function clearFlowOf(el: HTMLElement) {
  if (el.matches('.pg-push, .pg-row-push, .pg-split')) {
    el.classList.remove(...PUSHED);
    for (const p of ['--pg-margin', '--pg-pad', '--pg-split-h', '--pg-split-shape', '--pg-split-open']) el.style.removeProperty(p);
    if (!el.getAttribute('style')) el.removeAttribute('style');
    if (!el.getAttribute('class')) el.removeAttribute('class');
    bands.delete(el);
  }
}
// Moves a block or list item down by `delta` px.
export function pushBlock(el: HTMLElement, delta: number) {
  if (delta <= 0.5) return;
  // The space below the block before shares this margin, so it counts too: without it the page would
  // start that much too high, under a tall header.
  const space = (x: Element | null, side: 'marginBlockStart' | 'marginBlockEnd') => (x ? parseFloat(getComputedStyle(x)[side]) || 0 : 0);
  const base = el.classList.contains('pg-push') ? parseFloat(el.style.getPropertyValue('--pg-margin')) || 0 : Math.max(space(el, 'marginBlockStart'), space(el.previousElementSibling, 'marginBlockEnd'));
  el.classList.add('pg-push');
  el.style.setProperty('--pg-margin', `${base + delta}px`);
}
// Moves a table row's contents down by `delta` px (its cells grow at the top).
export function pushRow(row: HTMLTableRowElement, delta: number) {
  if (delta <= 0.5 || !row.cells.length) return;
  const base = row.classList.contains('pg-row-push') ? parseFloat(row.style.getPropertyValue('--pg-pad')) || 0 : parseFloat(getComputedStyle(row.cells[0]).paddingTop) || 0;
  row.classList.add('pg-row-push');
  row.style.setProperty('--pg-pad', `${base + delta}px`);
}
// Opens a gap of `delta` px inside a paragraph, before the line that starts `at` px below its top:
// a float shaped as a band across the paragraph pushes the lines it meets below it.
export function splitAt(el: HTMLElement, at: number, delta: number) {
  if (delta <= 0.5) return;
  const list = [...(bands.get(el) ?? []), { at: Math.max(0, at + 0.5), h: delta }].sort((a, b) => a.at - b.at);
  bands.set(el, list);
  const pts: string[] = [];
  for (const b of list) pts.push(`0 ${b.at}px`, `100% ${b.at}px`, `100% ${b.at + b.h}px`, `0 ${b.at + b.h}px`);
  const last = list[list.length - 1];
  el.classList.add('pg-split');
  el.style.setProperty('--pg-split-h', `${last.at + last.h}px`);
  el.style.setProperty('--pg-split-shape', `polygon(${pts.join(', ')})`);
  // A box round the paragraph opens where the page ends: its colour and sides are not drawn between the pages.
  const out = '-120px', far = 'calc(100% + 120px)', holes = list.flatMap((b) => [`${out} ${b.at}px`, `${far} ${b.at}px`, `${far} ${b.at + b.h}px`, `${out} ${b.at + b.h}px`, `${out} ${b.at}px`, `${out} ${out}`]);
  if (el.classList.contains('is-boxed') || el.style.borderStyle || el.style.backgroundColor) { el.classList.add('pg-split-box'); el.style.setProperty('--pg-split-open', `polygon(evenodd, ${out} ${out}, ${far} ${out}, ${far} ${far}, ${out} ${far}, ${out} ${out}, ${holes.join(', ')})`); }
}

// A table's heading rows drawn again at the top of a page: a copy of how they look now, with no
// editing parts. It sits over the page; the text underneath is unchanged.
export function headerCopy(table: HTMLTableElement, rows: HTMLTableRowElement[], scale: number): string {
  const out = document.createElement('table');
  const tcs = getComputedStyle(table);
  out.className = 'pg-repeat-table';
  out.style.cssText = `border-collapse:${tcs.borderCollapse};border-top:${tcs.borderTop};border-spacing:${tcs.borderSpacing};width:${table.getBoundingClientRect().width / scale}px;table-layout:fixed;margin:0;color:${tcs.color};font:${tcs.font}`;
  const body = out.createTBody();
  const keep = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top', 'border-right', 'border-bottom', 'border-left', 'background-color', 'color', 'font', 'text-align', 'vertical-align', 'line-height'];
  for (const r of rows) {
    const tr = body.insertRow();
    for (const c of [...r.cells]) {
      const cell = document.createElement(c.tagName.toLowerCase()) as HTMLTableCellElement;
      const cs = getComputedStyle(c);
      cell.colSpan = c.colSpan;
      cell.style.cssText = keep.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(';') + `;width:${c.getBoundingClientRect().width / scale}px;height:${c.getBoundingClientRect().height / scale}px;box-sizing:border-box`;
      const copy = c.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('button, .ProseMirror-widget, .column-resize-handle, .collaboration-cursor__caret, .collaboration-cursor__label, [data-no-print]').forEach((x) => x.remove());
      copy.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
      cell.innerHTML = copy.innerHTML;
      tr.append(cell);
    }
  }
  return out.outerHTML;
}
