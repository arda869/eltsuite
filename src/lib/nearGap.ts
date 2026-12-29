import type { MouseEvent } from 'react';

const GAPS = '.gap-input:not(:disabled), .drop-slot:not(:disabled)', TAKEN = 'button, a, input, textarea, select, label, audio, video, summary, [contenteditable="true"], [role="button"], [role="slider"], [draggable="true"]';

/** A finger on a question's number, or a little beside its gap, opens the gap: every gap has 44 px to press, drawn as
 *  small as the sentence needs. What the finger is really on always comes first, and between two gaps the nearest one wins. */
export function openNearGap(e: MouseEvent<HTMLElement>) {
  const on = e.target as Element;
  if (on.closest(TAKEN) || String(getSelection() ?? '')) return;
  const own = on.closest('.q-num')?.closest('[data-qid]')?.querySelector<HTMLElement>(GAPS);
  let best: HTMLElement | null = own ?? null, near = Infinity;
  if (!own) for (const gap of e.currentTarget.querySelectorAll<HTMLElement>(GAPS)) {
    const r = gap.getBoundingClientRect(), dx = Math.max(r.left - e.clientX, e.clientX - r.right, 0), dy = Math.max(r.top - e.clientY, e.clientY - r.bottom, 0);
    if (dx > Math.max(8, (44 - r.width) / 2) || dy > Math.max(0, (44 - r.height) / 2)) continue;
    if (dx + dy < near) { near = dx + dy; best = gap; }
  }
  if (best?.matches('input')) best.focus(); else best?.click();
}
