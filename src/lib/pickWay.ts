// Who plays a pack of cards (a random pick) in a lesson: one answer, the task's own way of working (Whole class,
// On their own, In groups). The lesson page says what the open task's way is and how to change it; the pack's
// settings show and change that, instead of a second choice of their own that could say something else.
// Outside a lesson (a Collab document) there is no task, and the pack's own choice stands.
import { useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { Interaction } from './interaction';

export type PickWay = { way: Interaction; allowed: Interaction[]; set: (to: Interaction) => void };
let now: PickWay | null = null;
const heard = new Set<() => void>();
export function setPickWay(next: PickWay | null) {
  if (now === next || (now && next && now.way === next.way && now.allowed.join() === next.allowed.join() && now.set === next.set)) return;
  now = next;
  heard.forEach((f) => f());
}
export const usePickWay = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => now);

/** The packs of cards in a task. */
export function picksIn(content: JSONContent | null | undefined): JSONContent[] {
  const out: JSONContent[] = [];
  const walk = (n: JSONContent | null | undefined) => { if (!n) return; if (n.type === 'randomPick') out.push(n); n.content?.forEach(walk); };
  walk(content);
  return out;
}
/** The same task with one pack's settings changed. Its cards, and the cards drawn so far, are not touched. */
export function withPick(content: JSONContent, id: string, attrs: Record<string, unknown>): JSONContent {
  const walk = (n: JSONContent): JSONContent => n.type === 'randomPick' && n.attrs?.id === id ? { ...n, attrs: { ...n.attrs, ...attrs } } : n.content ? { ...n, content: n.content.map(walk) } : n;
  return walk(content);
}
