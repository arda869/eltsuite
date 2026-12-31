import type { KeyboardEvent } from 'react';

/** The arrow keys in a set of buttons that is announced as radio buttons: they go to the next one and choose it, as in
 *  the browser's own. Put it on the element with role="radiogroup". */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  const now = (e.target as HTMLElement).closest<HTMLElement>('[role=radio]');
  if (!step || !now || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled)')], at = all.indexOf(now);
  if (at < 0 || all.length < 2) return;
  e.preventDefault();
  e.stopPropagation();
  const next = all[(at + step + all.length) % all.length];
  next.focus();
  if (next.getAttribute('aria-checked') !== 'true') next.click();
}

/** Tab stops at one of them only: the chosen one, or the first when none is chosen. */
export const radioTab = (chosen: boolean, first: boolean, any: boolean) => (chosen || (first && !any) ? 0 : -1);
