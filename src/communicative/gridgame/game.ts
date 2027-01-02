// The games played on a grid by two sides who can't see everything: Battleships (ships.ts) and Secret picture
// (secret.ts). What they share is here: the grid and its words, who sits on which side, whose turn it is to speak,
// the computer who plays a learner on their own, what is remembered for the teacher, and moving the game on when
// somebody has gone. Pure: the server's engine runs it, and so does a preview on one device.
//
// Privacy: a side's ships, and its picture, are kept in the teacher's copy of the game. A learner's device is sent its
// own side, and of the other only what has been said, hit or marked (gridForLearner).
import { shortName } from '../../lib/shortNames';
import { CARRY_WAIT, computerPlayers, isComputer } from '../computerPlayer';
import type { ActivityConfig, ActivityIssue, Participant } from '../model';
import type { ActivityState } from '../state';
import type { Slip } from './hear';
import { cellId, GRID_PATTERNS, GRID_TENSES, sentenceAt, shortAnswer, twoThings, type GridForm, type GridPattern, type GridTense, type GridWords } from './sentences';
import type { SecretState } from './secret';
import type { ShipsState } from './ships';

export const GRID_KINDS = ['ships', 'secretPicture'] as const;
export const isGrid = (kind: string) => (GRID_KINDS as readonly string[]).includes(kind);
export type GridSettings = {
  /** The headings are the activity's items: `title` down the side, `match` along the top. */ gridPattern?: GridPattern; gridTense?: GridTense; gridForm?: GridForm; gridFrame?: string; gridTopFirst?: boolean;
  /** The teacher's own sentences, and the squares whose words don't go together, by square (“row:column”). */
  gridOwn?: Record<string, string>; gridNot?: string[];
  /** 0 or not set: no limit. */ gridMinutes?: number; gridTurns?: number;
  /** Battleships: squares each way, ships each, and another turn after a hit. */ gridSquares?: 5 | 6 | 7 | 8; gridShips?: number; gridAgain?: boolean;
  /** Secret picture: how hard, a whole picture at a time, learners draw their own, and the teacher's own pictures. */
  gridLevel?: 1 | 2 | 3; gridWhole?: boolean; gridDraw?: boolean; gridMine?: { id: string; name: string; line: string }[];
};
export const GRID = { min: 5, most: 8, side: 13, top: 10 } as const;
/** What a game on a grid is made from. */
export type GridConfig = Pick<ActivityConfig, 'kind' | 'settings' | 'items'>;
/** How long nothing has to happen before anyone in the game can help it along. */
export const GRID_WAIT = CARRY_WAIT;
/** A column of headings, without the empty ones after the last. */
const list = (all: (string | undefined)[]) => { const out = all.map((x) => (x ?? '').trim()); while (out.length && !out[out.length - 1]) out.pop(); return out; };
export const gridHeadings = (c: Pick<ActivityConfig, 'items'>) => ({ side: list(c.items.map((i) => i.title)), top: list(c.items.map((i) => i.match)) });

/** The words of this game's grid, cut to the size it is played at. */
export function gridWords(c: GridConfig): GridWords {
  const s = c.settings, most = c.kind === 'ships' ? s.gridSquares ?? 6 : 0, all = gridHeadings(c);
  return { side: all.side.slice(0, most || GRID.side), top: all.top.slice(0, most || GRID.top), pattern: s.gridPattern && s.gridPattern in GRID_PATTERNS ? s.gridPattern : 'verbs', tense: s.gridTense && s.gridTense in GRID_TENSES ? s.gridTense : 'present', form: s.gridForm === 'not' || s.gridForm === 'ask' ? s.gridForm : 'yes', frame: s.gridFrame ?? '', own: s.gridOwn ?? {}, not: Array.isArray(s.gridNot) ? s.gridNot : [], topFirst: s.gridTopFirst === true };
}
/** The same words, so that what is worked out from them (hear.ts) is worked out once for a game. */
let lastFor: { key: string; g: GridWords } | null = null;
export function sameWords(c: GridConfig): GridWords {
  const g = gridWords(c), key = JSON.stringify(g);
  if (lastFor?.key !== key) lastFor = { key, g };
  return lastFor.g;
}
export function validateGrid(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [], s = c.settings, need = c.kind === 'ships' ? s.gridSquares ?? 6 : GRID.min, name = GRID_PATTERNS[gridWords(c).pattern], heads = gridHeadings(c);
  for (const [field, all, label] of [['side', heads.side, 'down the side'], ['top', heads.top, 'along the top']] as const) {
    const used = c.kind === 'ships' ? all.slice(0, need) : all, full = used.filter(Boolean);
    if (full.length < need) out.push({ field, message: `Write ${need} headings ${label}. There ${full.length === 1 ? 'is' : 'are'} ${full.length || 'none'} now.` });
    else if (used.some((x) => !x)) out.push({ field, message: `One of the headings ${label} is empty.` });
    else if (new Set(full.map((x) => x.toLowerCase())).size !== full.length) out.push({ field, message: `Two headings ${label} are the same. Every heading has to be different.` });
  }
  if (gridWords(c).pattern === 'compare' && !out.length) { const odd = gridWords(c).side.find((x) => !twoThings(x)[1]); if (odd) out.push({ field: 'side', message: `“${odd}” is one thing. Write two to compare, like “${name.eg[0]}”.` }); }
  return out;
}

// The two sides -----------------------------------------------------------------------------------------------

export type SideId = 'a' | 'b';
export const SIDES: readonly SideId[] = ['a', 'b'];
export const across = (s: SideId): SideId => (s === 'a' ? 'b' : 'a');
export type GridSide = { id: SideId; name: string; who: string[]; computer?: boolean; /** Gone for now: the others carried on without them. A team-mate speaks instead, and with nobody left the computer plays for this side (`computer`) until they are back. */ gone?: string[] };
/** One thing somebody said: for the teacher's pane and the end of the game. */
export type GridSaid = { n: number; side: SideId; who: string; cell: string; ok: boolean; first: boolean; said?: string; hit?: boolean; /** Secret picture: they listened and marked it, rather than saying it. */ heard?: boolean };
export type GridState = {
  step: 'place' | 'fire' | 'answer' | 'tell' | 'won'; round: number; n: number; at: number; turn: SideId; sides: Record<SideId, GridSide>;
  /** How often each side has spoken: whose turn it is inside a team. */ spoke: Record<SideId, number>;
  /** The square being tried now, how often, and why it wasn't right yet. */ slip: (Slip & { cell: string }) | null; tries: number;
  /** A sentence that had to be shown: both sides see and hear it. */ shown: { by: SideId; cell: string; n: number } | null;
  log: GridSaid[]; wins: Record<SideId, number>; winner: SideId | 'none' | null; ends: number | null;
  ships?: ShipsState; secret?: SecretState;
};
export const both = <T>(make: (id: SideId) => T): Record<SideId, T> => ({ a: make('a'), b: make('b') });
const teamName = (people: readonly Participant[], n: number) => (people.length === 1 ? people[0].name : people.length === 2 ? people.map((p) => shortName(p.name, people.map((x) => x.name))).join(' and ') : `Team ${n + 1}`);
/** One learner plays the computer; two play each other; more play in two teams who take turns to speak. */
export function gridSides(people: readonly Participant[]): Record<SideId, GridSide> {
  if (people.length < 2) { const [robot] = computerPlayers(1, people); return { a: { id: 'a', name: people[0]?.name ?? 'You', who: people.map((p) => p.id) }, b: { id: 'b', name: robot.name, who: [robot.id], computer: true } }; }
  const half = Math.ceil(people.length / 2), teams = [people.slice(0, half), people.slice(half)];
  return both((id) => ({ id, name: teamName(teams[id === 'a' ? 0 : 1], id === 'a' ? 0 : 1), who: teams[id === 'a' ? 0 : 1].map((p) => p.id) }));
}
export const newGrid = (): GridState => ({ step: 'place', round: 0, n: 0, at: 0, turn: 'a', sides: both((id) => ({ id, name: '', who: [] })), spoke: both(() => 0), slip: null, tries: 0, shown: null, log: [], wins: both(() => 0), winner: null, ends: null });
export const sideOf = (g: GridState | undefined, person: string): SideId | null => (g ? SIDES.find((id) => g.sides[id].who.includes(person)) ?? null : null);
/** Whose turn it is to speak for a side. */
export const speakerOf = (g: GridState, side: SideId) => { const { who, gone = [] } = g.sides[side], here = who.filter((id) => !gone.includes(id)), w = here.length ? here : who; return w[g.spoke[side] % Math.max(1, w.length)]; };
/** Whoever this person waits for now, when it is somebody who could have gone: the side it is, or null. */
export function waitsFor(g: GridState | undefined, person: string): SideId | null {
  const mine = sideOf(g, person); if (!g || !mine || g.step === 'won' || g.step === 'place') return null;
  // Saying a point and marking it: a pair of speakers, one on each side, wait for each other.
  const side = g.step === 'tell' ? (speakerOf(g, mine) === person ? across(mine) : mine) : moverOf(g)!;
  return g.sides[side].computer || speakerOf(g, side) === person ? null : side;
}
/** Somebody has gone: a team-mate speaks for them, and with no team-mate the computer plays for their side. */
export function carryOn(g: GridState, side: SideId, person: string) {
  const s = g.sides[side], gone = [...new Set([...(s.gone ?? []), person])], computer = s.who.every((id) => gone.includes(id));
  g.sides = { ...g.sides, [side]: { ...s, gone, ...(computer ? { computer } : {}) } };
}
/** They are back, and play their own part again. */
export function comeBack(g: GridState, person: string): boolean {
  const side = sideOf(g, person), s = side && g.sides[side]; if (!s || !s.gone?.includes(person)) return false;
  const gone = s.gone.filter((id) => id !== person), next: GridSide = { ...s }; delete next.computer; delete next.gone;
  g.sides = { ...g.sides, [side]: { ...next, ...(gone.length ? { gone } : {}) } };
  // A point the computer has just said for them: they say it themselves.
  if (g.secret?.told && g.turn === side) g.secret.told = null;
  return true;
}
export const againstComputer = (g: GridState | undefined) => !!g && SIDES.some((id) => g.sides[id].computer);
/** The side that has to do something now. Null while both place their ships, and at the end. */
export const moverOf = (g: GridState | undefined): SideId | null => {
  if (!g || g.step === 'place' || g.step === 'won') return null;
  if (g.step === 'answer') return across(g.turn);
  // Secret picture: a person marks what they hear. A computer player first has to say its point.
  if (g.step === 'tell') return g.sides[g.turn].computer && !g.secret?.told ? g.turn : g.sides[across(g.turn)].computer ? g.turn : across(g.turn);
  return g.turn;
};
/** The rest of the app knows whose turn it is by `turn` in the people. */
export function follow(s: ActivityState) { const g = s.grid; if (!g) return; const at = s.people.findIndex((p) => p.id === speakerOf(g, g.turn)); if (at >= 0) s.turn = at; }

export const note = (g: GridState, x: Omit<GridSaid, 'n'>) => { g.log = [...g.log, { n: g.n, ...x }].slice(-240); };
export function win(g: GridState, side: SideId | 'none') { g.step = 'won'; g.winner = side; g.slip = null; if (side !== 'none') g.wins = { ...g.wins, [side]: g.wins[side] + 1 }; }
export const longEnough = (g: GridState, now: number) => now - g.at >= GRID_WAIT;

/** What somebody has said so far: the teacher's pane, and the learner's own end of the game. `again`: worth practising. */
export function saidBy(g: GridState | undefined, person: string) {
  const all = (g?.log ?? []).filter((x) => x.who === person), by = new Map<string, GridSaid[]>();
  for (const x of all) by.set(x.cell, [...(by.get(x.cell) ?? []), x]);
  const cells = [...by.entries()];
  return { said: cells.length, right: cells.filter(([, x]) => x.some((y) => y.ok)).length, first: cells.filter(([, x]) => x.some((y) => y.ok && y.first)).length, hits: all.filter((x) => x.hit).length, again: cells.filter(([, x]) => x.some((y) => !y.ok)).map(([cell, x]) => ({ cell, said: x.filter((y) => !y.ok && y.said).map((y) => y.said!) })) };
}
/** Every sentence the computer may say in this game, so that they can be recorded once. */
export const allSentences = (w: GridWords) => w.side.flatMap((_, r) => w.top.flatMap((_, c) => (w.not.includes(cellId(r, c)) ? [] : [sentenceAt(w, r, c)]))).filter(Boolean);
export { isComputer };
/** What the computer may say in this game: every sentence, and its answers. Each is recorded once. */
export function gridSpoken(c: GridConfig): string[] {
  const w = gridWords(c), out = allSentences(w);
  if (c.kind === 'ships') { const short = new Set<string>(); w.side.forEach((_, r) => w.top.forEach((_, k) => { for (const yes of [true, false]) { const x = shortAnswer(w, r, k, yes); if (x) { short.add(x); if (yes) short.add(`${x} You sank it.`); } } })); out.push(...(short.size ? short : ['Miss.', 'Hit.', 'You sank it.'])); }
  else out.push('Yes, it is.', 'No, it isn’t.');
  return [...new Set(out)];
}
