import { useEffect, useReducer, useSyncExternalStore } from 'react';
import { serverNow } from './serverTime';
import type { Manifest } from './archive';

// A sound that is in a lesson before it is up. Its record says so (`coming`) until the sound itself takes its place, so
// nobody reads that it has gone. Here: the ones this tab is sending, for the player.
type Sending = { failed: boolean; again: () => void };
const sending = new Map<string, Sending>(), heard = new Set<() => void>();
export const wayKey = (classId: string, mediaId: string) => classId + '/' + mediaId;
export function setSending(key: string, s: Sending | null) {
  if (s) sending.set(key, s); else sending.delete(key);
  heard.forEach((f) => f());
}
export const isSending = (key: string) => sending.has(key);
const listen = (f: () => void) => { heard.add(f); return () => void heard.delete(f); };
export const useSending = (key: string) => useSyncExternalStore(listen, () => sending.get(key), () => undefined);

/** Sends what is still kept in this browser (media/make/put.ts, once a teacher is signed in). True when `key` is one of them. */
let look: (key?: string) => Promise<boolean> = async () => false;
export const setLook = (f: typeof look) => { look = f; };
export const lookAgain = (key: string) => look(key);

/** After this long nobody waits for it any more. */
export const WAIT = 10 * 60 * 1000;
export const lateBy = (m: Pick<Manifest, 'coming' | 'late'>, now = serverNow()) => !!m.late || now - (m.coming ?? 0) > WAIT;
/** Whether it is late, looked at again when the wait is over. */
export function useLate(m?: Pick<Manifest, 'coming' | 'late'> | null) {
  const [, again] = useReducer((n: number) => n + 1, 0), at = m?.coming, late = !!m && lateBy(m);
  useEffect(() => {
    if (!at || late) return;
    const t = window.setTimeout(again, Math.max(1000, at + WAIT - serverNow() + 500));
    return () => window.clearTimeout(t);
  }, [at, late]);
  return late;
}
