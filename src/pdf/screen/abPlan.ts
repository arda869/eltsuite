import { turnNote, type Step } from '../pagePlan';

// Learner A and Learner B copies: a page, or a part of one, that only one of them gets.
export type Who = 'a' | 'b';
export type AbPart = { id: string; page: number; who: Who; x: number; y: number; w: number; h: number }; // shares of the page as shown
export type Ab = { parts: AbPart[]; pages?: Record<string, Who | 'both'> };
export const learnerName = (w: Who) => (w === 'a' ? 'Learner A' : 'Learner B');

// Whose page it is: what the teacher chose, or what its title says (“Learner A”).
export function pageFor(n: number, ab: Ab | undefined, titles: Record<number, string>): Who | 'both' {
  const m = /^\W*(?:learner|student|partner|pupil)\s+([ab])\b(?!\s*(?:and|&|\/|\+))/i.exec(titles[n] ?? '');
  return ab?.pages?.[n] ?? (m ? (m[1].toLowerCase() as Who) : 'both');
}
// The pages one learner gets, and what is taken out of them.
export function shareOf(who: Who, ab: Ab | undefined, titles: Record<number, string>, pages: number[]): { keep: number[]; hide: Record<number, AbPart[]> } {
  const keep = pages.filter((n) => { const f = pageFor(n, ab, titles); return f === 'both' || f === who; }), hide: Record<number, AbPart[]> = {};
  // On a page that is all theirs, a part marked for the other is still the other's.
  for (const p of ab?.parts ?? []) if (p.who !== who && keep.includes(p.page)) (hide[p.page] ??= []).push(p);
  return { keep, hide };
}
export const anyAb = (ab: Ab | undefined, titles: Record<number, string>, count: number) => !!ab?.parts.length || Array.from({ length: count }, (_, i) => i).some((i) => pageFor(i, ab, titles) !== 'both');
// When the pages change, the marks go with them.
export function moveAb(ab: Ab, step: Step, twins: { from: number; to: number }[]): Ab {
  const to = (n: number) => [...(typeof step.map[n] === 'number' ? [step.map[n] as number] : []), ...twins.filter((t) => t.from === n).map((t) => t.to)];
  const parts = ab.parts.flatMap((p) => to(p.page).map((page, k) => ({ ...p, ...(step.turn?.[p.page] ? (turnNote('pdfMark', p, step.turn[p.page]) as Partial<AbPart>) : {}), page, ...(k ? { id: p.id + '-' + page } : {}) })));
  const pages = Object.fromEntries(Object.entries(ab.pages ?? {}).flatMap(([n, w]) => to(+n).map((p) => [p, w])));
  return { parts, ...(Object.keys(pages).length ? { pages } : {}) };
}
