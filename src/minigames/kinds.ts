import { MISSING, NOUGHTS, ODD } from './classicKinds';
import { TRACK } from './dashKinds';
import { DOUBLE, LADDER } from './prizeKinds';
import type { Here } from './classicRules';
import { playable, type MiniGame, type MiniItem, type MiniKind, type MiniSettings } from './model';
import type { MiniPlay } from './rules';
import { MOST_GROUPS, sortProblem } from './more';
import { fuse, herd, holder, passedTo } from './soundRules';
import { dressed } from './characters';
import { huntOf, playableLines, lineProblem, sentenceOf, tokensOf, trainLeaves } from './sentences';
import { bridgeEnds, lettersToPlace } from './spell';

/** One moment of a play, for a game that works out more than a word and its answer: which item, since when, and who is there. */
export type Ctx = { game: MiniGame; play: MiniPlay; words: MiniItem[]; i: number; from: number; g: number; ended: boolean; me: string; people: Here[]; /** This screen shows it with nothing moving by itself. */ still?: boolean; /** The answer that has just been given, while everybody still waits to see whether it is right. */ held?: string };
/** What the player lays over the picture to answer with: answers to choose from, a box to type in, or something to say
 * aloud and then judge. id: another one is a new question. can: this person may answer. v: what `reply` is given.
 * votes: who has chosen it. show: what can be looked at after speaking; first: only then is it judged. */
export type Panel = {
  id: string; how: 'choose' | 'type' | 'say' | 'wait'; can: boolean; note?: string; long?: boolean;
  options?: { v: string; label: string; votes?: string[]; tried?: boolean; got?: boolean }[]; frame?: [string, string]; show?: string; first?: boolean; yes?: string; no?: string;
};

// What the rules, the plain version and the teacher's live answers need to know about each game, with nothing drawn.
// A game that is not listed here plays like Pop-ups: the clue is asked and a word is chosen.
export type KindRules = {
  /** What the learner reads on the plate at the top. */
  ask: (it: MiniItem) => string;
  /** What is chosen to answer it, on a sign or a button. */
  answer: (it: MiniItem) => string;
  /** The thing that moves carries the question itself, so the plate doesn't show it a second time. */
  shown?: true;
  /** The parts of the answer, in the order they go in, for a game whose answer is built: the letters of a word, the
   * words of a sentence. `api.placed(n)` says how many are in, and the teacher sees it. Empty: it is one answer. */
  steps: (it: MiniItem) => string[];
  /** The game's own hurry. name: its switch in the settings. ends: how many seconds after a word begins it is lost,
   * with this many parts in place. The world shows it coming.
   * always: the time is there either way, and the switch only makes it shorter. n: how many items came before. */
  rush?: { name: string; hint: string; always?: true; ends: (it: MiniItem, placed: number, n: number, s: MiniSettings) => number | null };
  /** It is listened to: each word is said when it begins (voice.ts, SAYS), and the plate has a button to hear it again.
   * 'after': only once somebody has had a try, because hearing it would give the answer away. */
  listen: boolean | 'after';
  /** A word ends by itself, for everyone at the same moment, this many seconds after it began, and counts as done.
   * `seed`: the play's. */
  ends?: (seed: string, i: number) => number;
  /** Something goes round the people there: who has it now. It is shown, and stops nobody (`turn` does). */
  with?: (seed: string, i: number, play: MiniPlay, people: string[]) => string;
  /** People talk and nothing is right or wrong: no score, no tries, no stars. It counts what `placed` counts, called
   * this: one, and more than one. */
  talk?: [string, string];
  /** What there is to choose from, where it isn't other answers from the list. */
  among?: (words: MiniItem[], i: number, seed: string) => string[];
  /** What an item is called in the result, to the teacher and by a screen reader. */
  name: (it: MiniItem) => string;
  /** What has to change in the list before this game can be played, said to the teacher, or ''. */
  problem?: (items: MiniItem[]) => string;
  /** What the items are: one, and more than one. */
  noun: [string, string];
  /** Seconds more to show how an item ended, for one that is played back. */
  hold: (it: MiniItem, at?: { game: MiniGame; play: MiniPlay; i: number }) => number;
  /** Whose turn it is when several people play together, from who is there (always in the same order) and the game so
   * far. Nobody else's answers count then. Left out: anyone may answer at any time. */
  turn?: (play: MiniPlay, people: string[]) => string | null;
  /** The tries are for each word, not for the whole game. */
  perWord: boolean;
  /** Under Time, where each one has a time of its own that no setting turns off. */ each?: string;
  /** The plain version, for a device that can't draw the world: letters or words to put in order, or answers to choose from. */
  plain: 'letters' | 'choose' | 'drums' | 'potato' | 'order' | 'mend' | 'classic';
  /** How many answers there are to choose from at once. */
  choices: number;
  /** How to play, on the start screen: one short line each for touch and for a keyboard. */
  touch: string; keys: string;
  /** It also has a frame of 3 by 4 for a phone held upright, and its world stands differently in it (`shape`). */
  tall?: true;
  // For a game whose items aren't simply the teacher's words, one after another (classicKinds.ts). Each is optional.
  /** What is asked, in order: the rounds or the turns. null: nobody has played yet. */
  list?: (game: MiniGame, play: MiniPlay | null) => MiniItem[];
  /** They are asked in that order, never shuffled. */
  fixed?: true;
  /** One that was wrong comes back later, after the others, and is only over when it is right. */
  later?: true;
  /** It is steered like a runner: buttons for left, right, up and down stand in the picture, for a mouse or a thumb. */
  steers?: true;
  /** Settings that mean nothing here. */
  hide?: ('time' | 'lives' | 'shuffle')[];
  /** The question and its answers are on one large card of their own (QuizCard.tsx), and the scene stands over or beside it. */
  card?: true;
  /** One wrong answer ends it, so what was never asked wasn't missed. */
  stops?: true;
  /** What it is worth, where that isn't points for each answer. */
  score?: (game: MiniGame, play: MiniPlay) => number;
  /** What the plate says now, what there is to answer with, and a line under the plate's question. */
  plate?: (c: Ctx) => string; panel?: (c: Ctx) => Panel | null; note?: (c: Ctx) => string;
  /** About how many letters the longest thing on the plate has. */
  letters?: (game: MiniGame) => number;
  /** Somebody did or chose something, in one short text: the play after it. */
  reply?: (c: Ctx, v: string) => MiniPlay;
  /** What happens by itself, the same whichever screen notices: the computer's go, the sides, what a group agreed. */
  auto?: (c: Ctx) => MiniPlay;
  /** Beside the score, and in its place when there are icons: whose turn it is and who has won what. */
  facts?: (c: Ctx) => { text: string; icon?: 'x' | 'o' | 'coin'; now?: boolean; /** Read before it by a screen reader. */ say?: string }[];
  /** How it ended. stars: null for none; left out: the usual ones. */
  result?: (c: Ctx) => { title: string; line: string; stars?: number | null } | null;
  /** The teacher's one line about it. */
  progress?: (game: MiniGame, play: MiniPlay) => string;
};
const USUAL: KindRules = { ask: (i) => i.c, answer: (i) => i.w, name: (i) => i.w, steps: () => [], listen: false, noun: ['word', 'words'], hold: () => 0, perWord: false, plain: 'choose', choices: 4, touch: 'Tap the right word.', keys: 'Tab to a word, then Enter.' };
// A sentence is read aloud when it is right, so its end stays a little longer. One hard one never ends the game.
const SENTENCE = (game: 'train' | 'bugs' | 'echo'): Partial<KindRules> => ({
  perWord: true, answer: (i) => sentenceOf(i.w), name: (i) => sentenceOf(i.w), noun: ['sentence', 'sentences'], plain: 'order', steps: (i) => tokensOf(sentenceOf(i.w)), hold: (i) => 0.6 + tokensOf(sentenceOf(i.w)).length * 0.35,
  problem: (items) => (playableLines(game, items).length ? '' : items.map((i) => lineProblem(game, i)).find(Boolean) ?? ''),
});
const KINDS: Partial<Record<MiniKind, Partial<KindRules>>> = {
  // One hard word never ends Word bridge.
  bridge: { perWord: true, steps: (i) => lettersToPlace(i.w), rush: { name: 'The bridge crumbles', hint: 'The bridge falls slowly behind the runner. Learners get more time for long words.', ends: bridgeEnds }, plain: 'letters', touch: 'Tap the letters in order, or drag them.', keys: 'Or type the word.' },
  popup: { touch: 'Tap the word that fits the clue.', keys: 'Or press the number on the word: 1, 2, 3…' },
  maze: { touch: 'Swipe to run, or tap where to go.', keys: 'Or use the arrow keys, or W, A, S and D.' },
  balloon: { touch: 'Pop the balloon with the right word.', keys: 'Or press the number on the balloon: 1, 2, 3…' },
  fruit: { touch: 'Tap the fruit with the right word.', keys: 'Or press the number on the fruit: 1, 2, 3…' },
  // The word is asked, and its group is the answer.
  sort: { ask: (i) => i.w, answer: (i) => i.c, shown: true, choices: MOST_GROUPS, touch: 'Drag the word to its truck, or tap the truck.', keys: 'Or press the truck’s number: 1, 2, 3…', problem: sortProblem },
  // It is over for a word when it has walked past too often, so one word never ends the game.
  safari: { tall: true, each: 'Each animal keeps walking, so learners can miss a word. They’ll see it again later.', ask: () => 'Which word do you hear?', perWord: true, listen: true, among: (words, i, seed) => herd(words, i, 0, seed).signs, touch: 'Listen, then tap the word you hear.', keys: 'Or press the number beside the word: 1, 2, 3…' },
  drums: { tall: true, ask: (i) => i.w, perWord: true, listen: 'after', hold: () => 2.6, plain: 'drums', touch: 'One tap for each syllable: the small drum, or the big one for the strong syllable.', keys: 'Or press 1 for the small drum and 2 for the big one.' },
  potato: { auto: (c) => dressed(c.play, c.people), tall: true, ask: (i) => i.w + (i.c ? ` (${i.c}…)` : ''), noun: ['round', 'rounds'], talk: ['pass', 'passes'], ends: fuse, with: (seed, i, play, people) => holder(people.map((id) => ({ id, name: '' })), seed, i, passedTo(play.m)), hold: () => 1.4, plain: 'potato', touch: 'Say an answer aloud, then tap the potato to pass it on.', keys: 'Or press the space bar.' },
  train: { tall: true, ...SENTENCE('train'), ask: (i) => i.c || 'Put the words in order.', rush: { name: 'The train leaves', hint: 'The train waits longer for a longer sentence. If you turn this setting off, the train waits until the sentence is ready.', ends: (i) => trainLeaves(tokensOf(sentenceOf(i.w)).length) }, touch: 'Tap the words in order, or drag them to the train.', keys: 'Or press the first letter of a word.' },
  bugs: { tall: true, ...SENTENCE('bugs'), ask: (i) => { const n = huntOf(i).bugs.length; return n === 1 ? 'Find the mistake and correct it.' : `Find ${n} mistakes and correct them.`; }, plain: 'mend', steps: (i) => huntOf(i).bugs.map((b) => b.put.join(' ')), touch: 'Tap a word that is wrong, then choose the right one. Some bugs sit on words that are fine.', keys: 'Or use the arrow keys and Enter, then press the number of the right words.' },
  echo: { tall: true, ...SENTENCE('echo'), ask: (i) => i.c || 'Listen, then build the sentence.', touch: 'Tap Listen, then tap the bubbles in order.', keys: 'Or press the space bar, then the first letter of each word.' },
  noughts: NOUGHTS, odd: ODD, missing: MISSING, track: TRACK, ladder: LADDER, double: DOUBLE,
};
export const kindOf = (k: MiniKind): KindRules => ({ ...USUAL, ...KINDS[k] });
/** What a teacher types for this game, line by line: one, and more than one. What’s missing makes its rounds from things. */
export const typedIn = (k: MiniKind): [string, string] => (k === 'missing' ? ['thing', 'things'] : k === 'potato' ? ['topic', 'topics'] : kindOf(k).noun);
/** How many of a game's words (or sentences, or questions) are ready to play, in words. */
export const readyIn = (m: Pick<MiniGame, 'game' | 'items'>): string => { const n = playable(m.items ?? [], m.game).length, [one, more] = typedIn(m.game); return n ? `${n} ${n === 1 ? one : more}` : `No ${more} yet`; };
