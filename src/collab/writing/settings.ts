import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';

// Each person's own automatic corrections, kept with their account (users/{uid}.corrections), so they are the same on
// every device. Learners have the ones for punctuation only: their teacher should see what they wrote.
export type Own = { from: string; to: string };
export type Corrections = { quotes: boolean; dashes: boolean; ellipsis: boolean; arrows: boolean; fractions: boolean; capitals: boolean; own: Own[] };
export const DEFAULTS: Corrections = { quotes: true, dashes: true, ellipsis: true, arrows: true, fractions: true, capitals: true, own: [] };
export const OWN_MAX = 200, FROM_MAX = 40, TO_MAX = 300;
export function readCorrections(v: unknown, teacher = true): Corrections {
  const o = (v ?? {}) as Partial<Corrections>, out = { ...DEFAULTS };
  for (const k of ['quotes', 'dashes', 'ellipsis', 'arrows', 'fractions', 'capitals'] as const) if (typeof o[k] === 'boolean') out[k] = o[k]!;
  out.own = Array.isArray(o.own) ? o.own.filter((x) => x && typeof x.from === 'string' && typeof x.to === 'string' && x.from.trim() && x.to).slice(0, OWN_MAX).map((x) => ({ from: x.from.trim().slice(0, FROM_MAX), to: x.to.slice(0, TO_MAX) })) : [];
  return teacher ? out : { ...out, capitals: false, own: [] };
}
/** What is on now, for the editor's plugin. */
export const correctionsNow: { now: Corrections } = { now: DEFAULTS };
export function useCorrections(uid: string, teacher: boolean) {
  const [value, setValue] = useState<Corrections>(DEFAULTS);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (s) => { const v = readCorrections(s.get('corrections'), teacher); correctionsNow.now = v; setValue(v); }, () => undefined);
  }, [uid, teacher]);
  const save = (next: Corrections) => { correctionsNow.now = next; setValue(next); return updateDoc(doc(db, 'users', uid), { corrections: next }); };
  return { value, save };
}
