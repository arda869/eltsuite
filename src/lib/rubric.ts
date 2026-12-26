// Marking scales for long answers.
import { markOutOf, wholeMark, type TaskGuide } from '../../functions/ai/guides.js';

export type Criterion = { name: string; max: number };
export const CAMBRIDGE: Criterion[] = [
  { name: 'Content', max: 5 },
  { name: 'Communicative achievement', max: 5 },
  { name: 'Organisation', max: 5 },
  { name: 'Language', max: 5 },
];
export const GENRES = ['essay', 'article', 'email', 'letter', 'report', 'review', 'story', 'proposal'];
export const genreLabel = (g?: string) => (g ? g[0].toUpperCase() + g.slice(1) : '');

// The criteria a long answer is marked on, or null for a single mark.
export function criteriaOf(a: { rubric?: string; criteria?: Criterion[] } | undefined): Criterion[] | null {
  if (!a?.rubric || a.rubric === 'none') return null;
  if (a.rubric === 'cambridge') return CAMBRIDGE;
  const c = (a.criteria ?? []).filter((x) => x.name?.trim());
  return c.length ? c : null;
}
export const maxOf = (c: Criterion[]) => c.reduce((s, x) => s + (x.max || 0), 0);
/** What a long answer is marked out of: its criteria together, or its points. */
type Marked = { rubric?: string; criteria?: Criterion[]; points?: unknown; getsBack?: { kind?: string; guide?: TaskGuide | null } | null } | undefined;
/** The guide a long answer is marked with, when its teacher chose one. */
export const guideOf = (a: Marked): TaskGuide | null => (a?.getsBack?.kind === 'mark' && a.getsBack.guide?.criteria?.length ? a.getsBack.guide : null);
export const outOf = (a: Marked): number => { const g = guideOf(a), c = criteriaOf(a); if (g) return markOutOf(g); return (c && maxOf(c)) || Number(a?.points) || 5; };

/** The mark for all the criteria so far: added up, or, for bands, their average once each one has a band. */
export function scoreOf(a: Marked, crit: Record<string, number | null>): number | null {
  const g = guideOf(a);
  if (g) return wholeMark(g, crit);
  const given = (criteriaOf(a) ?? []).map((c) => crit[c.name]).filter((v): v is number => typeof v === 'number');
  return given.length ? given.reduce((n, v) => n + v, 0) : null;
}

// A mark as it is typed: “3.5”, or “3,5” as many teachers write it. No more than the marks there are, one
// decimal place or two. Nothing typed yet, or only a point, is no mark.
export function markFrom(typed: string, out: number): number | null {
  const [whole, ...rest] = typed.replace(/,/g, '.').replace(/[^0-9.]/g, '').split('.');
  if (!whole && !rest.join('')) return null;
  return Math.min(out, Number(`${whole || 0}.${rest.join('').slice(0, 2) || 0}`));
}
/** What the mark box shows: the words being typed while they mean the mark, else the mark. */
export const markShown = (typed: string, score: number | null, out: number) => (typed && markFrom(typed, out) === score && (score === null || Number(typed.replace(/,/g, '.')) <= out) ? typed : score === null ? '' : String(score));
