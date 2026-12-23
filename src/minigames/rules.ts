import { kindOf } from './kinds';
import { mix } from './spell';
import { playable, type MiniGame, type MiniItem, type MiniResult } from './model';

export * from './spell';

// The rules of the minigames, with nothing drawn: what a game remembers while it is played, how a word is
// answered, when it ends and what it is worth. The 3D worlds, the plain version, the saved answer in a lesson
// and the teacher's live answers all read the same few facts, so they always agree.

// A play can belong to several people at once (a group's copy, or the whole class's). So nothing that moves is
// kept on one screen only: every place comes from the play, its seed and one shared clock, and two people who answer
// at the same moment are put together by `mergePlays`.

/** One word. r: right. x: given up (no tries left). o: lost to the game's own hurry (with x). n: wrong tries. h: times caught (Maze run). w: what was chosen
 * or typed when it was wrong, in order, and y: who by. u: who got it right. p: parts of the answer in place so far
 * (kinds.ts, steps). t: when it was over, in game seconds. Nothing is ever undefined: the play is saved with the answers. */
export type MiniMark = { r?: 1; x?: 1; o?: 1; n?: number; h?: number; w?: string[]; y?: string[]; u?: string; p?: number; t?: number };
/** Where something people steer together is going (the runner in Maze run). t: said at this game second. u: by whom.
 * v: whatever the world needs, plain data only. The newest one counts, whoever gave it. */
export type MiniSteer = { t: number; u: string; v: unknown };
/** One play. k: what its order comes from. go: which play this is, from 1. a: a mark for each word, by its place in
 * the list. s: the server's time at game second 0, moved on by each pause. z: the server's time it was paused at.
 * e: game seconds when it was last saved. m: what is being steered. d: finished. b: most words right in an earlier play. */
export type MiniPlay = { k: string; go: number; a: Record<string, MiniMark>; s: number; e: number; z?: number; m?: MiniSteer; d?: 1; b?: number };
/** What a player answers with, as it happens. */
export type MiniAnswer = { index: number; word: string; ok: boolean; said: string; tries: number };

export const newPlay = (seed: string, now: number, before?: MiniPlay | null): MiniPlay => {
  const best = before ? Math.max(before.b ?? 0, rightCount(before)) : 0;
  return { k: seed, go: (before?.go ?? 0) + 1, a: {}, s: now, e: 0, ...(best ? { b: best } : {}) };
};
/** What everything in this play is worked out from. */
export const seedOf = (play: MiniPlay) => `${play.k}:${play.go}`;
const tenth = (n: number) => Math.round(n * 10) / 10;
/** Game seconds at this server time: the same on every screen, and still while the game is paused. */
export const gameTime = (play: MiniPlay, now: number) => Math.max(0, ((play.z ?? now) - play.s) / 1000);
export const pausePlay = (play: MiniPlay, now: number): MiniPlay => (play.d || play.z ? play : { ...play, z: now, e: tenth(gameTime(play, now)) });
export function goOn(play: MiniPlay, now: number): MiniPlay { if (!play.z) return play; const { z, ...rest } = play; return { ...rest, s: play.s + (now - z) }; }
/** Someone comes back to a game nobody was in: it goes on from where it was, not from where it would be by now. */
export const pickUp = (play: MiniPlay, now: number): MiniPlay => (play.d ? play : { ...play, s: now - play.e * 1000, z: now });

export const wordsOf = (game: MiniGame): MiniItem[] => playable(game.items ?? [], game.game);
export const orderOf = (game: MiniGame, play: MiniPlay): number[] => {
  const all = wordsOf(game).map((_, i) => i);
  return game.settings.shuffle ? mix(all, `${play.k}:${play.go}`) : all;
};
export const markOf = (play: MiniPlay, i: number): MiniMark => play.a[i] ?? {};
const closed = (m: MiniMark) => !!(m.r || m.x);
export const rightCount = (play: MiniPlay) => Object.values(play.a).filter((m) => m.r).length;
/** Words answered so far, right or given up. */
export const answeredCount = (play: MiniPlay) => Object.values(play.a).filter(closed).length;

const lost = (m: MiniMark) => (m.n ?? 0) + (m.h ?? 0);
/** Lives left now, or null when there is no limit. `i`: the word being asked, for a game whose tries are per word. */
export function livesLeft(game: MiniGame, play: MiniPlay, i: number | null = null): number | null {
  const all = game.settings.lives;
  if (!all) return null;
  const gone = kindOf(game.game).perWord ? (i === null ? 0 : lost(markOf(play, i))) : Object.values(play.a).reduce((n, m) => n + lost(m), 0);
  return Math.max(0, all - gone);
}
export const timeLeft = (game: MiniGame, g: number): number | null => (game.settings.time ? Math.max(0, game.settings.time - g) : null);

/** The word being asked, by its place in the list, or null when the game is over. */
export function currentWord(game: MiniGame, play: MiniPlay): number | null {
  if (play.d) return null;
  return orderOf(game, play).find((i) => !closed(markOf(play, i))) ?? null;
}

const put = (play: MiniPlay, i: number, m: MiniMark): MiniPlay => ({ ...play, a: { ...play.a, [i]: { ...markOf(play, i), ...m } } });
const settle = (game: MiniGame, play: MiniPlay, g: number): MiniPlay => {
  const next = { ...play, e: tenth(g) };
  const out = !kindOf(game.game).perWord && livesLeft(game, next) === 0, late = !!game.settings.time && g >= game.settings.time;
  return out || late || currentWord(game, next) === null ? { ...next, d: 1 } : next;
};
const open = (play: MiniPlay, i: number) => !play.d && !closed(markOf(play, i));

// Each of these is something somebody did at game second g. On a word that is already over it changes nothing.
export function answerRight(game: MiniGame, play: MiniPlay, i: number, g: number, by = ''): MiniPlay {
  return open(play, i) ? settle(game, put(play, i, { r: 1, t: tenth(g), ...(by ? { u: by } : {}) }), g) : play;
}
export function answerWrong(game: MiniGame, play: MiniPlay, i: number, said: string, g: number, by = ''): MiniPlay {
  if (!open(play, i)) return play;
  const m = markOf(play, i);
  // The last eight are plenty to see what went wrong, and keep the saved answer small.
  let next = put(play, i, { n: (m.n ?? 0) + 1, w: [...(m.w ?? []), said].slice(-8), y: [...(m.y ?? []), by].slice(-8) });
  if (livesLeft(game, next, i) === 0) next = put(next, i, { x: 1, t: tenth(g) });
  return settle(game, next, g);
}
export function caught(game: MiniGame, play: MiniPlay, i: number, g: number): MiniPlay {
  if (!open(play, i)) return play;
  const next = put(play, i, { h: (markOf(play, i).h ?? 0) + 1 });
  return settle(game, livesLeft(game, next, i) === 0 ? put(next, i, { x: 1, t: tenth(g) }) : next, g);
}
/** Two answers put together can use up the last life, or answer the last word, with neither of them knowing. */
export function tidy(game: MiniGame, play: MiniPlay, g: number): MiniPlay {
  if (play.d) return play;
  const i = currentWord(game, play);
  if (i === null) return { ...play, d: 1 };
  if (livesLeft(game, play, i) === 0) return settle(game, put(play, i, { x: 1, t: tenth(g) }), g);
  const m = momentOf(game, play, g), done = m && !m.ended ? kindOf(game.game).ends?.(seedOf(play), m.i) : undefined;
  // The same second on every screen, whichever of them notices.
  if (done !== undefined && g >= m!.from + done) return answerRight(game, play, m!.i, m!.from + done);
  const ends = m && !m.ended ? rushEnds(game, play, m.i) : null;
  return ends !== null && g >= m!.from + ends ? settle(game, put(play, m!.i, { x: 1, o: 1, t: tenth(g) }), g) : timeUp(game, play, g);
}
/** How long after it began the game's own hurry ends this word, or null when nothing does. */
export function rushEnds(game: MiniGame, play: MiniPlay, i: number): number | null {
  const rush = kindOf(game.game).rush;
  return rush && game.settings.rush !== false ? rush.ends(wordsOf(game)[i], markOf(play, i).p ?? 0) : null;
}
export const lettersPlaced = (play: MiniPlay, i: number, p: number, g: number): MiniPlay => (open(play, i) && (markOf(play, i).p ?? 0) < p ? { ...put(play, i, { p }), e: tenth(g) } : play);
export const steered = (play: MiniPlay, v: unknown, g: number, by = ''): MiniPlay => (play.d ? play : { ...play, e: tenth(g), m: { t: Math.round(g * 1000) / 1000, u: by, v } });
/** Out of time: any screen may notice, and it only counts once. */
export const timeUp = (game: MiniGame, play: MiniPlay, g: number): MiniPlay => (!play.d && game.settings.time && g >= game.settings.time ? { ...play, e: game.settings.time, d: 1 } : play);

/** How long the end of a word is shown before the next one, in seconds. */
export const HOLD = { right: 2, missed: 3.2 };
/** What every screen shows at this game second: the word, when it began, and whether its end is still being shown.
 * null: the result. */
export function momentOf(game: MiniGame, play: MiniPlay, g: number): { i: number; from: number; ended: boolean } | null {
  let last: { i: number; t: number; hold: number } | null = null, before = 0;
  const words = wordsOf(game), more = (i: number) => (words[i] ? kindOf(game.game).hold(words[i]) : 0);
  const ends = Object.entries(play.a).filter(([, m]) => closed(m)).map(([i, m]) => ({ i: Number(i), t: m.t ?? 0, hold: (m.r ? HOLD.right : HOLD.missed) + more(Number(i)) })).sort((a, b) => a.t - b.t);
  for (const e of ends) { if (last) before = last.t + last.hold; last = e; }
  if (last && (g < last.t + last.hold && !(play.d && play.e > last.t + last.hold))) return { i: last.i, from: before, ended: true };
  const i = currentWord(game, play);
  return i === null ? null : { i, from: last ? last.t + last.hold : 0, ended: false };
}

/** Two people did something at the same moment. `mine` was made from `base` while the play became `theirs`, which is
 * already saved: what came first counts, once, and what does not clash is kept from both. */
export function mergePlays(base: MiniPlay | null, mine: MiniPlay, theirs: MiniPlay): MiniPlay {
  if (theirs.go !== mine.go) return theirs.go > mine.go ? theirs : mine;
  if (!base || base.go !== mine.go) return theirs;
  const out: MiniPlay = { ...theirs, a: { ...theirs.a }, e: Math.max(theirs.e, mine.e) };
  for (const [i, m] of Object.entries(mine.a)) {
    const was = base.a[i] ?? {}, now = theirs.a[i] ?? {};
    if (closed(now) || JSON.stringify(was) === JSON.stringify(m)) continue;
    const next: MiniMark = { ...now }, more = (m.n ?? 0) - (was.n ?? 0);
    // A letter that was wrong for a place somebody has just filled was meant for that place: it is let go.
    if (more > 0 && (now.p ?? 0) === (was.p ?? 0)) {
      next.n = (now.n ?? 0) + more; next.w = [...(now.w ?? []), ...(m.w ?? []).slice(-more)].slice(-8); next.y = [...(now.y ?? []), ...(m.y ?? []).slice(-more)].slice(-8);
      if (m.x) { next.x = 1; next.t = m.t ?? 0; }
    }
    if (m.o && (now.p ?? 0) === (was.p ?? 0)) { next.x = 1; next.o = 1; next.t = m.t ?? 0; }
    if (m.p || now.p) next.p = Math.max(m.p ?? 0, now.p ?? 0);
    // Every screen sees the runner caught: once is once.
    if (m.h || now.h) next.h = Math.max(m.h ?? 0, now.h ?? 0);
    if (m.r) { delete next.x; delete next.o; next.r = 1; next.t = m.t ?? 0; if (m.u) next.u = m.u; }
    out.a[i] = next;
  }
  if (mine.z !== base.z || mine.s !== base.s) { out.s = mine.s; if (mine.z) out.z = mine.z; else delete out.z; }
  if (mine.m && (!theirs.m || mine.m.t > theirs.m.t)) out.m = mine.m;
  if (mine.d || theirs.d) out.d = 1;
  return out;
}

/** 20 for a word right first time, 10 when it took more tries. It is for the game only: it never counts as a mark. */
export const scoreOf = (play: MiniPlay) => Object.values(play.a).reduce((n, m) => n + (m.r ? (m.n ? 10 : 20) : 0), 0);

/** The words that took more than one try, or were not got. */
export function missedWords(game: MiniGame, play: MiniPlay): MiniItem[] {
  return wordsOf(game).filter((_, i) => { const m = markOf(play, i); return !m.r || !!m.n; });
}
export function resultOf(game: MiniGame, play: MiniPlay): MiniResult {
  return { score: scoreOf(play), right: rightCount(play), total: wordsOf(game).length, seconds: Math.round(play.e), missed: missedWords(game, play).map((x) => x.w) };
}

// Saved with a learner's answers ---------------------------------------------------

/** A saved answer that is a play, or null. */
export function playFrom(r: unknown): MiniPlay | null {
  const m = r && typeof r === 'object' && !Array.isArray(r) ? (r as { mini?: MiniPlay }).mini : null;
  return m && typeof m === 'object' && m.a && typeof m.a === 'object' ? { ...m, k: String(m.k ?? ''), go: Number(m.go) || 1, s: Number(m.s) || 0, e: Number(m.e) || 0 } : null;
}
export const asAnswer = (play: MiniPlay) => ({ mini: play });
export const hasPlayed = (r: unknown) => { const p = playFrom(r); return !!p && (!!p.b || !!p.d || Object.values(p.a).some((m) => m.r || m.x || m.n || m.h || m.p)); };

export type MiniRow = { word: string; clue: string; state: 'right' | 'wrong' | 'now' | 'waiting'; tries: number; said: string[]; by: string; saidBy: string[]; caught: number; late: boolean; placed: number; parts: number };
/** Each word as the teacher sees it while a game is played, in the order it is asked. */
export function rowsOf(game: MiniGame, play: MiniPlay | null): MiniRow[] {
  const words = wordsOf(game), now = play ? currentWord(game, play) : null;
  return (play ? orderOf(game, play) : words.map((_, i) => i)).map((i) => {
    const m = play ? markOf(play, i) : {};
    return { word: words[i].w, clue: words[i].c, state: m.r ? 'right' : m.x || (play?.d && m.n) ? 'wrong' : i === now ? 'now' : 'waiting', tries: (m.n ?? 0) + (m.r ? 1 : 0), said: m.w ?? [], by: m.u ?? '', saidBy: m.y ?? [], caught: m.h ?? 0, late: !!m.o, placed: m.p ?? 0, parts: kindOf(game.game).steps(words[i]).length };
  });
}

// Games where an answer is chosen ------------------------------------------------------

const same = (a: string, b: string) => a.normalize('NFC').toLocaleLowerCase('en') === b.normalize('NFC').toLocaleLowerCase('en');
/** The right answer and others from the list to choose from, mixed. Never the same answer twice, and never the
 * answer to another item that asks the same thing: it would be right too. */
export function choicesFor(game: MiniGame, i: number, most: number, seed: string): string[] {
  const { ask, answer, among } = kindOf(game.game), words = wordsOf(game), it = words[i], out = [answer(it)];
  if (among) return among(words, i, seed);
  const alsoRight = words.filter((o) => same(ask(o), ask(it))).map(answer);
  for (const o of mix(words, `${seed}:${i}:others`)) {
    if (out.length >= most) break;
    const a = answer(o);
    if (!out.some((w) => same(w, a)) && !alsoRight.some((w) => same(w, a))) out.push(a);
  }
  return mix(out, `${seed}:${i}:places`);
}

// Maze run -----------------------------------------------------------------------------

// Its board: # is a hedge. Eleven cells across, so each is big enough to see on the smallest phone.
export const MAZE = ['...........', '.##.###.##.', '.#.......#.', '...#.#.#...', '.#.......#.', '.##.###.##.', '...........'] as const;
export type Cell = { x: number; y: number };
export const free = (map: readonly string[], c: Cell) => map[c.y]?.[c.x] === '.';
export const STEPS: Record<'up' | 'down' | 'left' | 'right', Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
/** The four doors, one near each corner, and where the runner and the chasers start. */
export function mazePlaces(map: readonly string[]) {
  const w = map[0].length, h = map.length, mid = Math.floor(w / 2), cy = Math.floor(h / 2);
  let start: Cell = { x: mid, y: cy };
  for (let d = 0; d <= cy; d++) { const c = [cy - d, cy + d].map((y) => ({ x: mid, y })).find((q) => free(map, q)); if (c) { start = c; break; } }
  return { doors: [{ x: 1, y: 0 }, { x: w - 2, y: 0 }, { x: 1, y: h - 1 }, { x: w - 2, y: h - 1 }] as Cell[], start, chasers: [{ x: 0, y: cy }, { x: w - 1, y: cy }] as Cell[] };
}
/** The shortest way from one cell to another: the cells after the first. Empty when there is none, or it is there.
 * `not`: cells to go round (another door). */
export function pathTo(map: readonly string[], from: Cell, to: Cell, not: Cell[] = []): Cell[] {
  const key = (c: Cell) => c.y * 100 + c.x, came = new Map<number, Cell | null>([[key(from), null]]), line = [from];
  while (line.length) {
    const c = line.shift()!;
    if (c.x === to.x && c.y === to.y) { const out: Cell[] = []; for (let q: Cell | null = c; q; q = came.get(key(q)) ?? null) out.unshift(q); return out.slice(1); }
    for (const s of Object.values(STEPS)) {
      const n = { x: c.x + s.x, y: c.y + s.y };
      if (!free(map, n) || came.has(key(n)) || not.some((q) => q.x === n.x && q.y === n.y)) continue;
      came.set(key(n), c); line.push(n);
    }
  }
  return [];
}
