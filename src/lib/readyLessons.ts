import { classProfile } from '../../functions/messaging/class-rules.js';
import { classFit, sizeOf, isChecked, type FitClass, type HubSuits } from '../resourceHub/classFit';
import { LEVELS, levelsCovered } from '../resourceHub/hubSearch';

// Which ready lessons a class with no lesson yet is offered: at its level or the nearest to it, and right for its ages.
// Fewer than three when fewer suit it. No Firebase here, so it is tested in Node (test/ready-lessons.test.mjs).

export type Ready = { level: string; suits?: HubSuits | null; /** How learners work: “Pairs”, “Small groups, Mingle”. */ interaction?: string };

const at = (level?: string) => levelsCovered(level ?? '').map((l) => LEVELS.indexOf(l as (typeof LEVELS)[number]));
/** Levels from the class to the lesson: 0 at its level, 1 a level higher, -1 a level lower. */
function steps(level: string, cls?: string): number {
  // Pre-A1 is a level of its own, under A1.
  const have = at(level), want = cls === 'Pre-A1' ? [-1] : at(cls);
  if (!have.length || !want.length) return 0;
  const up = Math.min(...have) - Math.max(...want), down = Math.min(...want) - Math.max(...have);
  return up > 0 ? up : down > 0 ? -down : 0;
}
export const forChildren = (cls: FitClass) => classProfile(cls)?.ageGroup === 'Young learners';

/** Children are only offered what somebody has checked is right for them. A lesson for a crowd isn't offered to one learner. */
function suits(x: Ready, cls: FitClass) {
  if (forChildren(cls) && !isChecked(x.suits)) return false;
  if (sizeOf(cls.learnerCount) === 'one' && x.interaction && !/pairs|individual/i.test(x.interaction)) return false;
  const far = steps(x.level, cls.level);
  return far <= 1 && far >= -2 && classFit({ level: '', suits: x.suits }, cls).fit === 'yes';
}
/** The nearest to the class's level first; at the same distance, in the order given. */
export const pickReady = <T extends Ready>(list: T[], cls: FitClass, n = 3): T[] =>
  list.filter((x) => suits(x, cls)).sort((a, b) => Math.abs(steps(a.level, cls.level)) - Math.abs(steps(b.level, cls.level))).slice(0, n);

/** Whether any of them is at the class’s own level. A class with no level, or a mixed one, has none to miss. */
export const atItsLevel = (list: Ready[], cls: FitClass) => list.some((x) => steps(x.level, cls.level) === 0) || !steps('A1', cls.level) && !steps('C2', cls.level);

/** How Resource Hub activities have their level written. */
const WRITTEN = ['A1', 'A2', 'A2–B1', 'A2/B1', 'A2-B1', 'B1', 'B1–B2', 'B1/B2', 'B1-B2', 'B2', 'B2–C1', 'C1', 'C2'];
/** The levels to ask the Hub for, nearest first. A class with no level, or a mixed one, takes any. */
export function levelsToAsk(cls: FitClass): string[][] {
  const near = (d: number) => WRITTEN.filter((l) => { const s = steps(l, cls.level); return Math.abs(s) === d && s <= 1; });
  return [near(0), near(1), near(2)].filter((x) => x.length);
}
