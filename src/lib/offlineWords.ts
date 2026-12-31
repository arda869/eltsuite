import { useEffect, useSyncExternalStore } from 'react';
import { auth } from './firebase';
import { onDevice } from './onDevice';

// What the page says while the device is offline (ConnectionBanner.tsx). It only promises what is true: somebody who is
// signed in, in a tab with its cache on the device, has their work there. In a live lesson the page has words of its own.
export const KEPT = 'Your work is saved on this device.';
export const LIVE_TEACHER = 'You’re offline, so your class can’t see what you change now. Check your connection. The lesson goes on when you’re back online.';
export const liveLearner = (kept: boolean) => `No internet. You can’t see what your teacher does now. Check your internet.${kept ? ' Your answers are saved on this device.' : ''}`;

// Recordings and videos say themselves where the work is; a call, a game and the pages before sign-in keep none.
const ELSEWHERE = /^\/(media\/(recording|video|together)|call|camera|join|lesson-join|g|game|quiz|play|p|r|signin|auth|contact|survey|dashboard)(\/|$)/;
export const workIsKept = (path = window.location.pathname) => onDevice.kept && !!auth.currentUser && !ELSEWHERE.test(path);
export const plainWords = (kept: boolean) => `You’re offline. ${kept ? KEPT : 'Check your connection.'}`;

let words = '';
const heard = new Set<() => void>();
const put = (w: string) => { words = w; heard.forEach((f) => f()); };
/** The page's own words for being offline, while it has some. */
export function useOfflineWords(own: string | false | null | undefined) {
  useEffect(() => {
    if (!own) return;
    put(own);
    return () => { if (words === own) put(''); };
  }, [own]);
}
export const usePageWords = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => words);
