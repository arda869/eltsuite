import type { MiniItem, MiniKind } from './model';
import type { MiniPlay } from './rules';
import { MOST_GROUPS, sortProblem } from './more';
import { bridgeEnds, lettersToPlace } from './spell';

// What the rules, the plain version and the teacher's live answers need to know about each game, with nothing drawn.
// A game that is not listed here plays like Pop-ups: the clue is asked and a word is chosen.
export type KindRules = {
  /** What the learner reads on the plate at the top. */
  ask: (it: MiniItem) => string;
  /** What is chosen to answer it, on a sign or a button. */
  answer: (it: MiniItem) => string;
  /** The parts of the answer, in the order they go in, for a game whose answer is built: the letters of a word, the
   * words of a sentence. `api.placed(n)` says how many are in, and the teacher sees it. Empty: it is one answer. */
  steps: (it: MiniItem) => string[];
  /** The game's own hurry. name: its switch in the settings. ends: how many seconds after a word begins it is lost,
   * with this many parts in place. The world shows it coming. */
  rush?: { name: string; hint: string; ends: (it: MiniItem, placed: number) => number };
  /** It is listened to: the plate has a button that plays the item's sound. */
  listen: boolean;
  /** Whose turn it is when several people play together, from who is there (always in the same order) and the game so
   * far. Nobody else's answers count then. Left out: anyone may answer at any time. */
  turn?: (play: MiniPlay, people: string[]) => string | null;
  /** The tries are for each word, not for the whole game. */
  perWord: boolean;
  /** The plain version, for a device that can't draw the world: letters to put in order, or answers to choose from. */
  plain: 'letters' | 'choose';
  /** How many answers there are to choose from at once. */
  choices: number;
  /** How to play, on the start screen: one short line each for touch and for a keyboard. */
  touch: string; keys: string;
  /** What has to change in the list before this game can be played, said to the teacher, or ''. */
  problem?: (items: MiniItem[]) => string;
};
const USUAL: KindRules = { ask: (i) => i.c, answer: (i) => i.w, steps: () => [], listen: false, perWord: false, plain: 'choose', choices: 4, touch: 'Tap the right word.', keys: 'Tab to a word, then Enter.' };
const KINDS: Partial<Record<MiniKind, Partial<KindRules>>> = {
  // One hard word never ends Word bridge.
  bridge: { perWord: true, steps: (i) => lettersToPlace(i.w), rush: { name: 'The bridge crumbles', hint: 'It falls away behind the runner, slowly. Long words get more time.', ends: bridgeEnds }, plain: 'letters', touch: 'Tap the letters in order, or drag them.', keys: 'Or type the word.' },
  popup: { touch: 'Tap the word that fits the clue.', keys: 'Or press the number of its burrow.' },
  maze: { touch: 'Swipe to run, or tap where to go.', keys: 'Or use the arrow keys.' },
  balloon: { touch: 'Pop the balloon with the right word.', keys: 'Or press its number.' },
  fruit: { touch: 'Tap the fruit with the right word.', keys: 'Or press its number.' },
  // The word is asked, and its group is the answer.
  sort: { ask: (i) => i.w, answer: (i) => i.c, choices: MOST_GROUPS, touch: 'Drag the word to its truck, or tap the truck.', keys: 'Or press the truck’s number.', problem: sortProblem },
};
export const kindOf = (k: MiniKind): KindRules => ({ ...USUAL, ...KINDS[k] });
