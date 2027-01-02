import type { JSONContent } from '@tiptap/core';
import { isSentenceGame, playableLines } from './sentences';
import { goodSet } from './classicRules';
import { beatsOf } from './soundRules';
import { besideWords, picturedClue, type About } from './dress';
import { meant, type Aside, type Kept } from './change';

// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
// p: its pictures, by their place in it (“media:…” or an address), and cp: those of the second column. rich: the same words
// with their formatting. about: what a picture shows, and whether its words stand with it. dress.ts reads all of them. kept: what
// this line was in the games it was typed for (change.ts).
export type MiniItem = { w: string; c: string; p?: string[]; cp?: string[]; rich?: { w?: JSONContent; c?: JSONContent }; about?: Record<string, About>; kept?: Kept };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'balloon' | 'fruit' | 'sort' | 'safari' | 'drums' | 'potato' | 'train' | 'bugs' | 'echo' | 'noughts' | 'odd' | 'missing' | 'track' | 'ladder' | 'double';
/** How a game is dressed: a toy world for young learners, a grown-up one, or simple: cut paper in full colour (flat/). The class's
 * lesson style decides between the first two unless the teacher does; simple is always the teacher's choice. */
export type MiniLook = 'young' | 'adult' | 'simple';
export const MINI_LOOKS: [MiniLook, string][] = [['young', 'Young learner'], ['adult', 'Adult'], ['simple', 'Simple']];
export const isMiniLook = (v: unknown): v is MiniLook => MINI_LOOKS.some(([k]) => k === v);
// rush: the game's own hurry (Word bridge crumbles), on unless the teacher turns it off.
// time: seconds for the whole game, 0 for none. lives: kept from older games, and no longer read: hearts are for one word now (rules.ts, LIVES).
// The rest belong to one game each, and are left out until a teacher changes them (classicRules.ts says what they start as).
// computer: it plays against a learner who is alone (rival.ts). level: how good it is, 0 easy, 1 fair, 2 hard. In Noughts and crosses it
// always plays when nobody else is there.
// Noughts and crosses. size: 3 or 4 squares across. row: how many in a row win. give: a wrong answer gives the square to the other
// side. best: of how many games.
// Odd one out. each: seconds for a set, 0 for none. why: 0 no reason, 1 choose one, 2 say it.
// What’s missing. change: what happens (CHANGE). things: the most on the tray. see: seconds to look, 0 by how many there are.
// rounds. by: 0 choose, 1 type, 2 say. frame: the sentence the thing goes into, with … for it.
// Track dash. pace: 0 calm, 1 normal, 2 fast. blocks: what lies on the tracks, 0 nothing, 1 some, 2 many. rounds: how many questions, 0 for all.
// Double up. rounds: how many questions a go has.
// The sentence games (sentences.ts). capitals: words keep the capital that starts a sentence. plays: how many times a sentence
// can be heard in Echo cave, once when it isn't set.
export type MiniSettings = {
  time: number; lives: number; shuffle: boolean; sound: boolean; rush?: boolean; level?: number;
  size?: number; row?: number; give?: boolean; best?: number;
  each?: number; why?: number; computer?: boolean;
  change?: number; things?: number; see?: number; rounds?: number; by?: number; frame?: string;
  pace?: number; blocks?: number;
  capitals?: boolean; plays?: number;
};
// A recording kept with the game: what it says, and the sound (its id where the game's other media are kept). by: made
// with one of our voices, or the teacher's own. voice.ts plays them, voiceMake.ts makes them.
export type MiniSound = { say: string; audioId: string; by: 'voice' | 'own' };
// aside: lists typed for games that need another kind of list (change.ts).
export type MiniFrom = { id: string; title: string; at: number };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings; sounds?: MiniSound[]; look?: MiniLook; /** The file in My Files this one is a copy of, and when it was copied (fromFile.ts). */ from?: MiniFrom; aside?: Aside; /** The lines a new game came with (samples.ts). */ sample?: { name: string; lines: string[] } };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[]; /** Every one was got at once, the first time or when it came back: three stars. */ full: boolean };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start
// page and the settings a game stands in; one that says nothing is a word game. words: what else a teacher may
// search for. about: what Add says about it, in two or three short sentences. optional: the second column can be left
// empty. looks: it has a grown-up world and a simple one too. one: it has one column only.
export type MiniGroup = 'words' | 'classic' | 'sentences' | 'sounds';
export const MINI_GROUPS: { k: MiniGroup; name: string }[] = [{ k: 'words', name: 'Words' }, { k: 'classic', name: 'Classroom games' }, { k: 'sentences', name: 'Sentences' }, { k: 'sounds', name: 'Sounds and speaking' }];
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup; words?: string[]; about?: string; optional?: true; looks?: true; one?: true; /** How it can be played, where that isn’t every way there is (src/lib/playWays.ts). */ ways?: ('own' | 'groups' | 'computer')[] }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1, looks: true, words: ['spelling', 'spell', 'letters', 'guess the word', 'hangman'], about: 'Learners read the clue and spell the word, letter by letter. Each right letter adds a plank, and the bridge falls away behind them. You see each answer as they play.' },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and tap the right word before it disappears. The wrong answers are the other words in your list. You see each answer as they play.' },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4, looks: true, words: ['match', 'meaning', 'chase'], about: 'Learners read the clue and run through a maze to the right word, away from the chasers. The wrong answers are the other words in your list. You see each answer as they play.' },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and pop the balloon with the right word. The wrong answers are the other words in your list. You see each answer as they play.' },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the fruit with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and catch the fruit with the right word before it falls. The wrong answers are the other words in your list. You see each answer as they play.' },
  // The clue is the group here.
  { k: 'sort', name: 'Speed sort', line: 'Send each word to the truck for its group.', min: 4, labels: ['Word', 'Group'], looks: true, words: ['group', 'categories', 'sorting', 'classify'], about: 'Words come along a belt, a little faster each time. Learners send each word to the truck for its group. Use two to four groups. You see each answer as they play.' },
  { k: 'track', name: 'Track dash', line: 'Run through the right answer. Jump and dodge on the way.', min: 2, looks: true, labels: ['Answer', 'Question or clue'], optional: true, words: ['run', 'race', 'quiz', 'gap', 'choose', 'grammar', 'questions', 'multiple choice', 'reflexes'], about: 'Learners read the question and steer a runner to the track with the right answer. Between questions they jump, slide and collect stars. You see each answer as they play.' },
  { k: 'ladder', name: 'Top prize', line: 'Answer the questions and climb to the top prize.', min: 3, looks: true, labels: ['Answer', 'Question'], words: ['quiz', 'multiple choice', 'questions', 'grammar', 'revision', 'money', 'game show', 'quiz game', 'quiz show', 'climb', 'choose', 'test'], about: 'Learners answer up to ten questions, and each right answer is worth more. A wrong answer ends the game, but some steps are safe. Learners can use each of the three helps once. You see each answer as they play.' },
  { k: 'double', name: 'Double up', line: 'Right answers double your coins. Wrong ones cost nothing.', min: 3, looks: true, labels: ['Answer', 'Question'], words: ['quiz', 'multiple choice', 'questions', 'grammar', 'revision', 'money', 'coins', 'choose', 'test'], about: 'Learners start with 100 coins. A right answer doubles them. A wrong answer adds nothing, and no coins are lost. Learners see their wrong questions again later, for 100 coins each. You see each answer as they play.' },
  { k: 'safari', name: 'Sound safari', line: 'Hear a word, then photograph the right one.', min: 2, labels: ['Word', 'Similar words'], looks: true, group: 'sounds', words: ['listening', 'minimal pairs', 'pronunciation', 'sounds'], about: 'Learners hear a word and look for it among similar ones, on signs that animals carry past. They photograph the animal with the right word. You see each answer as they play.' },
  { k: 'drums', name: 'Stress drums', line: 'Tap a word’s rhythm, its strong syllable on the big drum.', min: 1, labels: ['Word', 'Stress pattern'], looks: true, group: 'sounds', words: ['word stress', 'pronunciation', 'syllables', 'rhythm'], about: 'Learners read a word and tap its rhythm on two drums, using the big one for the strong syllable. Then they hear the correct rhythm. You see each answer as they play.' },
  { k: 'potato', ways: ['groups'], name: 'Hot potato', line: 'Say an answer, then pass the potato before it goes off.', min: 1, labels: ['Topic', 'Example'], looks: true, group: 'sounds', optional: true, words: ['speaking', 'vocabulary', 'warmer', 'categories', 'quick answers'], about: 'Learners say something about the topic, then pass the potato on before it goes off. The class can share one screen, or learners can use their own. Nothing they say is recorded or checked.' },
  { k: 'train', name: 'Sentence train', line: 'Join the words in order before the train leaves.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['word order', 'unscramble', 'jumbled'], about: 'Learners join the words in order, and the train leaves with the sentence. If they take too long, it leaves without them. You see each answer as they play.' },
  { k: 'bugs', name: 'Bug hunt', line: 'Find the bugs on mistakes and correct the sentence.', min: 1, looks: true, labels: ['Correct sentence', 'Mistaken sentence'], group: 'sentences', words: ['error correction', 'mistakes', 'grammar', 'proofreading'], about: 'Learners look for the bugs on mistakes and choose the right words. Some bugs are on correct words. You see each answer as they play.' },
  { k: 'echo', name: 'Echo cave', line: 'Hear a sentence, then rebuild it as its echo fades.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['dictation', 'listening', 'word order'], about: 'Learners hear a sentence and rebuild it from bubbles while the words fade. You choose how many times they can hear it. You see each answer as they play.' },
  { k: 'noughts', name: 'Noughts and crosses', line: 'Answer to win a square. Get three in a row.', min: 1, looks: true, labels: ['Prompt', 'Answer'], group: 'classic', optional: true, words: ['tic tac toe', 'grid', 'team game', 'revision', 'quiz', 'three in a row'], about: 'Learners choose a square and answer its question to win it. Two learners or two teams take turns, or one learner plays against the computer. Use questions, gaps, choices or speaking prompts.' },
  { k: 'odd', name: 'Odd one out', line: 'Find the one that doesn’t belong, then say why.', min: 1, looks: true, labels: ['Set', 'Reason'], group: 'classic', optional: true, words: ['different', 'categories', 'vocabulary', 'reasons', 'sounds'], about: 'Learners tap the word or picture that doesn’t belong, then choose or say the reason. The game gets a little faster. You can accept more than one answer if each has a reason. A learner on their own can play against the computer if you turn that on.' },
  { k: 'missing', name: 'What’s missing', line: 'Look carefully. Then say what’s missing or different.', min: 6, looks: true, one: true, labels: ['Thing', 'Thing'], group: 'classic', optional: true, words: ['memory', 'kim', 'tray', 'vocabulary', 'there was', 'prepositions', 'pictures'], about: 'Learners look at a table of words or pictures. The lights go down, and something disappears, moves or changes. Learners choose, type or say what it was. You can give them a sentence to use.' },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniLabels = (k: string): [string, string] => MINI_GAMES.find((g) => g.k === k)?.labels ?? ['Word', 'Clue'];
/** What the part of the settings with its lines is called. */
export const miniSection = (k: string) => { if (k === 'ladder' || k === 'double') return 'Questions and answers'; const [a, b] = miniLabels(k); return MINI_GAMES.find((g) => g.k === k)?.one ? `${a}s` : `${a}s and ${b.toLowerCase().replace(/s?$/, 's')}`; };
/** What a teacher writes to make this game: “Add words”, “Add questions”. */
export const madeOf = (k: string) => (k === 'ladder' || k === 'double' ? 'questions' : miniGroup(k) === 'sentences' ? 'sentences' : k === 'odd' ? 'sets' : 'words');
/** The same on a tab, where a long one leaves no room for the others. */
export const miniTab = (k: string) => { const all = miniSection(k); return k === 'ladder' || k === 'double' ? 'Questions' : all.length > 16 ? all.split(' and ')[0] : all; };
export const miniGroup = (k: string): MiniGroup => MINI_GAMES.find((g) => g.k === k)?.group ?? 'words';
export const MOST_WORDS = 40;
/** The longest line of each column, in letters: a word, or a whole sentence where the game is made of them. */
export const lineMost = (k: string): { w: number; c: number } => (k === 'ladder' || k === 'double' ? { w: 80, c: 200 } : { w: miniGroup(k) === 'sentences' || k === 'odd' || k === 'noughts' || k === 'track' ? 160 : 40, c: 160 });
// The groups that have a game, each with its games.
export const miniGroups = () => MINI_GROUPS.map((g) => ({ ...g, games: MINI_GAMES.filter((x) => miniGroup(x.k) === g.k) })).filter((g) => g.games.length);
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
/** Lines as they were saved, with an empty word or clue where one was never written, so one missing never stops a lesson. */
export const wholeItems = (items?: Partial<MiniItem>[] | null): MiniItem[] => (items ?? []).map((i) => ({ ...i, w: String(i?.w ?? ''), c: String(i?.c ?? '') }));
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written. `game` says which game they are for: in some the
// second can be left empty, and in Stress drums it has to say which syllable is strong.
export const playable = (given: MiniItem[], game?: MiniKind) => {
  // A line written for another game (went | goed, or a set with its star) is played as it is meant.
  const items = game ? meant(given, game) : given;
  if (game && isSentenceGame(game)) return playableLines(game, items);
  const optional = MINI_GAMES.find((g) => g.k === game)?.optional;
  return items.map((i) => ({ w: i.w.trim(), c: i.c.trim(), ...besideWords(i) })).filter((i) => i.w && (i.c || picturedClue(i, game) || (optional && (game !== 'track' || i.p?.some(Boolean)))) && (game !== 'drums' || beatsOf(i.c).length > 0) && (game !== 'odd' || goodSet(i)) && ((game !== 'ladder' && game !== 'double') || !!i.w.split('|')[0].trim()));
};
/** The look this game is played in: the teacher's choice, or the class's. A game with one world has the young look. */
export const lookOf = (game: Pick<MiniGame, 'game' | 'look'>, usual: MiniLook = 'adult', /** A learner whose teacher turned on the simple look for them. */ simple = false): MiniLook => (!MINI_GAMES.find((g) => g.k === game.game)?.looks ? 'young' : simple ? 'simple' : game.look ?? usual);
