import { gameNewActivity } from './newActivity';
export { gameNewActivity };
import { newId } from '../lib/tasks';
import { type GameKind } from './gameModel';
import type { GridColumn } from './ItemGrid';

// The editor's part for back to the board, paired crossword and hangman: a new activity's first cards
// and the columns of their item grid. Their settings are in ActivitySettings.tsx.

export const GAME_DEFAULTS: Record<GameKind, string> = {
  backToBoard: 'One of you sits with your back to the board. The others explain the word on the board without saying it.',
  pairedCrossword: 'Explain your words to your partner without saying them. Write in the words your partner explains.',
  hangman: 'Guess the word one letter at a time. Read the clue first.',
};


/** A paired crossword with a Crossword element's words and clues: the way in from the Crossword's own editor. */
export function pairedCrosswordFromWords(words: readonly { word?: string; clue?: string }[]) {
  const node = gameNewActivity('pairedCrossword', { type: 'communicativeActivity', attrs: { id: newId(), kind: 'pairedCrossword', instruction: '', settings: {} }, content: [] as unknown[] });
  const cards = words.filter(w => w.word?.trim()).map(w => ({ type: 'pickCard', attrs: { title: w.word!.trim(), activityItemId: newId(), clue: w.clue?.trim() ?? '' }, content: [{ type: 'paragraph' }] }));
  return cards.length ? { ...node, content: cards } : node;
}

const main = (label: string, placeholder: string): GridColumn => ({ key: 'title', label, placeholder, width: '1.2fr', get: i => i.title ?? '' });
const clue = (label: string, placeholder: string): GridColumn => ({ key: 'clue', label, placeholder, width: '2fr', get: i => i.clue ?? '' });
/** The item grid's columns for these games. */
export function gameGridColumns(kind: string): GridColumn[] {
  switch (kind as GameKind) {
    case 'backToBoard': return [main('Word', 'The word the class explains')];
    case 'pairedCrossword': return [main('Word', 'For example: airport'), clue('Clue (optional)', 'Words to help the explainer')];
    case 'hangman': return [main('Word', 'For example: airport'), clue('Clue', 'A place where planes land')];
  }
  return [];
}
