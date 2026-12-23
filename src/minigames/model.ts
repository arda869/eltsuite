import { isSentenceGame, playableLines } from './sentences';
import { beatsOf } from './soundRules';

// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
export type MiniItem = { w: string; c: string };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'safari' | 'drums' | 'potato' | 'train' | 'bugs' | 'echo';
// rush: the game's own hurry (Word bridge crumbles), on unless the teacher turns it off.
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
// For the sentence games (sentences.ts). capitals: words keep the capital that starts a sentence. plays: how many times
// a sentence can be heard in Echo cave, once when it isn't set.
export type MiniSettings = { time: number; lives: number; shuffle: boolean; sound: boolean; rush?: boolean; capitals?: boolean; plays?: number };
// A recording kept with the game: what it says, and the sound (its id where the game's other media are kept). by: made
// with one of our voices, or the teacher's own. voice.ts plays them, voiceMake.ts makes them.
export type MiniSound = { say: string; audioId: string; by: 'voice' | 'own' };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings; sounds?: MiniSound[] };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start page and
// the settings a game stands in; one that says nothing is a word game. optional: the second column can be left empty,
// and where it has no name there is none.
export type MiniGroup = 'words' | 'sentences' | 'sounds';
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup; optional?: true }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1 },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3 },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4 },
  { k: 'safari', name: 'Sound safari', line: 'Hear a word, then photograph the animal that carries it.', min: 2, labels: ['Word', 'Similar word'], group: 'sounds' },
  { k: 'drums', name: 'Stress drums', line: 'Tap the rhythm of a word. The strong syllable goes on the big drum.', min: 1, labels: ['Word', 'Stress pattern'], group: 'sounds' },
  { k: 'potato', name: 'Hot potato', line: 'Say an answer, then pass the potato before it goes off.', min: 1, labels: ['Topic', 'Example'], group: 'sounds', optional: true },
  { k: 'train', name: 'Sentence train', line: 'Couple the words in order before the train leaves.', min: 1, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true },
  { k: 'bugs', name: 'Bug hunt', line: 'Find the bugs that sit on mistakes, and mend the sentence.', min: 1, labels: ['Correct sentence', 'Sentence with a mistake'], group: 'sentences' },
  { k: 'echo', name: 'Echo cave', line: 'Hear a sentence, then rebuild it as its echo fades.', min: 1, labels: ['Sentence', ''], group: 'sentences', optional: true },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written. `game` says which game they are for: in some the
// second can be left empty, and in Stress drums it has to say which syllable is strong.
export const playable = (items: MiniItem[], game?: MiniKind) => {
  if (game && isSentenceGame(game)) return playableLines(game, items);
  const optional = MINI_GAMES.find((g) => g.k === game)?.optional;
  return items.map((i) => ({ w: i.w.trim(), c: i.c.trim() })).filter((i) => i.w && (i.c || optional) && (game !== 'drums' || beatsOf(i.c).length > 0));
};
