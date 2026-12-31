// Moving the keyboard's place for somebody who used the mouse or a finger: the place moves, but no ring is drawn round
// it until a key is pressed (`[data-quiet-focus]` in src/ai/inPlace/inPlace.css).
let keys = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => { keys = true; document.querySelector('[data-quiet-focus]')?.removeAttribute('data-quiet-focus'); }, true);
  window.addEventListener('pointerdown', () => { keys = false; }, true);
}
export function quietFocus(el: HTMLElement | null | undefined) {
  if (!el) return;
  if (!keys) { el.setAttribute('data-quiet-focus', ''); el.addEventListener('blur', () => el.removeAttribute('data-quiet-focus'), { once: true }); }
  el.focus({ preventScroll: true });
}
