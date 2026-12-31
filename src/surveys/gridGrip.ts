import type { PointerEvent } from 'react';
import { settle } from './settle';

/** A block of a dashboard picked up and put down before or after another one, with a mouse, a pen or a finger. By its handle it
 *  moves at once; held anywhere else with a finger (`hold`), after a moment. A line shows where it goes. */
export function gripBlock(e: PointerEvent<HTMLElement>, o: { block: HTMLElement; scroll: HTMLElement | null; hold?: boolean; onHeld?: () => void; drop: (onto: HTMLElement, after: boolean) => void }) {
  if (e.button !== 0) return;
  const id = e.pointerId, finger = e.pointerType === 'touch', x0 = e.clientX, y0 = e.clientY, grid = o.block.parentElement!;
  let x = x0, y = y0, on: HTMLElement | null = null, after = false, moving = false, frame = 0, timer = 0, top0 = o.scroll?.scrollTop ?? 0;
  const mark = (el: HTMLElement | null, way = '') => { if (on && on !== el) { on.removeAttribute('data-put'); on.removeAttribute('data-lay'); } on = el; if (el) { el.setAttribute('data-put', after ? 'after' : 'before'); el.setAttribute('data-lay', way); } };
  const place = () => {
    o.block.style.transform = `translate(${x - x0}px, ${y - y0 + ((o.scroll?.scrollTop ?? 0) - top0)}px)`;
    let best: HTMLElement | null = null, near = Infinity;
    for (const el of grid.querySelectorAll<HTMLElement>(':scope > .dsh-block')) { if (el === o.block) continue; const r = el.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = Math.hypot(dx, dy); if (d < near) { near = d; best = el; } }
    if (!best) return mark(null);
    // A block as wide as the page has others over and under it, not beside it.
    const r = best.getBoundingClientRect(), row = r.width > grid.clientWidth * .9;
    after = row ? y > r.top + r.height / 2 : x > r.left + r.width / 2; mark(best, row ? 'row' : 'side');
  };
  const tick = () => { const box = o.scroll?.getBoundingClientRect(); if (box && o.scroll) { const by = y < box.top + 56 ? -10 : y > box.bottom - 56 ? 10 : 0; if (by) { o.scroll.scrollTop += by; place(); } } frame = requestAnimationFrame(tick); };
  const begin = () => { moving = true; top0 = o.scroll?.scrollTop ?? 0; o.block.setAttribute('data-svy-held', ''); grid.setAttribute('data-moving', ''); o.onHeld?.(); frame = requestAnimationFrame(tick); place(); };
  const still = (t: TouchEvent) => { if (moving && t.cancelable) t.preventDefault(); };
  const move = (m: globalThis.PointerEvent) => {
    if (m.pointerId !== id) return;
    x = m.clientX; y = m.clientY;
    if (!moving && o.hold) { if (Math.hypot(x - x0, y - y0) > 8) end(); return; }
    if (!moving && Math.hypot(x - x0, y - y0) < 4) return;
    if (!moving) begin(); else place();
  };
  function end(put = false) {
    window.clearTimeout(timer); cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); document.removeEventListener('keydown', key, true); o.block.removeEventListener('touchmove', still);
    const at = o.block.getBoundingClientRect(), a = after;
    o.block.style.transform = ''; o.block.removeAttribute('data-svy-held'); grid.removeAttribute('data-moving');
    const was = on; mark(null);
    if (moving) settle(o.block, finger, at, put && was ? () => o.drop(was, a) : undefined);
  }
  const stop = (m: globalThis.PointerEvent) => { if (m.pointerId === id) end(); };
  const up = (m: globalThis.PointerEvent) => { if (m.pointerId === id) end(true); };
  const key = (k: KeyboardEvent) => { if (k.key === 'Escape' && moving) { k.stopPropagation(); end(); } };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop); document.addEventListener('keydown', key, true); o.block.addEventListener('touchmove', still, { passive: false });
  if (o.hold) timer = window.setTimeout(begin, 380);
}
