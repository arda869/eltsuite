// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
export type MiniItem = { w: string; c: string };
export type MiniKind = 'bridge' | 'popup' | 'maze' | 'balloon' | 'fruit' | 'sort';
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
export type MiniSettings = { time: number; lives: number; shuffle: boolean; sound: boolean };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

// labels: what the two columns are called, where they aren't a word and its clue. group: the part of the start
// page and the settings a game stands in; one that says nothing is a word game.
export type MiniGroup = 'words' | 'sentences' | 'sounds';
export const MINI_GROUPS: { k: MiniGroup; name: string }[] = [{ k: 'words', name: 'Words' }, { k: 'sentences', name: 'Sentences' }, { k: 'sounds', name: 'Sounds and speaking' }];
export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: [string, string]; group?: MiniGroup }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1 },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3 },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4 },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon that fits the clue.', min: 3 },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the word that fits the clue.', min: 3 },
  { k: 'sort', name: 'Speed sort', line: 'Send each word to its group.', min: 4, labels: ['Word', 'Group'] },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniLabels = (k: string): [string, string] => MINI_GAMES.find((g) => g.k === k)?.labels ?? ['Word', 'Clue'];
export const miniGroup = (k: string): MiniGroup => MINI_GAMES.find((g) => g.k === k)?.group ?? 'words';
// The groups that have a game, each with its games.
export const miniGroups = () => MINI_GROUPS.map((g) => ({ ...g, games: MINI_GAMES.filter((x) => miniGroup(x.k) === g.k) })).filter((g) => g.games.length);
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written.
export const playable = (items: MiniItem[]) => items.map((i) => ({ w: i.w.trim(), c: i.c.trim() })).filter((i) => i.w && i.c);
