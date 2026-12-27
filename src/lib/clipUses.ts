import { doc, increment, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isProxyTab } from './proxy';
import { ENOUGH, begin, mustSend, sent, total, unsent, used, type Uses } from './clipCount';

// How often this person has used Cut, Copy or Paste in a right-click menu. After 25 times the row at the top of
// those menus has only its icons (components/ClipRow). Counted on the device, and added to their profile
// (users/{uid}.clipUses) five at a time, so it is the same on their other devices.
let uid = '', larger = false, uses: Uses = { saved: 0, waiting: 0 };
const key = () => `elt-clip-uses:${uid}`;
const keep = () => { try { localStorage.setItem(key(), JSON.stringify(uses)); } catch { /* a private window */ } };

/** Whose menus these are (lib/auth.tsx). textSize: with larger text, the words always stay. */
export function clipPerson(id: string | undefined, profile: { clipUses?: number; textSize?: string } | null) {
  larger = profile?.textSize === 'L' || profile?.textSize === 'XL';
  if (!id) { uid = ''; uses = { saved: 0, waiting: 0 }; return; }
  let here: unknown = uses;
  if (id !== uid) { uid = id; try { here = JSON.parse(localStorage.getItem(key()) ?? 'null'); } catch { here = null; } }
  uses = begin(here, profile?.clipUses);
}

/** Cut, Copy or Paste was chosen in a right-click menu. */
export function clipUsed() {
  if (!uid || isProxyTab() || total(uses) >= ENOUGH) return;
  uses = used(uses);
  if (mustSend(uses)) {
    const n = uses.waiting, who = uid;
    uses = sent(uses);
    // Offline, Firestore keeps it and sends it later. If it is refused, it goes with the next five.
    updateDoc(doc(db, 'users', who), { clipUses: increment(n) }).catch(() => { if (who === uid) { uses = unsent(uses, n); keep(); } });
  }
  keep();
}

/** Is the row icons only? Asked when a menu opens, never while it is open. */
export const clipIconsOnly = () => !larger && total(uses) >= ENOUGH && !window.matchMedia('(max-width: 640px)').matches;
