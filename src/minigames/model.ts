// Minigames: short on-screen games made from one list of words and clues, so a teacher types once and can
// change game. A game stands in a lesson task (its own inline element) or is a file of its own (kind
// 'minigame', whose content is one MiniGame).
export type MiniItem = { w: string; c: string };
export type MiniKind = 'bridge' | 'popup' | 'maze';
// time: seconds for the whole game, 0 for none. lives: 0 for as many tries as they like.
export type MiniSettings = { time: number; lives: number; shuffle: boolean; sound: boolean };
// A recording kept with the game: what it says, and the sound (its id where the game's other media are kept). by: made
// with one of our voices, or the teacher's own. voice.ts plays them, voiceMake.ts makes them.
export type MiniSound = { say: string; audioId: string; by: 'voice' | 'own' };
export type MiniGame = { game: MiniKind; title: string; items: MiniItem[]; settings: MiniSettings; sounds?: MiniSound[] };
// What a finished game hands back. missed holds the words that took more than one try.
export type MiniResult = { score: number; right: number; total: number; seconds: number; missed: string[] };

export const MINI_GAMES: { k: MiniKind; name: string; line: string; min: number }[] = [
  { k: 'bridge', name: 'Word bridge', line: 'Spell the word to build the bridge.', min: 1 },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.', min: 3 },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.', min: 4 },
];
export const MINI_SETTINGS: MiniSettings = { time: 0, lives: 3, shuffle: true, sound: true };
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';
export const newMini = (game: MiniKind = 'bridge'): MiniGame => ({ game, title: '', items: [{ w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }, { w: '', c: '' }], settings: { ...MINI_SETTINGS } });
// The words that can be played: a word and its clue, both written.
export const playable = (items: MiniItem[]) => items.map((i) => ({ w: i.w.trim(), c: i.c.trim() })).filter((i) => i.w && i.c);
