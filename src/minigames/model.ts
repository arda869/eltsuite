import type { JSONContent } from '@tiptap/core';
import { isSentenceGame, playableLines } from './sentences';
import { goodSet } from './classicRules';
import { beatsOf } from './soundRules';
import { besideWords, picturedClue, type About } from './dress';

// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
// p: its pictures, by their place in it (“media:…” or an address), and cp: those of the second column. rich: the same words
// with their formatting. about: what a picture shows, and whether its words stand with it. dress.ts reads all of them.
export type MiniItem = { w: string; c: string; p?: string[]; cp?: string[]; rich?: { w?: JSONContent; c?: JSONContent }; about?: Record<string, About> };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'balloon' | 'fruit' | 'sort' | 'safari' | 'drums' | 'potato' | 'train' | 'bugs' | 'echo' | 'noughts' | 'odd' | 'missing' | 'track' | 'ladder' | 'double';
/** How a game is dressed: a toy world for young learners, a grown-up one, or simple: cut paper in full colour (flat/). The class's
 * lesson style decides between the first two unless the teacher does; simple is always the teacher's choice. */
export type MiniLook = 'young' | 'adult' | 'simple';
export const MINI_LOOKS: [MiniLook, string][] = [['young', 'Young learner'], ['adult', 'Adult'], ['simple', 'Simple']];
export const isMiniLook = (v: unknown): v is MiniLook => MINI_LOOKS.some(([k]) => k === v);
// rush: the game's own hurry (Word bridge crumbles), on unless the teacher turns it off.
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
// The rest belong to one game each, and are left out until a teacher changes them (classicRules.ts says what they start as).
// level: how good the computer is, 0 easy, 1 fair, 2 hard.
// Noughts and crosses. size: 3 or 4 squares across. row: how many in a row win. give: a wrong answer gives the square to the other
// side. best: of how many games.
// Odd one out. each: seconds for a set, 0 for none. why: 0 no reason, 1 choose one, 2 say it. computer: it plays along.
// What’s missing. change: what happens (CHANGE). things: the most on the tray. see: seconds to look, 0 by how many there are.
// rounds. by: 0 choose, 1 type, 2 say. frame: the sentence the thing goes into, with … for it.
// Track dash. pace: 0 calm, 1 normal, 2 fast. blocks: what lies on the tracks, 0 nothing, 1 some, 2 many. rounds: how many questions, 0 for all.
// Double or nothing. rounds: how many questions a go has. keep: false when learners can't put their coins away and start a new pile.
// The sentence games (sentences.ts). capitals: words keep the capital that starts a sentence. plays: how many times a sentence
// can be heard in Echo cave, once when it isn't set.
export type MiniSettings = {
  time: number; lives: number; shuffle: boolean; sound: boolean; rush?: boolean; level?: number;
  size?: number; row?: number; give?: boolean; best?: number;
  each?: number; why?: number; computer?: boolean;
  change?: number; things?: number; see?: number; rounds?: number; by?: number; frame?: string;
  pace?: number; blocks?: number; keep?: boolean;
  capitals?: boolean; plays?: number;
};
// A recording kept with the game: what it says, and the sound (its id where the game's other media are kept). by: made
// with one of our voices, or the teacher's own. voice.ts plays them, voiceMake.ts makes them.
export type MiniSound = { say: string; audioId: string; by: 'voice' | 'own' };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings; sounds?: MiniSound[]; look?: MiniLook };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start
// page and the settings a game stands in; one that says nothing is a word game. words: what else a teacher may
// search for. about: what Add says about it, in two or three short sentences. optional: the second column can be left
// empty. looks: it has a grown-up world and a simple one too. one: it has one column only.
// paper: what it prints as (paper.ts), where that is more than a line that says it is played on screen.
export type MiniGroup = 'words' | 'classic' | 'sentences' | 'sounds';
export const MINI_GROUPS: { k: MiniGroup; name: string }[] = [{ k: 'words', name: 'Words' }, { k: 'classic', name: 'Classroom games' }, { k: 'sentences', name: 'Sentences' }, { k: 'sounds', name: 'Sounds and speaking' }];
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup; words?: string[]; about?: string; optional?: true; looks?: true; one?: true; paper?: string }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1, looks: true, words: ['spelling', 'spell', 'letters', 'guess the word', 'hangman'], about: 'Learners read the clue and spell the word, letter by letter. Each right letter lays a plank, and the bridge falls away behind them. You see each answer as they play.' },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and tap the word that fits before it ducks away. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4, looks: true, words: ['match', 'meaning', 'chase'], about: 'Learners read the clue and run through a maze to the word that fits, away from the chasers. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and pop the balloon with the word that fits. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the fruit with the word that fits the clue.', min: 3, looks: true, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and catch the fruit with the word that fits before it falls. The other words in your list are the wrong answers. You see each answer as they play.' },
  // The clue is the group here.
  { k: 'sort', name: 'Speed sort', line: 'Send each word to the truck of its group.', min: 4, labels: ['Word', 'Group'], looks: true, words: ['group', 'categories', 'sorting', 'classify'], about: 'Words come along a belt, a little faster each time. Learners send each one to the truck of its group. Use two to four groups. You see each answer as they play.' },
  { k: 'track', name: 'Track dash', line: 'Run through the right answer. Jump and dodge on the way.', min: 2, looks: true, labels: ['Answer', 'Question or clue'], paper: 'Questions, each with answers to circle.', optional: true, words: ['run', 'race', 'quiz', 'gap', 'choose', 'grammar', 'questions', 'multiple choice', 'reflexes'], about: 'Learners read the question and steer a runner to the track with the right answer. Between questions they jump, slide and collect stars. You see each answer as they play.' },
  { k: 'ladder', name: 'Top prize', line: 'Answer the questions and climb to the top prize.', min: 3, looks: true, labels: ['Answer', 'Question'], paper: 'Questions, each with answers to circle.', words: ['quiz', 'multiple choice', 'questions', 'grammar', 'revision', 'money', 'game show', 'climb', 'choose', 'test'], about: 'Learners answer up to ten questions, and each right answer is worth more. A wrong answer ends the go, but some steps are safe. There are three helps to use once each. You see each answer as they play.' },
  { k: 'double', name: 'Double or nothing', line: 'A right answer doubles your coins. A wrong one takes them all.', min: 3, looks: true, labels: ['Answer', 'Question'], paper: 'Questions, each with answers to circle.', words: ['quiz', 'multiple choice', 'questions', 'grammar', 'revision', 'money', 'coins', 'risk', 'choose', 'test'], about: 'Learners start with 100 coins. A right answer doubles them, and a wrong one takes them all. They can keep their coins and start a new pile. Questions that go wrong come back later. You see each answer as they play.' },
  { k: 'safari', name: 'Sound safari', line: 'Hear a word, then photograph the one you heard.', min: 2, labels: ['Word', 'Similar words'], looks: true, group: 'sounds', words: ['listening', 'minimal pairs', 'pronunciation', 'sounds'], about: 'Learners hear a word and look for it among similar ones, on signs that animals carry past. They photograph the animal with the word they heard. You see each answer as they play.' },
  { k: 'drums', name: 'Stress drums', line: 'Tap a word’s rhythm, its strong syllable on the big drum.', min: 1, labels: ['Word', 'Stress pattern'], looks: true, group: 'sounds', words: ['word stress', 'pronunciation', 'syllables', 'rhythm'], about: 'Learners read a word and tap its rhythm on two drums, with the strong syllable on the big one. Then they hear how it should go. You see each answer as they play.' },
  { k: 'potato', name: 'Hot potato', line: 'Say an answer, then pass the potato before it goes off.', min: 1, labels: ['Topic', 'Example'], looks: true, group: 'sounds', optional: true, words: ['speaking', 'vocabulary', 'warmer', 'categories', 'quick answers'], about: 'Learners say something that fits the topic, then pass the potato on before it goes off. It works on one screen for the whole class, or between learners’ own screens. Nothing they say is recorded or checked.' },
  { k: 'train', name: 'Sentence train', line: 'Couple the words in order before the train leaves.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['word order', 'unscramble', 'jumbled'], about: 'Learners couple the words in order, and the train pulls away with the sentence. It leaves without them if they take too long. You see each answer as they play.' },
  { k: 'bugs', name: 'Bug hunt', line: 'Find the bugs that sit on mistakes, and mend the sentence.', min: 1, looks: true, labels: ['Correct sentence', 'Mistaken sentence'], group: 'sentences', words: ['error correction', 'mistakes', 'grammar', 'proofreading'], about: 'Learners look for the bugs that sit on mistakes, and choose the right words. Some bugs sit on words that are fine. You see each answer as they play.' },
  { k: 'echo', name: 'Echo cave', line: 'Hear a sentence, then rebuild it as its echo fades.', min: 1, looks: true, labels: ['Sentence', 'Clue'], group: 'sentences', optional: true, words: ['dictation', 'listening', 'word order'], about: 'Learners hear a sentence and rebuild it from bubbles while the words fade. You choose how many times they can hear it. You see each answer as they play.' },
  { k: 'noughts', name: 'Noughts and crosses', line: 'Answer to win a square. Get three in a row.', min: 1, looks: true, labels: ['Prompt', 'Answer'], paper: 'A board to play on, with its answers in the key.', group: 'classic', optional: true, words: ['tic tac toe', 'grid', 'team game', 'revision', 'quiz', 'three in a row'], about: 'Learners choose a square and answer what is on it to win it. Two teams play, or one learner against the computer. Any prompt works: a question, a gap, a choice, or something to say aloud.' },
  { k: 'odd', name: 'Odd one out', line: 'Find the one that doesn’t belong, then say why.', min: 1, looks: true, labels: ['Set', 'Reason'], paper: 'Sets to circle, with a line to write why.', group: 'classic', optional: true, words: ['different', 'categories', 'vocabulary', 'reasons', 'sounds'], about: 'Learners tap the word or picture that doesn’t belong, then choose or say the reason. It gets a little faster. More than one answer can be right when each has its reason.' },
  { k: 'missing', name: 'What’s missing', line: 'Look carefully. Then say what has gone.', min: 6, looks: true, one: true, labels: ['Thing', 'Thing'], paper: 'Things to study and cover, then lines for what is missing.', group: 'classic', optional: true, words: ['memory', 'kim', 'tray', 'vocabulary', 'there was', 'prepositions', 'pictures'], about: 'Learners look at a table of words or pictures. The lights go down, and something goes, moves or is swapped. They choose, type or say what it was, in a sentence you can set.' },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniLabels = (k: string): [string, string] => MINI_GAMES.find((g) => g.k === k)?.labels ?? ['Word', 'Clue'];
/** What the part of the settings with its lines is called. */
export const miniSection = (k: string) => { if (k === 'ladder' || k === 'double') return 'Questions and answers'; const [a, b] = miniLabels(k); return MINI_GAMES.find((g) => g.k === k)?.one ? `${a}s` : `${a}s and ${b.toLowerCase().replace(/s?$/, 's')}`; };
/** The same on a tab, where a long one leaves no room for the others. */
export const miniTab = (k: string) => { const all = miniSection(k); return k === 'ladder' || k === 'double' ? 'Questions' : all.length > 16 ? all.split(' and ')[0] : all; };
export const miniGroup = (k: string): MiniGroup => MINI_GAMES.find((g) => g.k === k)?.group ?? 'words';
// The groups that have a game, each with its games.
export const miniGroups = () => MINI_GROUPS.map((g) => ({ ...g, games: MINI_GAMES.filter((x) => miniGroup(x.k) === g.k) })).filter((g) => g.games.length);
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
/** Lines as they were saved, with an empty word or clue where one was never written, so one missing never stops a lesson. */
export const wholeItems = (items?: Partial<MiniItem>[] | null): MiniItem[] => (items ?? []).map((i) => ({ ...i, w: String(i?.w ?? ''), c: String(i?.c ?? '') }));
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
const WORDS: MiniKind[] = ['bridge', 'popup', 'maze', 'safari', 'drums'];
// The words that can be played: a word and its clue, both written. `game` says which game they are for: in some the
// second can be left empty, and in Stress drums it has to say which syllable is strong.
export const playable = (items: MiniItem[], game?: MiniKind) => {
  if (game && isSentenceGame(game)) return playableLines(game, items);
  const optional = MINI_GAMES.find((g) => g.k === game)?.optional;
  // Wrong answers typed with a right one (went | goed) are only for the games that show them.
  const alone = game && WORDS.includes(game);
  return items.map((i) => ({ w: (alone ? i.w.split('|')[0] : i.w).trim(), c: i.c.trim(), ...besideWords(i) })).filter((i) => i.w && (i.c || picturedClue(i, game) || (optional && (game !== 'track' || i.p?.some(Boolean)))) && (game !== 'drums' || beatsOf(i.c).length > 0) && (game !== 'odd' || goodSet(i)) && ((game !== 'ladder' && game !== 'double') || !!i.w.split('|')[0].trim()));
};
/** The look this game is played in: the teacher's choice, or the class's. A game with one world has the young look. */
export const lookOf = (game: Pick<MiniGame, 'game' | 'look'>, usual: MiniLook = 'adult'): MiniLook => (MINI_GAMES.find((g) => g.k === game.game)?.looks ? game.look ?? usual : 'young');
