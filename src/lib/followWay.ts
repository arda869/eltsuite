// Who does an activity in a lesson is one choice: the task's way of working (Whole class, On their own, In
// groups), under Teach live. No element has a second choice of its own beside it. A pack of cards reads the
// task's way as it is played; a drawing board and a shared document keep who they are for (`scope`), because
// their boards, documents and who may open them hang on it, so followWay() writes the task's way there.
// Outside a lesson taught live (a Collab document, an exam) there is no such choice, and the element's own stands.
import { createContext, useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { Interaction } from '../communicative/interactionRules';

let taught = false;
const heard = new Set<() => void>();
export function setTaskHasWay(next: boolean) {
  if (taught === next) return;
  taught = next;
  heard.forEach((f) => f());
}
export const useTaskHasWay = () => useSyncExternalStore((f) => (heard.add(f), () => void heard.delete(f)), () => taught);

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

type Scope = 'class' | 'group' | 'solo';
const SCOPE: Record<Interaction, Scope> = { class: 'class', groups: 'group', own: 'solo' };
const WAY: Record<Scope, Interaction> = { class: 'class', group: 'groups', solo: 'own' };
/** A drawing board, or a document written together. One opened from My Files is one document for everyone. */
const isSpace = (n: JSONContent) => n.type === 'drawBoard' || (n.type === 'collab' && !n.attrs?.fileDoc);
/** The boards and shared documents in a task. */
export function spacesIn(content: JSONContent | null | undefined): JSONContent[] {
  if (!content) return [];
  return [...(isSpace(content) ? [content] : []), ...(content.content ?? []).flatMap(spacesIn)];
}
/** The way a board or document saved before says it is for. */
export const wayOfSpace = (n: JSONContent): Interaction => WAY[(n.attrs?.scope as Scope) ?? (n.type === 'collab' ? 'group' : 'class')] ?? 'class';
/** The task with its boards and shared documents for the people the task is for: the same object when they already are. */
export function followWay(content: JSONContent, way: Interaction, grouping?: string | null): JSONContent {
  if (isSpace(content)) {
    const scope = SCOPE[way], groupSet = way !== 'class' && grouping ? grouping : content.attrs?.groupSet ?? '';
    return wayOfSpace(content) === way && (content.attrs?.groupSet ?? '') === groupSet ? content : { ...content, attrs: { ...content.attrs, scope, groupSet } };
  }
  if (!content.content) return content;
  const next = content.content.map((c) => followWay(c, way, grouping));
  return next.some((c, i) => c !== content.content![i]) ? { ...content, content: next } : content;
}

/** The learner or group whose copy the teacher is in while teaching: its board and document open, with no second menu to find them. */
export const VisitedSpace = createContext<string | null>(null);
