import { auth } from './firebase';

// What a page last knew, so that coming back to it shows it at once, and what has changed since comes quietly over it.
// Only in this tab's memory, and only for the person signed in now: with anyone else it is empty from the start.
const MOST = 600;
let whose = '';
const known = new Map<string, unknown>();
/** Whose it is from now on (lib/auth.tsx). Told once the pages of the person before have gone, so an answer of theirs that
 *  comes late is never kept for the next one. Signed out ('') it is empty at once. */
export function knownFor(uid: string) { if (uid !== whose) known.clear(); whose = uid; }
const mine = () => {
  const uid = auth.currentUser?.uid ?? '';
  if (uid !== whose) { known.clear(); return null; }
  return uid ? known : null;
};
export const lastKnown = <T>(name: string) => mine()?.get(name) as T | undefined;
/** Remembers it, and gives it back. Nothing (undefined) forgets it: it may not be read any more, or it is gone. */
export function keepKnown<T>(name: string, value: T): T {
  const all = mine();
  if (!all) return value;
  all.delete(name);
  if (value !== undefined) all.set(name, value);
  if (all.size > MOST) all.delete(all.keys().next().value!);
  return value;
}
/** The same for several, by id: only those that are known. */
export const allKnown = <T>(of: string, ids: string[]): Record<string, T> => Object.fromEntries(ids.flatMap((id) => { const v = lastKnown<T>(`${of} ${id}`); return v === undefined ? [] : [[id, v]]; }));
