import { kindOf, type Ctx } from './kinds';
import { pairOf, type Here, type Side } from './classicRules';
import { mergeWorn, type Worn } from './characters';
import { baseOf, isBack, mix, ROUND } from './spell';
import { playable, type MiniGame, type MiniItem, type MiniKind, type MiniResult } from './model';
import { withRival } from './rival';

export * from './spell';
export { COMPUTER } from './classicRules';

// The rules of the minigames, with nothing drawn: what a game remembers while it is played, how a word is
// answered, when it ends and what it is worth. The 3D worlds, the plain version, the saved answer in a lesson
// and the teacher's live answers all read the same few facts, so they always agree.

// A play can belong to several people at once (a group's copy, or the whole class's). So nothing that moves is
// kept on one screen only: every place comes from the play, its seed and one shared clock, and two people who answer
// at the same moment are put together by `mergePlays`.

/** One word. r: right. x: given up (no tries left). o: lost to the game's own hurry (with x). n: wrong tries. h: times caught (Maze run). w: what was chosen
 * or typed when it was wrong, in order, and y: who by. u: who got it right. p: parts of the answer in place so far
 * (kinds.ts, steps). t: when it was over, in game seconds.
 * q: what was picked first, where an answer has two parts (the square, the odd one). c: it was the computer's go, or the teacher's where they play with one learner. b: points more.
 * s: which helps were used on it, a bit for each. g: hands counted for each answer. z: the pile after it (prizeRules.ts, pileOf).
 * d: which parts are put right, a bit for each, where they go in any order (Bug hunt; p counts them).
 * f: when it was asked the last time, in a game where a wrong one comes back later.
 * v: what each person has chosen, while a group agrees; k: how many times they have agreed on this one. Nothing is ever undefined: the play is saved with the answers. */
export type MiniMark = { r?: 1; x?: 1; o?: 1; n?: number; h?: number; w?: string[]; y?: string[]; u?: string; p?: number; t?: number; q?: number; d?: number; c?: 1; b?: number; k?: number; f?: number; s?: number; g?: number[]; z?: number[]; v?: Record<string, { k: number; c: string }> };
/** Where something people steer together is going (the runner in Maze run). t: said at this game second. u: by whom.
 * v: whatever the world needs, plain data only. The newest one counts, whoever gave it. */
export type MiniSteer = { t: number; u: string; v: unknown };
/** One play. k: what its order comes from. go: which play this is, from 1. a: a mark for each word, by its place in
 * the list. s: the server's time at game second 0, moved on by each pause. z: the server's time it was paused at.
 * e: game seconds when it was last saved. m: what is being steered. d: finished. b: most words right in an earlier play.
 * bs: the best score of the plays finished before this one. j: which side each person is on, in a game with sides. */
export type MiniPlay = { k: string; go: number; a: Record<string, MiniMark>; s: number; e: number; z?: number; m?: MiniSteer; d?: 1; b?: number; bs?: number; j?: Record<string, Side>; /** What everybody looks like (characters.ts). */ f?: Record<string, Worn>; /** Only these are asked, in “Play the ones you missed”: their places in the teacher's list (rules.ts, missedAt). */ only?: number[]; /** Of how many games a match is, where the teacher left it open (classicRules.ts, boardOf). */ bo?: number; /** What the computer did, a letter for each question that is over (rival.ts). Never counted for a learner. */ vs?: string; /** The same for a teacher who answers the same questions as one learner (prizeRules.ts). */ tv?: string };
/** What a player answers with, as it happens. */
export type MiniAnswer = { index: number; word: string; ok: boolean; said: string; tries: number };

/** Hearts are for one word, and full again for the next one. The same in every game that has them. */
export const LIVES = 3;
/** A word that was missed comes back when all the others have been asked, this many times at most. */
const TIMES = 2;
const hasLives = (k: MiniKind) => { const { talk, hide } = kindOf(k); return !talk && !hide?.includes('lives'); };
/** What was missed comes back at the end. In Track dash it does so in its own way (`later`). */
const comeBack = (k: MiniKind) => hasLives(k) && !kindOf(k).later;
/** The marks of one word, the first time it was asked and each time it came back. */
const timesOf = (play: MiniPlay, i: number): MiniMark[] => Array.from({ length: TIMES + 1 }, (_, k) => play.a[i + k * ROUND]).filter((m): m is MiniMark => !!m);
/** Missed: a wrong answer was chosen, or it was never got. Where an answer is built from parts, a wrong part on the way isn't a miss. */
const missed = (k: MiniKind, m: MiniMark) => !m.c && (!!m.x || (!!m.r && !!m.n && !kindOf(k).built));

export const newPlay = (seed: string, now: number, before?: MiniPlay | null, game?: MiniGame, more: Pick<MiniPlay, 'only' | 'bo'> = {}): MiniPlay => {
  const best = before ? Math.max(before.b ?? 0, rightCount(before)) : 0;
  return { k: seed, go: (before?.go ?? 0) + 1, a: {}, s: now, e: 0, ...more, ...(before?.f ? { f: before.f } : {}), ...(best ? { b: best } : {}), ...(before && (before.d || before.bs !== undefined) ? { bs: Math.max(before.bs ?? 0, before.d ? scoreOf(before, game) : 0) } : {}) };
};
/** What everything in this play is worked out from. */
export const seedOf = (play: MiniPlay) => `${play.k}:${play.go}${play.only ? ':o' + play.only.join('.') : ''}`;
const tenth = (n: number) => Math.round(n * 10) / 10;
/** Game seconds at this server time: the same on every screen, and still while the game is paused. */
export const gameTime = (play: MiniPlay, now: number) => Math.max(0, ((play.z ?? now) - play.s) / 1000);
export const pausePlay = (play: MiniPlay, now: number): MiniPlay => (play.d || play.z ? play : { ...play, z: now, e: tenth(gameTime(play, now)) });
export function goOn(play: MiniPlay, now: number): MiniPlay { if (!play.z) return play; const { z, ...rest } = play; return { ...rest, s: play.s + (now - z) }; }
/** A game starts together: its second 0 lies this far ahead of the press, while the scene opens, the clue lands and it counts
 * three, two, one. Shorter when it is played again. Every screen reads it from `s`, so they all count together. */
export const INTRO = { first: 2800, again: 1400 }, COUNT = 0.4;
/** Seconds until it starts, or 0. */
export const untilGo = (play: MiniPlay, now: number) => Math.max(0, (play.s - (play.z ?? now)) / 1000);
/** Somebody doesn't wait for the count: it starts now, for everyone in it. into: how far in, in seconds, so that an answer
 * pressed while it counts is taken and not thought to be meant for something before. */
export const startNow = (play: MiniPlay, now: number, into = 0): MiniPlay => (!play.z && untilGo(play, now) ? { ...play, s: now - into * 1000 } : play);
/** Someone comes back to a game nobody was in: it goes on from where it was, not from where it would be by now. */
export const pickUp = (play: MiniPlay, now: number): MiniPlay => (play.d ? play : { ...play, s: now - play.e * 1000, z: now });

/** What is asked. In most games it is the teacher's list; where the play decides (rounds, turns), it needs the play. */
export const wordsOf = (game: MiniGame, play: MiniPlay | null = null): MiniItem[] => kindOf(game.game).list?.(game, play) ?? playable(game.items ?? [], game.game);
export const orderOf = (game: MiniGame, play: MiniPlay): number[] => {
  const every = wordsOf(game, play).map((_, i) => i), some = play.only && !kindOf(game.game).picks ? every.filter((i) => play.only!.includes(i)) : every, all = some.length ? some : every;
  return game.settings.shuffle && !kindOf(game.game).fixed ? mix(all, `${play.k}:${play.go}`) : all;
};
export const markOf = (play: MiniPlay, i: number): MiniMark => play.a[i] ?? {};
const closed = (m: MiniMark) => !!(m.r || m.x);
const countWords = (play: MiniPlay, ok: (m: MiniMark) => boolean) => new Set(Object.entries(play.a).filter(([, m]) => ok(m)).map(([i]) => baseOf(Number(i)))).size;
/** Words got right by the people who play, the first time or when they came back: the computer's are its own. */
export const rightCount = (play: MiniPlay) => countWords(play, (m) => !!m.r && !m.c);
/** Words answered so far, right or given up. */
export const answeredCount = (play: MiniPlay) => countWords(play, closed);

/** Hearts left for the word being asked, or null in a game without them. Being caught in the maze costs none: that isn't about the word. */
export function livesLeft(game: MiniGame, play: MiniPlay, i: number | null = null): number | null {
  if (!hasLives(game.game)) return null;
  const m = i === null ? {} : markOf(play, i);
  return Math.max(0, LIVES - (m.n ?? 0) - (game.game === 'maze' ? 0 : m.h ?? 0));
}
const wholeTime = (game: MiniGame) => (kindOf(game.game).hide?.includes('time') ? 0 : game.settings.time);
export const timeLeft = (game: MiniGame, g: number): number | null => (wholeTime(game) ? Math.max(0, wholeTime(game) - g) : null);

/** The word being asked, by its place in the list (`baseOf`, for one that has come back), or null when the game is over. Every word is asked
 * once before a missed one comes back, the one that has waited longest first. */
/** Where a question stands among those asked with it: in the whole game, or among the ones that are back. */
export function numberOf(game: MiniGame, play: MiniPlay, i: number): { n: number; of: number } {
  const all = orderOf(game, play), w = baseOf(i); if (!isBack(i)) return { n: all.indexOf(w) + 1, of: all.length };
  const before = i - w - ROUND, back = all.filter((x) => missed(game.game, markOf(play, x + before))), t = (x: number) => markOf(play, x + before).t ?? 0;
  return { n: back.filter((x) => t(x) < t(w)).length + 1, of: back.length };
}
export function currentWord(game: MiniGame, play: MiniPlay): number | null {
  if (play.d) return null;
  const all = orderOf(game, play), open = all.filter((i) => !closed(markOf(play, i)));
  // Those that were wrong wait until the others have been asked.
  if (kindOf(game.game).later) return open.reduce<number | null>((a, i) => (a === null || (markOf(play, i).t ?? -1) < (markOf(play, a).t ?? -1) ? i : a), null);
  if (open.length || !comeBack(game.game)) return open[0] ?? null;
  const back = all.flatMap((i) => { const n = timesOf(play, i).filter(closed).length, last = i + (n - 1) * ROUND, m = markOf(play, last); return n <= TIMES && missed(game.game, m) ? [{ i: last + ROUND, t: m.t ?? 0 }] : []; });
  return back.sort((a, b) => a.t - b.t)[0]?.i ?? null;
}

const put = (play: MiniPlay, i: number, m: MiniMark): MiniPlay => ({ ...play, a: { ...play.a, [i]: { ...markOf(play, i), ...m } } });
/** `was`: the play before this answer. */
const settle = (game: MiniGame, play: MiniPlay, g: number, was: MiniPlay): MiniPlay => {
  const next = withRival(game, was, { ...play, e: tenth(g) });
  const late = !!wholeTime(game) && g >= wholeTime(game);
  return late || currentWord(game, next) === null ? { ...next, d: 1 } : next;
};
const open = (play: MiniPlay, i: number) => !play.d && !closed(markOf(play, i));

// Each of these is something somebody did at game second g. On a word that is already over it changes nothing.
export function answerRight(game: MiniGame, play: MiniPlay, i: number, g: number, by = ''): MiniPlay {
  return open(play, i) ? settle(game, put(play, i, { r: 1, t: tenth(g), ...(by ? { u: by } : {}) }), g, play) : play;
}
export function answerWrong(game: MiniGame, play: MiniPlay, i: number, said: string, g: number, by = ''): MiniPlay {
  if (!open(play, i)) return play;
  const m = markOf(play, i);
  // The last eight are plenty to see what went wrong, and keep the saved answer small.
  let next = put(play, i, { n: (m.n ?? 0) + 1, w: [...(m.w ?? []), said].slice(-8), y: [...(m.y ?? []), by].slice(-8) });
  if (livesLeft(game, next, i) === 0) next = put(next, i, { x: 1, t: tenth(g) });
  return settle(game, next, g, play);
}
/** One try was all there was: a turn that is lost, whatever the lives are. */
export function lostTurn(game: MiniGame, play: MiniPlay, i: number, said: string, g: number, by = ''): MiniPlay {
  if (!open(play, i)) return play;
  const m = markOf(play, i);
  return settle(game, put(play, i, { n: (m.n ?? 0) + 1, w: [...(m.w ?? []), said].slice(-8), y: [...(m.y ?? []), by].slice(-8), x: 1, t: tenth(g) }), g, play);
}
/** Not right, and it will be asked again later. `said` null: nothing was answered, so no try is lost. `from`: when it was asked. */
export function askedLater(game: MiniGame, play: MiniPlay, i: number, said: string | null, g: number, from: number, by = ''): MiniPlay {
  if (!open(play, i)) return play;
  const m = markOf(play, i), when = { t: tenth(g), f: tenth(from) };
  const next = put(play, i, said === null ? { ...when, k: (m.k ?? 0) + 1 } : { ...when, n: (m.n ?? 0) + 1, w: [...(m.w ?? []), said].slice(-8), y: [...(m.y ?? []), by].slice(-8) });
  // The third time it is wrong it is over, and its answer stays there to be read.
  return settle(game, livesLeft(game, next, i) === 0 ? put(next, i, { x: 1 }) : next, g, play);
}
/** Something to remember about an item that isn't over. */
export const noted = (play: MiniPlay, i: number, m: MiniMark, g: number): MiniPlay => (open(play, i) ? { ...put(play, i, m), e: tenth(g) } : play);
export function caught(game: MiniGame, play: MiniPlay, i: number, g: number): MiniPlay {
  if (!open(play, i)) return play;
  const next = put(play, i, { h: (markOf(play, i).h ?? 0) + 1 });
  return settle(game, livesLeft(game, next, i) === 0 ? put(next, i, { x: 1, t: tenth(g) }) : next, g, play);
}
// A teacher and one learner (classicRules.ts, pairOf) take turns, a question each, except where the game has its own way for two.
const OWN_WAY = new Set<MiniKind>(['noughts', 'potato', 'ladder', 'double']);
export const takesTurns = (k: MiniKind) => !OWN_WAY.has(k);
/** Whose question this is, or null when anybody may answer. The learner begins the first game, and the teacher the next. */
export function turnOf(game: MiniGame, play: MiniPlay, i: number, people: Here[]): string | null {
  const two = takesTurns(game.game) ? pairOf(people) : null; if (!two) return null;
  // Only what the learner missed comes back, and it is still theirs.
  if (isBack(i)) return two.learner.id;
  return ((orderOf(game, play).indexOf(i) + play.go - 1) % 2 ? two.teacher : two.learner).id;
}
/** The teacher's question is marked as theirs, so it never counts for the learner. One the teacher left open is the learner's, from the start. */
export function ownedNow(game: MiniGame, play: MiniPlay, i: number, people: Here[]): MiniPlay {
  if (!takesTurns(game.game) || !open(play, i)) return play;
  const two = pairOf(people), theirs = !!two && turnOf(game, play, i, people) === two.teacher.id, m = markOf(play, i);
  if (theirs === !!m.c) return play;
  return theirs ? put(play, i, { c: 1 }) : { ...play, a: { ...play.a, [i]: {} } };
}
/** Two answers put together can use up the last life, or answer the last word, with neither of them knowing. */
export function tidy(game: MiniGame, play: MiniPlay, g: number, me = '', people: Here[] = []): MiniPlay {
  if (play.d) return play;
  const asked = takesTurns(game.game) ? momentOf(game, play, g) : null, owned = asked && !asked.ended ? ownedNow(game, play, asked.i, people) : play;
  if (owned !== play) return owned;
  const c = kindOf(game.game).auto && ctxOf(game, play, g, me, people), now = c ? kindOf(game.game).auto!(c) : play;
  if (now !== play) return now;
  const i = currentWord(game, play);
  if (i === null) return { ...play, d: 1 };
  if (livesLeft(game, play, i) === 0) return settle(game, put(play, i, { x: 1, t: tenth(g) }), g, play);
  const m = momentOf(game, play, g), done = m && !m.ended ? kindOf(game.game).ends?.(seedOf(play), m.i) : undefined;
  // The same second on every screen, whichever of them notices.
  if (done !== undefined && g >= m!.from + done) return answerRight(game, play, m!.i, m!.from + done);
  const ends = m && !m.ended ? rushEnds(game, play, m.i) : null;
  return ends !== null && g >= m!.from + ends ? settle(game, put(play, m!.i, { x: 1, o: 1, t: tenth(g) }), g, play) : timeUp(game, play, g);
}
/** The moment, with what a game needs to say or change about it. */
export function ctxOf(game: MiniGame, play: MiniPlay, g: number, me = '', people: Here[] = [], still = false): Ctx | null {
  const m = momentOf(game, play, g);
  return m && { game, play, words: wordsOf(game, play), g, me, people, ...(still ? { still } : {}), ...m };
}
/** What somebody chose, typed or judged (kinds.ts, reply). */
export const replied = (game: MiniGame, play: MiniPlay, v: string, g: number, me = '', people: Here[] = []): MiniPlay => { const c = play.d ? null : ctxOf(game, play, g, me, people); return c ? kindOf(game.game).reply?.(c, v) ?? play : play; };
/** Whether a clock can stand on the screen: for the whole game, or for each question. */
export const hasClock = (game: MiniGame) => { const { rush } = kindOf(game.game); return !!game.settings.time || !!rush && (!!rush.always || game.settings.rush !== false); };
/** How long after it began the game's own hurry ends this word, or null when nothing does. */
export function rushEnds(game: MiniGame, play: MiniPlay, i: number): number | null {
  const rush = kindOf(game.game).rush;
  return rush && (rush.always || game.settings.rush !== false) ? rush.ends(wordsOf(game, play)[baseOf(i)], markOf(play, i).p ?? 0, orderOf(game, play).indexOf(baseOf(i)), game.settings) : null;
}
export const lettersPlaced = (play: MiniPlay, i: number, p: number, g: number): MiniPlay => (open(play, i) && (markOf(play, i).p ?? 0) < p ? { ...put(play, i, { p }), e: tenth(g) } : play);
const bits = (f: number) => { let n = 0; for (; f; f >>= 1) n += f & 1; return n; };
/** One part put right, in a game where they go in any order. */
export function partMended(play: MiniPlay, i: number, part: number, g: number): MiniPlay {
  const f = markOf(play, i).d ?? 0, next = f | (1 << part);
  return open(play, i) && next !== f ? { ...put(play, i, { d: next, p: bits(next) }), e: tenth(g) } : play;
}
export const steered = (play: MiniPlay, v: unknown, g: number, by = ''): MiniPlay => (play.d ? play : { ...play, e: tenth(g), m: { t: Math.round(g * 1000) / 1000, u: by, v } });
/** Out of time: any screen may notice, and it only counts once. */
export const timeUp = (game: MiniGame, play: MiniPlay, g: number): MiniPlay => (!play.d && wholeTime(game) && g >= wholeTime(game) ? { ...play, e: wholeTime(game), d: 1 } : play);

/** How long the end of a word is shown before the next one, in seconds. */
export const HOLD = { right: 2, missed: 3.2 };
/** What every screen shows at this game second: the word, when it began, and whether its end is still being shown.
 * null: the result. */
export function momentOf(game: MiniGame, play: MiniPlay, g: number): { i: number; from: number; ended: boolean } | null {
  let last: { i: number; t: number; hold: number } | null = null, before = 0;
  const words = wordsOf(game, play), more = (i: number) => (words[baseOf(i)] ? kindOf(game.game).hold(words[baseOf(i)], { game, play, i }) : 0);
  const later = kindOf(game.game).later, ends = Object.entries(play.a).filter(([, m]) => closed(m) || (later && m.t !== undefined)).map(([i, m]) => ({ i: Number(i), t: m.t ?? 0, hold: (m.r ? HOLD.right : HOLD.missed) + more(Number(i)) })).sort((a, b) => a.t - b.t);
  for (const e of ends) { if (last) before = last.t + last.hold; last = e; }
  if (last && (g < last.t + last.hold && !(play.d && play.e > last.t + last.hold))) return { i: last.i, from: markOf(play, last.i).f ?? before, ended: true };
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
    // Every screen sees the runner go through the gate: that question is settled once.
    if (m.f !== undefined && m.f === now.f) continue;
    const next: MiniMark = { ...now }, more = (m.n ?? 0) - (was.n ?? 0);
    // A letter that was wrong for a place somebody has just filled was meant for that place: it is let go.
    // What a group agreed on is settled once, whichever screens saw it.
    const settled = (m.k ?? 0) > (was.k ?? 0) && (now.k ?? 0) >= (m.k ?? 0);
    if (more > 0 && !settled && (now.p ?? 0) === (was.p ?? 0)) {
      next.n = (now.n ?? 0) + more; next.w = [...(now.w ?? []), ...(m.w ?? []).slice(-more)].slice(-8); next.y = [...(now.y ?? []), ...(m.y ?? []).slice(-more)].slice(-8);
      if (m.x) { next.x = 1; next.t = m.t ?? 0; }
    }
    if (m.o && (now.p ?? 0) === (was.p ?? 0)) { next.x = 1; next.o = 1; next.t = m.t ?? 0; }
    if (m.p || now.p) next.p = Math.max(m.p ?? 0, now.p ?? 0);
    if (m.d || now.d) { next.d = (m.d ?? 0) | (now.d ?? 0); next.p = bits(next.d); }
    // Every screen sees the runner caught: once is once.
    if (m.h || now.h) next.h = Math.max(m.h ?? 0, now.h ?? 0);
    if (m.v) next.v = { ...now.v, ...Object.fromEntries(Object.entries(m.v).filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(was.v?.[id]))) };
    if (m.k || now.k) next.k = Math.max(m.k ?? 0, now.k ?? 0);
    if (m.f !== undefined && m.f !== was.f) { next.f = m.f; next.t = m.t; }
    // The square somebody took first is the one that is asked.
    const q = m.f !== was.f ? m.q : now.q ?? m.q; if (q !== undefined) next.q = q;
    if (m.c) next.c = 1;
    if (m.b) next.b = m.b;
    if (m.s) next.s = (now.s ?? 0) | m.s;
    if (m.g && JSON.stringify(m.g) !== JSON.stringify(was.g)) next.g = m.g;
    if (m.z && m.z[0] > (now.z?.[0] ?? 0)) next.z = m.z;
    if (m.r) { delete next.x; delete next.o; next.r = 1; next.t = m.t ?? 0; if (m.u) next.u = m.u; }
    out.a[i] = next;
  }
  if (mine.z !== base.z || mine.s !== base.s) { out.s = mine.s; if (mine.z) out.z = mine.z; else delete out.z; }
  if (mine.m && (!theirs.m || mine.m.t > theirs.m.t)) out.m = mine.m;
  if (mine.j || theirs.j) out.j = { ...mine.j, ...theirs.j };
  if (mine.f || theirs.f) out.f = mergeWorn(mine.f, theirs.f);
  if (mine.d || theirs.d) out.d = 1;
  if ((mine.vs?.length ?? 0) > (theirs.vs?.length ?? 0)) out.vs = mine.vs;
  if ((mine.tv?.length ?? 0) > (theirs.tv?.length ?? 0)) out.tv = mine.tv;
  return out;
}

/** 20 for a word right first time, 10 when it took more tries, in this question or when it came back. It is for the game only: it never counts as
 * a mark. */
export const scoreOf = (play: MiniPlay, game?: MiniGame): number => (game && kindOf(game.game).score?.(game, play)) ?? Object.keys(play.a).map(Number).filter((i) => !isBack(i)).reduce((sum, i) => sum + worth(timesOf(play, i)), 0);
const worth = (all: MiniMark[]) => { const got = all.find((m) => m.r && !m.c); return got ? (all[0] === got && !got.n ? 20 : 10) + (got.b ?? 0) : 0; };

/** Asked, and not right at once: by their places in the list. */
const missedPlaces = (game: MiniGame, play: MiniPlay) => wordsOf(game, play).flatMap((_, i) => (timesOf(play, i).some((m) => !m.c && (!!m.n || !!m.x || (m.t !== undefined && !m.r))) ? [i] : []));
/** The words that took more than one try, or were not got. What was never asked wasn't missed. */
export const missedWords = (game: MiniGame, play: MiniPlay): MiniItem[] => { const all = wordsOf(game, play); return missedPlaces(game, play).map((i) => all[i]); };
/** The same, as a new play asks for them (`only`). Empty in a game that is a match or a climb: there is nothing to pick out. */
export const missedAt = (game: MiniGame, play: MiniPlay): number[] => { const { picks } = kindOf(game.game), all = hasLives(game.game) ? missedPlaces(game, play) : []; return [...new Set(all.flatMap((i) => picks?.(game, play, i) ?? [i]))]; };
export function resultOf(game: MiniGame, play: MiniPlay): MiniResult {
  const own = orderOf(game, play).filter((i) => !markOf(play, i).c), missed = missedWords(game, play).map(kindOf(game.game).name);
  return { score: scoreOf(play, game), right: rightCount(play), total: own.length, seconds: Math.round(play.e), missed, full: own.length > 0 && own.every((i) => timesOf(play, i).some((m) => m.r && !m.n)) };
}

// Saved with a learner's answers ---------------------------------------------------

export * from './saved';

export type MiniRow = { word: string; clue: string; state: 'right' | 'wrong' | 'now' | 'waiting'; tries: number; said: string[]; by: string; saidBy: string[]; caught: number; late: boolean; placed: number; parts: number; /** Not the learner's: the computer's go, or the teacher's. */ theirs?: true };
/** Each word as the teacher sees it while a game is played, in the order it is asked. */
export function rowsOf(game: MiniGame, play: MiniPlay | null): MiniRow[] {
  const words = wordsOf(game, play), now = play ? currentWord(game, play) : null;
  return (play ? orderOf(game, play) : words.map((_, i) => i)).map((i) => {
    // All the times it was asked, as one word.
    const all = play ? timesOf(play, i) : [], m = all[all.length - 1] ?? {}, right = all.find((x) => x.r), sum = (n: (x: MiniMark) => number | undefined) => all.reduce((s, x) => s + (n(x) ?? 0), 0), tried = sum((x) => x.n);
    return { word: kindOf(game.game).name(words[i]), clue: words[i].c, state: right ? 'right' : now !== null && baseOf(now) === i ? 'now' : all.some((x) => x.x) || (play?.d && tried) ? 'wrong' : 'waiting', tries: tried + (right ? 1 : 0), said: all.flatMap((x) => x.w ?? []), by: right?.u ?? '', saidBy: all.flatMap((x) => x.w ? x.w.map((_, k) => x.y?.[k] ?? '') : []), caught: sum((x) => x.h), late: all.some((x) => x.o) && !right, placed: Math.floor((m.p ?? 0) + 0.01), parts: kindOf(game.game).steps(words[i]).length, ...(m.c ? { theirs: true as const } : {}) };
  });
}

// Games where an answer is chosen ------------------------------------------------------

const same = (a: string, b: string) => a.normalize('NFC').toLocaleLowerCase('en') === b.normalize('NFC').toLocaleLowerCase('en');
/** The right answer and others from the list to choose from, mixed. Never the same answer twice, and never the
 * answer to another item that asks the same thing: it would be right too. */
export function choicesFor(game: MiniGame, i: number, most: number, seed: string): string[] {
  const { ask, answer, among } = kindOf(game.game), words = wordsOf(game), it = words[baseOf(i)], out = [answer(it)];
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

// Its board: # is a hedge. Eleven cells across, so each is big enough to see on the smallest phone. The doors stand
// outside it, over and under the second cell from each end, so nobody runs into one by passing.
export const MAZE = ['...........', '.##.###.##.', '.#.......#.', '...#.#.#...', '.#.......#.', '.##.###.##.', '...........'] as const;
export type Cell = { x: number; y: number };
export const DOORS: Cell[] = [{ x: 1, y: -1 }, { x: 9, y: -1 }, { x: 1, y: 7 }, { x: 9, y: 7 }];
export const START: Cell = { x: 5, y: 2 };
export const STEPS: Record<'up' | 'down' | 'left' | 'right', Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
/** Whether somebody can stand here. `shut`: doors that can't be used now. */
export const free = (c: Cell, shut: number[] = []) => MAZE[c.y]?.[c.x] === '.' || DOORS.some((d, i) => sameCell(d, c) && !shut.includes(i));
/** The shortest way to a cell: the cells after the first. Empty when there is none, or it is there already. It never
 * goes through a door that is not where it is going. */
export function pathTo(from: Cell, to: Cell, shut: number[] = []): Cell[] {
  const key = (c: Cell) => c.y * 100 + c.x, came = new Map<number, Cell | null>([[key(from), null]]), line = [from];
  while (line.length) {
    const c = line.shift()!;
    if (sameCell(c, to)) { const out: Cell[] = []; for (let q: Cell | null = c; q; q = came.get(key(q)) ?? null) out.unshift(q); return out.slice(1); }
    for (const s of Object.values(STEPS)) {
      const n = { x: c.x + s.x, y: c.y + s.y };
      if (!free(n, shut) || came.has(key(n)) || (DOORS.some((d) => sameCell(d, n)) && !sameCell(n, to))) continue;
      came.set(key(n), c); line.push(n);
    }
  }
  return [];
}
/** Where the runner goes: along these cells, from this far past the first. All of it is said once, so every screen
 * has it in the same place at the same time with nothing more to send. */
export type Run = { f: number; c: [number, number][] };
export const RUN = 3.1, CHASE = 1.75, SAFE = 3; // cells a second; and seconds of peace at the start and after being caught
export const runFrom = (cells: Cell[], f = 0): Run => ({ f: Math.round(f * 1000) / 1000, c: cells.map((q) => [q.x, q.y]) });
/** The runner this many seconds after it was sent: where it is, the cells to come, and whether it has got there. */
export function runner(run: Run, seconds: number): { x: number; y: number; at: Cell; next: Cell; f: number; rest: Cell[]; there: boolean } {
  const last = run.c.length - 1, s = Math.min(last, run.f + Math.max(0, seconds) * RUN), i = Math.min(Math.floor(s), Math.max(0, last - 1)), f = last ? s - i : 0;
  const a = run.c[i], b = run.c[Math.min(last, i + 1)], cell = (q: [number, number]) => ({ x: q[0], y: q[1] });
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, at: cell(a), next: cell(b), f, rest: run.c.slice(Math.min(last, i + 1)).map(cell), there: s >= last };
}
/** Sent somewhere else on the way: it turns back at once when that is shorter, or goes on to the next cell first. */
export function runTo(run: Run, seconds: number, to: Cell, shut: number[] = []): Run | null {
  const r = runner(run, seconds);
  if (r.there || r.f === 0 || r.f === 1) { const here = r.f === 1 || r.there ? r.next : r.at, way = pathTo(here, to, shut); return way.length ? runFrom([here, ...way]) : null; }
  const on = sameCell(r.next, to) ? [] : pathTo(r.next, to, shut), back = sameCell(r.at, to) ? [] : pathTo(r.at, to, shut);
  const canOn = on.length > 0 || sameCell(r.next, to), canBack = back.length > 0 || sameCell(r.at, to);
  if (!canOn && !canBack) return null;
  return canOn && (!canBack || on.length + 1 - r.f <= back.length + r.f) ? runFrom([r.at, r.next, ...on], r.f) : runFrom([r.next, r.at, ...back], 1 - r.f);
}
/** An arrow or a swipe: straight on until a hedge. Asked a little early, it turns at the next opening on its way. */
export function runWay(run: Run, seconds: number, way: keyof typeof STEPS, shut: number[] = []): Run | null {
  const r = runner(run, seconds), d = STEPS[way], go = (c: Cell) => { const out: Cell[] = []; for (let n = { x: c.x + d.x, y: c.y + d.y }; free(n, shut); n = { x: n.x + d.x, y: n.y + d.y }) out.push(n); return out; };
  const moving = !r.there && r.f > 0;
  if (moving && r.at.x - r.next.x === d.x && r.at.y - r.next.y === d.y) return runFrom([r.next, r.at, ...go(r.at)], 1 - r.f);
  const ahead = moving ? r.rest : [r.there ? r.next : r.at];
  for (let i = 0; i < ahead.length; i++) { const on = go(ahead[i]); if (on.length) return moving ? runFrom([r.at, ...ahead.slice(0, i + 1), ...on], r.f) : runFrom([...ahead.slice(0, i + 1), ...on]); }
  return null;
}
const round = (corners: [number, number][]) => { const out: Cell[] = []; corners.forEach(([x, y], i) => { const [a, b] = corners[(i + 1) % corners.length]; const n = Math.abs(a - x) + Math.abs(b - y); for (let k = 0; k < n; k++) out.push({ x: x + (Math.sign(a - x) * k), y: y + (Math.sign(b - y) * k) }); }); return out; };
const TOP = round([[0, 0], [10, 0], [10, 3], [8, 3], [8, 2], [2, 2], [2, 3], [0, 3]]), FOOT = round([[10, 6], [0, 6], [0, 3], [2, 3], [2, 4], [8, 4], [8, 3], [10, 3]]);
/** The two who chase go round and round, one over the top half and one over the bottom, the other way about for some
 * words. They are where the clock says, so they are in the same place on every screen. */
export function chasers(seconds: number, flip: boolean): { x: number; y: number }[] {
  return [TOP, FOOT].map((way) => { const s = (Math.max(0, seconds) * CHASE) % way.length, i = Math.floor(s), a = way[i], b = way[(i + 1) % way.length], f = s - i, x = a.x + (b.x - a.x) * f; return { x: flip ? 10 - x : x, y: a.y + (b.y - a.y) * f }; });
}
export const touching = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 0.62;
