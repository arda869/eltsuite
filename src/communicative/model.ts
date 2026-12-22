import type { JSONContent } from '@tiptap/react';
import { layoutOf, mazeProblems, neighbours, openKey, type MazeLayout, type MazeSettings } from './maze';
import { PAIR_KEYED, PAIR_KINDS, PAIR_LABELS, validatePairActivity, type PairItemFields, type PairSettings } from './pairModel';
import { validatePassWrite } from './passWrite';
import { validateTiles } from './tiles';
import { validateSnap } from './snap';
import { validateCounters } from './counters';
import { settingsForWay, wayOf, type Interaction } from './way';

export const ACTIVITY_KINDS = ['board', 'bingo', 'dominoes', 'memory', 'strips', 'cue', 'survey', 'findSomeone', 'ranking', 'opinion', 'spot', 'taboo', 'speaking', 'guessChart', 'languageMaze', 'logicGrid', 'formFill', 'passWrite', 'tiles', 'snap', 'counters', ...PAIR_KINDS] as const;
export type ActivityKind = typeof ACTIVITY_KINDS[number];
/** Kept for older lessons only: a lesson that holds one still opens, plays and prints, but it is no longer offered. */
export const RETIRED_KINDS: readonly ActivityKind[] = ['caseConference'];
export const RETIRED_NOTE = 'This activity is no longer offered. It still works in this lesson.';
/** The timer is a classroom tool built as an activity: it is not a communicative activity, so it has no way of
 *  being done, no versions and no game box of its own. */
export const TOOL_KINDS: readonly ActivityKind[] = ['speaking'];
/** The kinds teachers can add. */
export const OFFERED_KINDS = ACTIVITY_KINDS.filter(k => !RETIRED_KINDS.includes(k));
/** The communicative activities teachers can add (the count shown anywhere comes from here). */
export const COMMUNICATIVE_KINDS = OFFERED_KINDS.filter(k => !TOOL_KINDS.includes(k));
/** Each learner has their own version inside the one activity (a card, a picture): there are always at least two. */
export const VERSIONED_KINDS: readonly ActivityKind[] = ['cue', 'spot'];
export const MIN_VERSIONS = 2;
export const MIN_VERSIONS_NOTE = 'This activity needs at least two versions.';
/** A, B, C … for the versions inside an activity. */
export const versionLetter = (n: number) => String.fromCharCode(65 + (n % 26));
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  board: 'Board game', bingo: 'Bingo', dominoes: 'Dominoes', memory: 'Pelmanism', strips: 'Strip story', cue: 'Cue cards',
  survey: 'Survey', findSomeone: 'Find someone who', ranking: 'Ranking', opinion: 'Opinion line', spot: 'Spot the difference', taboo: 'Taboo cards', speaking: 'Timer', guessChart: 'Guess my answers', languageMaze: 'Language maze', logicGrid: 'Logic grid', formFill: 'Real-world form completion',
  ...PAIR_LABELS,
  passWrite: 'Pass and write', tiles: 'Four-sided tiles', snap: 'Snap', counters: 'Counters on a board',
};
export type ActivityPicture = { src: string; alt: string; fit?: 'cover' | 'contain'; position?: string; bw?: string; layout?: 'above' | 'beside' | 'only' }; // bw: a black-and-white version for black-and-white prints; layout: where it sits on its card (above the words when not set)
export type ActivityItem = {
  id: string; title: string; content?: JSONContent[]; picture?: ActivityPicture; matchPicture?: ActivityPicture;
  dominoRight?: {text:string;picture?:ActivityPicture}; match?: string; call?: string; useful?: string; taboo?: string[];
  cardType?: 'character' | 'secret' | 'opinion' | 'problem' | 'evidence' | 'role';
  special?: 'start' | 'finish' | 'back' | 'miss' | 'again'; move?: number;
  question?: string; followUp?: string; options?: string[];
  fieldKind?: 'short' | 'long' | 'tick' | 'choice' | 'rating' | 'date'; accepted?: string[]; required?: boolean; fullWidth?: boolean;
  rich?: Record<string, JSONContent>; // a field's words with their formatting (src/communicative/richFields.ts); the plain words stay in the field
  tileEdges?: string[]; // four-sided tiles, on a learner's device: the tile's words, top, right, bottom, left
} & PairItemFields;
export type Difference = { id: string; x: number; y: number; radius: number; label: string };
// Colours for the activity's game pieces. 'class' follows the class colour, as before.
export type ActivityColours = 'class' | 'coral' | 'ocean' | 'forest' | 'plum' | 'sunshine' | 'slate';
export const ACTIVITY_COLOURS: { v: ActivityColours; label: string }[] = [
  { v: 'class', label: 'Class colour' }, { v: 'coral', label: 'Coral' }, { v: 'ocean', label: 'Ocean' }, { v: 'forest', label: 'Forest' },
  { v: 'plum', label: 'Plum' }, { v: 'sunshine', label: 'Sunshine' }, { v: 'slate', label: 'Slate' },
];
export type ActivitySettings = {
  randomColours?: boolean; // bingo: each card in its own colour
  dominoPlay?: 'chain' | 'hands' | 'team' | 'solo'; // dominoes: order the whole line, take turns from your own tiles, place your own tiles as a team (no turns), or build the whole line on your own
  // mode (how the rooms are laid out) and way (how the task is done) are worked out from the task's Interaction
  // (way.ts). Older activities saved a mode of their own; it is read only when the task has no Interaction.
  mode: 'class' | 'groups' | 'individual'; way?: Interaction; teamScoring?: boolean; teamNames?: Record<string,string>; turnOrderIds?: string[]; boardStyle?: 'snake' | 'spiral' | 'ladders' | 'track' | 'circles' | 'ring' | 'border'; turnOrder?: 'fixed' | 'random';
  gridSize?: 3 | 4 | 5; freeCentre?: boolean; winRule?: 'line' | 'twoLines' | 'full'; showCalls?: boolean;
  learnerCalls?: 'none' | 'current' | 'list';
  seconds?: number; timerDirection?: 'down' | 'up'; timerFor?: 'class' | 'individual' | 'group'; timerSize?: 'large' | 'inline'; pinsVisible?: 'reveal' | 'after' | 'always'; pinMove?: boolean; colours?: ActivityColours; scoring?: boolean; useful?: string; listenerTask?: string;
  nameOnce?: boolean; showFollowUp?: boolean; layout?: 'list' | 'grid' | 'diamond';
  noCorrectAnswer?: boolean; showNames?: boolean; lowLabel?: string; highLabel?: string; askReason?: boolean;
  versions?: { name: string; picture: ActivityPicture }[]; differences?: Difference[]; printCards?: number; printDie?: boolean;
  mover?: 'die' | 'coin'; // board: a six-sided die (move 1 to 6), or a coin (the 1 side moves 1 square, the head 2). Die when not set.
  memoryLayout?: 'single' | 'two';
  mazeCols?: number; mazePath?: string[]; mazeStart?: string; mazeFinish?: string; mazeDiagonal?: boolean;
  maze?: MazeSettings; // a maze with walls, made in three steps (maze.ts). Without it, an older maze: every touching cell is open.
  logicRows?: string[]; logicColumns?: string[]; logicSolution?: number[];
  formTitle?: string; formColumns?: 1 | 2; hasAnswerKey?: boolean;
  boardCentre?: string; // a free board's question in the middle, such as "Do you…?" or "Tell us about…"
  passLines?: number; // pass and write: lines in each story
  tileRows?: 2 | 3 | 4; tileCols?: 2 | 3 | 4; // four-sided tiles: the solved grid
  snapPenalty?: 'card' | 'wait' | 'none'; snapQuestion?: string; // Snap: what a wrong call costs, and what learners decide ("Same meaning?")
  // Counters on a board: columns of spaces, how spaces link (with the teacher's own lines as "idA|idB"),
  // what happens on an occupied space, how to win, counters each and who accepts a move.
  counterCols?: number; counterLinks?: 'touching' | 'diagonal' | 'own'; counterLines?: string[];
  counterOccupied?: 'block' | 'share' | 'bump'; counterWin?: 'finish' | 'all' | 'points'; counterPoints?: number;
  counterCount?: 1 | 2 | 3; counterAccept?: 'most' | 'all' | 'teacher';
} & PairSettings;
export type ActivityConfig = { id: string; kind: ActivityKind; instruction: string; items: ActivityItem[]; settings: ActivitySettings };
export type Participant = { id: string; name: string; learnerId?: string; teamId?: string };
export type ActivityIssue = { field: string; message: string };

export function validateActivity(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [];
  const issue = (field: string, message: string) => out.push({ field, message });
  if (!c.id) issue('id', 'Save the activity before starting.');
  // Teachers write their own instruction. It can be left blank.
  if (new Set(c.items.map(i => i.id)).size !== c.items.length || c.items.some(i => !i.id)) issue('items', 'Give each item its own identifier.');
  c.items.forEach((i, n) => {
    const hasRichPicture=(nodes:JSONContent[]=[]):boolean=>nodes.some(n=>(['picture','image'].includes(n.type??'')&&!!n.attrs?.src)||(['phonCard','ipa'].includes(n.type??'')&&!!(n.attrs?.sound||n.attrs?.text))||hasRichPicture(n.content));
    if (c.kind !== 'speaking' && c.kind !== 'passWrite' && c.kind !== 'snap' && c.kind !== 'counters' && !i.title.trim() && !plainText(i.content) && !hasRichPicture(i.content) && !i.picture?.src) issue(`items.${n}`, c.kind === 'cue' ? `Card ${versionLetter(n)} is empty. Add text or a picture to it, so each partner has their own card.` : `Add text or a picture to item ${n + 1}.`);
    if (i.matchPicture?.src && !i.matchPicture.alt.trim()) issue(`items.${n}.matchPicture`, `Describe the matching picture in pair ${n + 1}.`);
    if (i.picture?.src && !i.picture.alt.trim()) issue(`items.${n}.picture`, `Describe the picture in item ${n + 1}.`);
  });
  if (c.settings.printCards !== undefined && (!Number.isInteger(c.settings.printCards) || c.settings.printCards < 1 || c.settings.printCards > 100)) issue('printCards','Choose between 1 and 100 printed cards.');
  if (c.kind === 'board') c.items.forEach((item,n)=>{if(item.special==='back'&&(!Number.isInteger(item.move??2)||(item.move??2)<1||(item.move??2)>99))issue(`items.${n}.move`,'Choose between 1 and 99 squares to move back.');});
  if (c.kind === 'board') { const { min, max } = boardSquares(c.settings.boardStyle); if (c.items.length < min || c.items.length > max) issue('items', `This board style takes ${min} to ${max} squares. You have ${c.items.length}.`); }
  if (c.kind === 'bingo') {
    const size = c.settings.gridSize ?? 4;
    if (![3,4,5].includes(size)) issue('gridSize','Choose a 3 × 3, 4 × 4 or 5 × 5 card.');
    if (c.items.length <= size * size) issue('items', `A ${size} × ${size} card needs at least ${size * size + 1} items, so every learner gets a different card. You have ${c.items.length}.`);
    if (c.settings.freeCentre && size === 4) issue('freeCentre', 'Use a 3 × 3 or 5 × 5 card for a free centre.');
  }
  if (['dominoes', 'memory'].includes(c.kind)) {
    if (c.items.length < 2) issue('items', 'Add at least two matching pairs.');
    c.items.forEach((i, n) => { if (!i.match?.trim() && !i.matchPicture?.src) issue(`items.${n}.match`, `Pair ${n + 1} needs its other half. Add the word or picture it matches under “Pairs”.`); });
  }
  if (c.kind === 'strips' && c.items.length < 2) issue('items', 'Add at least two strips in their correct order.');
  if (c.kind === 'ranking') {
    if (c.items.length < 4 || c.items.length > 12) issue('items', 'Use between 4 and 12 items.');
    if (c.settings.layout === 'diamond' && c.items.length !== 9) issue('layout', 'Diamond 9 needs exactly nine items.');
  }
  if (c.kind === 'findSomeone' && (c.items.length < 6 || c.items.length > 16)) issue('items', 'Use between 6 and 16 prompts.');
  if (c.kind === 'guessChart') {
    if (c.items.length < 4 || c.items.length > 12) issue('items', 'Use between 4 and 12 things to write.');
    c.items.forEach((item, n) => { if (!item.title.trim()) issue(`items.${n}.title`, `Write a prompt for thing ${n + 1}.`); });
  }
  if (['cue', 'taboo', 'survey', 'opinion'].includes(c.kind) && !c.items.length) issue('items', 'Add at least one item.');
  // Cue cards: each partner has their own card, so there are at least A and B.
  if (c.kind === 'cue' && c.items.length === 1) issue('items', 'Card B is missing. Add it, so each partner has their own card.');
  if (c.kind === 'taboo') c.items.forEach((i, n) => { if ((i.taboo?.length ?? 0) > 5) issue(`items.${n}.taboo`, 'Use up to five taboo words.'); });
  if (c.kind === 'survey') c.items.forEach((i, n) => { if ((i.options?.length ?? 0) < 2 || i.options?.some(x=>!x.trim()) || new Set(i.options?.map(x=>x.trim())).size!==i.options?.length) issue(`items.${n}.options`, `Add at least two different answers to question ${n + 1}, without blank lines.`); });
  if (c.kind === 'taboo' && (!Number.isInteger(c.settings.seconds ?? 60) || (c.settings.seconds ?? 60) < 15 || (c.settings.seconds ?? 60) > 180)) issue('seconds','Choose a turn from 15 seconds to 3 minutes.');
  if (c.kind === 'speaking' && c.settings.timerDirection !== 'up' && (!Number.isFinite(c.settings.seconds ?? 60) || (c.settings.seconds ?? 60) < 5 || (c.settings.seconds ?? 60) > 3600)) issue('seconds', 'Choose a time from 5 seconds to 60 minutes.');
  if (c.kind === 'spot') {
    if (c.settings.versions?.length !== 2 || c.settings.versions.some(v => !v.name.trim() || !v.picture.src)) issue('versions', 'Add and name both pictures.');
    if (!c.settings.differences?.length) issue('differences', 'Mark at least one difference on picture B.');
    if (c.settings.differences?.some(d => !Number.isFinite(d.x) || !Number.isFinite(d.y) || d.x < 0 || d.x > 100 || d.y < 0 || d.y > 100 || !(d.radius > 0))) issue('differences', 'Keep every difference inside the picture.');
  }
  if (c.kind === 'languageMaze' && c.settings.maze) {
    const m = c.settings.maze, ids = new Set(c.items.map(i => i.id)), placed = m.cells.filter((id): id is string => !!id);
    if (m.v !== 1 || !Array.isArray(m.cells) || !Array.isArray(m.open)) issue('maze', 'Make the maze again in three steps.');
    else if (placed.length !== c.items.length || placed.some(id => !ids.has(id)) || new Set(placed).size !== placed.length) issue('maze', 'A square in the maze has no word, or a word has no square. Make the maze again in three steps.');
    else {
      const route = mazeLayoutOf(c).route, path = c.settings.mazePath ?? [];
      if (route.some(n => n < 0) || path[0] !== mazeStart(c) || path.at(-1) !== mazeFinish(c)) issue('mazePath', 'Make the maze again in three steps: the way out is missing.');
      else { const problem = mazeProblems(mazeLayoutOf(c), { label: id => c.items.find(i => i.id === id)?.title ?? '' })[0]; if (problem) issue('maze', problem.message); }
    }
  } else if (c.kind === 'languageMaze' && isBlankMaze(c)) {
    issue('maze', 'Make the maze: choose the kind and size, then type the way out and the wrong turns.');
  } else if (c.kind === 'languageMaze') {
    const cols = c.settings.mazeCols ?? 5, path = c.settings.mazePath ?? [];
    if (!Number.isInteger(cols) || cols < 2 || cols > 8 || c.items.length < 4 || c.items.length > 64 || c.items.length % cols) issue('mazeCols', 'Use a complete grid with 2 to 8 columns and 4 to 64 cells.');
    if (path.length < 2 || new Set(path).size !== path.length || path.some(id => !c.items.some(i => i.id === id)) || path[0] !== mazeStart(c) || path.at(-1) !== mazeFinish(c) || path.some((id, n) => n > 0 && !mazeAdjacent(c, path[n - 1], id))) issue('mazePath', 'Choose one continuous correct path from Start to Finish, using touching cells.');
  }
  if (c.kind === 'logicGrid') {
    const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [], key = c.settings.logicSolution ?? [];
    if (rows.length < 2 || cols.length < 2 || rows.length > 8 || cols.length > 8 || [...rows, ...cols].some(x => !x.trim()) || new Set(rows).size !== rows.length || new Set(cols).size !== cols.length) issue('logicRows', 'Add 2 to 8 different row labels and 2 to 8 different column labels.');
    if (!c.items.length) issue('items', 'Add at least one clue.');
    if (key.length && (key.length !== rows.length || key.some(n => !Number.isInteger(n) || n < 0 || n >= cols.length))) issue('logicSolution', 'Choose a correct column for every row, or leave the answer key empty.');
  }
  if (c.kind === 'formFill') {
    if (!c.items.length || c.items.length > 30) issue('items', 'Use between 1 and 30 fields.');
    c.items.forEach((item, n) => { if (['tick', 'choice'].includes(item.fieldKind ?? '') && ((item.options?.length ?? 0) < 2 || item.options?.some(x => !x.trim()) || new Set(item.options).size !== item.options?.length)) issue(`items.${n}.options`, 'Add at least two different options for each choice or tick-box field.'); });
  }
  validatePairActivity(c, issue);
  if (c.kind === 'passWrite') out.push(...validatePassWrite(c));
  if (c.kind === 'tiles') out.push(...validateTiles(c));
  if (c.kind === 'snap') out.push(...validateSnap(c));
  if (c.kind === 'counters') out.push(...validateCounters(c));
  return out;
}

/** A new language maze, before the teacher has made it: no maze, no way out and no words yet. */
export const isBlankMaze = (c: ActivityConfig) => c.kind === 'languageMaze' && !c.settings.maze && !c.settings.mazePath?.length && c.items.length <= 1 && c.items.every(i => !i.title.trim());
export const mazeStart = (c: ActivityConfig) => c.settings.mazeStart || c.items[0]?.id || '';
export const mazeFinish = (c: ActivityConfig) => c.settings.mazeFinish || c.items.at(-1)?.id || '';
export function mazeAdjacent(c: ActivityConfig, from: string, to: string): boolean {
  if (c.settings.maze) {
    // A maze with walls: only through an opening.
    const cells = c.settings.maze.cells ?? [], a = cells.indexOf(from), b = cells.indexOf(to);
    return a >= 0 && b >= 0 && a !== b && (c.settings.maze.open ?? []).includes(openKey(a, b));
  }
  const a = c.items.findIndex(i => i.id === from), b = c.items.findIndex(i => i.id === to), cols = c.settings.mazeCols ?? 5;
  if (a < 0 || b < 0 || a === b) return false;
  const dx = Math.abs(a % cols - b % cols), dy = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return c.settings.mazeDiagonal ? Math.max(dx, dy) === 1 : dx + dy === 1;
}
/** A walled maze's layout, with the way out (when the teacher's copy has it) as squares. */
export function mazeLayoutOf(c: ActivityConfig): MazeLayout {
  return layoutOf(c.settings.maze!, c.settings.mazePath ?? []);
}
export type MazeWay = { to: number; dx: number; dy: number };
/** The maze as squares, for the screen: a walled maze's own layout, or an older maze's cells in grid
 *  order, where every touching cell (and, if allowed, every diagonal one) is open. */
export function mazeGrid(c: ActivityConfig): { rows: number; cols: number; cells: (string | null)[]; walled: boolean; ways: (square: number) => MazeWay[] } {
  const m = c.settings.maze;
  if (m) {
    const open = new Set(m.open ?? []);
    return { rows: m.rows, cols: m.cols, cells: m.cells, walled: true, ways: at => neighbours(at, m.rows, m.cols).flatMap((to, h) => to >= 0 && m.cells[to] !== null && open.has(openKey(at, to)) ? [{ to, dx: [0, 1, 0, -1][h], dy: [-1, 0, 1, 0][h] }] : []) };
  }
  const cols = Math.max(1, c.settings.mazeCols ?? 5), rows = Math.ceil(c.items.length / cols), cells = c.items.map(i => i.id);
  return { rows, cols, cells, walled: false, ways: at => {
    const out: MazeWay[] = [];
    for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
      if (dx && dy && !c.settings.mazeDiagonal) continue;
      const x = at % cols + dx, y = Math.floor(at / cols) + dy, to = y * cols + x;
      if (x >= 0 && x < cols && y >= 0 && to < cells.length) out.push({ to, dx, dy });
    }
    return out;
  } };
}
export const hasActivityKey = (c: ActivityConfig) => c.settings.hasAnswerKey ?? (c.kind === 'languageMaze' || ['strips', 'dominoes', 'memory', 'bingo', 'spot', 'guessChart', 'tiles'].includes(c.kind) || PAIR_KEYED.includes(c.kind) || c.kind === 'logicGrid' && !!c.settings.logicSolution?.length || c.kind === 'formFill' && c.items.some(i => i.accepted?.some(a => a.trim())));

export function plainText(nodes: JSONContent[] = []): string {
  return nodes.map(n => n.text ?? plainText(n.content)).join(' ').replace(/\s+/g, ' ').trim();
}

// Difference regions are coordinates in the displayed frame, not the source file.
export function sameActivityPictureFrame(a?: ActivityPicture | null, b?: ActivityPicture | null): boolean {
  return (a?.src ?? '') === (b?.src ?? '') && (a?.fit ?? 'cover') === (b?.fit ?? 'cover') && (a?.position ?? '50% 50%') === (b?.position ?? '50% 50%');
}

// Keep the existing rich pickCard content. Activities add settings around that same card structure.
/** `interaction` is the task's Interaction (Teach live), when the caller knows it. */
export function configFromNode(node: JSONContent, interaction?: Interaction | null): ActivityConfig {
  const attrs = node.attrs ?? {};
  const kind = ACTIVITY_KINDS.includes(attrs.kind) ? attrs.kind as ActivityKind : 'cue';
  const config: ActivityConfig = {
    id: String(attrs.id ?? ''), kind, instruction: String(attrs.instruction ?? ''),
    settings: settingsForWay(kind, { ...(['ranking', 'opinion', 'cue', 'findSomeone', 'survey', 'speaking', 'passWrite'].includes(kind) ? { noCorrectAnswer: true } : {}), ...attrs.settings }, wayOf(kind, interaction, attrs.settings?.mode)),
    items: (node.content ?? []).map((card, n) => ({
      ...card.attrs, id: String(card.attrs?.activityItemId ?? `${attrs.id}:${n}`), title: String(card.attrs?.title || plainText(card.content)), content: card.content, // an empty title falls back to the card's text
    })),
  };
  if (kind === 'spot' && (config.items.length || !config.settings.versions?.length)) {
    const previous = config.settings.versions;
    const versions = config.items.slice(0, 2).map((i, n) => ({ name: i.title || `Learner ${String.fromCharCode(65 + n)}`, picture: i.picture ?? { src: '', alt: '' } }));
    // Item-backed activities own their current pictures. Saved versions can be a
    // snapshot from before a teacher replaced or removed one of those pictures.
    if (previous?.length && (previous.length !== versions.length || versions.some((version, n) => !sameActivityPictureFrame(version.picture, previous[n]?.picture)))) config.settings.differences = [];
    config.settings.versions = versions;
  }
  return config;
}

export function parseItemList(text: string): { title: string; match?: string }[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const at = line.includes('\t') ? line.indexOf('\t') : line.indexOf(' = ');
    const sep = line.includes('\t') ? 1 : 3;
    return at < 0 ? { title: line } : { title: line.slice(0, at).trim(), match: line.slice(at + sep).trim() };
  });
}

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(Math.max(0, random()) * (i + 1))); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function bingoCards(c: ActivityConfig, people: readonly Participant[], random: () => number = Math.random): Record<string, string[]> {
  const size = c.settings.gridSize ?? 4, count = size * size;
  if (c.items.length <= count) throw new Error(`Bingo needs more than ${count} items.`);
  if (people.length > 500) throw new Error('Use no more than 500 Bingo cards in one set.');
  const used = new Set<string>(), cards: Record<string, string[]> = {};
  for (const person of people) {
    let card: string[] = [], signature = '';
    for (let attempt = 0; attempt < 1000; attempt++) {
      card = shuffled(c.items.map(i => i.id), random).slice(0, count);
      if (c.settings.freeCentre && size % 2) card[Math.floor(count / 2)] = '__free__';
      signature = card.join('\u0000');
      if (!used.has(signature)) break;
      if (attempt === 999) throw new Error('Could not make different cards. Shuffle the cards again.');
    }
    used.add(signature); cards[person.id] = card;
  }
  return cards;
}

export function bingoClaim(card: readonly string[], marked: readonly string[], called: readonly string[], size: number, rule: ActivitySettings['winRule']): { valid: boolean; lines: number; uncalled: string[] } {
  const calls = new Set(called), marks = new Set(marked);
  const uncalled = [...marks].filter(id => id !== '__free__' && (!calls.has(id) || !card.includes(id)));
  const on = (n: number) => card[n] === '__free__' || (marks.has(card[n]) && calls.has(card[n]));
  let lines = 0;
  for (let row = 0; row < size; row++) if (Array.from({ length: size }, (_, col) => on(row * size + col)).every(Boolean)) lines++;
  for (let col = 0; col < size; col++) if (Array.from({ length: size }, (_, row) => on(row * size + col)).every(Boolean)) lines++;
  if (Array.from({ length: size }, (_, n) => on(n * size + n)).every(Boolean)) lines++;
  if (Array.from({ length: size }, (_, n) => on(n * size + size - n - 1)).every(Boolean)) lines++;
  return { valid: !uncalled.length && (rule === 'full' ? card.every((_, n) => on(n)) : lines >= (rule === 'twoLines' ? 2 : 1)), lines, uncalled };
}

// A tile is the end of one pair, then the start of the next pair, so the join between two tiles reads as
// the pair ("catch | a train"). The chain is a closed loop.
export function dominoTiles(items: readonly ActivityItem[]) {
  return items.map((item, n) => ({ id: item.id, left: item.match ?? '', leftPicture: item.matchPicture, rightPicture: items[(n + 1) % items.length]?.picture, right: items[(n + 1) % items.length]?.title ?? '', leftPair: item.id, rightPair: items[(n + 1) % items.length]?.id ?? '' }));
}
export function checkDominoes(items: readonly ActivityItem[], order: readonly string[]): boolean {
  if (order.length !== items.length || new Set(order).size !== items.length) return false;
  const tiles = new Map(dominoTiles(items).map(t => [t.id, t]));
  return order.every((id, n) => !!tiles.get(id) && (n === 0 || tiles.get(order[n - 1])!.rightPair === tiles.get(id)!.leftPair));
}

export function oppositePairs(values: readonly { id: string; value: number }[]): string[][] {
  const a = [...values].sort((x, y) => x.value - y.value || x.id.localeCompare(y.id)), pairs: string[][] = [];
  while (a.length > 1) pairs.push([a.shift()!.id, a.pop()!.id]);
  if (a.length) { if (pairs.length) pairs[pairs.length - 1].push(a[0].id); else pairs.push([a[0].id]); }
  return pairs;
}

// One layout for the live board and its printed counterpart. Coordinates are
// one-based CSS grid lines; the spiral remains contiguous for partial rows.
export function boardLayout(count: number, style: ActivitySettings['boardStyle'] = 'snake', wide = false) {
  // The spiral is a landscape board (about 3:2); the others are about square. On a screen (wide), a
  // big grid board spreads sideways too, so the whole board fits without scrolling. Ladders keep their
  // layout, because the ladders and snakes are drawn on it.
  const spread = style === 'spiral' ? 1.5 : wide && style !== 'ladders' && count > 16 ? 1.7 : 1;
  const cols = Math.ceil(Math.sqrt(count * spread)), rows = Math.ceil(count / cols);
  const cells: { row: number; col: number }[] = [];
  if (style === 'spiral') {
    let left = 1, right = cols, top = 1, bottom = rows;
    while (left <= right && top <= bottom) {
      for (let col = left; col <= right; col++) cells.push({ row: top, col });
      top++;
      for (let row = top; row <= bottom; row++) cells.push({ row, col: right });
      right--;
      if (top <= bottom) { for (let col = right; col >= left; col--) cells.push({ row: bottom, col }); bottom--; }
      if (left <= right) { for (let row = bottom; row >= top; row--) cells.push({ row, col: left }); left++; }
    }
  } else for (let n = 0; n < count; n++) {
    const row = Math.floor(n / cols), col = n % cols;
    cells.push({ row: rows - row, col: row % 2 === 0 ? col + 1 : cols - col });
  }
  return { cols, rows, cells: cells.slice(0, count) };
}

// Board styles. Old boards saved as 'path' (a grid read left to right) now show as the winding path.
export type BoardStyle = 'snake' | 'spiral' | 'ladders' | 'track' | 'circles' | 'ring' | 'border';
// How learners move on a board. Games saved before the choice existed use the die.
export type BoardMover = 'die' | 'coin';
export const boardMoverOf = (mover?: string): BoardMover => mover === 'coin' ? 'coin' : 'die';
export const BOARD_RULE: Record<BoardMover, string> = {
  die: 'Roll the die. Move forward the number you roll.',
  coin: 'Flip the coin. Heads moves 1 square. Tails moves 2 squares.',
};
// How many squares each board takes, Start and Finish included. The winding path and snakes and ladders
// grow as far as a lesson needs; the drawn boards are capped so they stay good-looking and readable.
export const BOARD_SQUARES: Record<BoardStyle, { min: number; max: number }> = {
  snake: { min: 4, max: 100 }, ladders: { min: 10, max: 100 }, spiral: { min: 12, max: 40 },
  track: { min: 12, max: 36 }, ring: { min: 12, max: 36 }, circles: { min: 8, max: 24 }, border: { min: 12, max: 36 },
};
export const boardSquares = (style?: string) => BOARD_SQUARES[boardStyleOf(style)];
export const boardStyleOf = (style?: string): BoardStyle => style === 'spiral' || style === 'ladders' || style === 'track' || style === 'circles' || style === 'ring' || style === 'border' ? style : 'snake';
/** Boards drawn freely rather than on a grid: a race track, a ring of bubbles, or squares round the edge. */
export const FREE_BOARDS: BoardStyle[] = ['track', 'circles', 'ring', 'border'];
export type BoardSpot = { x: number; y: number; w: number; h: number; angle: number; round: boolean };
export const BOARD_W = 1000, BOARD_H = 680;
/**
 * Where each space is on a free board (in a 1000 × 680 board), in order from Start.
 * track: rounded tiles round a stadium-shaped race track, turned to follow it.
 * circles: bubbles round an oval, like a speaking game.
 * border: squares round the edge of the board, as in a classic board game.
 * The middle stays free for the board's question (boardCentre).
 */
export function boardSpots(count: number, style: BoardStyle): BoardSpot[] {
  const n = Math.max(2, count);
  if (style === 'border') {
    let cols = 4, rows = 3;
    for (cols = 4; cols < 30; cols++) { rows = Math.max(3, Math.round(cols * BOARD_H / BOARD_W)); if (2 * cols + 2 * (rows - 2) >= n) break; }
    const cw = BOARD_W / cols, ch = BOARD_H / rows, out: BoardSpot[] = [];
    const push = (c: number, r: number) => out.push({ x: c * cw + cw / 2, y: r * ch + ch / 2, w: cw - 6, h: ch - 6, angle: 0, round: false });
    for (let c = 0; c < cols; c++) push(c, 0);
    for (let r = 1; r < rows; r++) push(cols - 1, r);
    for (let c = cols - 2; c >= 0; c--) push(c, rows - 1);
    for (let r = rows - 2; r >= 1; r--) push(0, r);
    return out.slice(0, count);
  }
  if (style === 'ring') return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i + .5) / n * Math.PI * 2;
    // Words run along each sector's radius. A narrow column across the ring
    // would force every word onto a new line and collide with its neighbours.
    return { x: 500 + 360 * Math.cos(angle), y: 340 + 230 * Math.sin(angle), w: Math.hypot(233 * Math.cos(angle), 176 * Math.sin(angle)) * .68, h: Math.min(88, Math.hypot(360 * Math.sin(angle), 230 * Math.cos(angle)) * Math.PI * 2 / n * .68), angle: Math.atan2(176 * Math.sin(angle), 233 * Math.cos(angle)) * 180 / Math.PI, round: false };
  });
  // A loop: a stadium (track) or an oval (circles), sampled at equal steps along it.
  const cx = BOARD_W / 2, cy = BOARD_H / 2;
  const R = style === 'track' ? 230 : 0, straight = style === 'track' ? 400 : 0;
  const pts: { x: number; y: number; a: number }[] = [];
  if (style === 'track') {
    const per = 2 * straight + 2 * Math.PI * R;
    for (let i = 0; i < n; i++) {
      let d = (i / n) * per - straight / 2; if (d < 0) d += per;
      let x: number, y: number, a: number;
      if (d < straight) { x = cx - straight / 2 + d; y = cy - R; a = 0; }
      else if (d < straight + Math.PI * R) { const t = (d - straight) / R - Math.PI / 2; x = cx + straight / 2 + R * Math.cos(t); y = cy + R * Math.sin(t); a = t + Math.PI / 2; }
      else if (d < 2 * straight + Math.PI * R) { x = cx + straight / 2 - (d - straight - Math.PI * R); y = cy + R; a = Math.PI; }
      else { const t = (d - 2 * straight - Math.PI * R) / R + Math.PI / 2; x = cx - straight / 2 + R * Math.cos(t); y = cy + R * Math.sin(t); a = t + Math.PI / 2; }
      pts.push({ x, y, a });
    }
    const len = per / n;
    return pts.map((p) => ({ x: p.x, y: p.y, w: Math.max(40, len - 6), h: 118, angle: (p.a * 180) / Math.PI, round: false }));
  }
  // circles: an oval, with bubbles as big as the spacing allows.
  const rx = 400, ry = 250;
  const perim = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const samples = 720, acc: { x: number; y: number; d: number }[] = [];
  let d = 0, prev = { x: cx, y: cy - ry };
  for (let k = 0; k <= samples; k++) { const t = -Math.PI / 2 + (k / samples) * Math.PI * 2; const p = { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) }; d += Math.hypot(p.x - prev.x, p.y - prev.y); acc.push({ ...p, d }); prev = p; }
  const size = Math.min(132, (perim / n) * 0.92);
  return Array.from({ length: n }, (_, i) => { const target = (i / n) * perim; const p = acc.find((q) => q.d >= target) ?? acc[0]; return { x: p.x, y: p.y, w: size, h: size, angle: 0, round: true }; }).slice(0, count);
}

// Snakes and ladders: the same fixed jumps for every board of this size, so the board, the print and the
// server agree. Square numbers are 0-based. Ladders go up about one row and a bit; snakes come down.
export function boardJumps(count: number): Record<number, number> {
  const { cols, cells } = boardLayout(count, 'snake'), jumps: Record<number, number> = {}, used = new Set([0, count - 1]);
  const pairs = count < 20 ? 1 : count < 36 ? 2 : 3;
  const at = (row: number, col: number) => cells.findIndex(c => c.row === row && c.col === Math.max(1, Math.min(cols, col)));
  const free = (n: number, dir: number) => { while (used.has(n) && n > 0 && n < count - 1) n += dir; return n; };
  const add = (from: number, to: number) => { if (from > 0 && from < count - 1 && to > 0 && to < count - 1 && Math.abs(to - from) >= cols - 1 && !used.has(from) && !used.has(to)) { jumps[from] = to; used.add(from); used.add(to); } };
  // Ladders climb one or two rows, leaning a column; snakes slide down one or two rows the other way.
  [.12, .45, .7].slice(0, pairs).forEach((f, k) => { const from = free(Math.max(1, Math.round(f * (count - 1))), 1), c = cells[from]; if (c) add(from, at(c.row - 1 - k % 2, c.col + (k % 2 ? 1 : -1))); });
  [.58, .88, .32].slice(0, pairs).forEach((f, k) => { const from = free(Math.min(count - 2, Math.round(f * (count - 1))), -1), c = cells[from]; if (c) add(from, at(c.row + 1 + (k + 1) % 2, c.col + (k % 2 ? -1 : 1))); });
  return jumps;
}

// The drawing for the board: the spiral track, or the snakes and ladders. Spaces and lines are drawn here;
// the words sit on top in the page's own text.
export function boardArt(count: number, style?: string): string {
  const kind = boardStyleOf(style);
  if (kind === 'spiral') {
    // One continuous track through the spaces in spiral order. Each ring is one space wide, with a thin gap
    // between rings so the spiral shows; corners are rounded; Start and Finish are filled in the accent.
    const { cols, rows, cells } = boardLayout(count, 'spiral'), n = cells.length;
    const c = cells.map(p => ({ x: p.col - .5, y: p.row - .5 }));
    const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    // The two ends stop just inside their space, so their rounded caps stay on the board.
    const back = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: a.x + (a.x - b.x) * .02, y: a.y + (a.y - b.y) * .02 });
    const pt = (p: { x: number; y: number }) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
    const first = n > 1 ? back(c[0], c[1]) : c[0], last = n > 1 ? back(c[n - 1], c[n - 2]) : c[0];
    const edge = `<polyline class="sp-edge" points="${[first, ...c, last].map(pt).join(' ')}" stroke-width=".845"/>`;
    const kind = (i: number) => i === 0 ? 'start' : i === n - 1 ? 'finish' : i % 2 ? 'even' : 'odd';
    const spaces = c.map((p, i) => `<polyline class="sp-cell ${kind(i)}" points="${[i ? mid(c[i - 1], p) : p, p, i < n - 1 ? mid(p, c[i + 1]) : p].map(pt).join(' ')}" stroke-width=".8"/>`).join('');
    // Start and Finish have rounded outer ends.
    const caps = n > 1 ? `<polyline class="sp-cell sp-cap start" points="${pt(c[0])} ${pt(first)}" stroke-width=".8"/><polyline class="sp-cell sp-cap finish" points="${pt(c[n - 1])} ${pt(last)}" stroke-width=".8"/>` : '';
    const lines = c.slice(1).map((p, i) => { const m = mid(c[i], p), dx = Math.sign(p.x - c[i].x), dy = Math.sign(p.y - c[i].y); return `<line class="sp-div" x1="${(m.x - dy * .4).toFixed(3)}" y1="${(m.y + dx * .4).toFixed(3)}" x2="${(m.x + dy * .4).toFixed(3)}" y2="${(m.y - dx * .4).toFixed(3)}"/>`; }).join('');
    return `<svg class="board-art board-art-spiral" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">${edge}${spaces}${caps}${lines}</svg>`;
  }
  if (kind !== 'ladders') return '';
  const { cols, rows, cells } = boardLayout(count, 'snake');
  const at = (n: number) => ({ x: cells[n].col - .5, y: cells[n].row - .5 });
  let ladders = '', snakes = '';
  for (const [a, b] of Object.entries(boardJumps(count))) {
    const from = at(Number(a)), to = at(b), dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    if (b > Number(a)) {
      // a ladder: two rails and evenly spaced rungs, drawn as outlined bars like a printed board
      const w = .15, x0 = from.x - ux * .25, y0 = from.y - uy * .25, x1 = to.x + ux * .25, y1 = to.y + uy * .25, l = len + .5, steps = Math.max(3, Math.round(l / .24));
      const bar = (ax: number, ay: number, bx: number, by: number) => `<line class="lad-out" x1="${ax.toFixed(3)}" y1="${ay.toFixed(3)}" x2="${bx.toFixed(3)}" y2="${by.toFixed(3)}"/><line class="lad-in" x1="${ax.toFixed(3)}" y1="${ay.toFixed(3)}" x2="${bx.toFixed(3)}" y2="${by.toFixed(3)}"/>`;
      let rungs = ''; for (let i = 1; i < steps; i++) { const k = i / steps, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; rungs += bar(x - nx * w, y - ny * w, x + nx * w, y + ny * w); }
      ladders += `<g class="ladder">${rungs}${[-1, 1].map(sd => bar(x0 + nx * w * sd, y0 + ny * w * sd, x1 + nx * w * sd, y1 + ny * w * sd)).join('')}</g>`;
    } else {
      // a snake: a tapering body with a pattern down its back, a head with eyes and a forked tongue
      const N = 48, waves = Math.max(1.2, len * .9), spine: { x: number; y: number }[] = [];
      for (let i = 0; i <= N; i++) { const k = i / N, o = (.22 * Math.sin(Math.PI * Math.min(1, k * 1.15))) * Math.sin(k * waves * 2 * Math.PI); spine.push({ x: from.x + dx * k + nx * o, y: from.y + dy * k + ny * o }); }
      const left: string[] = [], right: string[] = [];
      spine.forEach((p, i) => { const q = spine[Math.min(N, i + 1)], o = spine[Math.max(0, i - 1)], tx = q.x - o.x, ty = q.y - o.y, tl = Math.hypot(tx, ty) || 1, half = .095 * (1 - i / N) + .006; left.push(`${(p.x - ty / tl * half).toFixed(3)} ${(p.y + tx / tl * half).toFixed(3)}`); right.unshift(`${(p.x + ty / tl * half).toFixed(3)} ${(p.y - tx / tl * half).toFixed(3)}`); });
      const hx = spine[0].x, hy = spine[0].y, fx = spine[0].x - spine[2].x, fy = spine[0].y - spine[2].y, fl = Math.hypot(fx, fy) || 1, ang = Math.atan2(fy, fx) * 180 / Math.PI;
      snakes += `<g class="snake"><polygon class="sn-body" points="${left.concat(right).join(' ')}"/><polyline class="sn-back" points="${spine.slice(2, N - 4).map(p => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')}"/><path class="sn-tongue" d="M${(hx + fx / fl * .14).toFixed(3)} ${(hy + fy / fl * .14).toFixed(3)} l${(fx / fl * .1).toFixed(3)} ${(fy / fl * .1).toFixed(3)} m0 0 l${(fx / fl * .04 - fy / fl * .03).toFixed(3)} ${(fy / fl * .04 + fx / fl * .03).toFixed(3)} m${(-fx / fl * .04 + fy / fl * .03).toFixed(3)} ${(-fy / fl * .04 - fx / fl * .03).toFixed(3)} l${(fx / fl * .04 + fy / fl * .03).toFixed(3)} ${(fy / fl * .04 - fx / fl * .03).toFixed(3)}"/><ellipse class="sn-head" cx="${hx.toFixed(3)}" cy="${hy.toFixed(3)}" rx=".15" ry=".11" transform="rotate(${ang.toFixed(1)} ${hx.toFixed(3)} ${hy.toFixed(3)})"/><circle class="sn-eye" cx="${(hx + fx / fl * .05 - fy / fl * .055).toFixed(3)}" cy="${(hy + fy / fl * .05 + fx / fl * .055).toFixed(3)}" r=".022"/><circle class="sn-eye" cx="${(hx + fx / fl * .05 + fy / fl * .055).toFixed(3)}" cy="${(hy + fy / fl * .05 - fx / fl * .055).toFixed(3)}" r=".022"/></g>`;
    }
  }
  return `<svg class="board-art board-art-ladders" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">${snakes}${ladders}</svg>`;
}

// Guess my answers: each learner writes short answers in numbered shapes round a chart, then swaps charts
// with a partner, who guesses what each answer is about and asks "Why did you write…?".
export const CHART_SHAPES = ['circle', 'triangle', 'square'] as const;
export const chartShape = (n: number) => CHART_SHAPES[n % CHART_SHAPES.length];
/** "In circle 1, write the name of a food you're trying to cut down on." */
export const chartInstruction = (n: number, prompt: string) => `In ${chartShape(n)} ${n + 1}, write ${prompt.replace(/^\s*(write\s+)?/i, '').replace(/[.]\s*$/, '')}.`;
/** Where each shape sits on a "Guess my answers" chart (in a 1000 × 640 chart), round a starburst. */
export function chartSpots(count: number) {
  return Array.from({ length: count }, (_, n) => {
    const t = -Math.PI / 2 + (n / count) * Math.PI * 2;
    return { x: 500 + Math.cos(t) * 360, y: 320 + Math.sin(t) * 230, shape: chartShape(n) };
  });
}
/** The starburst in the middle of the chart, as an SVG path in the same 1000 × 640 box. */
export function chartBurst(points = 11) {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i++) { const t = -Math.PI / 2 + (i / (points * 2)) * Math.PI * 2, r = i % 2 ? 78 : 118; out.push(`${(500 + Math.cos(t) * r * 1.25).toFixed(1)},${(320 + Math.sin(t) * r).toFixed(1)}`); }
  return `M${out.join('L')}Z`;
}

// Shared by live boards and print: sector geometry cannot drift between the two views.
export function ringSector(index: number, count: number): string {
  const a = -Math.PI / 2 + index / count * Math.PI * 2, b = a + Math.PI * 2 / count;
  const point = (rx: number, ry: number, t: number) => `${(500 + rx * Math.cos(t)).toFixed(2)},${(340 + ry * Math.sin(t)).toFixed(2)}`;
  return `M${point(478, 318, a)}A478,318 0 0,1 ${point(478, 318, b)}L${point(245, 142, b)}A245,142 0 0,0 ${point(245, 142, a)}Z`;
}
export const boardSpecialLabel = (item: ActivityItem) => item.special === 'back' ? `Go back ${item.move ?? 2}` : item.special === 'miss' ? 'Miss a turn' : item.special === 'again' ? 'Roll again' : item.special === 'start' ? 'Start' : item.special === 'finish' ? 'Finish' : '';
export const boardSpecialIcon = (item: ActivityItem) => item.special === 'back' ? '↶' : item.special === 'miss' ? 'II' : item.special === 'again' ? '↻' : item.special === 'start' ? '▶︎' : item.special === 'finish' ? '⚑' : '';
