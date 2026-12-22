import { type ActivityConfig, type ActivityKind } from './model';

// How each communicative activity prints. The rule follows the lesson's Density:
//  - Cozy: only what learners cut (cards, or a sheet cut in half) is a worksheet of its own after the lesson.
//    Everything else, a board game too, prints in the lesson, in its own task.
//  - Dense: every activity is a worksheet of its own, and the task says which one (“Worksheet 2 · One each”).
// paperKind() is the one place that decides it: the print engine (worksheetHtml.ts), the Paper view, the Print
// window and the Word file all read it.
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
// Each kind as a sheet of its own. cut: learners cut it, so it is one in Cozy too.
const SHEETS: Record<ActivityKind, PaperKind & { cut?: boolean }> = {
  dominoes: { form: 'cards', cut: true, ...SET },
  memory: { form: 'cards', cut: true, ...SET },
  strips: { form: 'cards', cut: true, ...SET },
  cue: { form: 'cards', cut: true, ...SET },
  taboo: { form: 'cards', cut: true, ...SET },
  snap: { form: 'cards', cut: true, ...SET },
  tiles: { form: 'cards', cut: true, ...SET },
  findPartner: { form: 'cards', cut: true, line: 'One card each', each: 'One set for the class' },
  bingo: { form: 'cards', cut: true, line: 'One card each', each: 'One card for each learner' },

  spot: { form: 'halves', cut: true, ...PAIR },
  pairedCrossword: { form: 'halves', cut: true, ...PAIR },
  compareAccounts: { form: 'halves', cut: true, ...PAIR },

  board: { form: 'landscape', ...GROUP },
  counters: { form: 'landscape', ...GROUP },
  passWrite: { form: 'portrait', ...SET },
  // Its role cards are cut out, so they are a worksheet in Cozy too (cutPieces in worksheetHtml.ts).
  caseConference: { form: 'portrait', ...SET },
  sealedBids: { form: 'portrait', line: 'One for your team', each: 'One for each team' },
  survey: { form: 'portrait', ...EACH },
  findSomeone: { form: 'portrait', ...EACH },
  guessChart: { form: 'portrait', ...EACH },
  languageMaze: { form: 'portrait', ...EACH },
  logicGrid: { form: 'portrait', ...EACH },
  formFill: { form: 'portrait', ...EACH },
  ranking: { form: 'portrait', ...EACH },
  hangman: { form: 'portrait', ...EACH },
  opinion: { form: 'portrait', ...EACH },

  backToBoard: { form: 'teacher', line: 'Your teacher has the words', each: '' },
  speaking: { form: 'none', line: '', each: '' },
};

/** Where a kind of activity prints, and the words about it. dense: the lesson's Density. */
export function paperKind(kind: ActivityKind, dense: boolean): PaperKind {
  const sheet = SHEETS[kind];
  return dense || sheet.cut || sheet.form === 'teacher' || sheet.form === 'none' ? sheet : { ...sheet, form: 'inline' };
}

/** A task written in two or more versions, and an ordinary task's own cards to cut out. */
export const VERSIONS_PAPER: PaperKind = { form: 'halves', line: 'One each: ', each: 'One set for each pair' };
export const CARDS_PAPER: PaperKind = { form: 'cards', line: 'Cards to cut out', each: 'One set for each group' };

/** "A or B", "A, B or C". */
export const lettersLine = (letters: string[]) => letters.join(', ').replace(/, ([^,]*)$/, ' or $1');

/** An activity whose words to call or explain go with the teacher's notes. */
export const teacherWords = (c: ActivityConfig) => c.kind === 'bingo' || c.kind === 'backToBoard';
