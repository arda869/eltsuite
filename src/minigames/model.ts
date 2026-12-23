// MOCK-UP (stage 1). Minigames: short on-screen games made from one list of words and clues.
// Nothing here plays yet: the stage shows a still moment of each game, to choose from.
export type MiniItem = { w: string; c: string };
export type MiniGameKind = 'anagram' | 'popup' | 'maze' | 'remember';
export type MiniAttrs = { id: string; game: MiniGameKind; items: MiniItem[]; time: string; lives: string; link: boolean; theme?: MiniTheme };
export type MiniTheme = 'class' | 'table' | 'meadow' | 'night' | 'stage';
export const MINI_THEMES: { k: MiniTheme; name: string; swatch: string }[] = [
  { k: 'class', name: 'Class', swatch: 'var(--accent)' },
  { k: 'table', name: 'Table', swatch: '#b9814f' },
  { k: 'meadow', name: 'Meadow', swatch: 'linear-gradient(#6ec3f0 50%, #5fae46 50%)' },
  { k: 'night', name: 'Night sky', swatch: 'radial-gradient(#5a2aa8, #120a33)' },
  { k: 'stage', name: 'Stage', swatch: 'repeating-linear-gradient(90deg, #a3182c 0 6px, #7d0f20 6px 8px)' },
];
// The world each game starts in.
export const GAME_THEME: Record<MiniGameKind, MiniTheme> = { anagram: 'table', popup: 'meadow', maze: 'night', remember: 'stage' };

export const MINI_GAMES: { k: MiniGameKind; name: string; line: string }[] = [
  { k: 'anagram', name: 'Anagram', line: 'Put the letters in order to spell the word.' },
  { k: 'popup', name: 'Pop-ups', line: 'Words pop up. Tap the one that fits the clue.' },
  { k: 'maze', name: 'Maze run', line: 'Run to the right word before you’re caught.' },
  { k: 'remember', name: 'Look and remember', line: 'Look at the words, then say which ones you saw.' },
];
export const miniName = (k: string) => MINI_GAMES.find((g) => g.k === k)?.name ?? 'Minigame';

export const DEMO_ITEMS: MiniItem[] = [
  { w: 'station', c: 'You catch a train here.' },
  { w: 'passport', c: 'You show this at the border.' },
  { w: 'luggage', c: 'Your bags and suitcases.' },
  { w: 'platform', c: 'You stand here to wait for a train.' },
  { w: 'delay', c: 'When a train or plane is late.' },
  { w: 'ticket', c: 'You buy this before you travel.' },
  { w: 'journey', c: 'A long trip from one place to another.' },
  { w: 'abroad', c: 'In or to another country.' },
];
