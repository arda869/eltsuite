import type { GameKind } from './gameModel';

// Board 24's game boxes for back to the board, paired crossword and hangman: the skill on the lid, the box
// colour and a cover drawing in the same 160 × 70 space as the others.
export const GAME_BOXES: Record<GameKind, { skill: string; colour: string; art: GameKind }> = {
  backToBoard: { skill: 'Vocabulary', colour: '#2f5a4c', art: 'backToBoard' },
  pairedCrossword: { skill: 'Vocabulary', colour: '#5a5f8a', art: 'pairedCrossword' },
  hangman: { skill: 'Spelling', colour: '#7a5a46', art: 'hangman' },
};

export const GAME_ART: Record<GameKind, (c: string) => string> = {
  // A board with one word on it, and the guesser's chair turned away.
  backToBoard: c => `<rect x="34" y="8" width="92" height="40" rx="3" fill="${c}"/><rect x="50" y="24" width="60" height="7" rx="2" fill="#fffc"/><path d="M70 56h20v8M72 56v8" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/><circle cx="80" cy="50" r="5" fill="${c}" opacity=".7"/>`,
  // One grid in two halves: across squares solid, down squares lighter.
  pairedCrossword: c => [0, 1, 2, 3, 4].map(i => `<rect x="${46 + i * 14}" y="26" width="12" height="12" rx="1.5" fill="${c}"/>`).join('') + [0, 1, 3, 4].map(i => `<rect x="74" y="${-2 + i * 14}" width="12" height="12" rx="1.5" fill="${c}" opacity=".55"/>`).join(''),
  // The gallows and the letter spaces.
  hangman: c => `<path d="M40 62h30M50 62V10h26v8" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="76" cy="24" r="6" fill="none" stroke="${c}" stroke-width="2.5"/><path d="M76 30v14M76 34l-6 6M76 34l6 6" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>${[0, 1, 2, 3].map(i => `<rect x="${94 + i * 9}" y="58" width="7" height="2.5" rx="1" fill="${c}"/>`).join('')}`,
};
