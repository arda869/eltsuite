import { useSyncExternalStore } from 'react';
import { T } from './motion';

// The title and menus folded away over a file's tools, for more room (src/components/FoldTop.tsx).
// One choice for every app, kept on this device. src/identity.css does the folding, and only on a page that has
// the button to bring them back. While it moves the page has data-top-moving: a page that opens folded doesn't move.
const KEY = 'll.topFolded';
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
let folded = read(), moving = 0;
const listeners = new Set<() => void>();
const show = () => { if (folded) document.documentElement.dataset.topFolded = ''; else delete document.documentElement.dataset.topFolded; };
show();
export function setTopFolded(on: boolean) {
  if (on === folded) return;
  folded = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* for this visit only */ }
  // Pressed again on its way, it turns back from where it is, so the mark stays until the last move is over.
  document.documentElement.dataset.topMoving = '';
  window.clearTimeout(moving);
  moving = window.setTimeout(() => { delete document.documentElement.dataset.topMoving; }, T.pane + 60);
  show();
  listeners.forEach((f) => f());
}
export const useTopFolded = () => useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), () => folded);
