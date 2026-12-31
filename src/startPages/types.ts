import type { SurveyArt, SurveyForm } from '../../functions/surveys/model.js';
import type { HubSuits } from '../resourceHub/classFit';
import type { LessonStyle } from '../lib/lessonStyle';
import type { MiniItem, MiniKind, MiniSettings } from '../minigames/model';
import type { TalkContent, WriteContent } from '../tools/model';
import type { SayAttrs } from '../pronunciation/model';
import type { JSONContent } from '@tiptap/react';

// What the start pages can make. The same record draws the preview and makes the file, so a preview is
// always the real first page of what opens.

export type MakingApp = 'lessons' | 'collab' | 'pdf' | 'minigames' | 'surveys' | ToolApp;
/** Extra tools that have ready-made things to start from. */
export type ToolApp = 'flashcards' | 'writing' | 'talks' | 'pronunciation';
type Base = {
  id: string;
  name: string;
  /** One short line: what it is for. */
  about: string;
  /** The heading it is under in More templates. */
  group: string;
};
/** `ready`: it can be taught as it is, so a class with no lesson yet is offered it (lib/readyLessons.ts): its level, how long it
 *  takes, and the classes it suits. */
export type LessonTemplate = Base & { app: 'lessons'; style?: LessonStyle; text: string; ready?: { level: string; minutes: number; suits: HubSuits } };
export type DocTemplate = Base & { app: 'collab'; content: () => JSONContent[] };
export type PageTemplate = Base & { app: 'pdf'; draw: PageDrawing };
/** Words and clues ready to play, and the game they open in. */
export type WordSetTemplate = Base & { app: 'minigames'; level: string; game: MiniKind; items: MiniItem[]; settings?: Partial<MiniSettings> };
/** Words and meanings, as a set of cards. */
export type CardSetTemplate = Base & { app: 'flashcards'; level: string; items: MiniItem[] };
/** `say`: what the partner says first, on the card. */
export type TalkTemplate = Base & { app: 'talks'; level: string; say: string; talk: TalkContent };
/** `open`: how the task begins, on the card. */
export type WriteTemplate = Base & { app: 'writing'; level: string; open: string; write: WriteContent };
/** `face`: the words on the card; the second part is underlined. `title`: the file's name. */
export type SayTemplate = Base & { app: 'pronunciation'; level: string; face: [string, string?, string?]; title: string; say: Omit<SayAttrs, 'id'> };
export type SurveyTemplate = Base & { app: 'surveys'; colour: string; art: SurveyArt; form: () => SurveyForm };
export type StartTemplate = SurveyTemplate | LessonTemplate | DocTemplate | PageTemplate | WordSetTemplate | CardSetTemplate | TalkTemplate | WriteTemplate | SayTemplate;

/** A page as shapes, in points from the top left of an A4 page. */
export type PageDrawing = {
  lines: { x1: number; y1: number; x2: number; y2: number; weight?: number; ink?: 'line' | 'strong' | 'guide'; dash?: boolean; /** A row of dots this far apart, in place of a line. */ dots?: number }[];
  words?: { x: number; y: number; word: PageWord }[];
};
export type PageWord = 'Name' | 'Date' | 'Title' | 'Word' | 'Meaning' | 'Example' | 'Main points' | 'Notes' | 'Summary';
export const A4 = { w: 595.28, h: 841.89 };
