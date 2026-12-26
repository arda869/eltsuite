import type { JSONContent } from '@tiptap/react';

// Two teachers change one task. What each changed since the task they both started from goes together: their own
// questions and paragraphs, the title, the instruction. Where both changed the same one, nothing is decided here:
// both ways of having it are given back, and the teacher chooses (saveTogether.ts, LessonEditor).
// Only type imports, so the rules can be tested in Node.

export type Words = { title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent };
/** The same part, as each of them has it. A part one of them took out is null. */
export type Clash = { mine: string | null; theirs: string | null };
export type Merged = { /** Everything from both, with mine where both changed the same part. */ mine: Words; /** The same with theirs. */ theirs: Words; clash: Clash[] };

const prints = new WeakMap<object, string>();
/** Two parts that say the same have the same print, whatever the order of their settings; an empty one is as good as none. */
export function printOf(v: unknown): string {
  if (!v || typeof v !== 'object') return JSON.stringify(v ?? null);
  const had = prints.get(v);
  if (had) return had;
  const out = Array.isArray(v) ? `[${v.map(printOf).join(',')}]`
    : `{${Object.keys(v).sort().map((k) => [k, printOf((v as Record<string, unknown>)[k])]).filter(([, x]) => x !== 'null' && x !== '{}').map(([k, x]) => `${JSON.stringify(k)}:${x}`).join(',')}}`;
  prints.set(v, out);
  return out;
}
const same = (a: unknown, b: unknown) => printOf(a) === printOf(b);

const idsIn = (n: JSONContent, out: string[] = []): string[] => { if (n.attrs?.id) out.push(String(n.attrs.id)); n.content?.forEach((c) => idsIn(c, out)); return out; };
const SKIP = new Set(['id', 'type', 'kind', 'src', 'url', 'href', 'mediaId', 'display', 'align', 'textAlign', 'width', 'height', 'color', 'mime', 'richWords']);
/** A part in words, for saying which is which. */
export function wordsIn(n: JSONContent | null | undefined): string {
  const said: string[] = [];
  const attrs = (v: unknown) => {
    if (typeof v === 'string') { if (v.trim()) said.push(v.trim()); }
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) attrs(v.filter((x) => x.trim()).join(' / '));
    else if (Array.isArray(v)) v.forEach(attrs);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) attrs(x);
  };
  const walk = (x: JSONContent) => { if (x.text) said.push(x.text); else if (x.attrs) attrs(x.attrs); x.content?.forEach(walk); };
  if (n) walk(n);
  return said.join(' ').replace(/\s+/g, ' ').replace(/ ([.,;:?!])/g, '$1').trim();
}
const pairsOf = (s: string) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2));
/** The same paragraph with words changed, not another one. */
function alike(a: JSONContent, b: JSONContent): boolean {
  if (a.type !== b.type) return false;
  const [x, y] = [wordsIn(a), wordsIn(b)].map((s) => s.toLowerCase());
  if (!x || !y) return x === y;
  const left = pairsOf(x), right = pairsOf(y), all = left.length + right.length;
  let both = 0;
  for (const p of left) { const at = right.indexOf(p); if (at >= 0) { both++; right.splice(at, 1); } }
  return both * 2 >= all * 0.5;
}

/** For each part of the older list, its place in the newer one, or -1 where it was taken out. The order is kept. */
function pair(was: JSONContent[], now: JSONContent[]): number[] {
  const at = was.map(() => -1);
  const go = (a0: number, a1: number, b0: number, b1: number, test: (a: JSONContent, b: JSONContent) => boolean) => {
    const n = a1 - a0, m = b1 - b0;
    if (!n || !m) return;
    if (n * m > 4e6) return;
    const w = m + 1, best = new Uint32Array((n + 1) * w), hit = (i: number, j: number) => test(was[a0 + i], now[b0 + j]);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i * w + j] = Math.max(hit(i, j) ? best[(i + 1) * w + j + 1] + 1 : 0, best[(i + 1) * w + j], best[i * w + j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (hit(i, j) && best[i * w + j] === best[(i + 1) * w + j + 1] + 1) at[a0 + i++] = b0 + j++;
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
      else j++;
    }
  };
  // Between what is paired already, look again with a looser test.
  const between = (test: (a: JSONContent, b: JSONContent) => boolean, only?: (gapA: number, gapB: number) => boolean) => {
    const holes: [number, number, number, number][] = [];
    for (let i = 0, a = 0, b = 0; i <= was.length; i++) if (i === was.length || at[i] >= 0) {
      const to = i === was.length ? now.length : at[i];
      if (i > a && to > b && (!only || only(i - a, to - b))) holes.push([a, i, b, to]);
      a = i + 1; b = to + 1;
    }
    for (const [a0, a1, b0, b1] of holes) go(a0, a1, b0, b1, test);
  };
  let head = 0, endA = was.length, endB = now.length;
  while (head < endA && head < endB && same(was[head], now[head])) at[head] = head++;
  while (endA > head && endB > head && same(was[endA - 1], now[endB - 1])) at[--endA] = --endB;
  const ids = new Map([...was, ...now].map((n) => [n, idsIn(n)]));
  const shareId = (a: JSONContent, b: JSONContent) => a.type === b.type && ids.get(a)!.some((id) => ids.get(b)!.includes(id));
  between(same); between(shareId); between(alike);
  between((a, b) => a.type === b.type && !ids.get(a)!.length && !ids.get(b)!.length, (a, b) => a === b);
  return at;
}

const isEmpty = (n: JSONContent) => n.type === 'paragraph' && !n.content?.length;
const inline = (n: JSONContent) => !!n.content?.some((c) => c.type === 'text') || n.type === 'paragraph' || n.type === 'heading';
/** Whether what is inside a part both changed can go together: a table only with the rows and columns it had. */
function opens(was: JSONContent, mine: JSONContent, theirs: JSONContent): boolean {
  const all = [was, mine, theirs];
  if (all.some((n) => n.type !== was.type || !n.content?.length)) return false;
  if (was.type === 'table') { const size = (n: JSONContent) => n.content!.map((r) => r.content?.length ?? 0).join(); return all.every((n) => size(n) === size(was)); }
  if (all.some(inline)) return all.every((n) => n.content!.length === was.content!.length && n.content!.every((c, i) => c.type === was.content![i].type));
  return true;
}

type Two = { mine: JSONContent[]; theirs: JSONContent[]; clash: { mine: JSONContent | null; theirs: JSONContent | null }[] };
function parts(was: JSONContent[], mine: JSONContent[], theirs: JSONContent[]): Two {
  const out: Two = { mine: [], theirs: [], clash: [] }, put = (...n: JSONContent[]) => { out.mine.push(...n); out.theirs.push(...n); };
  const a = pair(was, mine), b = pair(was, theirs);
  let ia = 0, ib = 0;
  /** What each of them added before this place. */
  const added = (toA: number, toB: number) => {
    const mineNew = mine.slice(ia, toA), theirsNew = theirs.slice(ib, toB).filter((t) => !mineNew.some((m) => same(m, t) || (isEmpty(m) && isEmpty(t))));
    put(...mineNew, ...theirsNew);
  };
  was.forEach((base, i) => {
    const toA = Math.max(ia, a[i]), toB = Math.max(ib, b[i]);
    added(toA, toB); ia = toA; ib = toB;
    const m = a[i] >= 0 ? mine[a[i]] : null, t = b[i] >= 0 ? theirs[b[i]] : null;
    if (m) ia = a[i] + 1;
    if (t) ib = b[i] + 1;
    if (!m && !t) return;
    if (!m || !t) {
      if (same(m ?? t, base)) return; // one took it out and the other left it alone
      if (m) out.mine.push(m); else out.theirs.push(t!);
      out.clash.push({ mine: m, theirs: t });
      return;
    }
    if (same(m, t) || same(t, base)) return put(m);
    if (same(m, base)) return put(t);
    const shell = (n: JSONContent) => ({ type: n.type, attrs: n.attrs, marks: n.marks });
    if (opens(base, m, t) && (same(shell(m), shell(base)) || same(shell(t), shell(base)) || same(shell(m), shell(t)))) {
      const inside = parts(base.content!, m.content!, t.content!), { content: _, ...outside } = same(shell(m), shell(base)) ? t : m;
      out.mine.push({ ...outside, content: inside.mine }); out.theirs.push({ ...outside, content: inside.theirs });
      // The whole sentence says more than the words in it.
      out.clash.push(...(inside.clash.length && inline(base) ? [{ mine: m, theirs: t }] : inside.clash));
      return;
    }
    out.mine.push(m); out.theirs.push(t); out.clash.push({ mine: m, theirs: t });
  });
  added(mine.length, theirs.length);
  return out;
}

/** `was`: the task both started from. `norm`: the content as the editor writes it, so that a setting one of them has
 *  left out isn't a change. */
export function mergeTask(was: Words, mine: Words, theirs: Words, norm: (c: JSONContent) => JSONContent = (c) => c): Merged {
  const clash: Clash[] = [], one = { ...theirs }, two = { ...theirs };
  if (mine.title !== was.title && mine.title !== theirs.title) {
    one.title = mine.title;
    if (theirs.title === was.title) two.title = mine.title; else clash.push({ mine: mine.title, theirs: theirs.title });
  }
  const told = (w: Words) => [w.instructions, w.instrDoc ?? null], take = (to: Words, from: Words) => { to.instructions = from.instructions; to.instrDoc = from.instrDoc ?? null; };
  if (!same(told(mine), told(was)) && !same(told(mine), told(theirs))) {
    take(one, mine);
    if (same(told(theirs), told(was))) take(two, mine); else clash.push({ mine: mine.instructions, theirs: theirs.instructions });
  }
  if (!same(mine.content, theirs.content)) {
    const [w, m, t] = [was, mine, theirs].map((x) => norm(x.content));
    if (same(m, t) || same(m, w)) { /* theirs stands */ }
    else if (same(t, w)) { one.content = mine.content; two.content = mine.content; }
    else {
      const both = parts(w.content ?? [], m.content ?? [], t.content ?? []);
      const twice = (list: JSONContent[]) => { const ids = list.flatMap((n) => idsIn(n)); return new Set(ids).size < ids.length; };
      // The same question moved to two places: one of the two tasks has to be chosen whole.
      if ((twice(both.mine) || twice(both.theirs)) && !twice(m.content ?? []) && !twice(t.content ?? [])) {
        one.content = m; two.content = t; clash.push({ mine: wordsIn(m), theirs: wordsIn(t) });
      } else {
        one.content = { ...t, content: both.mine }; two.content = { ...t, content: both.theirs };
        clash.push(...both.clash.map((c) => ({ mine: c.mine && wordsIn(c.mine), theirs: c.theirs && wordsIn(c.theirs) })));
      }
    }
  }
  return { mine: one, theirs: two, clash };
}

/** The two ways of having one part, short, from a little before where they start to differ. */
export function clashSaid({ mine, theirs }: Clash): { mine: string; theirs: string } {
  let from = 0;
  while (mine && theirs && from < mine.length && mine[from] === theirs[from]) from++;
  const start = from > 40 ? (mine ?? '').lastIndexOf(' ', from - 24) + 1 : 0;
  const said = (s: string | null) => {
    if (s === null) return 'taken out';
    if (!s.trim()) return 'nothing written';
    const cut = s.slice(start), short = cut.length > 90 ? cut.slice(0, 90).replace(/\s+\S*$/, '') + '…' : cut;
    return `“${start ? '…' : ''}${short}”`;
  };
  return { mine: said(mine), theirs: said(theirs) };
}
