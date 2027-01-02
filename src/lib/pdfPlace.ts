import { useEffect, useRef } from 'react';

// Follow me in a lesson with a PDF: the page the teacher has in view, in the live state, and learners' own PDFs going
// there. Between two of the teacher's moves a learner can look anywhere, and one who is writing stays where they are.

/** `n`: which PDF in the task · `page`: its page, from 0 · `y`: how far down that page, 0 to 1, the middle of the view is. */
export type PdfPlace = { taskId: string; n: number; page: number; y: number };

const STACKS = '.frame-body .pdf-stack', PAGES = '.pdf-pagewrap';
const stacks = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(STACKS)].filter((s) => s.offsetWidth > 0);
const moves = (e: HTMLElement) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY);
/** What moves the PDF, and what of it is in view. */
function viewOf(stack: HTMLElement): { el: HTMLElement | null; top: number; bottom: number } {
  let el = stack.parentElement;
  while (el && !moves(el)) el = el.parentElement;
  if (!el || el === document.documentElement || el === document.body) return { el: null, top: 0, bottom: window.innerHeight };
  const r = el.getBoundingClientRect();
  return { el, top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom) };
}
/** The place at the middle of what is in view. */
export function placeIn(pages: { top: number; bottom: number }[], middle: number): { page: number; y: number } | null {
  if (!pages.length || middle < pages[0].top || middle > pages[pages.length - 1].bottom) return null;
  const page = Math.max(0, pages.findIndex((p) => middle <= p.bottom)), p = pages[page];
  return { page, y: Math.round(Math.max(0, Math.min(1, (middle - p.top) / Math.max(1, p.bottom - p.top))) * 100) / 100 };
}
/** A move small enough to leave everybody where they are. */
export const samePlace = (a: PdfPlace | null | undefined, b: PdfPlace | null | undefined) => !!a && !!b && a.taskId === b.taskId && a.n === b.n && a.page === b.page && Math.abs(a.y - b.y) < 0.08;

/** The teacher's side: says where the PDF is once it has stopped moving. */
export function useLeadPdf(on: boolean, taskId: string | null | undefined, last: PdfPlace | null | undefined, say: (p: PdfPlace) => void) {
  const now = useRef({ last, say }), sent = useRef<PdfPlace | null>(null);
  now.current = { last, say };
  useEffect(() => {
    if (!on || !taskId) return;
    let t = 0;
    const look = () => {
      for (const [n, s] of stacks(document).entries()) {
        const v = viewOf(s), at = placeIn([...s.querySelectorAll(PAGES)].map((p) => p.getBoundingClientRect()), (v.top + v.bottom) / 2);
        if (!at) continue;
        const place = { taskId, n, ...at };
        if (!samePlace(place, sent.current ?? now.current.last)) { sent.current = place; now.current.say(place); }
        return;
      }
    };
    // Only what the teacher moved: a page that comes up by itself says nothing.
    const moved = (e: Event) => { const el = e.target as Node; if (!stacks(document).some((s) => el === document || el.contains(s))) return; window.clearTimeout(t); t = window.setTimeout(look, 350); };
    document.addEventListener('scroll', moved, { capture: true, passive: true });
    return () => { window.clearTimeout(t); document.removeEventListener('scroll', moved, true); sent.current = null; };
  }, [on, taskId]);
}

const writing = () => !!(document.activeElement as HTMLElement | null)?.closest('input, textarea, [contenteditable="true"]');
/** The learner's side: goes to the teacher's place when it changes, and when the PDF is first there. */
export function useFollowPdf(on: boolean, taskId: string | null | undefined, place: PdfPlace | null | undefined) {
  const key = on && place && place.taskId === taskId ? `${place.n}:${place.page}:${place.y}` : '';
  useEffect(() => {
    if (!key || !place) return;
    let t = 0, tries = 0;
    const go = () => {
      const s = stacks(document)[place.n], page = s?.querySelectorAll<HTMLElement>(PAGES)[place.page];
      if (!s || !page || page.offsetHeight < 20) { if (tries++ < 60) t = window.setTimeout(go, 250); return; }
      if (writing()) return;
      const r = page.getBoundingClientRect(), v = viewOf(s), by = r.top + r.height * place.y - (v.top + v.bottom) / 2;
      if (Math.abs(by) < 8) return;
      (v.el ?? window).scrollBy({ top: by, behavior: tries || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    go();
    return () => window.clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
