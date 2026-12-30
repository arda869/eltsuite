import { alone, bonusFor, asksFrom, levelOf, type Here } from './classicRules';
import { blocksOf, legOf, linesIn } from './dashRules';
import { kindOf } from './kinds';
import type { MiniGame, MiniKind } from './model';
import { trayNow } from './classicKinds';
import { FIRST, full, linesOf, mayKeep, moneyOf, prizesFor, safeFor } from './prizeRules';
import { choicesFor, markOf, scoreOf, seedOf, wordsOf, type MiniPlay } from './rules';
import { chance } from './soundRules';

// “Play against the computer”, for every minigame but two. Noughts and crosses has a player who takes turns (classicRules.ts), and Hot potato
// is said aloud and passed round, so it has nobody to play against. In all the others the computer answers the same questions as the
// learner, each once, and has a score of its own. It never touches the learner's question: what it did is only shown when that is over.
//
// What it did is kept in the play as one letter for each question that is over (`vs`), said once, when the question ends. So a reload,
// another screen and a downloaded game all show the same, and nothing that counts the learner's answers ever meets it.

/** Got at once, at the second try, or not at all. */
export type Did = '2' | '1' | '0';
const WITHOUT = new Set<MiniKind>(['noughts', 'potato']);
export const hasRival = (k: MiniKind) => !WITHOUT.has(k);
/** It plays when the teacher wants it and a learner is alone. */
export const rivalPlays = (game: MiniGame, people: Here[]) => !!game.settings.computer && hasRival(game.game) && alone(people);

/** How often it is right at once: easy, fair, hard. In Top prize one mistake ends its go, so it makes fewer. */
const RIGHT = [0.36, 0.55, 0.77], CLIMBS = [0.7, 0.82, 0.92], DOUBLES = [0.52, 0.68, 0.84];
/** How much it slows down when it is ahead, and tries harder when it is behind. On hard it hardly slows down. */
const EASES = [1, 0.8, 0.5];
/** How many questions of this play are over. One that comes back later counts once: the computer answers it the first time. */
export const roundsOver = (play: MiniPlay) => Object.values(play.a).filter((m) => m.t !== undefined).length;
const answered = (play: MiniPlay) => (play.vs ?? '').split('') as Did[];

/** What it does with question number `n`, from the scores before it. */
export function didAt(game: MiniGame, play: MiniPlay, n: number): Did {
  const level = levelOf(game.settings), luck = (what: string) => chance(`${seedOf(play)}:${n}:${what}`);
  if (game.game === 'ladder' || game.game === 'double') return luck('computer') < (game.game === 'ladder' ? CLIMBS : DOUBLES)[level] ? '2' : '0';
  const lead = (rivalScore(game, play) - scoreOf(play, game)) / 20, ease = lead > 1 ? -0.12 * Math.min(3, lead - 1) * EASES[level] : lead < -1 ? 0.07 * Math.min(3, -lead - 1) : 0;
  if (luck('computer') < Math.min(0.96, RIGHT[level] + ease)) return '2';
  return game.settings.lives !== 1 && luck('again') < 0.5 ? '1' : '0';
}
/** The play with an answer of the computer's for each question that is over. `before`: as it was when the last one was asked. */
export function withRival(game: MiniGame, before: MiniPlay, play: MiniPlay): MiniPlay {
  if (!game.settings.computer || !hasRival(game.game)) return play;
  const over = roundsOver(play); let vs = play.vs ?? '';
  const teacher = Object.entries(play.a).some(([i, m]) => m.c && m.t !== undefined && before.a[i]?.t === undefined);
  // A question the teacher had, in a game with one learner: the computer has nothing for it either.
  while (vs.length < over) vs += teacher ? '0' : didAt(game, { ...before, vs }, vs.length);
  return vs === (play.vs ?? '') ? play : { ...play, vs };
}

// What it has -----------------------------------------------------------------------------------------

export type RivalClimb = { done: number; money: number; out: boolean; top: boolean };
/** Its own go of Top prize. */
export function rivalClimb(game: MiniGame, play: MiniPlay): RivalClimb {
  const steps = linesOf(game, play).length, prizes = prizesFor(steps), did = answered(play);
  // When the learner's go is over the computer finishes its own, so stopping early is a real choice.
  if (play.d) while (did.length < steps && !did.includes('0')) did.push(didAt(game, play, did.length));
  const end = did.indexOf('0'), done = Math.min(steps, end < 0 ? did.length : end), safe = safeFor(steps).filter((i) => i < done).pop();
  return { done, out: end >= 0, top: done >= steps, money: end >= 0 ? (safe === undefined ? 0 : prizes[safe]) : done ? prizes[done - 1] : 0 };
}
export type RivalPile = { pile: number; kept: number; best: number; /** It has just put its coins away. */ keeps: number };
/** Its own piles in Double or nothing. Before each question it may keep what it has: the better it is, the longer it dares to wait. */
export function rivalPile(game: MiniGame, play: MiniPlay): RivalPile {
  const p: RivalPile = { pile: FIRST, kept: 0, best: 0, keeps: 0 }, all = linesOf(game, play).length, did = answered(play), dares = [400, 1600, 3200][levelOf(game.settings)];
  for (let n = 0; n <= did.length && n < all; n++) {
    const luck = chance(`${seedOf(play)}:${n}:keeps`); p.keeps = 0;
    if (mayKeep(game) && p.pile > FIRST && (p.pile >= dares ? luck < 0.8 : luck < 0.12 || (n === all - 1 && luck < 0.6))) { p.keeps = p.pile; p.kept += p.pile; p.pile = FIRST; }
    if (n === did.length) break;
    if (did[n] === '0') p.pile = FIRST; else { p.pile *= 2; p.best = Math.max(p.best, p.pile); }
  }
  return p;
}
/** The stars it picks up on the way to a gate in Track dash: some of those that lie there. */
const starsAt = (game: MiniGame, play: MiniPlay, n: number) => Math.round([6, 9, 18][blocksOf(game.settings)] * ([0.2, 0.3, 0.4][levelOf(game.settings)] + chance(`${seedOf(play)}:${n}:stars`) * 0.2));
/** Its score, in what the learner's is counted in. */
export function rivalScore(game: MiniGame, play: MiniPlay): number {
  if (game.game === 'ladder') return rivalClimb(game, play).money;
  if (game.game === 'double') { const p = rivalPile(game, play); return mayKeep(game) ? p.kept + (p.pile > FIRST ? p.pile : 0) : p.best; }
  let run = 0;
  return answered(play).reduce((sum, d, n) => {
    run = d === '2' ? run + 1 : 0;
    return sum + (d === '0' ? 0 : (d === '2' ? 20 : 10) + (game.game === 'track' ? starsAt(game, play, n) : game.game === 'odd' && d === '2' ? bonusFor(run) : 0));
  }, 0);
}

// When it answers -------------------------------------------------------------------------------------

/** Letters somebody reads in a second, without hurrying. */
const READS = 13;
/** Seconds a learner needs to read the question and what there is to choose from. Nothing of the computer's is shown before it. */
export function readingTime(game: MiniGame, play: MiniPlay, i: number): number {
  const kind = kindOf(game.game), it = wordsOf(game, play)[i]; if (!it) return 2;
  const choices = kind.card ? linesOf(game, play)[i]?.w ?? '' : kind.plain === 'choose' ? choicesFor(game, i, kind.choices, seedOf(play)).join(' ') : kind.steps(it).join(' ') || it.w;
  return 1.4 + (kind.ask(it).length + choices.length) / READS;
}
/** How long it thinks about this question, from when it is asked. Building an answer takes it a moment for each part. */
export function rivalTime(game: MiniGame, play: MiniPlay, i: number, from: number): number {
  const level = levelOf(game.settings), luck = chance(`${seedOf(play)}:${i}:pace`), read = readingTime(game, play, i), it = wordsOf(game, play)[i];
  if (game.game === 'track') { const leg = legOf(game, play, linesIn(game, seedOf(play))[i], i, from); return leg.ask + (leg.gate - leg.ask) * (0.7 + luck * 0.25); }
  const starts = game.game === 'missing' ? asksFrom(trayNow(game, seedOf(play), i)) : 0, parts = it ? kindOf(game.game).steps(it).length : 0;
  return starts + read + (1 + luck * 2.4 + parts * 0.75) * [1.4, 1.1, 0.8][level];
}

// What is shown of it -----------------------------------------------------------------------------------

export type Mood = 'thinks' | 'ready' | 'right' | 'later' | 'missed' | 'out';
export type Rival = {
  score: number; /** The same as it is written. */ shown: string; mood: Mood; /** One or two words about what it has just done, or ''. */ says: string;
  /** How much of its answer is built, 0 to 1, in a game where answers are built. */ built: number | null;
  /** How far it is ahead, in points. */ lead: number;
};
const GOT: Partial<Record<MiniKind, string>> = { bridge: 'Bridge built', maze: 'Got there', ladder: 'Up a step', double: 'Doubled', train: 'Right order', sort: 'Right truck', safari: 'Got a photo', drums: 'Right rhythm', echo: 'All of it', bugs: 'Corrected' };
const NOT: Partial<Record<MiniKind, string>> = { bridge: 'Fell in', maze: 'Caught', ladder: 'It’s out', double: 'Lost its pile', train: 'Too late', sort: 'Wrong truck', safari: 'Wrong animal', drums: 'Off the beat', echo: 'Forgot it' };
/** The computer at this moment. null: it doesn't play. */
export function rivalNow(game: MiniGame, play: MiniPlay | null, moment: { i: number; from: number; ended: boolean } | null, g: number, people: Here[]): Rival | null {
  if (!play || !rivalPlays(game, people)) return null;
  const score = rivalScore(game, play), did = answered(play), last = did[did.length - 1], mark = moment ? markOf(play, moment.i) : null;
  const now = { score, shown: full(score), built: null, lead: score - scoreOf(play, game) }, out = game.game === 'ladder' && did.slice(0, moment?.ended ? -1 : undefined).includes('0');
  if (out) return { ...now, mood: 'out', says: 'It’s out' };
  // A question that comes back: it has answered that one already.
  const again = !!moment && !moment.ended && mark!.t !== undefined, came = moment?.ended ? last : undefined, back = !!moment?.ended && (mark!.n ?? 0) + (mark!.k ?? 0) > (mark!.r ? 0 : 1) && !!kindOf(game.game).later;
  if (came && !back) return { ...now, mood: came === '2' ? 'right' : came === '1' ? 'later' : 'missed', says: came === '2' ? GOT[game.game] ?? 'Got it' : came === '1' ? 'Second try' : NOT[game.game] ?? 'Missed it' };
  if (!moment || again || back) return { ...now, mood: 'ready', says: '' };
  const at = g - moment.from, time = rivalTime(game, play, moment.i, moment.from), read = readingTime(game, play, moment.i), parts = kindOf(game.game).steps(wordsOf(game, play)[moment.i]).length, keeps = game.game === 'double' ? rivalPile(game, play).keeps : 0;
  return { ...now, mood: at >= time ? 'ready' : 'thinks', says: keeps ? `Keeps ${full(keeps)}` : at >= time ? 'Ready' : '', built: parts > 1 ? Math.floor(Math.min(1, Math.max(0, (at - read) / (time - read))) * parts) / parts : null };
}

/** How it ended. */
export type Versus = { won: 'you' | 'computer' | 'draw'; title: string; /** Something kind, or ''. */ line: string; you: number; it: number };
export function versusOf(game: MiniGame, play: MiniPlay | null, people: Here[]): Versus | null {
  if (!play || !rivalPlays(game, people)) return null;
  const card = kindOf(game.game).card, you = card ? moneyOf(game, play) : scoreOf(play, game), it = rivalScore(game, play), won = you > it ? 'you' : you < it ? 'computer' : 'draw', close = !card && it - you <= 20;
  const kind = won === 'computer' ? (close ? 'So close. Try again and you might win.' : 'Good try. You can beat the computer next time.') : won === 'draw' && you ? 'You were both as good.' : '';
  // Why it has more than it had a moment ago.
  const went = game.game === 'ladder' && rivalClimb(game, play).done > roundsOver(play) ? 'The computer went on climbing.' : '';
  return { won, you, it, title: won === 'you' ? 'You win' : won === 'draw' ? 'A draw' : 'The computer wins', line: [went, kind].filter(Boolean).join(' ') };
}
/** Both scores, in one sentence. */
export const bothSaid = (v: Pick<Versus, 'you' | 'it'>, coins = false, who = 'the computer') => `You ${full(v.you)}, ${who} ${full(v.it)}${coins ? ' coins' : ''}.`;
