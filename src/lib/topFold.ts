import { useSyncExternalStore } from 'react';

// The title and menus folded away over a file's tools, for more room (src/components/FoldTop.tsx).
// One choice for every app, kept on this device. src/identity.css does the folding, and only on a page that has
// the button to bring them back.
const KEY = 'll.topFolded';
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
let folded = read();
const listeners = new Set<() => void>();
const show = () => { if (folded) document.documentElement.dataset.topFolded = ''; else delete document.documentElement.dataset.topFolded; };
show();
export function setTopFolded(on: boolean) {
  if (on === folded) return;
  folded = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* for this visit only */ }
  show();
  listeners.forEach((f) => f());
}
export const useTopFolded = () => useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), () => folded);
