import { useEffect, useState } from 'react';

// Words the typo fixer leaves as they are, for one person on this device: the ones they put back after a fix, told the
// spelling check to ignore, or added in Settings. And the names of the people round them, for this visit only.
const KEY = 'll.keptWords', MOST = 500, listeners = new Set<() => void>();
let who = '', list: string[] = [], has = new Set<string>();
export const plainWord = (w: string) => w.normalize('NFC').trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
const read = (uid: string): string[] => { try { const v = JSON.parse(localStorage.getItem(`${KEY}.${uid}`) || '[]') as unknown; return Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string').slice(0, MOST) : []; } catch { return []; } };
function set(next: string[]) {
  list = next.slice(0, MOST); has = new Set(list.map(plainWord));
  try { if (list.length) localStorage.setItem(`${KEY}.${who}`, JSON.stringify(list)); else localStorage.removeItem(`${KEY}.${who}`); } catch { /* for this visit, then */ }
  listeners.forEach((f) => f());
}
/** Whose words they are. Called when somebody signs in, or out with ''. */
export function keptFor(uid: string) { if (uid === who) return; who = uid; list = uid ? read(uid) : []; has = new Set(list.map(plainWord)); names.clear(); listeners.forEach((f) => f()); }
// In Turkish the small letter of I is ı, so KADIKÖY is Kadıköy.
export const isKept = (w: string) => has.has(plainWord(w)) || (/[Iİ]/.test(w) && has.has(plainWord(w.normalize('NFC').toLocaleLowerCase('tr'))));
export function keepWord(w: string) { const p = plainWord(w); if (p && p.length <= 60 && !has.has(p)) set([p, ...list]); }
export const dropWord = (w: string) => set(list.filter((x) => x !== w));
export const clearWords = () => set([]);
export function useKeptWords(uid: string): string[] {
  const [, tick] = useState(0);
  useEffect(() => { keptFor(uid); const f = () => tick((n) => n + 1), other = (e: StorageEvent) => { if (e.key === `${KEY}.${who}`) { list = read(who); has = new Set(list.map(plainWord)); f(); } }; listeners.add(f); window.addEventListener('storage', other); f(); return () => { listeners.delete(f); window.removeEventListener('storage', other); }; }, [uid]);
  return who === uid ? list : [];
}

const names = new Set<string>();
/** The learners of a class, the people in a chat: whoever is on the screen. */
export function knowNames(people: { name?: string }[]) { for (const p of people) for (const w of (p.name ?? '').split(/[\s-]+/)) if (w.length > 1) names.add(plainWord(w)); }
export const isName = (w: string) => names.has(plainWord(w)) || names.has(plainWord(w).replace(/'s?$/, ''));
