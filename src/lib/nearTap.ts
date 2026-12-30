import type { MouseEvent } from 'react';

// A finger is wider than a gap in a line of text. A tap in the task that lands on nothing, but close to something to
// answer, is a tap on that: a gap gets the cursor, and a button, a word or a choice is pressed. Nothing on the page moves.
const REACH = 14;
const ANSWERS = 'input:not([type=hidden], [type=file]), textarea, select, button, [role="button"], [role="radio"], [role="checkbox"], [contenteditable="true"]';

/** How far a point is from a box: 0 inside it. */
export const awayFrom = (x: number, y: number, r: { left: number; right: number; top: number; bottom: number }) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

export function nearTap(e: MouseEvent<HTMLElement>) {
  const on = e.target as Element;
  if (on.closest(`${ANSWERS}, a[href], label, summary, img, svg, canvas, video, audio, [tabindex]:not([tabindex="-1"])`) || String(window.getSelection() ?? '')) return;
  let best: HTMLElement | null = null, least = REACH + 0.01;
  for (const el of e.currentTarget.querySelectorAll<HTMLElement>(ANSWERS)) {
    if ((el as HTMLInputElement).disabled) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    const d = awayFrom(e.clientX, e.clientY, r);
    if (d < least) { least = d; best = el; }
  }
  if (!best) return;
  best.focus({ preventScroll: true });
  if (!best.matches('textarea, [contenteditable="true"], input:not([type=radio], [type=checkbox], [type=button])')) best.click();
}
