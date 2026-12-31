import type { PointerEvent } from 'react';
import { settle } from './settle';

/** A row picked up by its handle and put down between two others, with a mouse, a pen or a finger: a line shows where.
    The arrow keys on the handle do the same (the caller's own). The page scrolls when the row is held near its top or foot. */
export function gripRow(e: PointerEvent<HTMLElement>, o: { row: HTMLElement; onto: () => HTMLElement[]; scroll?: HTMLElement | null; drop: (place: HTMLElement, after: boolean) => void; /** What holds the row once it is put down, when rows are told apart by their place. */ landed?: (place: HTMLElement, after: boolean) => HTMLElement | null }) {
  if (e.button !== 0) return;
  const grip = e.currentTarget, id = e.pointerId, finger = e.pointerType === 'touch', y0 = e.clientY, top0 = o.scroll?.scrollTop ?? 0;
  const k = o.row.getBoundingClientRect().height / (o.row.offsetHeight || 1) || 1; // it may stand on a page drawn smaller
  let on: HTMLElement | null = null, after = false, y = y0, moving = false, frame = 0;
  const mark = (el: HTMLElement | null) => { if (on && on !== el) on.removeAttribute('data-put'); on = el; if (el) el.setAttribute('data-put', after ? 'after' : 'before'); };
  const place = () => {
    o.row.style.transform = `translateY(${(y - y0 + ((o.scroll?.scrollTop ?? 0) - top0)) / k}px)`;
    let best: HTMLElement | null = null, near = Infinity;
    for (const el of o.onto()) { if (el === o.row) continue; const r = el.getBoundingClientRect(); for (const [edge, a] of [[r.top, false], [r.bottom, true]] as const) if (Math.abs(edge - y) < near) { near = Math.abs(edge - y); best = el; after = a; } }
    mark(best);
  };
  const tick = () => {
    const box = o.scroll?.getBoundingClientRect();
    if (box && o.scroll) { const by = y < box.top + 56 ? -10 : y > box.bottom - 56 ? 10 : 0; if (by) { o.scroll.scrollTop += by; place(); } }
    frame = requestAnimationFrame(tick);
  };
  const move = (m: globalThis.PointerEvent) => {
    if (m.pointerId !== id) return;
    y = m.clientY;
    if (!moving && Math.abs(y - y0) < 4) return;
    if (!moving) { moving = true; o.row.setAttribute('data-svy-held', ''); frame = requestAnimationFrame(tick); }
    place();
  };
  const end = (m?: globalThis.PointerEvent, put = false) => {
    if (m && m.pointerId !== id) return;
    cancelAnimationFrame(frame);
    grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', stop); document.removeEventListener('keydown', key, true);
    const at = o.row.getBoundingClientRect();
    o.row.style.transform = ''; o.row.removeAttribute('data-svy-held');
    const was = on, a = after; mark(null);
    if (!moving) return;
    if (put && was) settle(o.row, finger, at, () => o.drop(was, a), o.landed && (() => o.landed!(was, a)), k);
    else settle(o.row, finger, at, undefined, undefined, k);
  };
  const up = (m: globalThis.PointerEvent) => end(m, true), stop = (m: globalThis.PointerEvent) => end(m);
  const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); end(); } };
  grip.setPointerCapture(id);
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', stop); document.addEventListener('keydown', key, true);
}
