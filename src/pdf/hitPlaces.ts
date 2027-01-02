import type { Hit } from './pdfSearch';

// The words of a search, and where on the page each match stands. No screen, so it is tested by itself.

export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

/** Where each match on a page is in the words that stand on it. The words read from a scan can have one that was too
 *  unsure to get a place: then `at` is null, and `near` is the words beside it. */
export function placesOf(hits: Pick<Hit, 'line'>[], text: string, q: string): { at: number | null; near: number | null }[] {
  const all: number[] = [];
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) all.push(i);
  if (all.length === hits.length) return all.map((at) => ({ at, near: null }));
  const tight = (s: string) => fold(s).replace(/[\s…]/g, ''), words = (s: string) => fold(s).replace(/…/g, '').split(/\s+/).filter(Boolean);
  let next = 0;
  return hits.map(({ line }) => {
    const b = tight(line.before).slice(-5), a = tight(line.after).slice(0, 5);
    for (let k = next; k < all.length; k++) {
      const before = tight(text.slice(Math.max(0, all[k] - 20), all[k])), after = tight(text.slice(all[k] + q.length, all[k] + q.length + 20));
      if ((b.length > 2 && before.endsWith(b)) || (a.length > 2 && after.startsWith(a)) || (!b && !before) || (!a && !after)) { next = k + 1; return { at: all[k], near: null }; }
    }
    // Two words in a row after it, or before it, say which line it is on.
    const then = words(line.after).slice(/^\s/.test(line.after) ? 0 : 1, 4), first = words(line.before).slice(-4, /\s$/.test(line.before) ? undefined : -1);
    for (const [run, end] of [[then.slice(0, 2), false], [first.slice(-2), true], [then.slice(0, 1), false], [first.slice(-1), true]] as const) {
      const i = run.length && run.join('').length > 2 ? text.indexOf(run.join(' ')) : -1;
      if (i >= 0) return { at: null, near: end ? i + run.join(' ').length - 1 : i };
    }
    return { at: null, near: null };
  });
}
