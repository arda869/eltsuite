import type { KeyboardEvent, SyntheticEvent } from 'react';
import { byTouch } from './touch';

// Tab in a task goes from one answer line to the next. The numbers between them are buttons (“look at this again”), and
// a word typed on one was lost. They are still in reach: Tab stops at the first one and at any beside other questions,
// and the arrow keys go from number to number.
const STOPS = 'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';
const field = (el: Element) => el.matches('input:not([type]), input[type="text"], textarea');
const flag = (el: Element) => el.classList.contains('flag-btn');

// Enter goes to the next gap, and on the last one the phone's keyboard closes. Its Enter key says so beforehand.
const gap = (el: Element) => el.matches('.gap-input, .lg-slot');
/** The gap after this one: a word with a line for each letter is one gap. */
function nextGap(at: HTMLElement, task: Element) {
  const all = [...task.querySelectorAll<HTMLInputElement>('.gap-input, .lg-slot')].filter((el) => !el.disabled && el.getClientRects().length > 0), word = at.closest('.lg');
  return all.slice(all.indexOf(at as HTMLInputElement) + 1).find((el) => !word || !word.contains(el));
}
const taskOf = (el: Element) => el.closest('.task-columns') ?? el.closest('.task-body') ?? el;
export function gapHint(e: SyntheticEvent<HTMLElement>) {
  const at = e.target as HTMLElement;
  if (at instanceof HTMLInputElement && gap(at)) at.enterKeyHint = nextGap(at, taskOf(e.currentTarget)) ? 'next' : 'done';
}

export function gapKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.key === 'Enter' && !e.defaultPrevented && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.nativeEvent.isComposing && gap(e.target as Element)) {
    const at = e.target as HTMLInputElement, to = nextGap(at, taskOf(e.currentTarget));
    if (to) { e.preventDefault(); to.focus(); to.select(); } else if (byTouch()) at.blur();
    return;
  }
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
