import { type ActivityConfig, type ActivityKind } from './model';

// How each communicative activity prints. The rule: what learners cut out, or a group shares, is a worksheet of
// its own after the lesson, and the task only says which one (“Worksheet 2 · One for your group”). Everything
// else prints in the lesson, in its own task. This table is the one place that decides it: the print engine
// (worksheetHtml.ts), the Paper view, the Print window and the Word file all read it.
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
  /** In the lesson: it needs both columns in Dense. */
  wide?: boolean;
};

export const PAPER_KINDS: Record<ActivityKind, PaperKind> = {
  board: { form: 'landscape', line: 'One for your group', each: 'One for each group' },
  counters: { form: 'landscape', line: 'One for your group', each: 'One for each group' },

  spot: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },
  pairedCrossword: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },
  compareAccounts: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },

  survey: { form: 'inline', line: '', each: '', wide: true },
  findSomeone: { form: 'inline', line: '', each: '', wide: true },
  guessChart: { form: 'inline', line: '', each: '', wide: true },
  sealedBids: { form: 'inline', line: '', each: '', wide: true },
  languageMaze: { form: 'inline', line: '', each: '', wide: true },
  logicGrid: { form: 'inline', line: '', each: '', wide: true },
  formFill: { form: 'inline', line: '', each: '', wide: true },
  ranking: { form: 'inline', line: '', each: '', wide: true },
  hangman: { form: 'inline', line: '', each: '', wide: true },
  opinion: { form: 'inline', line: '', each: '' },

  passWrite: { form: 'portrait', line: 'One set for your group', each: 'One set for each group' },
  // Its role cards are cut out, and the group shares the evidence and the record sheet.
  caseConference: { form: 'portrait', line: 'One set for your group', each: 'One set for each group' },

  dominoes: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  memory: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  strips: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  cue: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  taboo: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  snap: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  tiles: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  findPartner: { form: 'cards', line: 'One card each', each: 'One set for the class' },
  bingo: { form: 'cards', line: 'One card each', each: 'One card for each learner' },

  backToBoard: { form: 'teacher', line: 'Your teacher has the words', each: '' },
  speaking: { form: 'none', line: '', each: '' },
};

/** A task written in two or more versions, and an ordinary task's own cards to cut out. */
export const VERSIONS_PAPER: PaperKind = { form: 'halves', line: 'One each: ', each: 'One set for each pair' };
export const CARDS_PAPER: PaperKind = { form: 'cards', line: 'Cards to cut out', each: 'One set for each group' };

/** "A or B", "A, B or C". */
export const lettersLine = (letters: string[]) => letters.join(', ').replace(/, ([^,]*)$/, ' or $1');

/** What a coin does on a board now that no counters are printed. */
export const COIN_COUNTER = 'Use a coin as your counter.';

/** An activity whose words to call or explain go with the teacher's notes. */
export const teacherWords = (c: ActivityConfig) => c.kind === 'bingo' || PAPER_KINDS[c.kind].form === 'teacher';
