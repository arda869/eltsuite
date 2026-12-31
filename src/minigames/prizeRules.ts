import { alone, agreed, mateOf, pairOf, players, votesOf } from './classicRules';
import type { Ctx } from './kinds';
import { playable, type MiniGame, type MiniItem } from './model';
import { mix } from './spell';
import { answerRight, askedLater, lostTurn, markOf, noted, orderOf, seedOf, type MiniMark, type MiniPlay } from './rules';

// Top prize and Double up, with nothing drawn: a question with up to four answers, and money that grows with each right
// one. In Top prize a wrong answer ends the go, and what is safe is kept. In Double up nothing is ever lost: a wrong one
// only misses the coins of its round, and the question comes back later for a few. Everything is worked out from the play, so every screen in a copy shows the same.

export const MOST_ANSWERS = 4;
/** Nothing is answered before this many seconds: a tap meant for the question before is let go. */
export const SETTLE = 0.3;
export const full = (n: number) => n.toLocaleString('en-GB');
export const short = (n: number) => (n >= 1e6 ? n / 1e6 + 'M' : n >= 1e4 ? n / 1e3 + 'K' : full(n));
const same = (a: string, b: string) => a.normalize('NFC').toLocaleLowerCase('en') === b.normalize('NFC').toLocaleLowerCase('en');

// The questions -----------------------------------------------------------------------------------

export type Answer = { w: string; p?: string };
/** The answers of a line in the places they are typed in: the right one first, then up to three wrong ones. Empty places stay. */
export const partsOf = (w: string): string[] => { const all = w.split('|'); return all.map((x, i) => (i ? x.replace(/^ /, '') : x)).map((x, i) => (i < all.length - 1 ? x.replace(/ $/, '') : x)); };
/** The same line with one of them typed anew. The sign between answers is ours, so it can't be part of one. */
export function withPart(w: string, k: number, v: string): string {
  const all = partsOf(w); while (all.length <= k) all.push('');
  all[k] = v.replace(/\|/g, '/'); while (all.length > 1 && !all[all.length - 1]) all.pop();
  return all.join(' | ');
}
export const rightOf = (it: Pick<MiniItem, 'w'>) => (it.w.split('|')[0] ?? '').trim();
/** The answers a teacher typed, each one once, the right one first. */
export function answersOf(it: MiniItem): Answer[] {
  const out: Answer[] = [];
  it.w.split('|').forEach((x, i) => { const w = x.trim(); if (w && (i === 0 || (out.length && !out.some((o) => same(o.w, w)))) && out.length < MOST_ANSWERS) out.push({ w, ...(it.p?.[i] ? { p: it.p[i] } : {}) }); });
  return out;
}
const askOf = (it: MiniItem) => it.c.trim();
/** What is chosen from, mixed the same way for everyone. Without wrong answers of its own, a question takes some from the others. */
export function optionsOf(game: MiniGame, it: MiniItem, key: string): Answer[] {
  const out = answersOf(it);
  if (out.length === 1) for (const o of mix(playable(game.items, game.game), key + ':others')) {
    if (out.length >= MOST_ANSWERS) break;
    const [a] = answersOf(o); if (a && !out.some((x) => same(x.w, a.w)) && !(askOf(o) && same(askOf(o), askOf(it)))) out.push(a);
  }
  // Pictures only when each answer has one: a picture between words would stand out.
  return mix(out.every((x) => x.p) ? out : out.map(({ w }) => ({ w })), key + ':places');
}
export const MOST_STEPS = 10, ROUNDS = { usual: 10, most: 12 };
/** How many questions one go has. */
export const goLength = (game: MiniGame, n = playable(game.items, game.game).length) => Math.min(n, game.game === 'ladder' ? MOST_STEPS : Math.max(1, Math.min(ROUNDS.most, game.settings.rounds || ROUNDS.usual)));
/** The questions of this go, as they are listed. When there are more than it needs, the next go begins with those that are left. */
export function linesOf(game: MiniGame, play: MiniPlay | null): MiniItem[] {
  const all = playable(game.items, game.game), n = goLength(game, all.length);
  if (n >= all.length) return all;
  const every = all.map((_, i) => i), line = play && game.settings.shuffle ? mix(every, play.k + ':which') : every, from = play ? ((play.go - 1) * n) % all.length : 0;
  return Array.from({ length: n }, (_, i) => line[(from + i) % all.length]).sort((a, b) => a - b).map((i) => all[i]);
}
/** Each time a question comes back, its answers are in other places. */
export const keyFor = (play: MiniPlay, i: number, n = 0) => `${seedOf(play)}:${i}${n ? ':' + n : ''}`;

export type Quiz = { it: MiniItem; i: number; ask: string; right: string; options: Answer[]; /** What was chosen, when it was wrong. */ wrong: string; got: boolean; gone: string[]; k: MiniMark };
/** The question of this moment. */
export function quizNow(c: Ctx): Quiz {
  const it = linesOf(c.game, c.play)[c.i], k = markOf(c.play, c.i), missed = c.ended && !k.r, key = keyFor(c.play, c.i, (k.n ?? 0) - (missed ? 1 : 0)), options = optionsOf(c.game, it, key), right = rightOf(it);
  return { it, i: c.i, k, ask: askOf(it), right, options, wrong: missed ? k.w?.[k.w.length - 1] ?? '' : '', got: c.ended && !!k.r, gone: (k.s ?? 0) & HELP.half ? halved(options, right, key) : [] };
}

// Top prize ---------------------------------------------------------------------------------------

export const PRIZES = [100, 200, 500, 1000, 2000, 5000, 10000, 50000, 250000, 1000000];
/** Which of the ten prizes stand on the steps, when there are fewer. The last one is always the top prize. */
export const stepsFor = (n: number) => { const m = Math.min(MOST_STEPS, n); return Array.from({ length: m }, (_, i) => Math.round(((i + 1) * MOST_STEPS) / m) - 1); };
export const prizesFor = (n: number) => stepsFor(n).map((i) => PRIZES[i]);
/** The steps with a star, two where there is room for them: what they hold is never lost. */
export const safeFor = (n: number) => [...new Set([Math.round(n * 0.4) - 1, Math.round(n * 0.7) - 1])].filter((i) => i >= 0 && i < n - 1);
export type Climb = { steps: number; /** Questions right so far. */ done: number; /** What they have now. */ money: number; /** What they keep if the next one is wrong. */ safe: number; /** The step that is safe, or -1. */ safeAt: number; out: boolean; top: boolean };
export function climbOf(game: MiniGame, play: MiniPlay): Climb {
  const steps = linesOf(game, play).length, marks = Object.values(play.a), done = marks.filter((m) => m.r).length, out = marks.some((m) => m.x), prizes = prizesFor(steps), safeAt = Math.max(-1, ...safeFor(steps).filter((i) => i < done)), safe = safeAt < 0 ? 0 : prizes[safeAt];
  return { steps, done, safe, safeAt, out, top: done >= steps, money: out ? safe : done ? prizes[done - 1] : 0 };
}
/** Top prize holds its breath: seconds between an answer and what came of it. A little longer from the first safe step up. */
export const breathOf = (game: MiniGame, play: MiniPlay, i: number) => { if (game.game !== 'ladder') return 0; const at = orderOf(game, play).indexOf(i); return at >= (safeFor(linesOf(game, play).length)[0] ?? 99) ? 1.4 : 1; };
/** What is shown while it does: the play as it was before that answer, and the answer. The play itself, its score and what
 * is saved have it at once; only what is seen waits, for as long on every screen. */
export function heldBack(game: MiniGame, play: MiniPlay, g: number): { play: MiniPlay; said: string } | null {
  if (game.game !== 'ladder') return null;
  const last = Object.entries(play.a).filter(([, m]) => m.r || m.x).sort(([, a], [, b]) => (b.t ?? 0) - (a.t ?? 0))[0]; if (!last) return null;
  const [k, m] = last, i = Number(k); if (g - (m.t ?? 0) >= breathOf(game, play, i)) return null;
  const { r, x: _x, t: _t, n: _n, w, y: _y, ...rest } = m, { d: _d, ...open } = play, over = Object.values(play.a).filter((q) => q.t !== undefined).length; return { play: { ...open, a: { ...play.a, [i]: rest }, /* What the computer or the teacher did waits too. */ ...(play.vs ? { vs: play.vs.slice(0, over - 1) } : {}), ...(play.tv?.length === over ? { tv: play.tv.slice(0, -1) } : {}) }, said: r ? rightOf(linesOf(game, play)[i]) : w?.at(-1) ?? '' };
}
/** The step this moment's question stands on. */
export const stepOf = (c: Ctx) => Math.max(0, orderOf(c.game, c.play).indexOf(c.i));

// The helps. Each can be used once in a go. The question it was used on remembers it: a bit for each.
export const HELP = { half: 1, ask: 2, clue: 4 } as const;
export type Help = keyof typeof HELP;
export const HELPS: [Help, string][] = [['half', '50:50'], ['ask', 'Ask the class'], ['clue', 'Clue']];
/** The two wrong answers that go, or one of two. */
export function halved(options: Answer[], right: string, key: string): string[] {
  const wrong = options.filter((o) => o.w !== right); return wrong.length < 2 ? [] : mix(wrong, key + ':half').slice(0, Math.min(2, wrong.length - 1)).map((o) => o.w);
}
const letters = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').length;
/** Something true about the right answer that isn't true of all the others: its first letters, or how long it is. '' when neither helps. */
export function clueFor(options: Answer[], right: string, gone: string[] = []): string {
  const others = options.filter((o) => o.w !== right && !gone.includes(o.w)).map((o) => o.w), low = (s: string) => s.normalize('NFC').toLocaleLowerCase('en'), chars = [...right];
  if (!others.length) return '';
  for (let n = 1; n <= Math.max(1, Math.floor(chars.length / 2)) && n < chars.length; n++) { const head = chars.slice(0, n).join(''); if (/[\p{L}\p{N}]$/u.test(head) && others.some((o) => !low(o).startsWith(low(head)))) return `It starts with “${head}”.`; }
  const words = right.split(/\s+/).length; if (words > 1 || others.some((o) => /\s/.test(o))) return others.some((o) => o.split(/\s+/).length !== words) ? `It has ${words} ${words === 1 ? 'word' : 'words'}.` : '';
  return others.some((o) => letters(o) !== letters(right)) && letters(right) > 1 ? `It has ${letters(right)} letters.` : '';
}
export const helpUsed = (play: MiniPlay, h: Help) => Object.values(play.a).some((m) => (m.s ?? 0) & HELP[h]);
/** The helps to show with this question. aloud: there are other people to ask. One that can't help here isn't there, unless it was used already. */
export function helpsFor(c: Ctx, aloud: boolean): { k: Help; name: string; used: boolean }[] {
  if (c.game.game !== 'ladder') return [];
  const q = quizNow(c);
  return HELPS.flatMap(([k, name]) => { const used = helpUsed(c.play, k), can = k === 'half' ? q.options.length > 2 : k === 'ask' ? aloud : !!clueFor(q.options, q.right, q.gone); return used || can ? [{ k, name, used }] : []; });
}
/** Hands counted for each answer, in the order the answers stand in. */
export const handsOf = (k: MiniMark, n: number) => Array.from({ length: n }, (_, i) => Math.max(0, Math.min(99, k.g?.[i] ?? 0)));

// Double up ---------------------------------------------------------------------------------------

/** What everybody starts with, and what a question is worth when it comes back. */
export const FIRST = 100, AGAIN = 100;
export type Pile = { /** How many times it has changed. */ n: number; pile: number; best: number };
/** The coins now: whichever answer changed them last says what they are. An older go may have some that were put away: they count too. */
export function pileOf(play: MiniPlay): Pile {
  const [n, pile, best, kept = 0] = Object.values(play.a).reduce<number[]>((a, m) => (m.z && m.z[0] > a[0] ? m.z : a), [0, FIRST, 0, 0]);
  return { n, pile: kept ? kept + (pile > FIRST ? pile : 0) : pile, best };
}
/** What a go of Double up was worth: the coins at its end. In an older go they could be lost, and there the most there were counts. */
export const worthOf = (play: MiniPlay) => { const p = pileOf(play); return Math.max(p.best, p.pile > FIRST ? p.pile : 0); };
/** What a teacher who answers the same questions as one learner did, in `tv`: 2 right, 1 right when the question came back, 0 not. */
const didAll = (play: MiniPlay) => (play.tv ?? '').split('');
/** The teacher's own go of Top prize: a mistake ends it, and the learner goes on. */
export function teacherClimb(game: MiniGame, play: MiniPlay): { done: number; money: number; out: boolean } {
  const did = didAll(play), prizes = prizesFor(linesOf(game, play).length), end = did.indexOf('0'), done = Math.min(prizes.length, end < 0 ? did.length : end), safe = safeFor(prizes.length).filter((i) => i < done).pop();
  return { done, out: end >= 0, money: end >= 0 ? (safe === undefined ? 0 : prizes[safe]) : done ? prizes[done - 1] : 0 };
}
export const teacherPile = (play: MiniPlay) => didAll(play).reduce((n, d) => (d === '2' ? n * 2 : d === '1' ? n + AGAIN : n), FIRST);
export const teacherWorth = (play: MiniPlay) => { const n = teacherPile(play); return n > FIRST ? n : 0; };
/** Whether this screen is the teacher's in a game with one learner, so it shows the teacher's own coins. */
export const teachersOwn = (c: Pick<Ctx, 'people' | 'me'>) => pairOf(c.people)?.teacher.id === c.me;
export const moneyOf = (game: MiniGame, play: MiniPlay) => (game.game === 'ladder' ? climbOf(game, play).money : worthOf(play));
/** Whether the teacher's last answer was right. */
export const teacherRight = (play: MiniPlay) => /[12]$/.test(play.tv ?? '');
export type CoinsNow = { pile: number; got: boolean; /** The question has come back. */ again: boolean; /** What there was before a right answer. */ before: number; /** What a right answer brings. */ gain: number };
/** The coins of whoever looks, at this moment of Double up. */
export function coinsNow(c: Ctx): CoinsNow {
  const own = teachersOwn(c), k = markOf(c.play, c.i), pile = own ? teacherPile(c.play) : pileOf(c.play).pile, got = c.ended && (own ? teacherRight(c.play) : !!k.r), again = (k.n ?? 0) > (c.ended && !k.r ? 1 : 0), before = !got ? pile : again ? pile - AGAIN : pile / 2;
  return { pile, got, again, before, gain: again ? AGAIN : before };
}

// What somebody does ------------------------------------------------------------------------------

/** Everybody who chooses. A teacher who looks in only counts when nobody else is there. */
export const choosers = players;
export const chooseTogether = (c: Ctx) => !alone(c.people);
function judge(c: Ctx, said: string): MiniPlay {
  const q = quizNow(c), ok = said === q.right;
  if (!q.options.some((o) => o.w === said) || q.gone.includes(said)) return c.play;
  if (c.game.game === 'ladder') return ok ? answerRight(c.game, c.play, c.i, c.g, c.me) : lostTurn(c.game, c.play, c.i, said, c.g, c.me);
  const p = pileOf(c.play), from = Math.round(c.from * 10) / 10, pile = p.pile + ((markOf(c.play, c.i).n ?? 0) > 0 ? AGAIN : p.pile);
  return ok ? answerRight(c.game, noted(c.play, c.i, { z: [p.n + 1, pile, Math.max(p.best, pile), 0], f: from }, c.g), c.i, c.g, c.me) : askedLater(c.game, c.play, c.i, said, c.g, from, c.me);
}
const settle = (c: Ctx): MiniPlay => {
  const two = pairOf(c.people);
  if (two && !c.ended) {
    // Both have chosen: the learner's answer is the answer, and the teacher's only counts for the teacher.
    const k = markOf(c.play, c.i), [mine] = votesOf(k, [two.learner]), [theirs] = votesOf(k, [two.teacher]), out = c.game.game === 'ladder' && teacherClimb(c.game, c.play).out;
    if (!mine || (!theirs && !out)) return c.play;
    const play = noted(c.play, c.i, { k: (k.k ?? 0) + 1 }, c.g), did = !out && theirs.c.slice(2) === quizNow(c).right ? ((k.n ?? 0) > 0 && c.game.game === 'double' ? '1' : '2') : '0';
    return judge({ ...c, me: two.learner.id, play: out ? play : { ...play, tv: (c.play.tv ?? '') + did } }, mine.c.slice(2));
  }
  const k = markOf(c.play, c.i), say = !c.ended ? agreed(k, choosers(c.people)) : null; // alone: what they chose before the other player left
  return say === null ? c.play : judge({ ...c, play: noted(c.play, c.i, { k: (k.k ?? 0) + 1 }, c.g) }, say.slice(2));
};
/** a:answer · help:half, help:ask, help:clue · hands:which:how many */
export function quizReply(c: Ctx, v: string): MiniPlay {
  if (c.ended) return c.play;
  const k = markOf(c.play, c.i), teacher = teachersOwn(c);
  // The helps are the learner's to use.
  if (teacher && (!v.startsWith('a:') || (c.game.game === 'ladder' && teacherClimb(c.game, c.play).out))) return c.play;
  if (v.startsWith('a:')) {
    if (c.g - c.from < SETTLE) return c.play;
    if (!chooseTogether(c)) return judge(c, v.slice(2));
    const q = quizNow(c); if (!q.options.some((o) => o.w === v.slice(2)) || q.gone.includes(v.slice(2))) return c.play;
    return settle({ ...c, play: noted(c.play, c.i, { v: { ...k.v, [c.me]: { k: k.k ?? 0, c: v } } }, c.g) });
  }
  if (v.startsWith('help:') && c.game.game === 'ladder') {
    const h = v.slice(5) as Help; if (!HELP[h] || helpUsed(c.play, h)) return c.play;
    const q = quizNow(c); if ((h === 'half' && q.options.length < 3) || (h === 'clue' && !clueFor(q.options, q.right, q.gone))) return c.play;
    return noted(c.play, c.i, { s: (k.s ?? 0) | HELP[h] }, c.g);
  }
  if (v.startsWith('hands:') && (k.s ?? 0) & HELP.ask) {
    const [, i, n] = v.split(':').map(Number), all = handsOf(k, MOST_ANSWERS); if (!(i in all)) return c.play;
    all[i] = Math.max(0, Math.min(99, n || 0)); return noted(c.play, c.i, { g: all }, c.g);
  }
  return c.play;
}
/** What happens by itself: a wrong answer ends a go of Top prize, and somebody who left may have been the last who didn't agree. */
export function quizAuto(c: Ctx): MiniPlay {
  if (c.game.game === 'ladder' && !c.play.d && Object.values(c.play.a).some((m) => m.x)) return { ...c.play, d: 1 };
  return settle(c);
}
/** What has been chosen, for this screen: where two play against each other, only its own. */
export const choicesNow = (c: Ctx) => { const mate = mateOf(c.people, c.me); return chooseTogether(c) && !c.ended ? votesOf(markOf(c.play, c.i), mate ? c.people.filter((p) => p.id === c.me) : choosers(c.people)) : []; };
/** Whether the other player has chosen. */
export const mateChose = (c: Ctx) => { const mate = mateOf(c.people, c.me); return !!mate && !c.ended && votesOf(markOf(c.play, c.i), [mate]).length > 0; };

/** One question of the go. */
export const quizAt = (game: MiniGame, play: MiniPlay, i: number) => linesOf(game, play)[i];
