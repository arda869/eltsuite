// Who plays a pack of cards (a random pick) in a lesson: the task's own way of working (Whole class, On their
// own, In groups), chosen under Teach live like any other task's. The pack's settings have nothing about it.
// Outside a lesson (a Collab document) there is no task, and the pack's own choice stands.
import { useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';

let inLesson = false;
const heard = new Set<() => void>();
export function setPickInLesson(next: boolean) {
  if (inLesson === next) return;
  inLesson = next;
  heard.forEach((f) => f());
}
export const usePickInLesson = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => inLesson);

/** The packs of cards in a task. */
export function picksIn(content: JSONContent | null | undefined): JSONContent[] {
  const out: JSONContent[] = [];
  const walk = (n: JSONContent | null | undefined) => { if (!n) return; if (n.type === 'randomPick') out.push(n); n.content?.forEach(walk); };
  walk(content);
  return out;
}
/** The same task with one pack's settings changed (every pack's, with no id). Its cards, and the cards drawn so far, are not touched. */
export function withPick(content: JSONContent, id: string | null, attrs: Record<string, unknown>): JSONContent {
  const walk = (n: JSONContent): JSONContent => n.type === 'randomPick' && (id === null || n.attrs?.id === id) ? { ...n, attrs: { ...n.attrs, ...attrs } } : n.content ? { ...n, content: n.content.map(walk) } : n;
  return walk(content);
}
