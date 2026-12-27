import type { Terms } from '../lib/terms';
import type { ActivityIdentity } from '../lib/identity';
import type { Density } from '../lib/worksheet';
import type { LessonStyle } from '../lib/lessonStyle';
import type { YoungIconSetting } from '../lessons/young';
import type { JSONContent } from '@tiptap/react';
import type { MiniGame, MiniLook } from '../minigames/model';

// What a downloaded lesson carries (made in export.ts, read in player.tsx).

export type OfflineTask = {
  id: string;
  kind: 'task' | 'section';
  title: string;
  instructions: string;
  instrDoc?: JSONContent | null;
  content: JSONContent;
  layout?: 'single' | 'two' | 'two-wide' | 'media';
  colScroll?: 'separate' | 'together';
  /** The length chosen for its gaps (src/lib/gapLength.ts). */
  gaps?: string;
  ylIcon?: YoungIconSetting;
  identity?: ActivityIdentity | null;
  anchor?: string | null;
  family?: string | null;
  variant?: string | null;
};

/** One thing that needs the internet: the task it is in, what it is, and what to do without it. */
export type OfflineGap = { task: string; what: string; say: string };

export type OfflinePackage = {
  /** Made for this file only: it remembers on this device that the note about whose work it is was closed. */
  id: string;
  title: string;
  className?: string;
  level?: string;
  /** Downloaded on, as a plain date. */
  made: string;
  tasks: OfflineTask[];
  lessonStyle: LessonStyle;
  themeColor?: string;
  density: Density;
  /** The class's cover, as ready-made markup. */
  cover: string;
  /** Whose work it is: the words of the printed worksheet (src/lib/credit.ts). */
  credit: { by: string; note: string };
  gaps: OfflineGap[];
  /** What the class calls its learners and teachers, where it has its own words. */
  terms?: Terms;
  /** A training class shows its own kinds of form. */
  training?: boolean;
  /** The picture each minigame in the lesson starts with, by game and look. */
  games: Record<string, string>;
  /** What the AI voice says in it: where each sound stands in the file, by what is asked for (src/lib/aiVoice.ts). */
  voices?: Record<string, string>;
  textScale?: number;
  displayTheme?: 'light' | 'dark';
  reading?: { font?: string; contrast?: boolean; focus?: boolean; letter?: number; line?: number };
};

/** What a game downloaded on its own carries (made in gameExport.ts, read in src/offline/game). */
export type GamePackage = {
  /** Made for this file only: the game going on, and the best score, are kept on this device under it. */
  id: string;
  title: string;
  /** What the game is called: “Word bridge”. */
  name: string;
  made: string;
  look: MiniLook;
  credit: { by: string; note: string };
  /** Which picture its cover has, by game and look: the screen it starts from has the same. */
  art: string;
  /** A minigame, as a link to play gives it (forGuest). Its pictures and recordings are named by their place in the file. */
  mini?: MiniGame;
  /** Or a game with cards or boards: the element of the lesson, played against the computer. */
  table?: JSONContent;
  /** What the AI voice says in it, as in a lesson. */
  voices?: Record<string, string>;
};

/** Pictures and recordings stand in the file on their own, once each, and the lesson points at them. */
export const ASSET = 'offline-file:';
