import type { JSONContent } from '@tiptap/react';
import { boardStyleOf, configFromNode, type ActivityConfig, type ActivityKind } from './model';

// How each communicative activity prints. The teacher chooses the place:
//  - An activity starts in the lesson, in a compact design, in its own task. The teacher can move it to a worksheet
//    of its own, which has a spacious design, and back (print.place on the task, set in the Paper view).
//  - What learners cut into cards or strips is always a worksheet. Cue cards are one from the second card on, because
//    each learner has a different one, unless the teacher moves them back to the lesson.
//  - A ranking is short, so it only ever prints in the lesson.
//  - Where partners have different halves, learner A's prints in the lesson and learner B's on the last page, so
//    nobody sees the other's. On a worksheet they are half a page each, cut in the middle.
//  - The task then says which worksheet to take (“Worksheet 2 · One each”) or which page to go to.
// paperKind() is the one place that decides it: the print engine (worksheetHtml.ts), the Paper view, the Print
// window, the Word file and the page for phones all read it.
export type PaperPlace = 'sheet' | 'lesson';
export type PaperForm =
  | 'inline' // in the lesson, under its instruction, never cut in two
  | 'landscape' // a sheet of its own: the whole page, turned, because a board needs the width
  | 'portrait' // a sheet of its own: the whole page (it may run on to a second one)
  | 'halves' // Learner A above Learner B, cut in the middle, when both fit at their normal size; else a page each
  | 'cards' // cards to cut out
  | 'teacher' // for the teacher only: it prints with the teacher's notes, never in a learner's hands
  | 'none'; // one small line in the task

export type PaperKind = {
  form: PaperForm;
  /** For the learner, on the lesson page. */
  line: string;
  /** For the teacher, at the top of the worksheet: how many to print. */
  each: string;
};

const EACH = { line: 'One each', each: 'One for each learner' };
const GROUP = { line: 'One for your group', each: 'One for each group' };
const SET = { line: 'One set for your group', each: 'One set for each group' };
const PAIR = { line: 'One each: ', each: 'One set for each pair' };
// Each kind as a sheet of its own. cut: it always is one. stay: it never is. pair: learner B's half goes on the last page of the lesson.
const SHEETS: Record<ActivityKind, PaperKind & { cut?: boolean; stay?: boolean; pair?: boolean }> = {
  dominoes: { form: 'cards', cut: true, ...SET },
  memory: { form: 'cards', cut: true, ...SET },
  strips: { form: 'cards', cut: true, ...SET },
  cue: { form: 'cards', ...SET },
  taboo: { form: 'cards', cut: true, ...SET },
  snap: { form: 'cards', cut: true, ...SET },
  goFish: { form: 'cards', cut: true, ...SET },
  tiles: { form: 'cards', cut: true, ...SET },
  findPartner: { form: 'cards', cut: true, line: 'One card each', each: 'One set for the class' },
  bingo: { form: 'cards', cut: true, line: 'One card each', each: 'One card for each learner' },

  spot: { form: 'halves', pair: true, ...PAIR },
  pairedCrossword: { form: 'halves', pair: true, ...PAIR },
  compareAccounts: { form: 'halves', pair: true, ...PAIR },

  secretPicture: { form: 'halves', pair: true, ...PAIR },

  board: { form: 'landscape', ...GROUP },
  counters: { form: 'landscape', ...GROUP },
  passWrite: { form: 'portrait', ...SET },
  // Its role cards are cut out, so they are always a worksheet (cutPieces in worksheetHtml.ts).
  caseConference: { form: 'portrait', ...SET },
  sealedBids: { form: 'portrait', line: 'One for your team', each: 'One for each team' },
  ships: { form: 'portrait', ...EACH },
  survey: { form: 'portrait', ...EACH },
  findSomeone: { form: 'portrait', ...EACH },
  guessChart: { form: 'portrait', ...EACH },
  languageMaze: { form: 'portrait', ...EACH },
  logicGrid: { form: 'portrait', ...EACH },
  formFill: { form: 'portrait', ...EACH },
  ranking: { form: 'portrait', stay: true, ...EACH },
  hangman: { form: 'portrait', ...EACH },
  opinion: { form: 'portrait', ...EACH },

  backToBoard: { form: 'teacher', line: 'Your teacher has the words', each: '' },
  speaking: { form: 'none', line: '', each: '' },
};

type Placed = Pick<ActivityConfig, 'kind' | 'items'> & Partial<Pick<ActivityConfig, 'settings'>>;
/** Whether the teacher can choose where this activity prints. */
export const canMove = (c: Placed) => !SHEETS[c.kind].cut && !SHEETS[c.kind].stay && SHEETS[c.kind].form !== 'teacher' && SHEETS[c.kind].form !== 'none';
/** Partners have different halves of it. */
export const isPairSheet = (kind: ActivityKind) => !!SHEETS[kind].pair;
/** Where an activity prints, and the words about it. place: the task's print.place, which always wins. */
export function paperKind(c: Placed, place?: string | null): PaperKind {
  const inLesson = SHEETS[c.kind].stay || canMove(c) && (place ? place === 'lesson' : c.kind !== 'cue' || c.items.length < 2);
  if (inLesson) return { ...SHEETS[c.kind], form: 'inline' };
  // Snakes and ladders stand upright; the other boards are turned.
  return c.kind === 'board' && boardStyleOf(c.settings?.boardStyle) === 'ladders' ? { ...SHEETS.board, form: 'portrait' } : SHEETS[c.kind];
}
/** What the teacher can choose about where a task's activities print. cut: they are cut out, so there is no choice. tight: a big board, still in the lesson. */
export type PlaceChoice = { on: 'lesson' | 'sheet'; cut: boolean; tight: boolean };
/** Null when there is nothing to say: no activity, or one that only prints in the lesson. */
export function placeChoice(content?: JSONContent | null, place?: string | null): PlaceChoice | null {
  const found: ActivityConfig[] = [];
  const look = (node: JSONContent) => { if (node.type === 'communicativeActivity') found.push(configFromNode(node)); else node.content?.forEach(look); };
  if (content) look(content);
  const free = found.filter(canMove);
  if (!free.length) return found.some(c => SHEETS[c.kind].cut) ? { on: 'sheet', cut: true, tight: false } : null;
  const on = free.every(c => paperKind(c, place).form === 'inline') ? 'lesson' : 'sheet';
  return { on, cut: false, tight: on === 'lesson' && free.some(c => (c.kind === 'board' || c.kind === 'counters') && c.items.length > 16) };
}
export const placeLabel = (on: PlaceChoice['on']) => on === 'sheet' ? 'Print it inside the lesson' : 'Move to a worksheet';

/** Kinds that need the page's whole width in Dense, when they print in the lesson. */
export const WIDE_KINDS: ActivityKind[] = ['board', 'opinion', 'findSomeone', 'passWrite', 'counters', 'languageMaze', 'guessChart', 'sealedBids', 'hangman', 'survey', 'caseConference', 'formFill', 'logicGrid', 'pairedCrossword'];

/** A task written in two or more versions, and an ordinary task's own cards to cut out. */
export const VERSIONS_PAPER: PaperKind = { form: 'halves', line: 'One each: ', each: 'One set for each pair' };
export const CARDS_PAPER: PaperKind = { form: 'cards', line: 'Cards to cut out, on their own page after the lesson', each: 'One set for each group' };

/** "A or B", "A, B or C". */
export const lettersLine = (letters: string[]) => letters.join(', ').replace(/, ([^,]*)$/, ' or $1');

/** An activity whose words to call or explain go with the teacher's notes. */
export const teacherWords = (c: ActivityConfig) => c.kind === 'bingo' || c.kind === 'backToBoard';
