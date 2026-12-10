// Search on the public Resource Hub (spec C2). Filters always win: a keyword can only narrow what the
// filters allow, never bring back something a filter leaves out. Level codes typed in the search
// (“C2”, “b1”) work as a level, and a range such as “A2–B1” covers every level in it.
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type HubFilterValues = { level: string; aim: string; time: string; online: boolean; interaction: string; prep: string; kind: string };
export type Searchable = { title: string; focus: string; aim?: string; summary: string; level: string; interaction: string; minutes: number; prep: string; mode: string; resourceType?: string };

const STOP = new Set(['the', 'for', 'and', 'with', 'want', 'need', 'that', 'some', 'have', 'activity', 'activities', 'lesson', 'lessons', 'class']);
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every CEFR level a resource covers: “A2–B1” is A2 and B1, “A1–B2” is A1 to B2. */
export function levelsCovered(level: string): string[] {
  const found = (level.toUpperCase().match(/[ABC][12]/g) ?? []).map((l) => LEVELS.indexOf(l as typeof LEVELS[number])).filter((i) => i >= 0);
  if (!found.length) return [];
  const ranged = /[–—-]|\bto\b/i.test(level) && found.length === 2;
  if (ranged) { const [a, b] = [Math.min(...found), Math.max(...found)]; return LEVELS.slice(a, b + 1); }
  return [...new Set(found.map((i) => LEVELS[i]))];
}
/** Level codes typed in the search box. */
export const levelsIn = (query: string) => [...new Set((query.toUpperCase().match(/\b[ABC][12]\b/g) ?? []))];

export function matchesHub(r: Searchable, query: string, f: HubFilterValues): boolean {
  const covered = levelsCovered(r.level);
  // The filters first: each must hold.
  if (f.level && !covered.includes(f.level)) return false;
  const words = plain(`${r.title} ${r.focus} ${r.aim ?? ''} ${r.summary} ${r.interaction} ${r.level}`);
  if (f.aim && !words.includes(plain(f.aim))) return false;
  if (f.time && r.minutes > Number.parseInt(f.time, 10)) return false;
  if (f.online && !(r.mode === 'Face-to-face and online' || r.mode === 'Online only')) return false;
  if (f.interaction && !plain(r.interaction).includes(plain(f.interaction))) return false;
  if (f.prep && r.prep !== f.prep) return false;
  if (f.kind && (f.kind === 'Lessons') !== (r.resourceType === 'lesson')) return false;
  // Then the keywords, which can only narrow further. A typed level must be one the resource covers.
  const typed = levelsIn(query);
  if (typed.length && !typed.some((l) => covered.includes(l))) return false;
  const terms = plain(query.replace(/\b[ABCabc][12]\b/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));
  return terms.every((t) => words.includes(t));
}
