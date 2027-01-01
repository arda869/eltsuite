// A new activity as Add makes it: its first cards, its starting settings and its example. Pure, with no
// screen code, so an activity pasted as text starts from the same place and can't drift from what Add inserts.
import type { JSONContent } from '@tiptap/core';
import type { ActivityKind } from './model';
import { exampleCount, withExample } from './examples';
import { DEFAULT_LIVES, isGameKind } from './gameModel';
import { DEFAULT_BUDGET, isPairKind } from './pairModel';

// The same short ids as the rest of a task (newId in src/lib/tasks.ts, which this file can't import: it opens the database).
const newId = () => Math.random().toString(36).slice(2, 10);

/** A new game's first cards, ready to fill in. */
export function gameNewActivity<T extends { attrs: Record<string, unknown> & { settings: Record<string, unknown> }; content: unknown[] }>(kind: string, node: T): T {
  if (!isGameKind(kind)) return node;
  const card = () => ({ type: 'pickCard', attrs: { title: '', activityItemId: newId(), clue: '' }, content: [{ type: 'paragraph' }] });
  const count = kind === 'backToBoard' ? 8 : kind === 'pairedCrossword' ? 6 : 5;
  const settings = { ...node.attrs.settings, noCorrectAnswer: false, ...(kind === 'hangman' ? { lives: DEFAULT_LIVES } : {}), ...(kind === 'backToBoard' ? { guesserChange: 'each' } : {}) };
  return { ...node, attrs: { ...node.attrs, settings }, content: Array.from({ length: count }, card) };
}

/** A new activity's first cards, ready to fill in. */
export function pairNewActivity<T extends { attrs: Record<string, unknown> & { settings: Record<string, unknown> }; content: unknown[] }>(kind: string, node: T): T {
  if (!isPairKind(kind)) return node;
  if (isGameKind(kind)) return gameNewActivity(kind, node);
  const card = (attrs: Record<string, unknown> = {}) => ({ type: 'pickCard', attrs: { title: '', activityItemId: newId(), ...attrs }, content: [{ type: 'paragraph' }] });
  const settings = { ...node.attrs.settings, noCorrectAnswer: kind === 'compareAccounts' || kind === 'caseConference' };
  const content = kind === 'sealedBids' ? Array.from({ length: 6 }, () => card({ verdict: null }))
    : kind === 'compareAccounts' ? Array.from({ length: 4 }, () => card())
    : kind === 'findPartner' ? Array.from({ length: 4 }, () => card({ match: '' }))
    : [card({ cardType: 'evidence', title: 'Evidence' }), ...Array.from({ length: 3 }, (_, n) => card({ cardType: 'role', title: `Role ${n + 1}` }))];
  return { ...node, attrs: { ...node.attrs, settings: { ...settings, ...(kind === 'sealedBids' ? { budget: DEFAULT_BUDGET, printCards: 4 } : {}) } }, content };
}

// A new board starts filled, so teachers see a game they can play and type over its squares.
const BOARD_EXAMPLE: [string, Record<string, unknown>?][] = [
  ['Your favourite food'], ['Something you did last weekend'], ['A place you’d like to visit'], ['Your best friend', { special: 'back', move: 2 }],
  ['A film you liked'], ['Your morning routine'], ['Something you can’t do yet', { special: 'miss' }], ['A good day you remember'],
  ['Your dream job'], ['Something new you’d like to learn', { special: 'again' }],
];
function boardExample(ids: string[]): JSONContent[] {
  const square = (n: number, title: string, more: Record<string, unknown> = {}): JSONContent => ({ type: 'pickCard', attrs: { title, activityItemId: ids[n], ...more }, content: [title && !more.special?.toString().match(/start|finish/) ? { type: 'paragraph', content: [{ type: 'text', text: title }] } : { type: 'paragraph' }] });
  return [square(0, 'Start', { special: 'start' }), ...BOARD_EXAMPLE.map(([t, more], n) => square(n + 1, t, more)), square(ids.length - 1, 'Finish', { special: 'finish' })];
}
// A new bingo prints a card for each learner of the class it is made in. A lesson of its own has no class: twelve.
let learnersHere = 0;
export const cardsForLearners = (n: number) => { learnersHere = Math.min(100, Math.max(0, n)); };
export function newCommunicativeActivity(kind: ActivityKind) {
  const count = kind === 'goFish' ? 20 : kind === 'ships' || kind === 'secretPicture' ? exampleCount(kind) : kind === 'snap' ? 4 : kind === 'counters' ? 12 : kind === 'tiles' ? 12 : kind === 'passWrite' ? 1 : kind === 'languageMaze' ? 1 : kind === 'formFill' ? 4 : kind === 'spot' ? 2 : kind === 'board' ? 12 : kind === 'bingo' ? 18 : kind === 'findSomeone' || kind === 'guessChart' ? 6 : kind === 'ranking' ? 4 : ['opinion', 'speaking', 'cue'].includes(kind) ? 1 : 3;
  // No ready-made instruction: teachers write their own. The suggestion shows as a placeholder.
  const ids = Array.from({ length: count }, () => newId());
  const node = withExample(kind, pairNewActivity(kind, { type: 'communicativeActivity', attrs: { id: newId(), kind, instruction: '', settings: { ...(kind === 'formFill' ? { formColumns: 2 } : {}), ...(kind === 'passWrite' ? { passLines: 6 } : {}), ...(kind === 'tiles' ? { tileRows: 3, tileCols: 3 } : {}), ...(kind === 'snap' ? { snapPenalty: 'card' } : {}), ...(kind === 'counters' ? { counterCols: 4, counterLinks: 'touching', counterOccupied: 'block', counterWin: 'finish', counterCount: 1, counterAccept: 'most' } : {}), gridSize: 4, boardStyle: 'snake', seconds: 60, scoring: true, showNames: true, showCalls: false, nameOnce: false, layout: 'list', noCorrectAnswer: ['ranking', 'opinion', 'cue', 'survey', 'findSomeone', 'speaking', 'passWrite'].includes(kind) } }, content: (kind as string) === 'board' ? boardExample(ids) : Array.from({ length: count }, (_, n) => ({ type: 'pickCard', attrs: { title: (kind === 'board' || kind === 'counters') && n === 0 ? 'Start' : (kind === 'board' || kind === 'counters') && n === count - 1 ? 'Finish' : '', activityItemId: ids[n], ...((kind === 'board' || kind === 'counters') && (n === 0 || n === count - 1) ? { special: n === 0 ? 'start' : 'finish' } : {}) }, content: [{ type: 'paragraph' }] })) }));
  if (kind === 'bingo' && learnersHere) (node.attrs.settings as Record<string, unknown>).printCards = learnersHere;
  return node;
}
/** Cue cards that start as an information gap: a card for Learner A and one for Learner B, with different facts. */
export function newCuePair(): ReturnType<typeof newCommunicativeActivity> {
  const node = newCommunicativeActivity('cue');
  const card = () => ({ type: 'pickCard', attrs: { title: '', activityItemId: newId() }, content: [{ type: 'paragraph' }] });
  return withExample('cuePair', { ...node, content: [card(), card()] as typeof node.content });
}
