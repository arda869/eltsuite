// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
// s: a sound to play for it (its address), in a game that is listened to.
export type MiniItem = { w: string; c: string; s?: string };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'balloon' | 'fruit' | 'sort';
// rush: the game's own hurry (Word bridge crumbles), on unless the teacher turns it off.
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
export type MiniSettings = { time: number; lives: number; shuffle: boolean; sound: boolean; rush?: boolean };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start
// page and the settings a game stands in; one that says nothing is a word game. words: what else a teacher may
// search for. about: what Add says about it, in two or three short sentences.
export type MiniGroup = 'words' | 'sentences' | 'sounds';
export const MINI_GROUPS: { k: MiniGroup; name: string }[] = [{ k: 'words', name: 'Words' }, { k: 'sentences', name: 'Sentences' }, { k: 'sounds', name: 'Sounds and speaking' }];
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup; words?: string[]; about?: string }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1, words: ['spelling', 'spell', 'letters', 'guess the word', 'hangman'], about: 'Learners read the clue and spell the word, letter by letter. Each right letter lays a plank, and the bridge falls away behind them. You see each answer as they play.' },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and tap the word that fits before it ducks away. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4, words: ['match', 'meaning', 'chase'], about: 'Learners read the clue and run through a maze to the word that fits, away from the chasers. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon with the word that fits the clue.', min: 3, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and pop the balloon with the word that fits. The other words in your list are the wrong answers. You see each answer as they play.' },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the fruit with the word that fits the clue.', min: 3, words: ['match', 'meaning', 'quick'], about: 'Learners read the clue and catch the fruit with the word that fits before it falls. The other words in your list are the wrong answers. You see each answer as they play.' },
  // The clue is the group here.
  { k: 'sort', name: 'Speed sort', line: 'Send each word to the truck of its group.', min: 4, labels: ['Word', 'Group'], words: ['group', 'categories', 'sorting', 'classify'], about: 'Words come along a belt, a little faster each time. Learners send each one to the truck of its group. Use two to four groups. You see each answer as they play.' },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniLabels = (k: string): [string, string] => MINI_GAMES.find((g) => g.k === k)?.labels ?? ['Word', 'Clue'];
export const miniGroup = (k: string): MiniGroup => MINI_GAMES.find((g) => g.k === k)?.group ?? 'words';
// The groups that have a game, each with its games.
export const miniGroups = () => MINI_GROUPS.map((g) => ({ ...g, games: MINI_GAMES.filter((x) => miniGroup(x.k) === g.k) })).filter((g) => g.games.length);
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written.
export const playable = (items: MiniItem[]) => items.map((i) => ({ w: i.w.trim(), c: i.c.trim(), ...(i.s ? { s: i.s } : {}) })).filter((i) => i.w && i.c);
