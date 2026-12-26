import { createContext } from 'react';
import type { MiniLook } from './model';
import type { MiniPerson } from './MiniPlayer';
import type { MiniFinal } from './final';

// Who plays a minigame with this screen while a task is taught live, and what the class sees of each other's scores.
// The lesson's screens say it (LearnerLesson, LessonEditor); a game anywhere else is played alone.

/** Said on the document when a game takes the whole screen or gives it back, so what lies over the task can follow. */
export const MINI_WHOLE = 'mini-whole';
/** Said on the thing itself when a key acts on it, so the others in the copy see it as they see a click (Pointing.tsx): an
 * answer's number, a first letter, an arrow that steers. Say it before the key changes the thing or takes it away.
 * moved: they are only there now, as when a pointer goes over it. x, y: where on the screen, when it isn't the middle. */
export const MINI_KEYED = 'mini-keyed';
export type Keyed = { moved?: boolean; x?: number; y?: number };
export const keyed = (el: Element | null | undefined, detail: Keyed | null = null) => { el?.dispatchEvent(new CustomEvent<Keyed | null>(MINI_KEYED, { bubbles: true, detail })); };

/** One line of the class leaderboard. s: the score. me: the learner who reads it. */
export type MiniPlace = { n: string; s: number; me?: 1 };
export type MiniTogetherNow = {
  me: string;
  /** Everyone in the copy, this screen's person too. Empty: they play alone. */
  people: MiniPerson[];
  /** A copy several people share: one game for all of them. */
  shared: boolean;
  /** The class leaderboard of each game that has one, by the game's id. */
  boards?: Record<string, MiniPlace[]>;
};
export const MiniTogether = createContext<MiniTogetherNow | null>(null);
/** The look of the class the lesson belongs to: a toy world for a class with the Young learner style, a grown-up one for the others.
 * The lesson's screens say it; a game's own setting comes first (model.ts, lookOf). */
export const MiniStyle = createContext<MiniLook>('adult');
/** The profile picture of whoever plays on this screen: in the simple look it is what runs, hops and crosses the bridge. */
export const MiniFace = createContext<string | undefined>(undefined);
/** The final scores of each game in the task, by the game's id, while it is taught live (FinalScores.tsx). `hide` is there
 * for the teacher: it takes them off everyone's screen. */
export type MiniFinalsNow = { of: Record<string, MiniFinal>; hide?: (gameId: string) => void };
export const MiniFinals = createContext<MiniFinalsNow | null>(null);
