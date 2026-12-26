import type { JSONContent } from '@tiptap/react';
import type { MiniGame, MiniLook } from '../minigames/model';
import type { SharedDoc } from '../lib/sharedDocs';

// Which game is downloaded on its own. The settings of a game give it as it stands there, so nothing has to be saved first.
export type GameSource = {
  title: string;
  /** Where its pictures and recordings are kept: a class's id, or "doc:…" for a file (media.ts). */
  space: string;
  /** How its class's games usually look. A game's own look comes first. */
  usual?: MiniLook;
  /** A minigame. */
  mini?: MiniGame;
  /** Or a game with cards or boards, as it is in its lesson. */
  table?: JSONContent;
};
export const gameOfFile = (d: SharedDoc): GameSource => ({ title: d.title, space: 'doc:' + d.id, mini: d.mini as MiniGame });
