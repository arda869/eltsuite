// Lessons and flashcards a learner has opened on this device. A lesson with nothing to answer, or a set that isn't started,
// leaves no other trace, so this is how its “New” goes. Only the newest are kept.
const KEY = (uid: string) => `ll.openedHere:${uid}`, MOST = 200, NEW_FOR = 14 * 864e5;
const read = (uid: string): string[] => { try { const l = JSON.parse(localStorage.getItem(KEY(uid)) ?? '[]') as unknown; return Array.isArray(l) ? (l as string[]) : []; } catch { return []; } };

export function openedHere(uid: string, classId: string, itemId: string) {
  const id = `${classId}/${itemId}`, had = read(uid);
  if (had.includes(id)) return;
  try { localStorage.setItem(KEY(uid), JSON.stringify([...had, id].slice(-MOST))); } catch { /* it stays New here */ }
}
/** Added in the last two weeks and not opened on this device. */
export function newHere(uid: string, classId: string, item: { id: string; createdAt?: { toMillis?: () => number } | null }, now = Date.now()) {
  const at = item.createdAt?.toMillis?.() ?? 0;
  return at > now - NEW_FOR && !read(uid).includes(`${classId}/${item.id}`);
}
