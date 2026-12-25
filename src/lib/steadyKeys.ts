import type { JSONContent } from '@tiptap/react';

// While learners work, their teacher can add a line, move one or make a word bold. What is on the page was known by
// its place in the task, so everything after the change was made again: a learner half-way through a word lost the
// cursor, and a recording that was playing stopped. Here each part that holds something a learner does (a question,
// a recording, a game) keeps the key it had, wherever it goes in the same list, and so does the line or table row
// it is in. Everything else is still known by its place.

type Row = { key: string; type?: string; ids: string[]; rows: Row[] };
export type Steady = { rows: Row[]; keys: Map<JSONContent, string> };

const own = (n: JSONContent) => [n.attrs?.id, n.attrs?.pid, n.attrs?.media].filter((x): x is string => typeof x === 'string' && !!x);

/** The key of every part of a task that holds something, given the ones it had before. */
export function steadyKeys(content: JSONContent | null | undefined, before: Steady | null): Steady {
  const keys: Steady['keys'] = new Map(), held = new Map<JSONContent, string[]>();
  const gather = (n: JSONContent): string[] => {
    const ids = [...own(n), ...(n.content ?? []).flatMap(gather)];
    held.set(n, ids);
    return ids;
  };
  const walk = (list: JSONContent[], was: Row[]): Row[] => {
    const at = new Map<string, number>(), taken = new Set<number>(), used = new Set<string>();
    was.forEach((r, i) => r.ids.forEach((id) => { if (!at.has(id)) at.set(id, i); }));
    // The part it shares most with is the same part. Its key is settled before any new one is made.
    const same = list.map((n) => {
      const shared = new Map<number, number>();
      for (const id of held.get(n)!) { const i = at.get(id); if (i !== undefined && !taken.has(i) && was[i].type === n.type) shared.set(i, (shared.get(i) ?? 0) + 1); }
      const best = [...shared].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best !== undefined) { taken.add(best); used.add(was[best].key); }
      return best;
    });
    return list.flatMap((n, i) => {
      const ids = held.get(n)!;
      if (!ids.length) return [];
      const old = same[i] === undefined ? undefined : was[same[i]!];
      let key = old?.key ?? `q:${ids[0]}`;
      if (!old) { while (used.has(key)) key += '+'; used.add(key); }
      keys.set(n, key);
      return [{ key, type: n.type, ids, rows: walk(n.content ?? [], old?.rows ?? []) }];
    });
  };
  if (!content) return { rows: [], keys };
  gather(content);
  return { rows: walk([content], before?.rows ?? []), keys };
}
