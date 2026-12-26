import type { KeyboardEvent } from 'react';

// Tab in a task goes from one answer line to the next. The numbers between them are buttons (“look at this again”), and
// a word typed on one was lost. They are still in reach: Tab stops at the first one and at any beside other questions,
// and the arrow keys go from number to number.
const STOPS = 'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';
const field = (el: Element) => el.matches('input:not([type]), input[type="text"], textarea');
const flag = (el: Element) => el.classList.contains('flag-btn');

export function gapKeys(e: KeyboardEvent<HTMLElement>) {
  const at = e.target as HTMLElement, arrow = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0;
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing || !(e.key === 'Tab' ? field(at) : arrow && flag(at))) return;
  const task = e.currentTarget.closest('.task-columns') ?? e.currentTarget;
  const stops = [...task.querySelectorAll<HTMLElement>(STOPS)].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0);
  const way = e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : arrow;
  let to = stops.indexOf(at) + way;
  if (e.key === 'Tab') {
    if (!stops[to] || !flag(stops[to])) return;
    while (stops[to] && flag(stops[to])) to += way;
    if (!stops[to] || !field(stops[to])) return;
  } else while (stops[to] && !flag(stops[to])) to += way;
  if (!stops[to]) return;
  e.preventDefault();
  stops[to].focus();
  if (e.key === 'Tab' && stops[to] instanceof HTMLInputElement) (stops[to] as HTMLInputElement).select();
}
