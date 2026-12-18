// Scored questionnaires (4.18): answers carry points, and the total falls in a score range with a name
// and a description, the learner's profile. Personal answers are never right or wrong, so nothing here
// marks an answer: there is only a total and what it means.
// Pure logic, shared by the editor, the learner view, the teacher's results, print, import and the tests.
// No React or Firebase here.
import type { SurveyAnswer, SurveyQ } from './survey';

export const FACES = ['Very unhappy', 'Unhappy', 'OK', 'Happy', 'Very happy'];
export const THUMBS = ['Thumbs down', 'Not sure', 'Thumbs up'];

/** The choices a learner sees for a question, in order. An answer is the place of a choice in this list. */
export function optionsOf(q: SurveyQ): string[] {
  if (q.type === 'scale') return Array.from({ length: q.max ?? 5 }, (_, i) => String(i + 1));
  if (q.type === 'emoji') return FACES;
  if (q.type === 'thumbs') return THUMBS;
  return (q.options ?? []).filter((o) => o.trim());
}

/** A score range and what it means: "5 to 8: The free spirit. You decide on the day…" */
export type SurveyProfile = { id: string; from: number; to: number; name: string; text: string };
export type ScoreBounds = { min: number; max: number };

export const POINTS = { min: -99, max: 99 } as const;
export const MAX_PROFILES = 8;
const SCORED_TYPES = ['scale', 'emoji', 'thumbs', 'single', 'multi'];
/** Rankings and open answers have no points. */
export const isScoredType = (type: string) => SCORED_TYPES.includes(type);
export const isScored = (attrs: { mode?: unknown } | null | undefined) => attrs?.mode === 'scored';

const whole = (v: unknown, fallback: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(POINTS.min * 100, Math.min(POINTS.max * 100, Math.round(n))) : fallback;
};
/** Points until the teacher changes them: 1, 2, 3… in order; each tick in “several choices” counts 1. */
export const standardPoints = (q: Pick<SurveyQ, 'type'>, i: number) => (q.type === 'multi' ? 1 : i + 1);
/** The points for the choice at this place in the teacher's own list (blank options included). */
export function pointAt(q: SurveyQ, i: number): number {
  const p = q.points?.[i];
  return typeof p === 'number' && Number.isFinite(p) ? Math.max(POINTS.min, Math.min(POINTS.max, Math.round(p))) : standardPoints(q, i);
}
/** Points for each choice a learner sees, in the same order as optionsOf(q). */
export function pointsOf(q: SurveyQ): number[] {
  if (!isScoredType(q.type)) return [];
  // A blank option is not shown to learners, so its points go with it.
  if (q.type === 'single' || q.type === 'multi') return (q.options ?? []).map((o, i) => ({ o, p: pointAt(q, i) })).filter((x) => x.o.trim()).map((x) => x.p);
  return optionsOf(q).map((_, i) => pointAt(q, i));
}

/** The points one answer earns. Null when the question has no points or has not been answered. */
export function questionScore(q: SurveyQ, answer: SurveyAnswer | undefined): number | null {
  if (!isScoredType(q.type)) return null;
  const pts = pointsOf(q);
  if (q.type === 'multi') {
    // Ticking nothing is an answer too: it earns nothing.
    const picked = Array.isArray(answer) ? answer : typeof answer === 'number' ? [answer] : [];
    return [...new Set(picked)].reduce<number>((sum, i) => sum + (pts[i] ?? 0), 0);
  }
  return typeof answer === 'number' && pts[answer] !== undefined ? pts[answer] : null;
}

/** The total, and whether every question with points has an answer (“several choices” may be left empty). */
export function surveyScore(questions: SurveyQ[], answers: Record<string, SurveyAnswer> | null | undefined): { score: number; complete: boolean; missing: number } {
  let score = 0, missing = 0;
  for (const q of questions) {
    if (!isScoredType(q.type)) continue;
    const got = questionScore(q, answers?.[q.id]);
    if (got === null) missing++;
    else score += got;
  }
  return { score, complete: missing === 0, missing };
}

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

/** Saved ranges, tidied: whole numbers, lowest first within a range, never more than eight. */
export function cleanProfiles(raw: unknown): SurveyProfile[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((p) => p && typeof p === 'object').slice(0, MAX_PROFILES).map((p, i) => {
    const r = p as Record<string, unknown>, a = whole(r.from, 0), b = whole(r.to, a);
    return { id: String(r.id || `r${i + 1}`), from: Math.min(a, b), to: Math.max(a, b), name: String(r.name ?? ''), text: String(r.text ?? '') };
  });
}
/** The range a total falls in: the first one that holds it. Null when none does. */
export const profileFor = (profiles: readonly SurveyProfile[], score: number): SurveyProfile | null => profiles.find((p) => score >= Math.min(p.from, p.to) && score <= Math.max(p.from, p.to)) ?? null;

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

/** How many learners fall in each range, for the teacher. Totals outside every range are counted apart. */
export function profileCounts(profiles: readonly SurveyProfile[], scores: readonly number[]): { counts: number[]; none: number; mean: number | null } {
  const counts = profiles.map(() => 0);
  let none = 0;
  for (const s of scores) { const p = profileFor(profiles, s); if (p) counts[profiles.indexOf(p)]++; else none++; }
  return { counts, none, mean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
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
