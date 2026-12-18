import { NSelect } from '../components/Select';
import { newId } from '../lib/tasks';
import type { ActivityConfig, ActivitySettings } from './model';
import { DEFAULT_LIVES, GAME_MODES, MAX_LIVES, MIN_LIVES, crosswordOf, isGameKind, livesOf, type GameKind } from './gameModel';
import type { GridColumn } from './ItemGrid';

// The editor's part for back to the board, paired crossword and hangman: a new activity's first cards,
// their item grid and the settings beside them. The mode (“Play with”) stays in PairActivitySettings.

export const GAME_DEFAULTS: Record<GameKind, string> = {
  backToBoard: 'One of you sits with your back to the board. Explain the word on the board without saying it.',
  pairedCrossword: 'Explain your words to your partner without saying them. Write in the words your partner explains.',
  hangman: 'Guess the word one letter at a time. Read the clue first.',
};

/** A new game's first cards, ready to fill in. */
export function gameNewActivity<T extends { attrs: Record<string, unknown> & { settings: Record<string, unknown> }; content: unknown[] }>(kind: string, node: T): T {
  if (!isGameKind(kind)) return node;
  const card = () => ({ type: 'pickCard', attrs: { title: '', activityItemId: newId(), clue: '' }, content: [{ type: 'paragraph' }] });
  const count = kind === 'backToBoard' ? 8 : kind === 'pairedCrossword' ? 6 : 5;
  const settings = { ...node.attrs.settings, mode: GAME_MODES[kind][0], noCorrectAnswer: false, ...(kind === 'hangman' ? { lives: DEFAULT_LIVES } : {}), ...(kind === 'backToBoard' ? { guesserChange: 'each' } : {}) };
  return { ...node, attrs: { ...node.attrs, settings }, content: Array.from({ length: count }, card) };
}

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
    case 'pairedCrossword': return [main('Word', 'For example: airport'), clue('Clue (optional)', 'Helps the learner explain it')];
    case 'hangman': return [main('Word', 'For example: airport'), clue('Clue', 'A place where planes land')];
  }
  return [];
}

/** The settings beside the game in the editor, after “Play with”. */
export function GameActivitySettings({ config: c, update }: { config: ActivityConfig; update: (patch: Partial<ActivitySettings>) => void }) {
  if (c.kind === 'backToBoard') return <>
    <label className="ca-switch"><input type="checkbox" checked={!!c.settings.teamScoring} onChange={e => update({ teamScoring: e.target.checked })} />Play in teams: use the current groups</label>
    <label className="ca-setting">Change the guesser<NSelect value={c.settings.guesserChange ?? 'each'} onChange={e => update({ guesserChange: e.target.value as ActivitySettings['guesserChange'] })}>
      <option value="each">After each word guessed</option><option value="teacher">Only when I choose</option></NSelect>
      <small>{c.settings.teamScoring ? 'The turn goes to each team in order.' : 'The turn goes round the class.'} A skipped word keeps the same guesser.</small></label>
  </>;
  if (c.kind === 'pairedCrossword') {
    const { slots } = crosswordOf(c.items), across = slots.filter(s => s.dir === 'across').length, down = slots.length - across;
    return <p className="ca-setting ca-pair-mode"><span>The two halves</span><b>Learner A: {across} across {across === 1 ? 'word' : 'words'} · Learner B: {down} down {down === 1 ? 'word' : 'words'}</b><small>The grid is made from your words. Words that share a letter cross.</small></p>;
  }
  if (c.kind === 'hangman') return <label className="ca-setting">Wrong guesses allowed<input type="number" min={MIN_LIVES} max={MAX_LIVES} step={1} value={livesOf(c)} onChange={e => update({ lives: Number(e.target.value) })} /><small>From {MIN_LIVES} to {MAX_LIVES}. Each wrong letter adds a line to the drawing.</small></label>;
  return null;
}
