import { isSentenceGame, playableLines } from './sentences';
import { beatsOf } from './soundRules';

// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
export type MiniItem = { w: string; c: string };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'balloon' | 'fruit' | 'sort' | 'safari' | 'drums' | 'potato' | 'train' | 'bugs' | 'echo';
// rush: the game's own hurry (Word bridge crumbles), on unless the teacher turns it off.
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
/** How a game is dressed: a toy world for young learners, or a grown-up one. The class's lesson style decides unless the teacher does. */
export type MiniLook = 'young' | 'adult';
// For the sentence games (sentences.ts). capitals: words keep the capital that starts a sentence. plays: how many times
// a sentence can be heard in Echo cave, once when it isn't set.
export type MiniSettings = { time: number; lives: number; shuffle: boolean; sound: boolean; rush?: boolean; capitals?: boolean; plays?: number };
// A recording kept with the game: what it says, and the sound (its id where the game's other media are kept). by: made
// with one of our voices, or the teacher's own. voice.ts plays them, voiceMake.ts makes them.
export type MiniSound = { say: string; audioId: string; by: 'voice' | 'own' };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings; sounds?: MiniSound[]; look?: MiniLook };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start
// page and the settings a game stands in; one that says nothing is a word game. words: what else a teacher may
// search for. about: what Add says about it, in two or three short sentences. optional: the second column can be left
// empty.
export type MiniGroup = 'words' | 'sentences' | 'sounds';
export const MINI_GROUPS: { k: MiniGroup; name: string }[] = [{ k: 'words', name: 'Words' }, { k: 'sentences', name: 'Sentences' }, { k: 'sounds', name: 'Sounds and speaking' }];
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup; words?: string[]; about?: string; optional?: true; looks?: true }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1, looks: true, words: ['spelling', 'spell', 'letters', 'guess the word', 'hangman'], about: 'Learners read the clue and spell the word, letter by letter. Each right letter lays a plank, and the bridge falls away behind them. You see each answer as they play.' },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and tap the word that fits before it ducks away. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4, looks: true, words: ['match', 'meaning', 'chase'], about: 'Learners read the clue and run through a maze to the word that fits, away from the chasers. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and pop the balloon with the word that fits. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the fruit with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and catch the fruit with the word that fits before it falls. The other words in your list are the wrong answers. You see each answer as they play.' },
  // The clue is the group here.
  { k: 'sort', name: 'Speed sort', line: 'Send each word to the truck of its group.', min: 4, labels: ['Word', 'Group'], looks: true, words: ['group', 'categories', 'sorting', 'classify'], about: 'Words come along a belt, a little faster each time. Learners send each one to the truck of its group. Use two to four groups. You see each answer as they play.' },
  { k: 'safari', name: 'Sound safari', line: 'Hear a word, then photograph the animal that carries it.', min: 2, labels: ['Word', 'Similar word'], looks: true, group: 'sounds', words: ['listening', 'minimal pairs', 'pronunciation', 'sounds'], about: 'Learners hear a word and look for it among similar ones, on signs that animals carry past. They photograph the animal with the word they heard. You see each answer as they play.' },
  { k: 'drums', name: 'Stress drums', line: 'Tap a word’s rhythm, its strong syllable on the big drum.', min: 1, labels: ['Word', 'Stress pattern'], looks: true, group: 'sounds', words: ['word stress', 'pronunciation', 'syllables', 'rhythm'], about: 'Learners read a word and tap its rhythm on two drums, with the strong syllable on the big one. Then they hear how it should go. You see each answer as they play.' },
  { k: 'potato', name: 'Hot potato', line: 'Say an answer, then pass the potato before it goes off.', min: 1, labels: ['Topic', 'Example'], looks: true, group: 'sounds', optional: true, words: ['speaking', 'vocabulary', 'warmer', 'categories', 'quick answers'], about: 'Learners say something that fits the topic, then pass the potato on before it goes off. It works on one screen for the whole class, or between learners’ own screens. Nothing they say is recorded or checked.' },
  { k: 'train', name: 'Sentence train', line: 'Couple the words in order before the train leaves.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['word order', 'unscramble', 'jumbled'], about: 'Learners couple the words in order, and the train pulls away with the sentence. It leaves without them if they take too long. You see each answer as they play.' },
  { k: 'bugs', name: 'Bug hunt', line: 'Find the bugs that sit on mistakes, and mend the sentence.', min: 1, looks: true, labels: ['Correct sentence', 'Mistaken sentence'], group: 'sentences', words: ['error correction', 'mistakes', 'grammar', 'proofreading'], about: 'Learners look for the bugs that sit on mistakes, and choose the right words. Some bugs sit on words that are fine. You see each answer as they play.' },
  { k: 'echo', name: 'Echo cave', line: 'Hear a sentence, then rebuild it as its echo fades.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['dictation', 'listening', 'word order'], about: 'Learners hear a sentence and rebuild it from bubbles while the words fade. You choose how many times they can hear it. You see each answer as they play.' },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniLabels = (k: string): [string, string] => MINI_GAMES.find((g) => g.k === k)?.labels ?? ['Word', 'Clue'];
export const miniGroup = (k: string): MiniGroup => MINI_GAMES.find((g) => g.k === k)?.group ?? 'words';
// The groups that have a game, each with its games.
export const miniGroups = () => MINI_GROUPS.map((g) => ({ ...g, games: MINI_GAMES.filter((x) => miniGroup(x.k) === g.k) })).filter((g) => g.games.length);
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written. `game` says which game they are for: in some the
// second can be left empty, and in Stress drums it has to say which syllable is strong.
export const playable = (items: MiniItem[], game?: MiniKind) => {
  if (game && isSentenceGame(game)) return playableLines(game, items);
  const optional = MINI_GAMES.find((g) => g.k === game)?.optional;
  return items.map((i) => ({ w: i.w.trim(), c: i.c.trim() })).filter((i) => i.w && (i.c || optional) && (game !== 'drums' || beatsOf(i.c).length > 0));
};
/** The look this game is played in: the teacher's choice, or the class's. A game with one world has the young look. (`looks` in MINI_GAMES: it has a grown-up world too.) */
export const lookOf = (game: Pick<MiniGame, 'game' | 'look'>, usual: MiniLook = 'adult'): MiniLook => (MINI_GAMES.find((g) => g.k === game.game)?.looks ? game.look ?? usual : 'young');
