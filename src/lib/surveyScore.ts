// Scored questionnaires (4.18): answers carry points, and the total falls in a score range with a name
// and a description, the learner's profile. Personal answers are never right or wrong, so nothing here
// marks an answer: there is only a total and what it means.
// Pure logic, shared by the editor, the learner view, the teacher's results, print, import and the tests.
// No React or Firebase here.
// Points, totals and choices are the one model of a survey, shared with the Surveys app and our server
// (functions/surveys/model.js). What is here is the wording for a questionnaire in a lesson and on paper.
import { FACES, MAX_PROFILES, POINTS, cleanProfiles, isScoredType, optionsOf as shownOptions, pointAt, pointsOf, profileCounts, profileFor, questionScore, standardPoints, surveyScore, type SurveyProfile, type SurveyQ } from '../../functions/surveys/model.js';
/** A class survey in a lesson says what its thumbs are; the Surveys app says what they mean. */
export const THUMBS = ['Thumbs down', 'Not sure', 'Thumbs up'];
export const optionsOf = (q: SurveyQ): string[] => (q.type === 'thumbs' ? THUMBS : shownOptions(q));
export { FACES, MAX_PROFILES, POINTS, cleanProfiles, isScoredType, pointAt, pointsOf, profileCounts, profileFor, questionScore, standardPoints, surveyScore };
/** A score range and what it means: "5 to 8: The free spirit. You decide on the day…" */
export type { SurveyProfile };
export type ScoreBounds = { min: number; max: number };
export const isScored = (attrs: { mode?: unknown } | null | undefined) => attrs?.mode === 'scored';

/** The lowest and highest totals a learner can reach. */
export function scoreBounds(questions: SurveyQ[]): ScoreBounds {
  let min = 0, max = 0;
  for (const q of questions) {
    const pts = pointsOf(q);
    if (!pts.length) continue;
    if (q.type === 'multi') { min += pts.filter((p) => p < 0).reduce((a, b) => a + b, 0); max += pts.filter((p) => p > 0).reduce((a, b) => a + b, 0); }
    else { min += Math.min(...pts); max += Math.max(...pts); }
  }
  return { min, max };
}

const span = (a: number, b: number) => (a === b ? `a score of ${a}` : `scores from ${a} to ${b}`);
/** What a teacher should fix before learners answer: totals with no range, and totals in two ranges. */
export function profileIssues(profiles: readonly SurveyProfile[], bounds: ScoreBounds): string[] {
  if (!profiles.length) return [];
  const out: string[] = [];
  // Walk every possible total and group the ones no range holds, and the ones two ranges hold.
  const runs: { kind: number; from: number; to: number }[] = [];
  for (let s = bounds.min; s <= bounds.max; s++) {
    const kind = Math.min(2, profiles.filter((p) => s >= p.from && s <= p.to).length), last = runs[runs.length - 1];
    if (last && last.kind === kind) last.to = s;
    else runs.push({ kind, from: s, to: s });
  }
  for (const r of runs) {
    if (r.kind === 0) out.push(`No range covers ${span(r.from, r.to)}.`);
    if (r.kind === 2) out.push(`Two ranges cover ${span(r.from, r.to)}. Learners get the first one.`);
  }
  profiles.forEach((p, i) => { if (!p.name.trim()) out.push(`Name range ${i + 1}, for example “The planner”.`); });
  return out;
}

/** Share every possible total between the ranges, in order, as evenly as they divide. Names and descriptions stay. */
export function spreadProfiles(profiles: readonly SurveyProfile[], bounds: ScoreBounds): SurveyProfile[] {
  const n = profiles.length, total = bounds.max - bounds.min + 1;
  if (!n || total < 1) return [...profiles];
  let from = bounds.min;
  return profiles.map((p, i) => {
    const size = Math.max(1, Math.floor(total / n) + (i < total % n ? 1 : 0));
    const to = i === n - 1 ? Math.max(bounds.max, from) : Math.min(bounds.max, from + size - 1);
    const next = { ...p, from: Math.min(from, bounds.max), to };
    from = to + 1;
    return next;
  });
}

export const optionLetter = (i: number) => String.fromCharCode(97 + (i % 26));
const pointWord = (p: number) => `${p} ${Math.abs(p) === 1 ? 'point' : 'points'}`;
/**
 * The key learners use on paper to add up their score, one line for each question with points.
 * n is the question's number on the sheet. Choices are named by letter, a scale by its numbers.
 */
export function scoreKey(questions: SurveyQ[]): { n: number; text: string }[] {
  const out: { n: number; text: string }[] = [];
  questions.forEach((q, i) => {
    const pts = pointsOf(q);
    if (!pts.length) return;
    let text: string;
    if (q.type === 'scale') text = pts.every((p, k) => p === k + 1) ? 'Your number is your points.' : pts.map((p, k) => `${k + 1} = ${p}`).join(' · ');
    else if (q.type === 'multi' && pts.every((p) => p === pts[0])) text = `${pointWord(pts[0])} for each tick.`;
    else text = pts.map((p, k) => `${optionLetter(k)} = ${p}`).join(' · ') + (q.type === 'multi' ? ' (add up every tick)' : '');
    out.push({ n: i + 1, text });
  });
  return out;
}
/** “5–8” or “9”. */
export const rangeText = (p: Pick<SurveyProfile, 'from' | 'to'>) => (p.from === p.to ? String(p.from) : `${Math.min(p.from, p.to)}–${Math.max(p.from, p.to)}`);
