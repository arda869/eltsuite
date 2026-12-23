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

export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number; labels?: { w: string; c: string } }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1 },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3 },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4 },
  { k: 'balloon', name: 'Balloon pop', line: 'Pop the balloon with the word that fits the clue.', min: 3 },
  { k: 'fruit', name: 'Fruit catch', line: 'Catch the fruit with the word that fits the clue.', min: 3 },
  // The clue is the group here, so its columns have their own names.
  { k: 'sort', name: 'Speed sort', line: 'Send each word to the truck of its group.', min: 4, labels: { w: 'Word', c: 'Group' } },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written.
export const playable = (items: MiniItem[]) => items.map((i) => ({ w: i.w.trim(), c: i.c.trim(), ...(i.s ? { s: i.s } : {}) })).filter((i) => i.w && i.c);
