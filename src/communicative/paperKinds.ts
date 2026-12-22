import { type ActivityConfig, type ActivityKind } from './model';

// How each communicative activity prints. Every activity is a worksheet of its own after the lesson, and the
// task in the lesson only says which one ("Worksheet 2 · One for your group"). This table is the one place
// that decides the shape of the page and how many to print: the print engine (worksheetHtml.ts), the Paper
// view, the Print window and the Word file all read it.
export type PaperForm =
  | 'landscape' // the whole page, turned: a board needs the width
  | 'portrait' // the whole page (it may run on to a second one)
  | 'halves' // Learner A above Learner B, cut in the middle, when both fit at their normal size; else a page each
  | 'copies' // the same sheet twice on a page, cut in the middle, when it fits; else once
  | 'cards' // cards to cut out
  | 'teacher' // for the teacher only: it prints with the teacher's notes, never in a learner's hands
  | 'none'; // one line in the task, no worksheet

export type PaperKind = {
  form: PaperForm;
  /** For the learner, on the lesson page. */
  line: string;
  /** For the teacher, at the top of the worksheet: how many to print. */
  each: string;
};

export const PAPER_KINDS: Record<ActivityKind, PaperKind> = {
  board: { form: 'landscape', line: 'One for your group', each: 'One for each group' },
  counters: { form: 'landscape', line: 'One for your group', each: 'One for each group' },

  spot: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },
  pairedCrossword: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },
  compareAccounts: { form: 'halves', line: 'One each: ', each: 'One set for each pair' },

  survey: { form: 'copies', line: 'One each', each: 'One for each learner' },
  findSomeone: { form: 'copies', line: 'One each', each: 'One for each learner' },
  guessChart: { form: 'copies', line: 'One each', each: 'One for each learner' },
  sealedBids: { form: 'copies', line: 'One for your team', each: 'One for each team' },

  languageMaze: { form: 'portrait', line: 'One each', each: 'One for each learner' },
  logicGrid: { form: 'portrait', line: 'One each', each: 'One for each learner' },
  formFill: { form: 'portrait', line: 'One each', each: 'One for each learner' },
  opinion: { form: 'portrait', line: 'One each', each: 'One for each learner' },
  hangman: { form: 'portrait', line: 'One for you and your partner', each: 'One for each pair' },
  passWrite: { form: 'portrait', line: 'One set for your group', each: 'One set for each group' },
  // The evidence and the record sheet are pages; its role cards are cut out.
  caseConference: { form: 'portrait', line: 'One set for your group', each: 'One set for each group' },

  dominoes: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  memory: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  strips: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
  ranking: { form: 'cards', line: 'One set for your group', each: 'One set for each group' },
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
