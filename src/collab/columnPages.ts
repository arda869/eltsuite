// Text in columns, in the editor's Pages view. A page's columns are filled one after the other, then the text goes on
// at the top of the next page, as on paper. The text is measured in one long column as wide as a real one, broken by the
// same rules as everywhere else (pagination.ts), and the breaks are drawn with CSS: a column break before a block, or an
// empty band across all the columns where a page ends. The shared text itself never changes. Blocks move whole.
import { paginate } from './pagination';
import { clearFlowOf, mapFlow, pushBlock } from './pageFlowDom';

type Span = { top: number; bottom: number };
export type Sheets = {
  /** A rectangle on the screen as places on the paper. */ at: (r: DOMRect) => Span;
  /** Where the text of a page starts and ends on the paper. */ page: (i: number) => Span;
  /** Which page a place on the paper is on. */ pageAt: (y: number) => number;
  /** A page starts with this block. */ starts: (i: number, block: Element) => void;
};
const MARKS = ['pg-col', 'pg-col-page', 'pg-col-end', 'pg-col-after'];
export function clearColumns(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>(MARKS.map((m) => '.' + m).join()).forEach((el) => { el.classList.remove(...MARKS); el.style.removeProperty('--pg-col-h'); if (!el.getAttribute('style')) el.removeAttribute('style'); if (!el.getAttribute('class')) el.removeAttribute('class'); });
}
// A section and a page break go across all the columns of the document.
const across = (el: Element) => el.matches('.doc-section, .doc-page-break');
const columnsOf = (section: HTMLElement) => Math.min(3, Math.max(1, Number(section.dataset.columns) || 1));
const topOf = (el: HTMLElement, s: Sheets) => s.at([...el.getClientRects()].find((r) => r.height > 1) ?? el.getBoundingClientRect()).top;
// Where the last of some blocks ends: a block split between two columns has a rectangle in each.
const endOf = (els: HTMLElement[], s: Sheets) => Math.max(...els.flatMap((el) => [...el.getClientRects()].map((r) => s.at(r).bottom)), 0);
const free = (el: Element, part: '::before' | '::after') => ['none', 'normal'].includes(getComputedStyle(el, part).content);

/** Blocks that follow each other in one set of columns. */
function layRun(host: HTMLElement, blocks: HTMLElement[], n: number, s: Sheets) {
  if (!blocks.length) return;
  const y0 = topOf(blocks[0], s), first = s.pageAt(y0);
  if (endOf(blocks, s) <= s.page(first).bottom + 0.5 && !blocks.some((b) => b.dataset.breakBefore === 'true')) return;
  const cs = getComputedStyle(host), pads = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0), gap = parseFloat(cs.columnGap) || 0;
  const wide = (host.clientWidth - pads - gap * (n - 1)) / n, look = host.getAttribute('style');
  host.style.setProperty('column-count', '1', 'important');
  host.style.setProperty('box-sizing', 'content-box', 'important');
  for (const p of ['width', 'min-width', 'max-width']) host.style.setProperty(p, `${wide}px`, 'important');
  const start = topOf(blocks[0], s), map = mapFlow(blocks, (r) => { const y = s.at(r); return { top: y.top - start, bottom: y.bottom - start }; }, { lines: false, rows: false });
  // Which column of which page each piece of the text is for.
  const slots: { page: number; col: number }[] = [];
  const cuts = paginate(map.total, (i, g) => {
    const last = slots[i - 1], next = !last ? { page: first, col: 0 } : (g >= 0 && map.gaps[g].forced) || last.col === n - 1 ? { page: last.page + 1, col: 0 } : { page: last.page, col: last.col + 1 };
    slots[i] = next;
    const p = s.page(next.page);
    return p.bottom - (next.page === first ? y0 : p.top);
  }, map.gaps);
  if (look === null) host.removeAttribute('style'); else host.setAttribute('style', look);
  let late = 0; // Something taller than a page moves the pages after it on.
  cuts.forEach((cut, i) => {
    const t = cut.gap >= 0 ? map.targets[cut.gap] : null, slot = slots[i + 1];
    if (!t || !slot) return;
    const el = t.el;
    if (slot.col) { el.classList.add('pg-col'); return; }
    const before = el.previousElementSibling as HTMLElement | null, on = free(el, '::before') || !before ? el : before;
    el.classList.add('pg-col-page');
    on.classList.add(on === el ? 'pg-col-end' : 'pg-col-after');
    on.style.setProperty('--pg-col-h', '0px');
    let page = slot.page + late;
    const y = topOf(el, s);
    while (y > s.page(page).top + 0.5 && s.pageAt(y - 1) >= page) { page++; late++; }
    s.starts(page, el);
    on.style.setProperty('--pg-col-h', `${Math.max(0, s.page(page).top - y)}px`);
  });
}

/** Something that goes across the columns: it moves to the next page when it has to, and its own columns are laid out. */
function layAcross(el: HTMLElement, s: Sheets) {
  const y = s.at(el.getBoundingClientRect()), page = s.pageAt(y.top), at = s.page(page), high = y.bottom - y.top, all = s.page(page + 1);
  const forced = el.matches('.doc-page-break, .doc-section[data-new-page]') && y.top > at.top + 2;
  if (forced || (y.bottom > at.bottom && (y.top >= at.bottom - 120 || high <= all.bottom - all.top))) { s.starts(page + 1, el); pushBlock(el, s.page(page + 1).top - y.top); }
  if (el.matches('.doc-section')) laySection(el, s);
}
function laySection(section: HTMLElement, s: Sheets) {
  layRun(section, ([...section.children] as HTMLElement[]).filter((c) => c.getClientRects().length), columnsOf(section), s);
}

/** A whole document in columns, from the top. */
export function layColumns(host: HTMLElement, blocks: HTMLElement[], n: number, s: Sheets) {
  let run: HTMLElement[] = [];
  const done = () => { layRun(host, run, n, s); run = []; };
  for (const b of blocks) if (across(b) || b.parentElement !== host) { done(); layAcross(b, s); } else run.push(b);
  done();
}

/** A document in one column: the sections with columns of their own that are longer than their page, and what follows. */
export function layLongSections(blocks: HTMLElement[], s: Sheets) {
  const from = blocks.findIndex((b) => { if (!b.matches('.doc-section') || columnsOf(b) < 2) return false; const y = s.at(b.getBoundingClientRect()); return y.bottom > s.page(s.pageAt(y.top)).bottom + 0.5; });
  if (from < 0) return;
  // A long section starts where the text before it ends, unless it starts a page.
  for (const b of blocks.slice(from)) {
    clearFlowOf(b);
    b.querySelectorAll<HTMLElement>('.pg-push, .pg-row-push, .pg-split').forEach(clearFlowOf);
    layAcross(b, s);
  }
}
