// The task a learner is in, kept in their browser, so a reload brings them back to it and not to the first task.
// Taught live it also outlives a dropped tab, until the lesson ends or six hours pass. On their own it stays in that
// tab, so a lesson opened for homework never takes the live one's place. One lesson of each at a time for each learner.
const KEY = (uid: string) => `ll.livePlace:${uid}`, KEEP = 6 * 60 * 60 * 1000;
type Place = { itemId: string; task: string; at: number };

const read = (store: Storage, uid: string, itemId: string, now: number): string => {
  try {
    const p = JSON.parse(store.getItem(KEY(uid)) ?? 'null') as Place | null;
    return p && p.itemId === itemId && now - p.at < KEEP ? p.task : '';
  } catch { return ''; }
};
export function keepPlace(uid: string, itemId: string, task: string, now = Date.now()) {
  try {
    if (task) localStorage.setItem(KEY(uid), JSON.stringify({ itemId, task, at: now } satisfies Place));
    else if (read(localStorage, uid, itemId, now)) localStorage.removeItem(KEY(uid));
  } catch { /* A browser that keeps nothing starts at the first task. */ }
}
export function keptPlace(uid: string | undefined, itemId: string, now = Date.now()): string {
  return uid ? read(localStorage, uid, itemId, now) || read(sessionStorage, uid, itemId, now) : '';
}
/** The same for a learner working on their own. */
export function keepOwnPlace(uid: string, itemId: string, task: string, now = Date.now()) {
  try { sessionStorage.setItem(KEY(uid), JSON.stringify({ itemId, task, at: now } satisfies Place)); } catch { /* As above. */ }
}
