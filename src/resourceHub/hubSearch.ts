// Search on the public Resource Hub (spec C2). Filters always win: a keyword can only narrow what the
// filters allow, never bring back something a filter leaves out. Level codes typed in the search
// (“C2”, “b1”) work as a level, and a range such as “A2–B1” covers every level in it.
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
/** The levels an activity can have, in the order teachers see them. A class can still be C1 or C2. */
export const HUB_LEVELS = ['A1', 'A2', 'A2–B1', 'B1', 'B2'];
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
/** One of the Hub's levels however its range is written (“A2-B1”, “A2/B1”); anything else as it is. */
export const hubLevel = (level: string) => HUB_LEVELS.find((l) => l === level.toUpperCase().replace(/\s/g, '').replace(/[—/-]/g, '–')) ?? level;
/** Whether a resource suits a chosen level. A2 finds everything that covers A2; A2–B1 needs both. */
export const suitsLevel = (level: string, chosen: string) => { const covered = levelsCovered(level); return levelsCovered(chosen).every((l) => covered.includes(l)); };
/** Every level somebody can look for, and those of them that find something (`now`: the one chosen, which stays). */
export const LOOK_LEVELS = [...HUB_LEVELS, 'C1', 'C2'];
export const levelsWith = (items: { level: string }[], now = '') => LOOK_LEVELS.filter((l) => l === now || items.some((x) => suitsLevel(x.level, l)));
/** The level typed in a search: “A2–B1” or “A2/B1” is one level, otherwise the first code. */
export function levelTyped(query: string): string {
  const both = query.match(/\bA2\s*[–—/-]\s*B1\b/i);
  return both ? 'A2–B1' : levelsIn(query)[0] ?? '';
}
/** Level codes typed in the search box. */
export const levelsIn = (query: string) => [...new Set((query.toUpperCase().match(/\b[ABC][12]\b/g) ?? []))];

export function matchesHub(r: Searchable, query: string, f: HubFilterValues): boolean {
  const covered = levelsCovered(r.level);
  // The filters first: each must hold.
  if (f.level && !suitsLevel(r.level, f.level)) return false;
  const words = plain(`${r.title} ${r.focus} ${r.aim ?? ''} ${r.summary} ${r.interaction} ${r.level}`);
  if (f.aim && !words.includes(plain(f.aim))) return false;
  if (f.time && r.minutes > Number.parseInt(f.time, 10)) return false;
  if (f.online && !(r.mode === 'Face-to-face and online' || r.mode === 'Online only')) return false;
  if (f.interaction && !plain(r.interaction).includes(plain(f.interaction))) return false;
  if (f.prep && r.prep !== f.prep) return false;
  if (f.kind && (f.kind === 'Lessons') !== (r.resourceType === 'lesson')) return false;
  // Then the keywords, which can only narrow further. A typed level must be one the resource covers.
  const typed = levelsIn(query);
  if (typed.length && !(levelTyped(query) === 'A2–B1' ? suitsLevel(r.level, 'A2–B1') : typed.some((l) => covered.includes(l)))) return false;
  const terms = plain(query.replace(/\b[ABCabc][12]\b/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));
  return terms.every((t) => words.includes(t));
}

/** What a search says beyond its words: levels, a time limit, “online” and a grouping. Each part
 *  keeps the text it came from, so the page can show it as a chip and take it out again. */
export type Understood = { key: 'level' | 'time' | 'online' | 'grouping'; label: string; text: RegExp; levels?: string[]; minutes?: number; grouping?: string };
const GROUPINGS: [RegExp, string, string][] = [
  [/\bpair[- ]?work\b|\bin pairs\b|\bpairs\b/i, 'Pairs', 'pair'],
  [/\bsmall groups?\b|\bgroups?\b|\bgroup ?work\b/i, 'Small groups', 'group'],
  [/\bwhole[- ]class\b/i, 'Whole class', 'whole class'],
  [/\bteams?\b/i, 'Teams', 'team'],
];
export function understand(query: string): { parts: Understood[]; rest: string } {
  const parts: Understood[] = [];
  const levels = levelsIn(query);
  if (levels.length) parts.push({ key: 'level', label: levels.join(', '), text: /\b[ABCabc][12]\b/g, levels });
  const time = query.match(/\b(\d{1,3})[- ]?(?:minutes?|mins?)\b/i);
  if (time) parts.push({ key: 'time', label: `Up to ${Number(time[1])} min`, text: /\b\d{1,3}[- ]?(?:minutes?|mins?)\b/gi, minutes: Number(time[1]) });
  if (/\bonline\b/i.test(query)) parts.push({ key: 'online', label: 'Works online', text: /\bonline\b/gi });
  const g = GROUPINGS.find(([re]) => re.test(query));
  if (g) parts.push({ key: 'grouping', label: g[1], text: new RegExp(g[0].source, 'gi'), grouping: g[2] });
  let rest = query;
  for (const p of parts) rest = rest.replace(p.text, ' ');
  rest = rest.replace(/\b(a|an|for|in|of|my|our|with|some)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return { parts, rest };
}
/** The query without one understood part. */
export const withoutPart = (query: string, p: Understood) => query.replace(p.text, ' ').replace(/\s+/g, ' ').trim();
