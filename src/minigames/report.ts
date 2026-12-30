import { kindOf } from './kinds';
import type { MiniGame } from './model';
import { hasFinished, hasPlayed, playFrom, rightCount, rowsOf, scoreOf, wordsOf, type MiniPlay } from './rules';

/** “3 rounds”. */
export const many = (n: number, [one, more]: [string, string]) => `${n} ${n === 1 ? one : more}`;
/** “5 of 8 · 90 points”: how far they are and what they have. */
export function miniProgress(game: MiniGame, play: MiniPlay | null): string {
  if (!play || !hasPlayed({ mini: play })) return '';
  const n = scoreOf(play, game), { talk, noun, progress } = kindOf(game.game);
  // The teacher's questions, where they took turns with one learner, are not the learner's.
  const asked = wordsOf(game).length - rowsOf(game, play).filter((r) => r.theirs).length;
  if (progress) return `${play.d ? 'Finished: ' : ''}${progress(game, play)}`;
  // People talk and nothing is right or wrong: how far they are, and how often it went round.
  if (talk) return `${play.d ? 'Finished: ' : ''}${rightCount(play)} of ${many(wordsOf(game).length, noun)} · ${many(rowsOf(game, play).reduce((s, r) => s + r.placed, 0), talk)}`;
  return `${play.d ? 'Finished: ' : ''}${rightCount(play)} of ${asked} right · ${n} ${n === 1 ? 'point' : 'points'}`;
}

/** A game's score in a few words, for a table of results: “40 points”, or “1 of 10” for a game that isn't played for points.
 * '' when it has none. It is never a mark. */
export function gameScore(game: MiniGame, response: unknown): string {
  const play = playFrom(response), kind = kindOf(game.game);
  if (!play || !hasPlayed(response) || kind.talk) return '';
  if (kind.progress) return `${rightCount(play)} of ${kind.card ? wordsOf(game, play).length : Object.values(play.a).filter((m) => (m.r || m.x) && !m.c).length}`;
  const n = !play.d && play.bs !== undefined ? play.bs : scoreOf(play, game);
  return `${n} ${n === 1 ? 'point' : 'points'}`;
}

// How a game went for a class, for the teacher's Reports: how far each learner got, and the words that were hard for most.

export type GameLine = { id: string; name: string; says: string; missed: string[] };
/** `said`: each learner with the answer kept for this game, if there is one. */
export function gameReport(game: MiniGame, said: { id: string; name: string; response: unknown }[]): { lines: GameLine[]; hard: { word: string; n: number }[] } {
  const talk = !!kindOf(game.game).talk, hard = new Map<string, number>();
  const lines = said.map(({ id, name, response }) => {
    const play = playFrom(response), done = hasFinished(response), says = miniProgress(game, play);
    // Only what was answered: a word they haven't reached was not missed.
    const missed = talk || !play ? [] : [...new Set(rowsOf(game, play).filter((r) => !r.theirs && (r.state === 'wrong' || (r.state === 'right' && r.tries > 1))).map((r) => r.word))];
    missed.forEach((w) => hard.set(w, (hard.get(w) ?? 0) + 1));
    const best = play && !play.d && play.bs !== undefined ? `Best score: ${play.bs} ${play.bs === 1 ? 'point' : 'points'}` : '';
    return { id, name, says: best || (says ? (done ? says : `Started: ${says}`) : 'Not played yet'), missed };
  });
  return { lines, hard: [...hard].map(([word, n]) => ({ word, n })).sort((a, b) => b.n - a.n).slice(0, 8) };
}
