// The class chats that stand beside a lesson on this page now: no sound and no banner for them (ChatDock).
const beside = new Set<string>();
export const isBesideLesson = (id: string) => beside.has(id);
export function besideLesson(id: string) {
  beside.add(id);
  return () => void beside.delete(id);
}
