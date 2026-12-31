import type { KeyboardEvent, MouseEvent, RefObject } from 'react';

/** What every window that makes something does with keys and clicks. `space`: what the space bar does outside a control. */
export const makeKeys = (box: RefObject<HTMLElement | null>, space?: () => void) => ({
  // The second click of a double click never spends: the button may already be asking for something else.
  onClickCapture: (e: MouseEvent) => { if (e.detail > 1 && (e.target as Element).closest('.ai-button')) { e.preventDefault(); e.stopPropagation(); } },
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); box.current?.querySelector<HTMLButtonElement>('.mks-main:not(:disabled)')?.click(); }
    if (e.key === ' ' && space && !(e.target as Element).closest('button, input, textarea, select, a, [role="slider"]')) { e.preventDefault(); space(); }
  },
});
