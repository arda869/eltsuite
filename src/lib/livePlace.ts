// The task a learner is in while a lesson is taught live, kept in their browser, so a reload or a dropped tab brings
// them back to it and not to the first task. One lesson at a time for each learner; it goes when the lesson ends, or after six hours.
const KEY = (uid: string) => `ll.livePlace:${uid}`, KEEP = 6 * 60 * 60 * 1000;
type Place = { itemId: string; task: string; at: number };

export function keepPlace(uid: string, itemId: string, task: string, now = Date.now()) {
  try {
    if (task) localStorage.setItem(KEY(uid), JSON.stringify({ itemId, task, at: now } satisfies Place));
    else if (keptPlace(uid, itemId, now)) localStorage.removeItem(KEY(uid));
  } catch { /* A browser that keeps nothing starts at the first task. */ }
}
export function keptPlace(uid: string | undefined, itemId: string, now = Date.now()): string {
  if (!uid) return '';
  try {
    const p = JSON.parse(localStorage.getItem(KEY(uid)) ?? 'null') as Place | null;
    return p && p.itemId === itemId && now - p.at < KEEP ? p.task : '';
  } catch { return ''; }
}
