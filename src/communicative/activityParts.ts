import { useSyncExternalStore } from 'react';
import { gridColumns, type GridColumn } from './ItemGrid';
import { isGrid } from './gridgame/game';
import { configForLearner, currentPerson, initialActivity, stateForLearner, transition, type ActivityState } from './state';
import { isBlankMaze, type ActivityConfig, type ActivityItem, type ActivityKind, type ActivitySettings } from './model';
import { ALPHABET, crosswordOf, hangmanPattern, wordOf } from './gameModel';
import { budgetOf } from './pairModel';
import { snapCardCount, snapQuestion } from './snap';
import { tileGrid, touchingEdges } from './tiles';

// Editing an activity never changes its look: the lesson editor draws it as a learner sees it, at rest and
// while editing (ActivityTyping.tsx), and the edit window beside it (ActivityPanel.tsx) holds the rest.
// This file is what the two share: which kinds work this way, the look, the part that is chosen, and where
// each part is on the screen.

/** The kinds edited on their own look. The others still open the older form. */
export const TYPED_KINDS: readonly ActivityKind[] = ['bingo', 'taboo', 'dominoes', 'memory', 'findSomeone', 'survey', 'cue', 'strips', 'ranking', 'goFish', 'ships', 'secretPicture',
  'opinion', 'speaking', 'backToBoard', 'sealedBids', 'findPartner', 'snap', 'counters', 'tiles', 'passWrite', 'formFill', 'spot', 'compareAccounts', 'guessChart', 'languageMaze', 'logicGrid', 'pairedCrossword', 'hangman', 'caseConference'];
export const isTypedKind = (kind: ActivityKind) => TYPED_KINDS.includes(kind);

/** Kinds that show a learner one card at a time: the look shows the card that is chosen. */
export const ONE_CARD_KINDS: readonly ActivityKind[] = ['taboo', 'cue', 'opinion', 'backToBoard', 'sealedBids', 'findPartner', 'snap', 'passWrite', 'hangman'];
/** Kinds whose parts can't be added or taken away: a timer has none, and Spot the difference has its two pictures. */
export const FIXED_KINDS: readonly ActivityKind[] = ['speaking', 'spot'];

/** What one item is called: “This word”, “Add a card”, “See all 24 words as a list”. */
const NOUNS: Partial<Record<ActivityKind, [string, string]>> = {
  bingo: ['word', 'words'], taboo: ['card', 'cards'], dominoes: ['pair', 'pairs'], memory: ['pair', 'pairs'], findPartner: ['pair', 'pairs'], tiles: ['pair', 'pairs'],
  findSomeone: ['prompt', 'prompts'], survey: ['question', 'questions'], cue: ['card', 'cards'], strips: ['strip', 'strips'], ranking: ['item', 'items'],
  opinion: ['statement', 'statements'], guessChart: ['prompt', 'prompts'], formFill: ['field', 'fields'], logicGrid: ['clue', 'clues'], counters: ['space', 'spaces'], languageMaze: ['square', 'squares'],
  passWrite: ['opening line', 'opening lines'], snap: ['group', 'groups'], goFish: ['card', 'cards'], ships: ['heading', 'headings'], secretPicture: ['heading', 'headings'], hangman: ['word', 'words'], backToBoard: ['word', 'words'], pairedCrossword: ['word', 'words'],
  sealedBids: ['sentence', 'sentences'], compareAccounts: ['question', 'questions'],
};
export const partNoun = (kind: ActivityKind, many = false) => (NOUNS[kind] ?? ['item', 'items'])[many ? 1 : 0];

/** A maze made in Make a maze, or not made yet: its squares are added and taken away there. An older one has them one by one. */
export const mazeOwnsItems = (c: ActivityConfig) => c.kind === 'languageMaze' && (!!c.settings.maze || isBlankMaze(c));

/** The words on the button that adds one more part: “Add a card”, “Add an item”, “Add a version”. */
export const addPartLabel = (kind: ActivityKind) => (kind === 'goFish' ? 'Add a family' : kind === 'cue' ? 'Add a version' : `Add ${/^[aeiou]/.test(partNoun(kind)) ? 'an' : 'a'} ${partNoun(kind)}`);

/** In the editor, an activity with nothing to show yet says how to begin (learners keep “Waiting for your teacher to start”). */
export const emptyNote = (kind: ActivityKind) => (kind === 'languageMaze' ? 'No maze yet. Make it on the right.' : `Nothing here yet. Add the first ${partNoun(kind)} on the right.`);

/** The columns a teacher types words into (the others are choices). A form's answer key is not on the look, and the
 * hint under a field is. */
export const textColumns = (kind: ActivityKind): GridColumn[] => [...gridColumns(kind).filter(col => !col.options && col.key !== 'move' && col.key !== 'accepted'),
  ...(kind === 'formFill' ? [{ key: 'question', label: 'Hint', width: '1fr', get: (i: ActivityItem) => i.question ?? '' }] : [])];

export type Part = { row: number; key: string };

/** Words on the look that belong to the whole activity, not to one of its parts: the ends of an opinion line, a
 * timer's time. They are typed where they are too. `shown` is what the look says now. */
export type WholeWord = { key: string; label: string; shown: string; /** What is saved, where the look says something else (“…” for a missing word). */ saved?: string; set: (words: string) => Partial<ActivitySettings> };
/** The `row` of a part that belongs to the whole activity. */
export const WHOLE = -1;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
export function wholeWords(c: ActivityConfig): WholeWord[] {
  const s = c.settings;
  switch (c.kind) {
    case 'opinion': return [
      { key: 'lowLabel', label: 'Left label', shown: s.lowLabel || 'Strongly disagree', set: lowLabel => ({ lowLabel }) },
      { key: 'highLabel', label: 'Right label', shown: s.highLabel || 'Strongly agree', set: highLabel => ({ highLabel }) },
    ];
    case 'snap': return [{ key: 'snapQuestion', label: 'Learners decide', shown: snapQuestion(c), set: words => ({ snapQuestion: words.slice(0, 60) }) }];
    case 'formFill': return s.formTitle?.trim() ? [{ key: 'formTitle', label: 'Form title', shown: s.formTitle, set: formTitle => ({ formTitle }) }] : [];
    // A row or column keeps its place in the answer key when its name changes.
    case 'logicGrid': { const label = (key: 'logicRows' | 'logicColumns', n: number, words: string) => ({ [key]: (s[key] ?? []).map((x, k) => (k === n ? words : x)) }); return [
      { key: 'formTitle', label: 'Name of the first column', shown: s.formTitle || 'Match', set: formTitle => ({ formTitle: formTitle === 'Match' ? '' : formTitle }) },
      ...(s.logicColumns ?? []).map((x, n): WholeWord => ({ key: `col-${n}`, label: `Column ${n + 1}`, shown: x.trim() || MISSING, saved: x, set: words => label('logicColumns', n, words) })),
      ...(s.logicRows ?? []).map((x, n): WholeWord => ({ key: `row-${n}`, label: `Row ${n + 1}`, shown: x.trim() || MISSING, saved: x, set: words => label('logicRows', n, words) })),
    ]; }
    case 'caseConference': return s.caseQuestion?.trim() ? [{ key: 'caseQuestion', label: 'The question', shown: s.caseQuestion, set: caseQuestion => ({ caseQuestion }) }] : [];
    // “1:30”, or whole minutes. Anything else leaves the time as it was.
    case 'speaking': return s.timerDirection === 'up' ? [] : [{ key: 'seconds', label: 'Time', shown: clock(s.seconds ?? 60), set: words => {
      const m = /^(\d{1,2})(?:[:.](\d{1,2}))?$/.exec(words.trim()), seconds = m ? Number(m[1]) * 60 + Math.min(59, Number(m[2] ?? 0)) : 0;
      return seconds ? { seconds: Math.min(3600, seconds) } : {};
    } }];
  }
  return [];
}
const chosen = new Map<string, Part | null>(), listeners = new Set<() => void>();
/** The part of an activity the teacher is working on (by the activity's id), shared with its edit window. */
export function choosePart(id: string, part: Part | null) {
  const now = chosen.get(id) ?? null;
  if (now?.row === part?.row && now?.key === part?.key) return;
  chosen.set(id, part); listeners.forEach(fn => fn());
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useChosenPart = (id: string): Part | null => useSyncExternalStore(subscribe, () => chosen.get(id) ?? null);

/** What the edit window asks of the activity in the lesson: its try-out, its paper view, ideas from the Hub, making a maze. */
export type ActivityAsk = 'try' | 'paper' | 'ideas' | 'maze';
const asked = new Set<(what: ActivityAsk, editor: unknown, pos: number) => void>(), ideaCounts = new Map<string, number>();
/** Each activity in a lesson listens, and answers only for its own place: two can have the same id (a copy). */
export function onActivityAsk(fn: (what: ActivityAsk, editor: unknown, pos: number) => void) { asked.add(fn); return () => { asked.delete(fn); }; }
export const askActivity = (editor: unknown, pos: number, what: ActivityAsk) => asked.forEach(fn => fn(what, editor, pos));
/** How many Hub ideas there are for an activity, so its edit window can offer them. */
export function setIdeaCount(id: string, n: number) { if ((ideaCounts.get(id) ?? 0) === n) return; ideaCounts.set(id, n); listeners.forEach(fn => fn()); }
export const useIdeaCount = (id: string): number => useSyncExternalStore(subscribe, () => ideaCounts.get(id) ?? 0);

export const LOOK_PEOPLE = [{ id: 'preview-a', name: 'Learner A' }, { id: 'preview-b', name: 'Learner B' }];
export type Look = { config: ActivityConfig; state: ActivityState; selfId: string; teacher: boolean };

/** What a missing word looks like on the look, so a new or unfinished activity keeps its shape. */
export const MISSING = '…';
/** Kinds drawn from a moment of the activity set out here, so they show what learners see before every part is filled in. */
type Moment = (c: ActivityConfig, row: number, seat: string, other: string, half?: 'A' | 'B') => Partial<ActivityState>;
const MOMENTS: Partial<Record<ActivityKind, Moment>> = {
  opinion: () => ({}),
  speaking: () => ({}),
  // The word on the board, as those who explain it see it.
  backToBoard: (c, row, _seat, other) => ({ board: { at: row, guesser: other, turns: [], scores: {}, done: false, total: c.items.length, shown: true } }),
  // Bidding is open on the sentence.
  sealedBids: (c, row, seat, other) => ({ auction: { lot: row, step: 'open', teams: [seat, other], balances: { [seat]: { left: budgetOf(c), stars: 0 }, [other]: { left: budgetOf(c), stars: 0 } }, submitted: [], bids: [], ledger: [], done: false } }),
  // Two learners who have found each other: the one screen with both halves.
  findPartner: (c, row, seat, other) => ({ partners: { cards: { [seat]: { item: c.items[row].id, side: 'a' }, [other]: { item: c.items[row].id, side: 'b' } }, proposals: {}, matches: [{ id: 'look', people: [seat, other], correct: true, at: 0 }] } }),
  // The group's first card on the table, and one that matches it just turned over.
  snap: (c, row) => { const [under, top] = [c.items[row].title, c.items[row].options?.[0]].map((text, n) => ({ id: `look-${n}`, text: text?.trim() || MISSING })); return { snapPile: [under, top], snapTurned: 2, snapLeft: Math.max(0, snapCardCount(c) - 2), snapLast: null, snapOut: [] }; },
  // Everyone's counters on Start, before the first move.
  counters: () => ({}),
  // Every tile in its place, so each pair can be read across the edge it shares.
  tiles: c => { const { rows, cols } = tileGrid(c), ids = Array.from({ length: rows * cols }, (_, at) => `look-${String(at).padStart(2, '0')}`); return { tileMap: Object.fromEntries(ids.map((id, at) => [id, { at, offset: 0 }])), tilePlaces: ids, tileTurns: Object.fromEntries(ids.map(id => [id, 0])), tileChecks: {}, checked: false, correct: null }; },
  // The first line of the story that starts with this opening line.
  passWrite: (c, row, seat, other) => ({ passOrder: [seat, other], passed: [], round: 0, stories: [seat, other].map((_, n) => ({ id: `story-${n + 1}`, starter: c.items[row].title.trim(), lines: [] })) }),
  formFill: () => ({}),
  // Both pictures side by side with the differences ringed, as learners compare them at the end. One learner's half: their own picture.
  spot: (_c, _row, seat, _other, half) => (half ? { assignments: { [seat]: [half === 'B' ? '1' : '0'] } } : { phase: 'revealed' }),
  // Their own form, before they hand it in.
  compareAccounts: () => ({}),
  // The list of what to write, and the chart to write it on.
  guessChart: (c, _row, seat, other) => ({ cards: Object.fromEntries([seat, other].map(id => [id, c.items.map(i => i.id)])), assignments: { [seat]: [other], [other]: [seat] }, round: 0 }),
  // On Start, before the first step.
  languageMaze: () => ({}),
  // The empty grid and its clues.
  logicGrid: () => ({}),
  // One learner's half: their own words, to explain to their partner.
  pairedCrossword: (c, _row, seat, other, half) => ({ crossword: { ...crosswordOf(c.items), roles: { [seat]: half === 'B' ? 'b' : 'a', [other]: half === 'B' ? 'a' : 'b' } } }),
  // The word as everyone sees it once it is guessed.
  hangman: (c, row) => ({ hangman: { at: row, item: c.items[row].id, guessed: [], wrong: [], pattern: hangmanPattern(wordOf(c.items[row]) || MISSING, ALPHABET), status: 'won', suggestions: {}, results: [{ item: c.items[row].id, result: 'won', wrong: 0 }], done: row === c.items.length - 1, total: c.items.length } }),
  // The evidence and every role, as the group sees them at the end.
  caseConference: () => ({ phase: 'revealed' }),
};
export const hasMoment = (kind: ActivityKind) => !!MOMENTS[kind];
/** Whether the look shows “…” where a part of an item has no words yet. An opening line can be left out, a space with
 * a picture needs no words, and Start and Finish say so themselves. */
export function shownMissing(c: ActivityConfig, it: ActivityItem, key: string): boolean {
  if (!hasMoment(c.kind)) return false;
  if (key === 'title') return !it.title.trim() && !it.picture?.src && !it.special && !['speaking', 'passWrite', 'spot'].includes(c.kind);
  if (key === 'match') return !it.match?.trim() && !it.matchPicture?.src && ['findPartner', 'tiles'].includes(c.kind);
  if (key === 'options') return !it.options?.some(o => o.trim()) && (c.kind === 'snap' || c.kind === 'formFill' && ['tick', 'choice'].includes(it.fieldKind ?? ''));
  return false;
}
/** The activity with “…” in place of the words that are missing. */
function dotted(c: ActivityConfig): ActivityConfig {
  const labels = (list: string[] | undefined) => list?.map(x => (x.trim() ? x : MISSING));
  return { ...c, settings: c.kind === 'logicGrid' ? { ...c.settings, logicRows: labels(c.settings.logicRows), logicColumns: labels(c.settings.logicColumns) } : c.settings, items: c.items.map(it => ({ ...it,
    ...(shownMissing(c, it, 'title') ? { title: MISSING } : {}), ...(shownMissing(c, it, 'match') ? { match: MISSING } : {}), ...(shownMissing(c, it, 'options') ? { options: [MISSING] } : {}),
  })) };
}
/** Four-sided tiles: which pair each touching edge is, written on the look, so a word used twice is typed in its own
 * place. Only the editor's still picture has every tile in its place. */
export function markTiles(root: HTMLElement, c: ActivityConfig) {
  const { rows, cols } = tileGrid(c), tiles = root.querySelectorAll<HTMLElement>('.ft-tile');
  touchingEdges(rows, cols).forEach((edge, k) => {
    if (k >= c.items.length) return;
    [[edge.a, edge.aSide], [edge.b, edge.bSide]].forEach(([at, side], n) => {
      const word = tiles[at]?.querySelector<HTMLElement>(`.ft-e${side} .ft-word`), part = `${k}:${(n === 0) === (k % 2 === 0) ? 'title' : 'match'}`;
      if (word && word.dataset.typed !== part) word.dataset.typed = part;
    });
  });
}
function momentLook(c: ActivityConfig, ready: ActivityState, moment: Moment, row: number, half?: 'A' | 'B'): Look {
  const [seat, other] = half === 'B' ? ['preview-b', 'preview-a'] : ['preview-a', 'preview-b'];
  const full = dotted(c), shown = c.kind === 'opinion' ? { ...full, items: full.items.slice(row, row + 1) } : full;
  const run: ActivityState = { ...ready, phase: 'running', endsAt: null, ...moment(shown, row, seat, other, half) };
  return { config: configForLearner(shown, run, seat), state: stateForLearner(shown, run, seat), selfId: seat, teacher: false };
}

/** The activity as a learner sees it once it has started. `row` is the card to show where learners see one at a
 * time; `half` is Learner A or B where each has their own. Before it can start, the teacher's ready screen. */
export function learnerLook(c: ActivityConfig, opts: { half?: 'A' | 'B'; row?: number; dotted?: boolean } = {}): Look | null {
  let ready: ActivityState;
  // The same shuffle every time, so nothing moves while the teacher types.
  let seed = 20261222;
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { ready = initialActivity(c, LOOK_PEOPLE, random); } catch { return null; }
  // A maze not made yet, or a crossword with no words, has nothing to show but how to begin.
  if (isBlankMaze(c) || c.kind === 'pairedCrossword' && !crosswordOf(c.items).slots.length) return { config: c, state: ready, selfId: 'preview-a', teacher: false };
  const moment = MOMENTS[c.kind];
  if (moment && (c.items.length || c.kind === 'spot')) return momentLook(c, ready, moment, Math.max(0, Math.min(c.items.length - 1, opts.row ?? 0)), opts.half);
  // Go fish: every set laid out, as everyone sees them after a game, finished or not.
  // Battleships and Secret picture: the whole grid with its sentences.
  if ((c.kind === 'goFish' || isGrid(c.kind)) && c.items.length) return { config: c, state: { ...ready, phase: 'revealed' }, selfId: opts.half === 'B' ? 'preview-b' : 'preview-a', teacher: false };
  try {
    const run = transition(c, ready, { type: 'start' }, { id: 'teacher', teacher: true }, Date.now(), random);
    const seat = opts.half === 'B' ? 'preview-b' : 'preview-a';
    const row = Math.max(0, Math.min(c.items.length - 1, opts.row ?? 0));
    // Pelmanism: the cards face up, so the words can be read and typed on.
    if (c.kind === 'memory') run.faceUp = [...run.deck];
    // A still picture: no clock counts down while the teacher types.
    run.endsAt = null;
    if (c.kind === 'cue' && c.items[row]) run.assignments = { ...run.assignments, [seat]: [c.items[row].id] };
    // Taboo: the card as the learner describing it sees it.
    if (c.kind === 'taboo') { run.cardIndex = row; const describer = currentPerson(run)?.id ?? seat; return { config: configForLearner(c, run, describer), state: stateForLearner(c, run, describer), selfId: describer, teacher: false }; }
    return { config: configForLearner(c, run, seat), state: stateForLearner(c, run, seat), selfId: seat, teacher: false };
  } catch {
    // Not ready to start (a new one with nothing written): still the learner's look, with “…” where words are missing.
    if (!opts.dotted && c.items.some(it => !it.title.trim())) {
      const look = learnerLook({ ...c, items: c.items.map(it => (it.title.trim() ? it : { ...it, title: '…' })) }, { ...opts, dotted: true });
      if (look && !look.teacher) return look;
    }
    // Still not ready (too few prompts, say): what a learner sees before it starts, never the teacher's controls.
    try { const seat = opts.half === 'B' ? 'preview-b' : 'preview-a'; return { config: configForLearner(c, ready, seat), state: stateForLearner(c, ready, seat), selfId: seat, teacher: false }; }
    catch { return { config: c, state: ready, selfId: 'teacher', teacher: true }; }
  }
}

/** Columns that hold a short list (taboo words, a survey's answers, useful language): each is drawn on a line of
 * its own and typed there. How the column's text splits into them, how they join again, and how many it takes. */
const LISTS: Record<string, { split: RegExp; join: string; most: number; one: string }> = {
  taboo: { split: /,|;|\n/, join: ', ', most: 5, one: 'word' },
  options: { split: /;|\n/, join: '; ', most: 8, one: 'answer' },
  useful: { split: /\s*·\s*|\n/, join: ' · ', most: 8, one: 'line' },
};
export const listOf = (key: string) => LISTS[key];
/** What one of its words is called. */
export const listOne = (kind: ActivityKind, key: string) => (key === 'options' && kind === 'snap' ? 'matching card' : key === 'options' && kind === 'formFill' ? 'option' : LISTS[key]?.one ?? 'word');
export const listWords = (key: string, text: string) => text.split(LISTS[key]?.split ?? /\n/).map(x => x.trim()).filter(Boolean);
/** A part of a part: one word of a list. */
export type Spot = Part & { i?: number };

// Words are compared without spaces, commas or capitals: a list drawn one word a line is still its field.
const norm = (s: string) => s.replace(/[\s,;]+/g, '').toLowerCase();
export type Wanted = Spot & { text: string; /** Its item: a look may show only some items, or in another order. */ id?: string };
/** `rect` is the box to click (the square, the card half, the line); `room` is where the typing box goes: the
 * same box, or for words in a line the width of the block they sit in; `text` is the words themselves;
 * `words` is the element whose type the typing box copies. */
export type Found = Spot & { rect: () => DOMRect; room: () => DOMRect; text: () => DOMRect; words: HTMLElement };

// The width words in a line have to grow into: the inside of the block they sit in, never past their card.
function roomFor(el: HTMLElement, tight: () => DOMRect, root: HTMLElement, words: () => DOMRect): () => DOMRect {
  return () => {
    const r = tight(), w = words(), wide = Math.min(r.width, w.width);
    let block: HTMLElement = el;
    const px = (v: string) => parseFloat(v) || 0;
    // The inside of a box, in screen pixels (the look may be drawn smaller than its own measures).
    const inside = (e: HTMLElement) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e), k = e.offsetWidth ? b.width / e.offsetWidth : 1; return { left: b.left + (px(cs.paddingLeft) + px(cs.borderLeftWidth)) * k, right: b.right - (px(cs.paddingRight) + px(cs.borderRightWidth)) * k }; };
    while (block !== root && block.parentElement && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
    // A box as narrow as its words (a line of a centred list) leaves no room to type: the box around it.
    let b = inside(block);
    // Only a line with nothing beside it: a card in a row of cards keeps its own width.
    const beside = (e: HTMLElement) => { const me = e.getBoundingClientRect(); return [...(e.parentElement?.children ?? [])].some(o => { if (o === e) return false; const or = o.getBoundingClientRect(); return or.width > 0 && or.top < me.bottom - 2 && or.bottom > me.top + 2; }); };
    while (Math.max(b.right - b.left, r.width) - wide < 24 && !beside(block) && block !== root && block.parentElement && block.parentElement !== root) { block = block.parentElement; b = inside(block); }
    // Always around the words themselves, wherever their box says it is.
    const left = Math.min(r.left, b.left, w.left), right = Math.max(r.right, b.right, w.right), top = Math.min(r.top, w.top), bottom = Math.max(r.bottom, w.bottom);
    return new DOMRect(left, top, right - left, bottom - top);
  };
}

// A word at the side of a tile reads upwards. It is typed across the tile, level with where it is.
function onTile(tile: HTMLElement, words: HTMLElement): Pick<Found, 'room' | 'text'> {
  const lying = () => {
    const w = words.getBoundingClientRect(), t = tile.getBoundingClientRect(), side = w.height > w.width, long = Math.min(t.width - 8, side ? w.height : w.width), high = side ? w.width : w.height;
    const x = (w.left + w.right) / 2, y = (w.top + w.bottom) / 2, mid = (t.left + t.right) / 2;
    const left = !side ? x - long / 2 : x < mid ? t.left + 4 : t.right - 4 - long;
    return { t, words: new DOMRect(left, y - high / 2, long, high) };
  };
  return { text: () => lying().words, room: () => { const { t, words: w } = lying(); return new DOMRect(t.left + 2, w.top, t.width - 4, w.height); } };
}

/** Finds where each part's words are drawn. A part whose words are not on the look (empty, or on another
 * learner's card) is not found: it is edited in the list. */
export function locateParts(root: HTMLElement, wanted: Wanted[]): Found[] {
  // A look that says itself whose words are where (data-typed), so an empty card can be typed on too.
  const told = wanted.flatMap((w): Found[] => {
    const words = w.i === undefined ? root.querySelector<HTMLElement>(`[data-typed="${w.row}:${w.key}"]`) ?? (w.id ? root.querySelector<HTMLElement>(`[data-typed-item="${CSS.escape(`${w.id}:${w.key}`)}"]`) : null) : null; if (!words) return [];
    const whole = words.closest<HTMLElement>('[data-typed-box]'), box = whole ?? words, rect = () => box.getBoundingClientRect();
    const text = () => { const range = document.createRange(); range.selectNodeContents(words); const r = range.getBoundingClientRect(); return r.height ? r : words.getBoundingClientRect(); };
    // Typing takes the place of the words alone where the box also has a picture (data-typed-room); words in a line have the width of their block.
    const inside = words.closest<HTMLElement>('[data-typed-room]') ?? box, wide = roomFor(words, rect, root, text);
    const square = words.closest<HTMLElement>('.ca-mz-sq');
    const room = square ? () => { const q = square.getBoundingClientRect(), t = text(); return new DOMRect(q.left + 4, t.top, q.width - 8, t.height); } : !whole && words.dataset.typedItem ? () => { const r = wide(), t = text(); return getComputedStyle(words).display === 'inline' ? new DOMRect(t.left, r.top, r.right - t.left, r.height) : r; } : () => inside.getBoundingClientRect();
    const tile = words.closest<HTMLElement>('.ft-tile');
    if (tile) return [{ row: w.row, key: w.key, i: w.i, rect, words, ...onTile(tile, words) }];
    return [{ row: w.row, key: w.key, i: w.i, rect, room, text, words }];
  });
  if (told.length) return told;
  const need = new Map<string, Wanted[]>();
  for (const w of wanted) { const t = norm(w.text); if (!t) continue; need.set(t, [...(need.get(t) ?? []), w]); }
  if (!need.size) return [];
  const longest = Math.max(...[...need.keys()].map(t => t.length));
  const out: Found[] = [], used = new Set<Element>();
  const hidden = (el: Element) => !!el.closest('[aria-hidden="true"], .sr-only, select, option');
  const wordsOf = (el: HTMLElement) => () => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect(); };
  for (const node of root.querySelectorAll<HTMLElement>('*')) {
    const raw = node.textContent ?? '';
    if (!raw || raw.length > longest * 3 + 40) continue;
    const t = norm(raw), list = need.get(t);
    if (!list?.length) continue;
    // The smallest element with these words: none of its children has them all.
    if ([...node.children].some(ch => norm(ch.textContent ?? '') === t)) continue;
    if ([...used].some(u => u.contains(node)) || hidden(node)) continue;
    let box = node;
    // Up to the box that holds these words and nothing else: not the answer box under a label, nor a ring with counters on it.
    const alone = (el: Element) => !el.querySelector('input, textarea, select') && !el.classList.contains('ct-space');
    while (box.parentElement && box.parentElement !== root && !used.has(box.parentElement) && norm(box.parentElement.textContent ?? '') === t && !box.classList.contains('sf-word') && alone(box.parentElement)) box = box.parentElement;
    const r = box.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const w = list.shift()!;
    used.add(box);
    const rect = () => box.getBoundingClientRect();
    out.push({ row: w.row, key: w.key, i: w.i, rect, room: roomFor(box, rect, root, wordsOf(node)), text: wordsOf(node), words: node });
  }
  // Words that share their element with something else (a small label above them): the words alone.
  if ([...need.values()].some(list => list.length)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let text = walk.nextNode(); text; text = walk.nextNode()) {
      const parent = text.parentElement, list = need.get(norm(text.textContent ?? ''));
      if (!parent || !list?.length || hidden(parent) || [...used].some(u => u.contains(parent))) continue;
      const range = document.createRange(); range.selectNodeContents(text);
      const r = range.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const w = list.shift()!;
      const rect = () => range.getBoundingClientRect();
      out.push({ row: w.row, key: w.key, i: w.i, rect, room: roomFor(parent, rect, root, rect), text: rect, words: parent });
    }
  }
  return out;
}
