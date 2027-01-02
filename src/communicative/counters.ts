// Counters on a board (board 22): spaces joined by lines, and counters for each player. On your turn you choose
// one of your counters and a space it can reach, and use the language on that space. The counter moves only
// when the group accepts what you said. The teacher sets the rules for linked spaces, occupied spaces and winning.
import type { ActivityConfig, ActivityIssue, ActivityItem, Participant } from './model';
import type { ActivityState } from './state';

export type CounterLinks = 'touching' | 'diagonal' | 'own';
export type CounterOccupied = 'block' | 'share' | 'bump';
export type CounterWin = 'finish' | 'all' | 'points';
export type CounterAccept = 'most' | 'all' | 'teacher';
export type CounterMove = { id: number; by: string; counter: string; from: string; to: string; votes: Record<string, boolean> };
export type CounterResult = { by: string; counter: string; to: string; ok: boolean; bumped?: string[] };

export const COUNTER_SPACES = { min: 4, max: 36 } as const;
export const COUNTER_LINKS: { v: CounterLinks; label: string; rule: string }[] = [
  { v: 'touching', label: 'Spaces side by side', rule: 'Move along a line to a space next to yours, across or up and down.' },
  { v: 'diagonal', label: 'Side by side and corner to corner', rule: 'Move along a line to any space next to yours, corners too.' },
  { v: 'own', label: 'Only the lines you draw', rule: 'Move along one of the lines to a linked space.' },
];
export const COUNTER_OCCUPIED: { v: CounterOccupied; label: string; rule: string }[] = [
  { v: 'block', label: 'Nobody can move there', rule: 'You can’t move to a space with a counter on it.' },
  { v: 'share', label: 'Counters share the space', rule: 'Counters can share a space.' },
  { v: 'bump', label: 'The counter there goes back to Start', rule: 'Move onto another player’s counter and it goes back to Start.' },
];
export const COUNTER_WIN: { v: CounterWin; label: string }[] = [
  { v: 'finish', label: 'First counter to reach Finish' },
  { v: 'all', label: 'First to get all their counters to Finish' },
  { v: 'points', label: 'First to a number of accepted moves' },
];
export const COUNTER_ACCEPT: { v: CounterAccept; label: string; rule: string }[] = [
  { v: 'most', label: 'Most of the group', rule: 'The move counts when most of the group accept it.' },
  { v: 'all', label: 'Everyone in the group', rule: 'The move counts when everyone in the group accepts it.' },
  { v: 'teacher', label: 'The teacher', rule: 'The move counts when your teacher accepts it.' },
];
const pick = <T extends string>(v: unknown, list: { v: T }[], fallback: T): T => (list.some(x => x.v === v) ? v as T : fallback);
export const counterLinks = (c: ActivityConfig) => pick(c.settings.counterLinks, COUNTER_LINKS, 'touching');
export const counterOccupied = (c: ActivityConfig) => pick(c.settings.counterOccupied, COUNTER_OCCUPIED, 'block');
export const counterWin = (c: ActivityConfig) => pick(c.settings.counterWin, COUNTER_WIN, 'finish');
export const counterAccept = (c: ActivityConfig) => pick(c.settings.counterAccept, COUNTER_ACCEPT, 'most');
/** Who accepts in this game: a teacher who plays with one learner answers as a player, and so does the learner. */
export const acceptedBy = (c: ActivityConfig, s: Pick<ActivityState, 'people'>): CounterAccept => (s.people.some(p => p.teacher) ? 'all' : counterAccept(c));
export const counterCount = (c: ActivityConfig) => { const n = Number(c.settings.counterCount ?? 1); return n === 2 || n === 3 ? n : 1; };
export const counterTarget = (c: ActivityConfig) => { const n = Number(c.settings.counterPoints ?? 5); return Number.isInteger(n) && n >= 2 && n <= 50 ? n : 5; };
export const counterCols = (c: ActivityConfig) => {
  const n = Number(c.settings.counterCols);
  return Number.isInteger(n) && n >= 2 && n <= 6 ? n : Math.min(6, Math.max(2, Math.ceil(Math.sqrt(c.items.length))));
};
/** Where each space sits: rows and columns in reading order. */
export const counterSpot = (c: ActivityConfig, n: number) => ({ row: Math.floor(n / counterCols(c)), col: n % counterCols(c) });
export const lineKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Every line on the board, as pairs of space ids. */
export function counterLines(c: ActivityConfig): [string, string][] {
  const ids = c.items.map(i => i.id), mode = counterLinks(c);
  if (mode === 'own') {
    const known = new Set(ids), out = new Map<string, [string, string]>();
    for (const line of c.settings.counterLines ?? []) { const [a, b] = String(line).split('|'); if (a && b && a !== b && known.has(a) && known.has(b)) out.set(lineKey(a, b), [a, b]); }
    return [...out.values()];
  }
  const out: [string, string][] = [];
  ids.forEach((a, n) => ids.forEach((b, k) => {
    if (k <= n) return;
    const p = counterSpot(c, n), q = counterSpot(c, k), dr = Math.abs(p.row - q.row), dc = Math.abs(p.col - q.col);
    if (mode === 'diagonal' ? Math.max(dr, dc) === 1 : dr + dc === 1) out.push([a, b]);
  }));
  return out;
}
/** The lines the editor starts from when the teacher draws their own: spaces side by side. */
export const touchingLines = (c: ActivityConfig) => counterLines({ ...c, settings: { ...c.settings, counterLinks: 'touching' } }).map(([a, b]) => lineKey(a, b));
export function linkedTo(c: ActivityConfig, id: string): string[] {
  return counterLines(c).flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
}
export const startSpaces = (c: ActivityConfig) => { const s = c.items.filter(i => i.special === 'start').map(i => i.id); return s.length ? s : c.items.slice(0, 1).map(i => i.id); };
export const finishSpaces = (c: ActivityConfig) => c.items.filter(i => i.special === 'finish').map(i => i.id);

export function validateCounters(c: ActivityConfig): ActivityIssue[] {
  const out: ActivityIssue[] = [];
  if (c.items.length < COUNTER_SPACES.min || c.items.length > COUNTER_SPACES.max) out.push({ field: 'items', message: `Use ${COUNTER_SPACES.min} to ${COUNTER_SPACES.max} spaces. You have ${c.items.length}.` });
  if (!c.items.some(i => i.special === 'start')) out.push({ field: 'items', message: 'Make one space Start.' });
  if (counterWin(c) !== 'points' && !finishSpaces(c).length) out.push({ field: 'items', message: 'Make one space Finish, or win by accepted moves.' });
  c.items.forEach((item, n) => { if (!item.special && !item.title.trim() && !item.picture?.src) out.push({ field: `items.${n}.title`, message: `Write the language for space ${n + 1}, or add a picture.` }); });
  if (c.settings.counterPoints !== undefined && counterTarget(c) !== c.settings.counterPoints) out.push({ field: 'counterPoints', message: 'Choose 2 to 50 accepted moves to win.' });
  // A counter must be able to get from Start to Finish along the lines.
  if (counterWin(c) !== 'points' && finishSpaces(c).length && c.items.some(i => i.special === 'start')) {
    const seen = new Set(startSpaces(c)), todo = [...seen];
    while (todo.length) for (const next of linkedTo(c, todo.pop()!)) if (!seen.has(next)) { seen.add(next); todo.push(next); }
    if (!finishSpaces(c).some(id => seen.has(id))) out.push({ field: 'counterLines', message: 'Join the spaces with lines so a counter can get from Start to Finish.' });
  } else if (counterLines(c).length === 0 && c.items.length) out.push({ field: 'counterLines', message: 'Draw at least one line between two spaces.' });
  return out;
}

/** The counters a player has: `{playerId}:{n}`. */
export const countersOf = (c: ActivityConfig, playerId: string) => Array.from({ length: counterCount(c) }, (_, n) => `${playerId}:${n + 1}`);
export const ownerOf = (counter: string) => counter.slice(0, counter.lastIndexOf(':'));
const startFor = (c: ActivityConfig, s: Pick<ActivityState, 'people'>, playerId: string) => { const starts = startSpaces(c), n = Math.max(0, s.people.findIndex(p => p.id === playerId)); return starts[n % starts.length] ?? ''; };
/** Where every counter is. A learner who joins late starts on Start. */
export function counterPlaces(c: ActivityConfig, s: Pick<ActivityState, 'people' | 'counters'>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of s.people) for (const id of countersOf(c, p.id)) out[id] = s.counters?.[id] ?? startFor(c, s, p.id);
  return out;
}
export function startCounters(c: ActivityConfig, people: Participant[]): Pick<ActivityState, 'counters' | 'counterMove' | 'counterLast' | 'counterWinner'> {
  return { counters: counterPlaces(c, { people, counters: {} }), counterMove: null, counterLast: null, counterWinner: null };
}

/** How much of the way from Start to Finish a player's counters have come (0 to 1), by the shortest way along the lines. */
export function counterWay(c: ActivityConfig, s: Pick<ActivityState, 'people' | 'counters'>, playerId: string): number {
  const far: Record<string, number> = Object.fromEntries(finishSpaces(c).map(id => [id, 0])), todo = Object.keys(far);
  while (todo.length) { const at = todo.shift()!; for (const next of linkedTo(c, at)) if (far[next] === undefined) { far[next] = far[at] + 1; todo.push(next); } }
  const places = counterPlaces(c, s), from = far[startFor(c, s, playerId)] ?? 0, ways = countersOf(c, playerId).map(id => (from ? Math.max(0, 1 - (far[places[id]] ?? from) / from) : 0));
  return counterWin(c) === 'all' ? ways.reduce((a, b) => a + b, 0) / ways.length : Math.max(...ways);
}

/** The spaces this counter can move to now, under the teacher's rules. */
export function counterTargets(c: ActivityConfig, s: ActivityState, counter: string): string[] {
  const places = counterPlaces(c, s), at = places[counter], owner = ownerOf(counter);
  if (!at || (counterWin(c) === 'all' && finishSpaces(c).includes(at))) return [];
  const rule = counterOccupied(c);
  return linkedTo(c, at).filter(to => {
    const there = Object.entries(places).filter(([id, where]) => where === to && id !== counter).map(([id]) => id);
    if (!there.length || rule === 'share') return true;
    if (rule === 'block') return false;
    return there.every(id => ownerOf(id) !== owner); // bump: never onto your own counter
  });
}

/** Choose a counter and where it goes. It waits there for the group's answer. */
export function proposeCounter(c: ActivityConfig, s: ActivityState, mover: string, counter: unknown, to: unknown, seq: number): void {
  if (typeof counter !== 'string' || typeof to !== 'string' || ownerOf(counter) !== mover || !countersOf(c, mover).includes(counter)) throw new Error('Choose one of your counters.');
  if (s.counterMove && Object.keys(s.counterMove.votes).length) throw new Error('Wait for the group to answer.');
  if (!counterTargets(c, s, counter).includes(to)) throw new Error('This counter can’t move there. Choose another space.');
  s.counterMove = { id: seq, by: mover, counter, from: counterPlaces(c, s)[counter], to, votes: {} };
}

/** Who answers: everyone in the group except the player who is moving. */
export const counterVoters = (s: Pick<ActivityState, 'people' | 'gone'>, mover: string) => s.people.filter(p => p.id !== mover && !s.gone?.includes(p.id)).map(p => p.id);

/** One answer from the group, or the teacher's decision. Returns true, false or null (still waiting). */
export function voteCounter(c: ActivityConfig, s: ActivityState, voter: string, teacher: boolean, moveId: unknown, accept: unknown): boolean | null {
  const move = s.counterMove;
  if (!move || move.id !== moveId) throw new Error('That move has changed. Look at the board again.');
  if (typeof accept !== 'boolean') throw new Error('Accept the move, or choose Not yet.');
  let decided: boolean | null = null;
  if (teacher) decided = accept;
  else {
    if (voter === move.by) throw new Error('Your group decides about your move.');
    move.votes = { ...move.votes, [voter]: accept };
    decided = decideCounter(c, s, move);
  }
  if (decided === null) return null;
  settleCounter(c, s, decided);
  return decided;
}
/** What the group’s answers come to so far. Nobody waits for the ones who have gone, and with nobody left to ask the move counts. */
export function decideCounter(c: ActivityConfig, s: ActivityState, move: CounterMove): boolean | null {
  const voters = counterVoters(s, move.by), rule = acceptedBy(c, s);
  if (rule === 'teacher') return null;
  if (!voters.length) return s.gone?.length ? true : null;
  const yes = voters.filter(id => move.votes[id] === true).length, no = voters.filter(id => move.votes[id] === false).length;
  if (rule === 'all') return no > 0 ? false : yes === voters.length ? true : null;
  return yes * 2 > voters.length ? true : (voters.length - no) * 2 <= voters.length ? false : null;
}

export function settleCounter(c: ActivityConfig, s: ActivityState, ok: boolean): void {
  const move = s.counterMove!;
  s.counterMove = null;
  if (!ok) { s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: false }; return; }
  const places = counterPlaces(c, s), bumped: string[] = [];
  if (counterOccupied(c) === 'bump') for (const [id, where] of Object.entries(places)) if (where === move.to && ownerOf(id) !== move.by) { places[id] = startFor(c, s, ownerOf(id)); bumped.push(id); }
  places[move.counter] = move.to;
  s.counters = places;
  const owner = s.people.find(p => p.id === move.by), scoreId = owner?.teamId ?? move.by;
  s.scores = { ...s.scores, [scoreId]: (s.scores[scoreId] ?? 0) + 1 };
  s.counterLast = { by: move.by, counter: move.counter, to: move.to, ok: true, ...(bumped.length ? { bumped } : {}) };
  const finish = finishSpaces(c), win = counterWin(c);
  const won = win === 'points' ? s.scores[scoreId] >= counterTarget(c)
    : win === 'all' ? countersOf(c, move.by).every(id => finish.includes(places[id]))
    : finish.includes(move.to);
  if (won) { s.counterWinner = move.by; s.phase = 'ended'; }
}

/** Take back a move before anyone has answered. */
export function cancelCounter(s: ActivityState, who: string, teacher: boolean): void {
  if (!s.counterMove) throw new Error('There’s no move to cancel.');
  if (!teacher && s.counterMove.by !== who) throw new Error('Only the player who chose the move can cancel it.');
  s.counterMove = null;
}

/** The rules as they print and show: linked spaces, occupied spaces, accepting and winning. */
export function counterRules(c: ActivityConfig): string[] {
  const win = counterWin(c);
  return [
    `Choose ${counterCount(c) > 1 ? 'one of your counters' : 'your counter'} and a space. Use the language on that space.`,
    COUNTER_LINKS.find(x => x.v === counterLinks(c))!.rule,
    COUNTER_OCCUPIED.find(x => x.v === counterOccupied(c))!.rule,
    COUNTER_ACCEPT.find(x => x.v === counterAccept(c))!.rule + ' If not, your counter stays where it is.',
    win === 'points' ? `The first player with ${counterTarget(c)} accepted moves wins.` : win === 'all' ? `The first player to get ${counterCount(c) > 1 ? 'all their counters' : 'their counter'} to Finish wins.` : 'The first counter to reach Finish wins.',
  ];
}

export const counterLabel = (item: ActivityItem | undefined) => (item?.special === 'start' ? (item.title.trim() || 'Start') : item?.special === 'finish' ? (item.title.trim() || 'Finish') : item?.title.trim() || item?.picture?.alt || '');
