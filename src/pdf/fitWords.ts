import { useEffect, type RefObject } from 'react';

// How large the words in an answer box on a PDF's page are (AnswerField.tsx, and the teacher's gap in the editor).

export const BOX_W = 1280;
const SMALLEST = 0.72, GROWN = ['--ans-w', '--ans-h', '--ans-x'];
/** Makes the words in `el` as large as their box allows, and the box larger where they are still too long for it. */
export function fitWords(el: HTMLElement, size: number) {
  // A wrong answer gives way to the right one beside it, so its own words are looked at too.
  const whole = (e: Element) => e.scrollWidth <= e.clientWidth + 1, fits = () => whole(el) && el.scrollHeight <= el.clientHeight + 1 && [...el.querySelectorAll('.ans, .gap-in')].every(whole);
  const box = el.closest<HTMLElement>('.pdf-box'), page = el.closest<HTMLElement>('.pdf-stack');
  let at = 1;
  el.style.fontSize = `${size}px`;
  el.classList.remove('long');
  for (const k of GROWN) box?.style.removeProperty(k);
  while (!fits() && at > SMALLEST) { at = Math.max(SMALLEST, at - 0.04); el.style.fontSize = `${size * at}px`; }
  if (fits() || !box || !page || !box.offsetWidth) return;
  // In the box's own pixels: how much of the page there is on each side of it.
  const b = box.getBoundingClientRect(), p = page.getBoundingClientRect(), k = b.width / box.offsetWidth, right = (p.right - b.left) / k - 12, left = (b.left - p.left) / k - 12;
  const wide = box.offsetWidth, high = box.offsetHeight, grow = (w: number, h: number) => { box.style.setProperty('--ans-w', `${w}px`); box.style.setProperty('--ans-h', `${h}px`); };
  let w = wide;
  if (!el.classList.contains('tall')) {
    const need = Math.ceil([...el.children].reduce((n, c) => n + c.scrollWidth + size, 0) || el.scrollWidth) + size;
    w = Math.max(wide, Math.min(need, right + Math.max(0, left), BOX_W * 0.7));
    if (w > right) box.style.setProperty('--ans-x', `${right - w}px`);
  }
  grow(w, high);
  el.classList.add('long');
  if (el instanceof HTMLInputElement) return;
  grow(w, Math.max(high, Math.min(el.scrollHeight + 4, (p.bottom - b.top) / k - 12)));
}
export function unfitWords(el: HTMLElement) {
  el.style.removeProperty('font-size');
  el.classList.remove('long');
  for (const k of GROWN) el.closest<HTMLElement>('.pdf-box')?.style.removeProperty(k);
}
/** The same for the teacher's answers in a gap drawn on a PDF's page, in the editor and so on the teacher's copy. Elsewhere it does nothing. */
export function useFitGap(ref: RefObject<HTMLElement | null>, watch: string) {
  useEffect(() => {
    let on = true, drawn = '';
    const placed = () => ref.current?.closest<HTMLElement>('.pdf-box.is-answer') ?? null, sizeOf = (b: HTMLElement) => b.style.width + b.style.height + b.style.fontSize;
    const fit = () => { const el = ref.current, box = placed(); if (!el || !box) return; drawn = sizeOf(box); unfitWords(el); fitWords(el, parseFloat(getComputedStyle(box).fontSize) || 16); };
    // Its box is on the page a moment after it is drawn. Fitted again when the teacher makes the box another size.
    const seen = new MutationObserver(() => { const box = placed(); if (box && sizeOf(box) !== drawn) fit(); });
    const raf = requestAnimationFrame(() => { const box = placed(); fit(); if (box) seen.observe(box, { attributeFilter: ['style'] }); });
    void document.fonts?.ready.then(() => on && fit());
    return () => { on = false; cancelAnimationFrame(raf); seen.disconnect(); if (ref.current) unfitWords(ref.current); };
  }, [watch]); // eslint-disable-line react-hooks/exhaustive-deps
}
