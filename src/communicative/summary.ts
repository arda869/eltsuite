// The short summary of Find someone who, surveys and cue cards inside the task (tracker 4.07, board 10):
// which kinds have it, what the header chips say and the line at the foot while editing.
import type { JSONContent } from '@tiptap/core';
import type { ActivityConfig, ActivityIssue, ActivityItem, ActivityKind } from './model';

/** What an activity's items are called, for counts and status lines: “6 prompts”, “1 question”. */
export function itemNoun(kind: ActivityKind, count: number): string {
  return `${count} ${itemWord(kind, count)}`;
}
/** The word alone: “prompts”, “question”, “cards”. */
export function itemWord(kind: ActivityKind, count = 2): string {
  const [one, many] = kind === 'findSomeone' ? ['prompt', 'prompts'] : kind === 'survey' ? ['question', 'questions'] : kind === 'cue' ? ['card', 'cards'] : kind === 'board' ? ['square', 'squares'] : ['item', 'items'];
  return count === 1 ? one : many;
}

export const SUMMARY_KINDS: readonly ActivityKind[] = ['findSomeone', 'survey', 'cue'];
export const isSummaryKind = (kind: ActivityKind) => SUMMARY_KINDS.includes(kind);
/** A picture or a sound inside a card's own text. A card can hold only that, with no words. */
const hasPictureOrSound = (nodes: JSONContent[] = []): boolean => nodes.some(node => (['picture', 'image'].includes(node.type ?? '') && !!node.attrs?.src) || (['phonCard', 'ipa'].includes(node.type ?? '') && !!(node.attrs?.sound || node.attrs?.text)) || hasPictureOrSound(node.content));
/** Whether an item has anything for learners yet: words, its picture, or a picture or sound in its text.
 *  The same test the activity's own check uses for “Add text or a picture”. */
export const itemHasContent = (item: ActivityItem) => !!item.title.trim() || !!item.picture?.src || hasPictureOrSound(item.content);
/** Whether any item has words or a picture yet. A new, empty activity opens ready to edit; one with items opens as its summary. */
export const hasItemWords = (c: ActivityConfig) => c.items.some(itemHasContent);
const MODES = { class: 'Whole class', groups: 'Pairs or groups', individual: 'Individual learners' } as const;

/** What the header says about how it is set up: the number of items, who plays, and the kind's own choices. */
export function summaryChips(c: ActivityConfig): string[] {
  const out = [itemNoun(c.kind, c.items.length), MODES[c.settings.mode as keyof typeof MODES] ?? MODES.class];
  if (c.kind === 'findSomeone') {
    out.push(c.settings.layout === 'grid' ? 'Grid' : 'List');
    if (c.settings.showFollowUp) out.push('Extra detail');
    if (c.settings.nameOnce) out.push('Each name once');
  }
  return out;
}

/** The line at the foot while editing: ready to start, and why, or the first thing left to do. */
export function readyLine(c: ActivityConfig, issues: ActivityIssue[]): { ready: boolean; text: string } {
  if (issues.length) return { ready: false, text: issues.length === 1 ? issues[0].message : `${issues[0].message} And ${issues.length - 1} more ${issues.length === 2 ? 'thing' : 'things'} to finish.` };
  const n = c.items.length;
  if (c.kind === 'findSomeone') return { ready: true, text: `Learners need 6 to 16 prompts. You have ${n}.` };
  if (c.kind === 'survey') return { ready: true, text: `${n === 1 ? 'Your question has' : `All ${n} questions have`} at least two answers to choose from.` };
  return { ready: true, text: `${itemNoun(c.kind, n)} to share out. Each learner sees only their own.` };
}

