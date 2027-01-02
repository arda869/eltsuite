import type { JSONContent } from '@tiptap/react';
import { ACTIVITY_LABELS, type ActivityKind } from '../communicative/model';
import { miniName, type MiniKind } from '../minigames/model';

// A task nobody has named yet, and the name an activity or a minigame put in it gives it. One place, so
// every way of adding one names the task the same.

/** The titles a new task starts with: none, “New task”, or “Learner task” in the Resource Hub. */
export const untouchedTitle = (title: string | undefined | null) => ['', 'New task', 'Learner task'].includes((title ?? '').trim());

/** The name of the first activity or minigame in a task, or ''. A timer is a tool, not what the task is. */
export function activityNameIn(node: JSONContent | null | undefined): string {
  if (!node) return '';
  if (node.type === 'communicativeActivity' && node.attrs?.kind !== 'speaking') return ACTIVITY_LABELS[node.attrs?.kind as ActivityKind] ?? '';
  if (node.type === 'miniGame') { const game = (node.attrs?.mini as { game?: MiniKind } | null)?.game; return game ? miniName(game) : ''; }
  for (const child of node.content ?? []) { const name = activityNameIn(child); if (name) return name; }
  return '';
}

/** The title for a task whose content has just changed: the activity's name when one has come into a task still
 * without a name of its own, and the new one's name when another takes its place. Taken out, the task has no name of its own
 * again. Undefined leaves the title as it is, always when the teacher has typed one. */
export const titleFromActivity = (title: string | undefined | null, before: JSONContent | null | undefined, after: JSONContent | null | undefined): string | undefined => {
  const was = activityNameIn(before), now = activityNameIn(after);
  if (was) return now !== was && (title ?? '').trim() === was ? now || 'New task' : undefined;
  return untouchedTitle(title) ? now || undefined : undefined;
};
