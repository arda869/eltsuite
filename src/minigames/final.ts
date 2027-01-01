import type { MiniGame } from './model';
import { hasPlayed, playFrom, scoreOf, type MiniPlay } from './rules';
import { coins } from './prizeKinds'; // after the rules, which need every game's own rules first
import { full } from './prizeRules';

// The final scores of a minigame played in class: every learner's score, or every group's, on every screen. What is
// worked out here is plain, so the teacher's screen, the learners' and the tests agree. FinalScores.tsx draws it, and
// MiniTeach.tsx gives it to each copy of the task.

/** One line: n, who; s, the score; w, the learners in a group; me, the line of whoever reads it; still, not finished yet. */
export type FinalLine = { n: string; s: number; w?: string[]; me?: 1; still?: 1 };
/** What a copy holds. up: on everyone's screen now, or taken away again. t: when that was said (the newest counts). r: the
 * latest play anyone was in then, so it comes by itself again only when everyone has played again. l: the lines. */
export type MiniFinal = { up: 1 | 0; t: number; r: number; l?: FinalLine[] };

// The score and its unit: the one place to change for a game that is not played for points.
type Unit = { of: (p: MiniPlay, game: MiniGame) => number; /** As it stands in the list. */ show: (n: number) => string; /** In a sentence. */ say: (n: number) => string };
const POINTS: Unit = { of: scoreOf, show: String, say: (n) => `${n} ${n === 1 ? 'point' : 'points'}` };
/** Top prize and Double up are played for coins. */
const COINS: Unit = { of: scoreOf, show: full, say: coins };
export const unitOf = (game: Pick<MiniGame, 'game'>): Unit => (game.game === 'ladder' || game.game === 'double' ? COINS : POINTS);

/** One copy of the task: who works in it, and what they have played. here: somebody is in it now. */
export type FinalEntry = { copy: string; name: string; /** The learners of a group. */ who?: string[]; answer: unknown; here: boolean };
type Played = { copy: string; line: FinalLine; go: number };
/** Everyone who has started, best first. A score that has been finished once counts until a better one: playing again
 * never takes it away. */
export function finalLines(game: MiniGame, all: FinalEntry[]): Played[] {
  const unit = unitOf(game);
  return all.flatMap((e): Played[] => {
    const p = playFrom(e.answer);
    if (!p || !hasPlayed(e.answer)) return [];
    const before = p.bs, now = unit.of(p, game), done = !!p.d || before !== undefined;
    return [{ copy: e.copy, go: p.d ? p.go : p.go - 1, line: { n: e.name, s: before === undefined ? now : p.d ? Math.max(before, now) : before, ...(e.who?.length ? { w: e.who } : {}), ...(done ? {} : { still: 1 as const }) } }];
  }).sort((a, b) => (a.line.still ?? 0) - (b.line.still ?? 0) || b.line.s - a.line.s || a.line.n.localeCompare(b.line.n, undefined, { numeric: true }));
}

/** Final scores compare learners or groups. With one line there is nobody to compare with, and a teacher who played along is not in
 * them: one learner would come first after losing the game. The game's own result says who won. */
export const compares = (lines: unknown[]) => lines.length > 1;
/** Whether the screen comes by itself now: everyone who is here has finished, since it was last taken away.
 * waiting: learners in this lesson who are not in a copy of the task yet. */
export function allDone(all: FinalEntry[], lines: Played[], waiting: number, last?: MiniFinal | null): boolean {
  const by = new Map(lines.map((l) => [l.copy, l])), here = all.filter((e) => e.here);
  return !waiting && compares(lines) && here.length > 0 && here.every((e) => { const l = by.get(e.copy); return !!l && !l.line.still && l.go > (last?.r ?? 0); });
}
/** The latest play anyone has finished. */
export const latestPlay = (lines: Played[]) => Math.max(0, ...lines.map((l) => l.go));

/** Those with a place, those still playing, and the places: the same score is the same place. */
export function placed(list: FinalLine[]) {
  const done = list.filter((l) => !l.still), rows = done.map((l) => ({ ...l, place: done.filter((o) => o.s > l.s).length + 1 }));
  return { rows, still: list.filter((l) => l.still) };
}
export type Row = ReturnType<typeof placed>['rows'][number];
/** How many of the first stand on the steps: the first three places, four at the most. A tie is never split, and
 * nobody is left as the only one under them. 0: no steps, a list says it better. */
export function onSteps(rows: Pick<Row, 'place'>[]): number {
  const n = rows.length;
  if (n < 2) return n;
  let k = 0;
  for (let i = 1; i <= Math.min(4, n); i++) if (rows[i - 1].place <= 3 && (i === n || rows[i].place !== rows[i - 1].place)) k = i;
  return n - k === 1 && n <= 4 ? n : k;
}
export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
