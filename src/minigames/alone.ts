import type { JSONContent } from '@tiptap/core';
import type { MiniGame, MiniKind } from './model';

// A minigame on its own in a class: an item with one task, and the game in it.

type Tasks = { kind?: string; content?: JSONContent | null }[];
/** Its game, once its task is here. */
export const aloneGame = (tasks: Tasks): MiniGame | null => {
  const find = (n?: JSONContent | null): MiniGame | null => (!n ? null : n.type === 'miniGame' ? ((n.attrs?.mini as MiniGame | null) ?? null) : (n.content ?? []).reduce<MiniGame | null>((was, x) => was ?? find(x), null));
  return tasks.length === 1 ? find(tasks[0].content) : null;
};
/** The kind the class's list says, when the teacher has made it another game in the item: what to write. '' while it is right. */
export const gameChanged = (kept: unknown, tasks: Tasks): MiniKind | '' => { const now = aloneGame(tasks)?.game; return now && now !== kept ? now : ''; };
