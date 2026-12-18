import { layoutCrossword } from '../lib/pack';
import type { ActivityConfig, ActivityItem } from './model';

// Back to the board, paired crossword and hangman (SOW-007, part 2). Their kinds, card fields, settings
// and checks. Like pairModel.ts, this file imports nothing at run time from the shared activity model.

export const GAME_KINDS = ['backToBoard', 'pairedCrossword', 'hangman'] as const;
export type GameKind = typeof GAME_KINDS[number];
export const GAME_LABELS: Record<GameKind, string> = { backToBoard: 'Back to the board', pairedCrossword: 'Paired crossword', hangman: 'Hangman' };
export const isGameKind = (kind: string): kind is GameKind => (GAME_KINDS as readonly string[]).includes(kind);

/** A word's clue: what a crossword partner reads out, or the hint under a hangman word. */
export type GameItemFields = { clue?: string };
/** lives: wrong guesses a hangman word allows. guesserChange: back to the board moves to a new guesser after each word, or only when the teacher says. */
export type GameSettings = { lives?: number; guesserChange?: 'each' | 'teacher' };

export const DEFAULT_LIVES = 6;
export const MIN_LIVES = 3, MAX_LIVES = 10;
export const livesOf = (c: Pick<ActivityConfig, 'settings'>) => c.settings.lives ?? DEFAULT_LIVES;
/** The ways each game can be played. Back to the board needs a board everyone faces but the guesser. */
export const GAME_MODES: Record<GameKind, ('class' | 'groups' | 'individual')[]> = { backToBoard: ['class'], pairedCrossword: ['groups', 'class'], hangman: ['class', 'groups', 'individual'] };
/** Games with an answer to check. Back to the board is scored by the teacher instead. */
export const GAME_KEYED: readonly string[] = ['pairedCrossword', 'hangman'];

export const wordOf = (item: Pick<ActivityItem, 'title'> | undefined) => (item?.title ?? '').replace(/\s+/g, ' ').trim();

// Hangman letters: A to Z, with accents set aside, so “café” is guessed with C, A, F and E.
// Spaces, hyphens, apostrophes and numbers show from the start.
export const letterKey = (ch: string) => { const k = ch.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase(); return /^[A-Z]/.test(k) ? k[0] : ''; };
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const lettersIn = (word: string) => [...new Set([...word.normalize('NFC')].map(letterKey).filter(Boolean))];
/** The word as learners see it: each letter guessed so far, '' for a letter still hidden, other characters as they are. */
export const hangmanPattern = (word: string, guessed: readonly string[]) => [...word.normalize('NFC')].map(ch => { const k = letterKey(ch); return !k || guessed.includes(k) ? ch : ''; });
export const hangmanSolved = (word: string, guessed: readonly string[]) => lettersIn(word).every(k => guessed.includes(k));

// Paired crossword: the same layout as the Crossword element. Each placed word keeps its card's id.
export type CrosswordSlot = { item: string; n: number; dir: 'across' | 'down'; row: number; col: number; len: number };
export type CrosswordLayout = { rows: number; cols: number; slots: CrosswordSlot[] };
export const crosswordLetters = (word: string) => String(word ?? '').toUpperCase().replace(/[^A-ZÀ-ÿ]/g, '');
export function crosswordOf(items: readonly Pick<ActivityItem, 'id' | 'title'>[]): CrosswordLayout {
  const { placed, rows, cols } = layoutCrossword(items.map(item => ({ word: wordOf(item), clue: item.id })));
  return { rows, cols, slots: placed.map(p => ({ item: p.clue, n: p.n ?? 0, dir: p.dir === 'down' ? 'down' : 'across', row: p.row, col: p.col, len: p.word.length })) };
}
export const slotCells = (slot: Pick<CrosswordSlot, 'dir' | 'row' | 'col' | 'len'>) => Array.from({ length: slot.len }, (_, i) => slot.dir === 'across' ? `${slot.row},${slot.col + i}` : `${slot.row + i},${slot.col}`);
/** Learner A has the across words, learner B the down words. */
export const sideOf = (role: 'a' | 'b'): 'across' | 'down' => role === 'a' ? 'across' : 'down';

/**
 * What a game adds to the printed answer key, for the teacher. Learners' hangman sheets have only dashes,
 * so the words go here; the paired crossword's words are on two separate sheets, so both halves go here.
 * Back to the board needs nothing: its word list is a sheet of its own.
 */
export function gameAnswerKey(c: Pick<ActivityConfig, 'kind' | 'items'>): { label: string; text: string }[] {
  if (c.kind === 'hangman') {
    const words = c.items.map(wordOf).filter(Boolean);
    return words.length ? [{ label: words.length === 1 ? 'Word' : 'Words', text: words.map((w, n) => `${n + 1} ${w}`).join(', ') }] : [];
  }
  if (c.kind === 'pairedCrossword') {
    const { slots } = crosswordOf(c.items), words = Object.fromEntries(c.items.map(i => [i.id, crosswordLetters(wordOf(i))]));
    return (['across', 'down'] as const).flatMap(dir => {
      const these = slots.filter(s => s.dir === dir).sort((x, y) => x.n - y.n);
      return these.length ? [{ label: dir === 'across' ? 'Across (A)' : 'Down (B)', text: these.map(s => `${s.n} ${words[s.item]}`).join(', ') }] : [];
    });
  }
  return [];
}

export function validateTeamGame(c: ActivityConfig, issue: (field: string, message: string) => void): void {
  if (!isGameKind(c.kind)) return;
  const modes: readonly string[] = GAME_MODES[c.kind];
  if (c.kind === 'backToBoard') {
    if (c.items.length < 1 || c.items.length > 100) issue('items', 'Use between 1 and 100 words.');
    c.items.forEach((item, n) => { if (!wordOf(item)) issue(`items.${n}`, `Write the word for card ${n + 1}. The guesser never sees it.`); });
    if (c.settings.mode !== 'class') issue('mode', 'Back to the board is played by the whole class. Choose Whole class.');
  }
  if (c.kind === 'pairedCrossword') {
    if (c.items.length < 2 || c.items.length > 30) issue('items', 'Use between 2 and 30 words.');
    c.items.forEach((item, n) => { if (crosswordLetters(wordOf(item)).length < 2) issue(`items.${n}`, `Word ${n + 1} needs at least two letters.`); });
    const keys = c.items.map(item => crosswordLetters(wordOf(item)));
    if (new Set(keys).size !== keys.length) issue('items', 'Use each word once.');
    const { slots } = crosswordOf(c.items);
    if (c.items.length >= 2 && (!slots.some(s => s.dir === 'across') || !slots.some(s => s.dir === 'down'))) issue('items', 'Add words that share letters, so the crossword has words across and down. Learner A explains the across words, learner B the down words.');
    if (!modes.includes(c.settings.mode)) issue('mode', 'A paired crossword is for partners. Choose Pairs or groups, or Whole class.');
  }
  if (c.kind === 'hangman') {
    if (c.items.length < 1 || c.items.length > 50) issue('items', 'Use between 1 and 50 words.');
    c.items.forEach((item, n) => {
      const word = wordOf(item);
      if (!lettersIn(word).length) issue(`items.${n}`, `Word ${n + 1} needs at least one letter from A to Z.`);
      else if (word.length > 40) issue(`items.${n}`, `Keep word ${n + 1} to 40 characters.`);
    });
    const lives = livesOf(c);
    if (!Number.isInteger(lives) || lives < MIN_LIVES || lives > MAX_LIVES) issue('lives', `Choose from ${MIN_LIVES} to ${MAX_LIVES} wrong guesses.`);
  }
}
