import type { Moving } from './engine.js';

// Waiting for the person, Schwa follows the pointer with its eyes. It looks pleased, once, when the pointer comes to the
// button it waits for. When the pointer has been still for a while it looks at that button, then at the person.
// It looks at what has the focus for someone on the keyboard, and at where a finger last touched.

const STILL = 4000, HINT = 1200;
const middle = (el: Element) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; };

/** `wants`: the buttons it waits for, the likeliest first. Nothing runs between two moves of the pointer. */
export function follow(s: Moving, wants: () => Element[], { less = false, still = STILL } = {}) {
  const at = (el?: Element) => { if (el) s.look(...middle(el)); };
  if (less) { at(wants()[0]); return { aim: () => at(wants()[0]), stop: () => {} }; } // still eyes, on the button
  let timer = 0, moved = 0, pleased: Element | null = null;
  const later = (then: () => void, ms: number) => { window.clearTimeout(timer); timer = document.hidden ? 0 : window.setTimeout(then, ms); };
  const hint = () => { const el = wants()[0]; if (!el) return void s.look(); at(el); later(() => s.look(), HINT); };
  // The move only says where to; Schwa’s own frame takes the eyes there.
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const x = e.clientX, y = e.clientY;
    moved = Date.now();
    s.look(x, y);
    const all = wants(), on = all.some((el) => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    if (on && pleased !== all[0] && s.please()) pleased = all[0];
    later(hint, still);
  };
  const touch = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; s.look(e.clientX, e.clientY); later(hint, 900); };
  const focus = (e: FocusEvent) => { const el = e.target as Element; if (Date.now() - moved < 200 || !el.matches?.(':focus-visible')) return; at(el); later(hint, still); };
  const seen = () => { if (document.hidden) window.clearTimeout(timer); else later(hint, still); };
  window.addEventListener('pointermove', move, { passive: true }); window.addEventListener('pointerdown', touch, { passive: true, capture: true }); document.addEventListener('focusin', focus); document.addEventListener('visibilitychange', seen);
  later(hint, still);
  return { aim: () => {}, stop: () => {
    window.clearTimeout(timer);
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', touch, { capture: true }); document.removeEventListener('focusin', focus); document.removeEventListener('visibilitychange', seen);
  } };
}
