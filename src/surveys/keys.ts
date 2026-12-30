import type { KeyboardEvent } from 'react';
/** The arrow keys on a handle move what it holds. */
export const moveKeys = (move: (way: -1 | 1) => void) => (e: KeyboardEvent) => { const way = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0; if (!way) return; e.preventDefault(); move(way); };
