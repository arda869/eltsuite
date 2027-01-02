import { useLayoutEffect, type RefObject } from 'react';
import { lessMotion } from './motion';
import { onPhone } from './useMedia';

// Menus, windows and notices close with a short fade (src/motion.css, --t-leave). The real one goes at
// once, exactly as before: its keys, its focus and what is under it never wait. What fades is a picture of
// it that nobody can click, reach or hear, and the next key, press, file dragged in or thing that opens takes that away.

let shown = 0;
const pictures = new Set<HTMLElement>();
const clear = () => { for (const p of [...pictures]) { pictures.delete(p); p.remove(); } };
if (typeof window !== 'undefined') for (const type of ['keydown', 'pointerdown', 'dragenter', 'drop'] as const) window.addEventListener(type, clear, true);

// A phone's sheet went under a finger. The second of two quick taps on it would land on what it covered (the bar at the bottom,
// a button of the page), so for the time of a double tap nothing there takes one. Only a tap in the same place, after one on
// the very sheet that has gone: a tap somewhere else, a swipe or a scroll goes on as ever, and so does a sheet that is still on its way down, which can be caught as before.
const TWICE = 600;
const SAME = 24; // px: two taps of one finger land closer than this, and the button beside it starts further away
const SHEETS = '.pho-over, .wn-back, .ctx-sheet, .ctx-scrim';
const sheetAt = (e: Event) => (e.target as Element).closest?.(SHEETS) ?? null;
let first: { x: number; y: number; sheet: Element } | null = null; // the last press, when it was on a sheet
let gone: number | undefined, second = false;
let onSheet: Element | null = null; // the press itself can come just before the sheet is gone, and its click after
/** What was open when the sheet closed. Anything newer takes taps at once. */
const under = new WeakSet<Element>();
const over = (e: Event) => { const top = sheetAt(e); return !!top && !under.has(top); };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => {
    const sheet = sheetAt(e), same = !!first && Math.hypot(e.clientX - first.x, e.clientY - first.y) < SAME;
    second = same && gone !== undefined && !first!.sheet.isConnected; onSheet = same ? sheet : null;
    first = sheet && { x: e.clientX, y: e.clientY, sheet };
  }, true);
  for (const type of ['mousedown', 'click'] as const) window.addEventListener(type, (e) => {
    if (!(second || (onSheet && !onSheet.isConnected && onPhone())) || !e.isTrusted || over(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (type === 'click') { second = false; onSheet = null; }
  }, true);
}
/** The phone's Back was pressed (backStep.ts): no double tap has that in the middle, so the next tap is a new one wherever it lands. */
export function tapIsOver() { first = null; onSheet = null; second = false; }
export const sheetsOpen = () => [...document.querySelectorAll('.pho-over, .wn-back')];
export function noTapThrough(below = sheetsOpen()) {
  for (const el of below) under.add(el);
  window.clearTimeout(gone); gone = window.setTimeout(() => { gone = undefined; }, TWICE);
}

// `data-at-once` on something: it goes without a fade. The rest load or play again when copied, or are too long to copy for a fade.
const NOT = 'iframe, video, audio, object, embed';
const MOST = 1500;

type At = Map<Element, [number, number]>;
function pictureOf(el: HTMLElement, scrolled: At): { copy: HTMLElement; settle: () => void } | null {
  if (lessMotion() || el.dataset.atOnce !== undefined || el.querySelector(NOT) || el.getElementsByTagName('*').length > MOST) return null;
  const copy = el.cloneNode(true) as HTMLElement;
  const from = [el, ...el.querySelectorAll<HTMLElement>('*')], to = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  from.forEach((a, i) => {
    const b = to[i];
    if (a instanceof HTMLInputElement && a.type !== 'file') { (b as HTMLInputElement).value = a.value; (b as HTMLInputElement).checked = a.checked; }
    else if (a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) (b as HTMLSelectElement).value = a.value;
    else if (a instanceof HTMLCanvasElement && a.width && a.height) (b as HTMLCanvasElement).getContext('2d')?.drawImage(a, 0, 0);
    // A name would join it to a group of radio buttons still on the page; an id would be found in place of the real one,
    // and so would a button that says it has a menu, or a file that can be chosen.
    for (const x of ['name', 'id', 'aria-expanded', 'aria-haspopup', 'aria-controls', 'data-sel', 'data-win']) b.removeAttribute(x);
  });
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.dataset.leaving = '';
  const settle = () => from.forEach((a, i) => { const at = scrolled.get(a); if (at) [to[i].scrollTop, to[i].scrollLeft] = at; });
  return { copy, settle };
}

/** Call just before `el` is taken away among other things that will close up behind it: it fades where it stood. */
export function leaveHere(el: HTMLElement | null, host = el?.parentElement) {
  if (!el || !host) return;
  const scrolled: At = new Map();
  for (const a of [el, ...el.querySelectorAll('*')]) if (a.scrollTop || a.scrollLeft) scrolled.set(a, [a.scrollTop, a.scrollLeft]);
  leaveFrom(el, el.getBoundingClientRect(), host, scrolled);
}
/** The same for one already gone, from the place it had. */
export function leaveFrom(el: HTMLElement, at: DOMRect, host: Element, scrolled: At = new Map()) {
  const picture = pictureOf(el, scrolled);
  if (!picture) return;
  const { style } = picture.copy;
  Object.assign(style, { position: 'fixed', inset: 'auto', left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', height: at.height + 'px', margin: '0', boxSizing: 'border-box' });
  put(picture, host);
}
/** For something that says to wait: it fades as what was waited for takes its place, which is there at once. */
export function useFadeAway(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current, host = el?.parentElement;
    if (!el || !host) return;
    // Where it stands, told by the browser once it is on the screen: asking for it here would lay the whole page out first.
    let at: DOMRect | null = null;
    const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((x) => { at = x[x.length - 1].boundingClientRect as DOMRect; }) : null;
    seen?.observe(el);
    return () => (seen?.disconnect(), queueMicrotask(() => { if (at && !el.isConnected && host.isConnected && !host.closest('.ProseMirror, [data-still]')) leaveFrom(el, at, host); }));
  }, [ref]);
}
function put({ copy, settle }: { copy: HTMLElement; settle: () => void }, host: Element) {
  host.append(copy);
  settle();
  pictures.add(copy);
  const done = () => { pictures.delete(copy); copy.remove(); };
  copy.addEventListener('animationend', done, { once: true });
  window.setTimeout(done, 600);
}

/** What is in `ref` fades as it goes, when `open` stops being so or its part of the page is taken away.
 * `beside`: it takes nobody's place (a notice), so what is closing as it comes still fades. */
export function useLeaving(ref: RefObject<HTMLElement | null>, open: unknown, beside = false) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (!beside) { clear(); shown += 1; }
    const host = el.parentElement, sheet = onPhone() && el.matches('.pho-over, .wn-back');
    // Once it has gone it no longer says how far it was scrolled.
    const scrolled: At = new Map();
    const scroll = (e: Event) => { if (e.target instanceof Element) scrolled.set(e.target, [e.target.scrollTop, e.target.scrollLeft]); };
    el.addEventListener('scroll', scroll, { capture: true, passive: true });
    return () => {
      el.removeEventListener('scroll', scroll, true);
      if (!host || host.closest('.ProseMirror')) return;
      const at = shown;
      queueMicrotask(() => {
        // Still there (only its contents changed), its page has gone too, or something else opened in its place.
        if (el.isConnected || !host.isConnected || (!beside && shown !== at)) return;
        if (sheet) noTapThrough();
        const picture = pictureOf(el, scrolled);
        if (!picture) return;
        put(picture, host);
        // One that takes up room among other things would move them.
        if (!beside && !['fixed', 'absolute'].includes(getComputedStyle(picture.copy).position)) { pictures.delete(picture.copy); picture.copy.remove(); }
      });
    };
  }, [open, ref, beside]);
}
