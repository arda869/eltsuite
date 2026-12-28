import { doc, getDocFromCache } from 'firebase/firestore';
import { db } from './firebase';
import type { Profile } from './teacherProfile';

/** This account's profile as this device last had it, or null. It opens the page while the profile itself is read, so a
 *  person far from the database doesn't wait a trip for what hasn't changed. Only ever asked for by the account that is
 *  signed in, and by its own id, so another account's is never shown. */
export async function keptProfile(uid: string): Promise<Profile | null> {
  const p = (await getDocFromCache(doc(db, 'users', uid)).catch(() => null))?.data() as Profile | undefined;
  return p?.role === 'teacher' || (p?.role === 'learner' && !!p.classId) ? p! : null;
}
/** The same profile again: nothing on the page needs to start over. */
export const sameProfile = (a: Profile | null, b: Profile | null) => a === b || (!!a && !!b && inOrder(a) === inOrder(b));
const inOrder = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
