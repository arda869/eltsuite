import { useSyncExternalStore } from 'react';
const query = '(prefers-reduced-motion: reduce)';
/** Whether the person’s device asks for less movement. Then nothing moves and every change is simply there. */
export const useReducedMotion = () => useSyncExternalStore(f => { const m = window.matchMedia(query); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => window.matchMedia(query).matches, () => false);
