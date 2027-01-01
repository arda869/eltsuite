import { plainI } from '../lib/plainI';
import type { MiniGame, MiniItem, MiniLook, MiniSettings } from './model';
import type { MiniMark, MiniPlay } from './rules';
import { chance } from './soundRules';
import { baseOf, isBack, mix } from './spell';

// The rules of the three classroom games: Noughts and crosses, Odd one out and What’s missing. Nothing is drawn here.
// Everything that looks random comes from the play's seed, so every screen in a copy works out the same thing.

const seedOf = (play: MiniPlay | null) => (play ? `${play.k}:${play.go}` : '');
/** The computer, where it answers in somebody's place. Its answers are never counted as a learner's. */
export const COMPUTER = 'computer';

// What is typed and what is chosen ---------------------------------------------------------

/** Words as they are compared: capitals, curly quotes, extra spaces and the full stop don't matter. */
export const plainly = (s: string) => plainI(s.normalize('NFC')).toLocaleLowerCase('en').replace(/[’‘`´]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').replace(/^[\s.,!?…]+|[\s.,!?…]+$/g, '').trim();
export const sameWords = (a: string, b: string) => plainly(a) === plainly(b);
/** An answer as a teacher writes it. “went / had gone” or “went; had gone”: either is right. “went | goed | gone”: choices, the right
 * one first or with a star. Nothing: it is said aloud. */
export function answerOf(c: string): { how: 'say' | 'type' | 'choose'; right: string[]; options: string[] } {
  const text = c.trim();
  if (!text) return { how: 'say', right: [], options: [] };
  if (text.includes('|')) {
    const all = text.split('|').map((x) => x.trim()).filter((x) => x.replace(/^\*/, '').trim()), stars = all.filter((x) => x.startsWith('*')), bare = (x: string) => x.replace(/^\*\s*/, '');
    const options = [...new Map(all.map((x) => [plainly(bare(x)), bare(x)])).values()];
    if (options.length > 1) return { how: 'choose', right: (stars.length ? stars : all.slice(0, 1)).map(bare), options };
    return { how: 'type', right: options, options: [] };
  }
  return { how: 'type', right: text.split(/\s+\/\s+|\s*;\s*/).map((x) => x.trim()).filter(Boolean), options: [] };
}

// Noughts and crosses ------------------------------------------------------------------------

/** 0: crosses, which begin. 1: noughts. */
export type Side = 0 | 1;
export const SIDES = ['Crosses', 'Noughts'] as const;
/** best: how many games a match has. Where the teacher left it open it is one, or three for a learner alone (`bo` in the play, said as it starts). */
export const boardOf = (s: MiniSettings, bo = 1) => { const size = s.size === 4 ? 4 : 3; return { size, row: size === 4 && s.row === 4 ? 4 : 3, best: [1, 3, 5].includes(s.best ?? 0) ? s.best! : bo, give: !!s.give, level: levelOf(s) }; };
export const levelOf = (s: MiniSettings): 0 | 1 | 2 => (s.level === 0 || s.level === 2 ? s.level : 1);
const linesMade = new Map<string, number[][]>();
/** Every line that wins, as places on the board. */
export function linesOf(size: number, row: number): number[][] {
  const key = `${size}:${row}`, had = linesMade.get(key);
  if (had) return had;
  const out: number[][] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
    const ex = x + dx * (row - 1), ey = y + dy * (row - 1);
    if (ex >= 0 && ex < size && ey < size) out.push(Array.from({ length: row }, (_, i) => (y + dy * i) * size + x + dx * i));
  }
  linesMade.set(key, out);
  return out;
}
export type Board = (Side | null)[];
export const winOf = (b: Board, size: number, row: number): { side: Side; line: number[] } | null => {
  for (const line of linesOf(size, row)) if (b[line[0]] !== null && line.every((q) => b[q] === b[line[0]])) return { side: b[line[0]]!, line };
  return null;
};
/** One go: whose, which square, how it ended, and the board after it. end: the game ended with it. */
export type Turn = { side: Side; q: number; ok: boolean; item: number; game: number; board: Board; line: number[] | null; end: '' | 'won' | 'drawn'; winner: Side | null };
export type Match = { board: Board; side: Side; game: number; turn: number; wins: [number, number]; drawn: number; over: boolean; turns: Turn[] };
/** Which prompt stands on a square in this game of the match: a new set each game while there are enough, and the
 * same ones in another order when there aren't. */
export function promptAt(count: number, seed: string, squares: number, game: number, q: number): number {
  const n = game * squares + q, all = Array.from({ length: count }, (_, i) => i);
  return mix(all, `${seed}:prompts:${Math.floor(n / count)}`)[n % count];
}
const MOST_TURNS = 200;
/** The match so far, from what was done in each turn. */
export function matchOf(game: MiniGame, play: MiniPlay | null, count: number): Match {
  const { size, row, best, give } = boardOf(game.settings, play?.bo), S = size * size, seed = seedOf(play), empty = (): Board => Array(S).fill(null);
  const m: Match = { board: empty(), side: 0, game: 0, turn: 0, wins: [0, 0], drawn: 0, over: !count, turns: [] };
  let first: Side = 0;
  for (let i = 0; i < MOST_TURNS && !m.over; i++) {
    const k = play?.a[i];
    if (!k || !(k.r || k.x)) break;
    const q = k.q ?? 0, side = m.side, board = [...m.board];
    if (board[q] === null) { if (k.r) board[q] = side; else if (give) board[q] = (1 - side) as Side; }
    const won = winOf(board, size, row), full = board.every((x) => x !== null), t: Turn = { side, q, ok: !!k.r, item: promptAt(count, seed, S, m.game, q), game: m.game, board, line: won?.line ?? null, end: won ? 'won' : full ? 'drawn' : '', winner: won?.side ?? null };
    m.turns.push(t); m.turn = i + 1; m.board = board;
    if (!t.end) { m.side = (1 - side) as Side; continue; }
    if (won) m.wins[won.side]++; else m.drawn++;
    // Best of three is over at two. A draw is a game played: with all of them played, whoever has more has won.
    if (Math.max(...m.wins) > best / 2 || m.game + 1 >= best) { m.over = true; break; }
    first = (1 - first) as Side; m.side = first; m.game++; m.board = empty();
  }
  if (m.turn >= MOST_TURNS) m.over = true;
  return m;
}
export const winnerOf = (m: Match): Side | null => (m.wins[0] === m.wins[1] ? null : m.wins[0] > m.wins[1] ? 0 : 1);

const LUCK = { move: [0.35, 0.8, 1], right: [0.6, 0.75, 0.9] };
/** The computer's go. It wins and blocks when it sees it, and on easy it often doesn't look. Its answer is right most
 * of the time. after: how long it thinks, in seconds. */
export function computerGo(b: Board, side: Side, size: number, row: number, level: 0 | 1 | 2, seed: string): { q: number; right: boolean; after: number } {
  const open = b.flatMap((x, q) => (x === null ? [q] : [])), looks = chance(seed + ':looks') < LUCK.move[level], right = chance(seed + ':right') < LUCK.right[level], after = 3 + chance(seed + ':think') * 1.6;
  const mixed = mix(open, seed + ':squares');
  if (!looks) return { q: mixed[0] ?? 0, right, after };
  const lines = linesOf(size, row), other = 1 - side;
  const worth = (q: number) => {
    let n = 0;
    for (const l of lines) {
      if (!l.includes(q)) continue;
      const mine = l.filter((x) => b[x] === side).length, theirs = l.filter((x) => b[x] === other).length;
      if (!theirs) n += mine === row - 1 ? 1000 : 4 ** mine;
      if (!mine) n += theirs === row - 1 ? 300 : 0.8 * 4 ** theirs;
    }
    return n;
  };
  return { q: mixed.reduce((a, q) => (worth(q) > worth(a) ? q : a), mixed[0] ?? 0), right, after };
}

/** Somebody at the game. teacher: helps, and is on no side. */
export type Here = { id: string; name: string; teacher?: boolean; /** A teacher who plays with one learner: since when. */ plays?: number; /** A teacher who looks at the game in a learner’s own copy, and doesn’t play (MiniTask.tsx). */ watches?: true; /** Their profile picture. */ avatar?: string };
/** The learner and the teacher who play together: only while one learner is there, and the teacher has said so (“Play with …”).
 * With a second learner the teacher helps again. Of two teachers the one who said it first plays. */
export function pairOf(people: Here[]): { learner: Here; teacher: Here } | null {
  const learners = people.filter((p) => !p.teacher && p.id); if (learners.length !== 1) return null;
  const teacher = people.filter((p) => p.teacher && p.plays && p.id).sort((a, b) => a.plays! - b.plays! || (a.id < b.id ? -1 : 1))[0];
  return teacher ? { learner: learners[0], teacher } : null;
}
/** The learner whose game this screen only watches: a teacher in a learner's own copy who doesn't play. Nothing they press is an
 * answer, because every answer there is the learner's. null: this screen plays or helps. */
export const watched = (people: Here[], me: string): Here | null => (people.some((p) => p.id === me && p.watches) ? people.find((p) => !p.teacher && p.id) ?? null : null);
/** The people in a copy, as this screen has them: in a learner's own copy a teacher without “Play with …” watches. */
export const withWatcher = <T extends Here>(people: T[], me: string, own: boolean): T[] =>
  own && !pairOf(people) && people.some((p) => p.id === me && p.teacher) && people.some((p) => !p.teacher && p.id) ? people.map((p) => (p.id === me ? { ...p, watches: true as const } : p)) : people;
/** Everybody who plays. A teacher who looks in only counts when nobody else is there. */
export const players = (people: Here[]) => { const two = pairOf(people), all = two ? [two.learner, two.teacher] : people.filter((p) => !p.teacher && p.id); return all.length ? all : people.filter((p) => p.id); };
/** Whom this person plays with, where a teacher and one learner play. */
export const mateOf = (people: Here[], me: string): Here | null => { const two = pairOf(people); return !two ? null : two.learner.id === me ? two.teacher : two.teacher.id === me ? two.learner : null; };
/** Alone, the computer plays the other side. */
export const alone = (people: Here[]) => players(people).length < 2;
export const sideOf = (play: MiniPlay | null, id: string): Side => (play?.j?.[id] === 1 ? 1 : 0);
/** Everyone there is on a side: whoever comes in later joins the smaller one. */
export function joined(play: MiniPlay, people: Here[]): MiniPlay {
  const all = players(people), missing = all.filter((p) => play.j?.[p.id] === undefined), two = pairOf(people);
  if (play.d) return play;
  if (two && sideOf(play, two.learner.id) === sideOf(play, two.teacher.id)) return { ...play, j: { ...play.j, [two.learner.id]: sideOf(play, two.learner.id), [two.teacher.id]: (1 - sideOf(play, two.learner.id)) as Side } };
  if (!missing.length) return play;
  const j: Record<string, Side> = { ...play.j };
  for (const p of missing) { const n = [0, 0]; all.forEach((x) => { if (j[x.id] !== undefined) n[j[x.id]]++; }); j[p.id] = n[1] < n[0] ? 1 : 0; }
  return { ...play, j };
}
/** Who plays a side now. Nobody left on it: anyone there plays for it, so a game never stops. */
export const teamOf = (play: MiniPlay, people: Here[], side: Side): Here[] => { const all = players(people), team = all.filter((p) => sideOf(play, p.id) === side); return team.length ? team : all; };
export const computersTurn = (play: MiniPlay, people: Here[], side: Side) => alone(people) && side !== sideOf(play, players(people)[0]?.id ?? '');
export const mayAnswer = (play: MiniPlay, people: Here[], me: string, side: Side) => !watched(people, me) && (alone(people) ? !computersTurn(play, people, side) : teamOf(play, people, side).some((p) => p.id === me) || (!pairOf(people) && !!people.find((p) => p.id === me)?.teacher));

// Odd one out ----------------------------------------------------------------------------------

export type Thing = { w: string; p: string; odd: boolean; /** Why it is the odd one. */ why: string };
export const SET = { min: 3, most: 5 };
/** A set as a teacher writes it: “apple, pear, *carrot”, with a star before the odd one. More than one may be right,
 * each with its own reason. */
export function setOf(it: MiniItem): Thing[] {
  const by = it.w.includes('|') ? '|' : ',', parts = it.w.split(by).map((x) => x.trim()), why = it.c.split(/\s+\/\s+|\s*;\s*/).map((x) => x.trim()).filter(Boolean);
  let n = 0;
  return parts.map((x, i) => { const odd = x.startsWith('*'), w = x.replace(/^\*\s*/, ''); return { w, p: it.p?.[i] ?? '', odd, why: odd ? why[n++] ?? '' : '' }; }).filter((x) => x.w).slice(0, SET.most);
}
export const goodSet = (it: MiniItem) => { const s = setOf(it); return s.length >= SET.min && s.some((x) => x.odd) && !s.every((x) => x.odd); };
/** The set as it stands on the screen: the things mixed, the same for everyone. */
export const shownSet = (it: MiniItem, i: number, seed: string): Thing[] => mix(setOf(it), `${seed}:${i}:set`);
export const WHY = { none: 0, choose: 1, say: 2 } as const;
/** What is asked after the odd one is found in this set. */
export function whyOf(items: MiniItem[], it: MiniItem, s: MiniSettings): 0 | 1 | 2 {
  const want = s.why ?? WHY.choose;
  if (want === WHY.say) return 2;
  return want === WHY.choose && setOf(it).some((x) => x.odd && x.why) && reasonsFor(items, it, setOf(it).find((x) => x.odd && x.why)!, '').length > 1 ? 1 : 0;
}
/** The right reason and up to two that belong to other sets, mixed. */
export function reasonsFor(items: MiniItem[], it: MiniItem, thing: Thing, seed: string): string[] {
  const own = setOf(it).map((x) => x.why).filter(Boolean), out = [thing.why];
  for (const o of mix(items.flatMap((x) => (x === it ? [] : setOf(x).map((t) => t.why).filter(Boolean))), seed + ':reasons')) {
    if (out.length >= 3) break;
    if (![...out, ...own].some((x) => sameWords(x, o))) out.push(o);
  }
  return mix(out, seed + ':order');
}
/** Seconds for a set, less for each one that has gone by. After the odd one is found there is time to say why. */
export function setTime(s: MiniSettings, n: number, found: boolean): number | null {
  const each = s.each ?? 20;
  if (!each || (found && s.why === WHY.say)) return null;
  return Math.round(each * (s.rush === false ? 1 : Math.max(0.5, 1 - n * 0.07)) + (found ? 15 : 0));
}
/** How many in a row were right first time, up to the last one answered. */
export function streakOf(play: MiniPlay): number {
  const done = Object.values(play.a).filter((m) => (m.r || m.x) && !m.c).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
  const end = done.findIndex((m) => !m.r || m.n);
  return end < 0 ? done.length : end;
}
/** Points more for the third in a row and those after it. */
export const bonusFor = (streak: number) => (streak >= 5 ? 10 : streak >= 3 ? 5 : 0);

// People who choose together -----------------------------------------------------------------

/** What each person there has chosen now. */
export const votesOf = (m: MiniMark, people: Here[]): { id: string; name: string; c: string }[] => people.flatMap((p) => { const v = m.v?.[p.id]; return v && v.k === (m.k ?? 0) ? [{ id: p.id, name: p.name, c: v.c }] : []; });
/** What more than half of them have chosen, or nothing yet. */
export function agreed(m: MiniMark, people: Here[]): string | null {
  const n = new Map<string, number>();
  for (const v of votesOf(m, people)) n.set(v.c, (n.get(v.c) ?? 0) + 1);
  for (const [c, k] of n) if (k > people.length / 2) return c;
  return null;
}

// What’s missing --------------------------------------------------------------------------------

export const CHANGE = { goes: 0, two: 1, moves: 2, swapped: 3, mix: 4 } as const;
export const BY = { choose: 0, type: 1, say: 2 } as const;
/** Young learners choose the answer and everybody else types it, unless the teacher says. */
export const answersBy = (s: MiniSettings, look: MiniLook) => s.by ?? (look === 'young' ? BY.choose : BY.type);
export const TRAY = { min: 4, most: 12, things: 6, first: 6 };
export const DARK = 1.8;
export type Tray = {
  kind: 'goes' | 'two' | 'moves' | 'swapped';
  /** The things by their place, before and after: a thing's place in the list, or null for an empty place. */
  before: (number | null)[]; after: (number | null)[];
  /** The things to name. */
  answers: number[];
  /** Where each of them stood. */
  places: number[];
  /** Seconds to look. */
  see: number;
};
export const roundsOf = (s: MiniSettings) => (s.rounds && s.rounds > 0 ? Math.min(12, s.rounds) : 5);
/** The things to ask for again, when only those that were missed are played (rules.ts, seedOf says so at its end). */
const onlyIn = (seed: string | null) => { const m = /:o([\d.]+)$/.exec(seed ?? ''); return m ? m[1].split('.').map(Number) : null; };
export const roundsIn = (s: MiniSettings, seed: string | null) => onlyIn(seed)?.length ?? roundsOf(s);
/** What happens in this round. Rounds get harder: more things each time, and with “a mix” other things happen too. One that was missed comes
 * back as a new round, with other things on the tray, where the same thing is the answer. */
export function trayAt(things: MiniItem[], s: MiniSettings, seed: string, r: number): Tray {
  const total = things.length, rounds = roundsIn(s, seed), at = baseOf(r), want = s.change ?? CHANGE.goes, far = rounds > 1 ? at / (rounds - 1) : 0;
  const again = (isBack(r) ? trayAt(things, s, seed, at).answers : [onlyIn(seed)?.[at] ?? -1]).filter((x) => x >= 0 && x < total);
  const kind = (['goes', 'two', 'moves', 'swapped'] as const)[want === CHANGE.mix ? [0, at % 2 ? 3 : 2, 1][far < 0.4 ? 0 : far < 0.8 ? 1 : 2] : want] ?? 'goes';
  // Something is kept off the tray where it can be, to be a wrong answer that nobody can see is still there.
  const most = Math.max(TRAY.min, Math.min(s.things ?? 10, TRAY.most, total - (kind === 'moves' ? 0 : total > 7 ? 2 : 1)));
  const n = Math.min(most, Math.round(TRAY.first + (most - TRAY.first) * far)), key = `${seed}:${r}`, any = mix(things.map((_, i) => i), key + ':things'), order = again.length ? [...again, ...any.filter((i) => !again.includes(i))] : any;
  const before: (number | null)[] = again.length ? mix(order.slice(0, n), key + ':places') : order.slice(0, n), some = mix(before.map((_, i) => i), key + ':change'), pick = again.length ? [...again.map((x) => before.indexOf(x)), ...some.filter((i) => !again.includes(before[i]!))] : some;
  // What moves has to have somewhere to go that isn't next to it.
  if (kind === 'moves') before.splice(again.length ? (pick[0] < n / 2 ? n : 0) : Math.floor(chance(key + ':gap') * (n + 1)), 0, null);
  const after = [...before], see = s.see || Math.round(3 + n * 1.1);
  if (kind === 'moves') {
    const gap = before.indexOf(null), from = pick.map((i) => (i >= gap ? i + 1 : i)).find((i) => Math.abs(i - gap) > 1) ?? (gap ? 0 : n);
    after[gap] = before[from]; after[from] = null;
    return { kind, before, after, answers: [before[from]!], places: [from], see };
  }
  if (kind === 'swapped') { after[pick[0]] = order[n] ?? null; return { kind, before, after, answers: [before[pick[0]]!], places: [pick[0]], see }; }
  const gone = pick.slice(0, kind === 'two' ? 2 : 1);
  gone.forEach((i) => { after[i] = null; });
  return { kind, before, after, answers: gone.map((i) => before[i]!), places: gone, see };
}
export const asksFrom = (t: Tray) => t.see + DARK;
export const QUESTION: Record<Tray['kind'], string> = { goes: 'What’s missing?', two: 'Which two are missing?', moves: 'What has moved?', swapped: 'What was here before?' };
/** Up to four things to choose from, the right one among them. The wrong ones were on the tray in an earlier round, as far as there are such;
 * what was never seen would give the answer away, and what can still be seen on the tray comes last. */
export function trayChoices(things: MiniItem[], t: Tray, s: MiniSettings, seed: string, r: number): number[] {
  const seen = new Set(Array.from({ length: isBack(r) ? roundsIn(s, seed) : r }, (_, q) => trayAt(things, s, seed, q).before).flat());
  const all = things.map((_, i) => i).filter((i) => !t.answers.includes(i)), here = new Set(t.after.filter((x) => x !== null)), most = t.answers.length + 3;
  const others = t.kind === 'moves' ? mix(all.filter((i) => here.has(i)), `${seed}:${r}:w`) : [...mix(all.filter((i) => !here.has(i)), `${seed}:${r}:w`).sort((a, b) => Number(seen.has(b)) - Number(seen.has(a))), ...mix(all.filter((i) => here.has(i)), `${seed}:${r}:v`)];
  return mix([...t.answers, ...others.slice(0, most - t.answers.length)], `${seed}:${r}:o`);
}

// The sentence a thing goes into -----------------------------------------------------------------

const DET = /^(a|an|the|some|any|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+|a pair of|a few|many|his|her|my|your|our|their)\s+/i, MANY = /^(some|any|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[2-9]|\d\d+|a few|many|his|her|my|your|our|their|the)\s/i;
export const bareThing = (w: string) => w.trim().replace(DET, '');
const isMany = (w: string) => { const last = bareThing(w).split(' ').pop()!.toLowerCase(); const plural = /(people|children|men|women|feet|teeth|mice|geese)$/.test(last) || (/s$/.test(last) && !/(ss|us|is|news)$/.test(last)); return plural && (MANY.test(w) || !DET.test(w)) || /^(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[2-9]|\d\d+|a few)\s/i.test(w); };
export const GAP = /…|\.\.\.|_{2,}/;
/** The sentence in three parts: before the thing, the thing as it stands there, and the rest, with what it was next to
 * in the second gap. “There was/were … next to the …” chooses its verb by the thing. */
export function sentenceFor(frame: string, thing: string, near = ''): [string, string, string] {
  const text = frame.trim() || '…', parts = text.split(GAP);
  if (parts.length < 2) parts.push('');
  const many = isMany(thing), verb = (s: string) => s.replace(/\b(\p{L}+n’t|\p{L}+n't|\p{L}+)\/(\p{L}+n’t|\p{L}+n't|\p{L}+)\b/gu, (_, one, more) => (many ? more : one));
  const fit = (before: string, w: string): [string, string] => {
    if (/\b(the|his|her|my|your|our|their|this|that|these|those)\s*$/i.test(before)) return [before, bareThing(w)];
    if (/\b(a|an|a\/an)\s*$/i.test(before)) return DET.test(w) ? [before.replace(/\b(a\/an|an|a)\s*$/i, ''), w.trim()] : [before.replace(/\b(a\/an|an|a)\s*$/i, /^[aeiou]/i.test(w.trim()) ? 'an ' : 'a '), w.trim()];
    return [before, w.trim()];
  };
  const [a, it] = fit(verb(parts[0]), thing), start = !a.trim();
  let rest = verb(parts[1]);
  if (parts.length > 2) { const [b, n] = fit(rest, near || 'other things'); rest = b + n + verb(parts.slice(2).join('')); }
  if (frame.trim() && !/[.!?]\s*$/.test(rest)) rest = rest.trimEnd() + '.';
  return [a, start && frame.trim() ? it.charAt(0).toUpperCase() + it.slice(1) : it, rest];
}
/** How many stand in each row, for this many places. */
export const rowsFor = (n: number): number[] => (n <= 5 ? [n - 2, 2] : n <= 8 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [Math.ceil(n / 3), Math.ceil((n - Math.ceil(n / 3)) / 2), Math.floor((n - Math.ceil(n / 3)) / 2)]);
const rowAt = (n: number, q: number) => { let from = 0, r = 0; for (const k of rowsFor(n)) { if (q < from + k) return r; from += k; r++; } return r; };
/** What stood beside the thing, to say where it was. */
export function besideOf(things: MiniItem[], t: Tray, k: number): string {
  const at = t.places[k], n = t.before.length, near = [at - 1, at + 1].map((q) => (q >= 0 && q < n && rowAt(n, q) === rowAt(n, at) && t.before[q] !== null && !t.answers.includes(t.before[q] as number) && t.after[q] === t.before[q] ? t.before[q] : null)).find((x) => x !== null && x !== undefined);
  return near === undefined || near === null ? '' : things[near].w;
}
/** Whether this is the thing: with or without its article. */
export const namesThing = (said: string, w: string) => sameWords(said, w) || plainly(bareThing(said)) === plainly(bareThing(w));
