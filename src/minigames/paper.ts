import type { JSONContent } from '@tiptap/core';
import { MINI_SETTINGS, miniName, newMini, type MiniGame } from './model';

/** What stands on paper for a minigame: one line that says it is played on screen. The only place that decides it,
 *  so a code to scan can take its place here (worksheet.ts prints whatever this gives). */
export function minigameOnPaper(attrs: JSONContent['attrs']) {
  const mini = { ...newMini(), ...(attrs?.mini as MiniGame | null), settings: MINI_SETTINGS };
  const name = miniName(mini.game), title = mini.title.trim();
  return { kind: 'p' as const, runs: [{ t: `${title ? `${title} (${name})` : name} is played on screen.`, italic: true }] };
}
