import { useEffect, useRef, useState } from 'react';
import { formatNumber, type NumberFormat } from '../running';

// Which page a thing is on, in the Pages view. The page itself says when its pages have been laid out (pages.tsx), and
// carries how tall a page is and how its numbers look; contents, indexes and cross-references read it from there.
export const PAGED = 'cd-paged';
export const pageNumber = (page: number, first: number, format?: NumberFormat) => formatNumber(page + first, format);
/** The page an element is on, from 0. Null in a pageless document. */
export function pageOf(el: Element | null | undefined): number | null {
  const paper = el?.closest<HTMLElement>('.pg-paper'), stride = Number(paper?.dataset.stride);
  if (!paper || !stride) return null;
  const r = [...el!.getClientRects()].find((x) => x.height > 0) ?? el!.getBoundingClientRect(), scale = Number.parseFloat(getComputedStyle(paper).zoom) || 1;
  return Math.max(0, Math.floor((r.top + 1 - paper.getBoundingClientRect().top) / scale / stride));
}
export function pageLabel(el: Element | null | undefined, page = pageOf(el)): string | null {
  const paper = el?.closest<HTMLElement>('.pg-paper');
  return page === null || !paper ? null : pageNumber(page, Number(paper.dataset.first) || 0, (paper.dataset.format as NumberFormat) || 'n');
}
/** Reads something from the laid-out pages, again each time they change. */
export function usePaged<T>(read: () => T, deps: unknown[]): T {
  const [v, setV] = useState<T>(read), now = useRef(read), last = useRef(JSON.stringify(v));
  now.current = read;
  useEffect(() => {
    const look = () => { const next = now.current(), key = JSON.stringify(next); if (key !== last.current) { last.current = key; setV(next); } };
    look();
    window.addEventListener(PAGED, look);
    return () => window.removeEventListener(PAGED, look);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

// On paper the text holds a place for each number, filled in once the pages are laid out. Different numbers can move the
// text, so it is laid out again until they agree.
export const pageHole = (keys: string[]) => (keys.length ? `<span class="pg-no" data-pages-for="${keys.join(' ')}">0</span>` : '');
export const hasHoles = (root: ParentNode) => !!root.querySelector('[data-pages-for]');
/** Fills the places in; true when any changed. `list` writes several pages as one list (refs.ts pageList). */
export function fillPages(root: ParentNode, page: (el: Element) => number | null, list: (pages: number[]) => string): boolean {
  let changed = false;
  root.querySelectorAll<HTMLElement>('[data-pages-for]').forEach((hole) => {
    const pages = hole.dataset.pagesFor!.split(' ').flatMap((k) => { const el = root.querySelector(`[data-ref-id="${k}"]`), p = el && page(el); return p === null || p === undefined ? [] : [p]; });
    const text = list(pages);
    if (hole.textContent !== text) { hole.textContent = text; changed = true; }
  });
  return changed;
}
