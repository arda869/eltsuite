import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

// How a teacher keeps the start pages: which apps' template rows are folded away, and whether files show
// as a list or as cards. Kept with their profile (users/{uid}.startPages) so it follows them, and in this
// browser so the page opens the right way at once: the same way as “Hide these” in a blank lesson.

export type StartPrefs = { folded: Record<string, boolean>; view: 'list' | 'cards' };
const KEY = 'll.startPages';
const NONE: StartPrefs = { folded: {}, view: 'list' };

/** Whatever was saved, made safe to use. */
export function readPrefs(saved: unknown): StartPrefs {
  const s = saved && typeof saved === 'object' ? (saved as Partial<StartPrefs>) : {};
  const folded = s.folded && typeof s.folded === 'object' && !Array.isArray(s.folded) ? Object.fromEntries(Object.entries(s.folded).filter(([, v]) => v === true)) : {};
  return { folded, view: s.view === 'cards' ? 'cards' : 'list' };
}

let prefs: StartPrefs | null = null;
let loadedFor = '';
const listeners = new Set<(p: StartPrefs) => void>();
const keep = (p: StartPrefs) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* fine */ } };
const change = (p: StartPrefs) => { prefs = p; keep(p); listeners.forEach((f) => f(p)); };

function current(): StartPrefs {
  if (!prefs) { try { prefs = readPrefs(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { prefs = NONE; } }
  const uid = auth.currentUser?.uid ?? '';
  if (uid && loadedFor !== uid) {
    loadedFor = uid;
    const was = prefs;
    void getDoc(doc(db, 'users', uid)).then((s) => {
      const saved = s.data()?.startPages;
      // A choice made while this was loading is the newer one.
      if (saved && prefs === was) change(readPrefs(saved));
    }).catch(() => {});
  }
  return prefs;
}

export function setStartPrefs(patch: { fold?: [app: string, folded: boolean]; view?: StartPrefs['view'] }) {
  const now = current();
  const next: StartPrefs = {
    view: patch.view ?? now.view,
    folded: patch.fold ? readPrefs({ folded: { ...now.folded, [patch.fold[0]]: patch.fold[1] } }).folded : now.folded,
  };
  change(next);
  const uid = auth.currentUser?.uid;
  // `folded` is written with its falses, as a merge can't take a key away.
  if (uid) void setDoc(doc(db, 'users', uid), { startPages: { view: next.view, ...(patch.fold ? { folded: { [patch.fold[0]]: patch.fold[1] } } : {}) } }, { merge: true }).catch(() => {});
}

export function useStartPrefs() {
  const [p, setP] = useState(current);
  useEffect(() => { listeners.add(setP); return () => void listeners.delete(setP); }, []);
  return p;
}
