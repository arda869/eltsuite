import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Whether this teacher wants predictive typing. Saved with the account (users/{uid}.typing), and remembered on this
// device so the first key of a visit already knows. On unless it has been turned off. `ai`: suggestions from AI as well,
// off unless it has been turned on; our server looks at the account's own copy (functions/ai/typing.js).
export type Typing = { on?: boolean; ai?: boolean };
const KEY = 'll.typing', said = new Map<string, Typing>(), listeners = new Set<() => void>();
const cached = (uid: string): Typing => { try { return JSON.parse(localStorage.getItem(`${KEY}.${uid}`) || '{}') as Typing; } catch { return {}; } };
let watching = '', stop = () => {};
function keep(uid: string, v: Typing) {
  said.set(uid, v);
  try { localStorage.setItem(`${KEY}.${uid}`, JSON.stringify(v)); } catch { /* it is with the account too */ }
  listeners.forEach((f) => f());
}
/** What this teacher has chosen, followed from their account while the page is open. */
export function typingOf(uid: string): Typing {
  if (watching !== uid) {
    stop(); watching = uid;
    stop = onSnapshot(doc(db, 'users', uid), (s) => { if (s.exists()) keep(uid, (s.get('typing') as Typing | undefined) ?? {}); }, () => {});
  }
  let v = said.get(uid);
  if (!v) said.set(uid, v = cached(uid));
  return v;
}
export const predictOn = (uid: string) => typingOf(uid).on !== false;
export function useTyping(uid: string): Typing {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => void listeners.delete(f); }, []);
  return typingOf(uid);
}
export async function saveTyping(uid: string, p: Typing) {
  const was = typingOf(uid), next = { ...was, ...p };
  keep(uid, next);
  try { await updateDoc(doc(db, 'users', uid), { typing: next }); } catch (e) { keep(uid, was); throw e; }
}
/** A phone's own keyboard predicts already. */
export const touchOnly = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;
