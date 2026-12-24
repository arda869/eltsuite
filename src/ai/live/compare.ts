import type { JSONContent } from '@tiptap/react';
import { numberQuestions } from '../../lib/questionNumbers';

// The real difference between two versions of a page, drawn as a teacher would mark it: what went is crossed
// out, what came is written beside it. Nothing here makes a difference up: two equal pages have no steps.

export type CompareStep = { key: string; was: string; now: string; questions: number[] };
export type Compared = { content: JSONContent; steps: CompareStep[]; numberAs: Record<string, { n: number; listed?: boolean; sub?: string }> };

const plain = (n: JSONContent): string => n.type === 'text' ? n.text ?? '' : n.type === 'gap' ? ' ___ ' : (n.content ?? []).map(plain).join(n.type === 'paragraph' ? '' : ' ') + (n.attrs?.options ? ' ' + JSON.stringify(n.attrs.options) : '') + (n.attrs?.data ? ' ' + JSON.stringify(n.attrs.data) : '');
// Two nodes are the same when a learner would see the same: ids are only for us.
const strip = (v: unknown): unknown => Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== 'id' && x !== undefined && x !== null).map(([k, x]) => [k, strip(x)])) : v;
const sig = (v: unknown) => JSON.stringify(strip(v));
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}’']+/gu) ?? [];
function alike(a: JSONContent, b: JSONContent) {
  const x = words(plain(a)), y = new Set(words(plain(b)));
  if (!x.length || !y.size) return 0;
  return x.filter(w => y.has(w)).length / Math.max(x.length, y.size);
}
/** Pairs of positions that match, in order: the longest run of things both have. */
function matches<T>(a: T[], b: T[], same: (x: T, y: T) => boolean): [number, number][] {
  if (a.length * b.length > 250_000) return [];
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = same(a[i], b[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (same(a[i], b[j])) out.push([i++, j++]); else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  return out;
}

const INLINE = ['paragraph', 'heading', 'dialogueLine'];
const HOLDERS = ['doc', 'textBox', 'bulletList', 'orderedList', 'listItem', 'subTask', 'dialogue', 'blockquote', 'columns', 'column'];
// Parts that can’t stand inside a wrapper, because their parent only takes its own kind.
const ITEMS = ['listItem', 'dialogueLine'];

export function compareContent(from: JSONContent | undefined, to: JSONContent | undefined, played: ReadonlySet<string> = new Set(), active = ''): Compared {
  const steps: CompareStep[] = [], numberAs: Compared['numberAs'] = {};
  const before = numberQuestions(from), after = numberQuestions(to);
  const number = (q: typeof before, id: string, as: string) => { if (q.numbers[id] !== undefined) numberAs[as] = { n: q.numbers[id], listed: q.listed.has(id), sub: q.subOf[id] }; };
  // What went keeps the number it had, under a name of its own, so the rest of the page keeps its numbers.
  const past = (n: JSONContent): JSONContent => {
    const id = n.attrs?.id === undefined ? '' : 'was-' + n.attrs.id;
    if (id) number(before, String(n.attrs!.id), id);
    return { ...n, ...(id ? { attrs: { ...n.attrs, id } } : {}), ...(n.content ? { content: n.content.map(past) } : {}) };
  };
  const present = (n: JSONContent): JSONContent => { if (n.attrs?.id !== undefined) number(after, String(n.attrs.id), String(n.attrs.id)); n.content?.forEach(present); return n; };
  const asked = (nodes: JSONContent[]): number[] => nodes.flatMap(n => [...(n.attrs?.id !== undefined && after.numbers[n.attrs.id] !== undefined ? [after.numbers[n.attrs.id]] : []), ...asked(n.content ?? [])]);
  const state = (key: string) => played.has(key) ? 'past' : key === active ? 'now' : 'wait';
  const step = (was: JSONContent[], now: JSONContent[]) => {
    const w = was.map(plain).join(' ').trim(), n = now.map(plain).join(' ').trim();
    let key = `${w}\u0000${n}`; while (steps.some(s => s.key === key)) key += '\u0001';
    steps.push({ key, was: w, now: n, questions: [...new Set(asked(now))] });
    return { i: steps.length - 1, s: state(key) };
  };
  const marked = (n: JSONContent, k: string, at: { i: number; s: string }): JSONContent => n.type === 'text'
    ? { ...n, marks: [...(n.marks ?? []), { type: 'aiLive', attrs: { k, ...at } }] }
    : { type: 'aiLive', attrs: { k, ...at }, content: [n] };
  // The space before a word stays out of the marking: a line through the words, not through the space.
  const markedWords = (n: JSONContent, k: string, at: { i: number; s: string }): JSONContent[] => {
    const space = n.type === 'text' ? /^\s+/.exec(n.text ?? '')?.[0] ?? '' : '', rest = (n.text ?? '').slice(space.length);
    if (!space || !rest) return [marked(n, k, at)];
    return [{ ...n, text: space, marks: [{ type: 'aiLive', attrs: { k, gap: true, ...at } }] }, marked({ ...n, text: rest }, k, at)];
  };
  const within = (n: JSONContent, k: string, at: { i: number; s: string }): JSONContent => ({ ...n, content: INLINE.includes(n.type ?? '') ? (n.content ?? []).map(c => marked(c, k, at)) : (n.content ?? []).map(c => c.type === 'paragraph' || c.type === 'heading' ? within(c, k, at) : { type: 'aiLive', attrs: { k, block: true, ...at }, content: [c] }) });
  const whole = (was: JSONContent[], now: JSONContent[]) => {
    const at = step(was, now);
    const put = (n: JSONContent, k: string): JSONContent => ITEMS.includes(n.type ?? '') ? within(n, k, at) : { type: 'aiLive', attrs: { k, block: true, ...at }, content: [n] };
    return [...was.map(n => put(past(n), 'old')), ...now.map(n => put(present(n), 'fresh'))];
  };
  // Words of a sentence, with gaps and choices as words of their own.
  const pieces = (nodes: JSONContent[]) => nodes.flatMap(n => n.type !== 'text' ? [n] : ((n.text ?? '').match(/\s*\S+|\s+/g) ?? []).map(text => ({ ...n, text })));
  const joined = (nodes: JSONContent[]) => nodes.reduce<JSONContent[]>((out, n) => { const last = out.at(-1); if (n.type === 'text' && last?.type === 'text' && sig(last.marks ?? []) === sig(n.marks ?? [])) out[out.length - 1] = { ...last, text: (last.text ?? '') + n.text }; else out.push(n); return out; }, []);
  const sentence = (a: JSONContent, b: JSONContent): JSONContent => {
    const x = pieces(a.content ?? []), y = pieces(b.content ?? []);
    const all = matches(x, y, (p, q) => sig(p) === sig(q));
    // Stretches that stayed. One too short to read on its own joins the changes around it: phrases change, not confetti.
    const stretches: [number, number][][] = [];
    for (const pair of all) { const last = stretches.at(-1)?.at(-1); if (last && last[0] + 1 === pair[0] && last[1] + 1 === pair[1]) stretches.at(-1)!.push(pair); else stretches.push([pair]); }
    const size = (stretch: [number, number][]) => stretch.reduce((n, [i]) => n + (x[i].type === 'text' ? x[i].text!.trim().length : 9), 0);
    const edge = (stretch: [number, number][]) => stretch[0][0] + stretch[0][1] === 0 || stretch.at(-1)![0] === x.length - 1 && stretch.at(-1)![1] === y.length - 1;
    const pairs = stretches.filter(st => size(st) > 4 || edge(st) && size(st) > 0).flat();
    const at = step(x, y), out: JSONContent[] = [];
    let i = 0, j = 0;
    for (const [p, q] of [...pairs, [x.length, y.length] as [number, number]]) {
      out.push(...joined(x.slice(i, p).map(past)).flatMap(n => markedWords(n, 'old', at)), ...joined(y.slice(j, q).map(present)).flatMap(n => markedWords(n, 'fresh', at)));
      if (q < y.length) out.push(present(y[q]));
      i = p + 1; j = q + 1;
    }
    return { ...b, content: joined(out) };
  };
  const list = (a: JSONContent[], b: JSONContent[]): JSONContent[] => {
    const out: JSONContent[] = [];
    let i = 0, j = 0;
    const between = (x: JSONContent[], y: JSONContent[]) => {
      const pairs = matches(x, y, (p, q) => p.type === q.type && (INLINE.includes(p.type ?? '') || HOLDERS.includes(p.type ?? '')) && (alike(p, q) >= .34 || x.length === 1 && y.length === 1));
      let p = 0, q = 0;
      for (const [m, n] of [...pairs, [x.length, y.length] as [number, number]]) {
        if (p < m || q < n) out.push(...whole(x.slice(p, m), y.slice(q, n)));
        if (m < x.length) out.push(...node(x[m], y[n]));
        p = m + 1; q = n + 1;
      }
    };
    for (const [p, q] of [...matches(a, b, (x, y) => sig(x) === sig(y)), [a.length, b.length] as [number, number]]) {
      if (i < p || j < q) between(a.slice(i, p), b.slice(j, q));
      if (q < b.length) out.push(present(b[q]));
      i = p + 1; j = q + 1;
    }
    return out;
  };
  const node = (a: JSONContent, b: JSONContent): JSONContent[] => {
    if (sig(a) === sig(b)) return [present(b)];
    if (INLINE.includes(b.type ?? '') && sig(a.attrs) === sig(b.attrs)) return [sentence(a, b)];
    if (HOLDERS.includes(b.type ?? '')) return [{ ...b, content: list(a.content ?? [], b.content ?? []) }];
    return whole([a], [b]);
  };
  const empty: JSONContent = { type: 'doc', content: [] };
  return { content: { ...empty, content: list((from ?? empty).content ?? [], (to ?? empty).content ?? []) }, steps, numberAs };
}
/** The same for one line of plain text, such as a title or an instruction. */
export function compareText(from: string, to: string, played: ReadonlySet<string>, active: string) {
  const line = (text: string): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] });
  return compareContent(line(from), line(to), played, active);
}

// ------------------------------------------------------------------ writing

export type Runs = Map<string, { text: string; runs: { size: number; at: number }[] }> & { last?: string };
const SETTLED_MS = 1400;
/**
 * The page with the words that have just arrived marked, so each comes up once, in order, as if written.
 * Words that have settled become plain text again. The last place written has the pen.
 */
export function withArrivals(content: JSONContent | undefined, runs: Runs, now: number, pen: boolean): JSONContent | undefined {
  if (!content) return content;
  let last = runs.last ?? '';
  const read = (n: JSONContent, path: string) => {
    if (n.type === 'text') {
      const text = n.text ?? '', before = runs.get(path);
      if (before?.text === text) return;
      if (before && text.startsWith(before.text)) before.runs.push({ size: text.length - before.text.length, at: now });
      else runs.set(path, { text, runs: [{ size: text.length, at: now }] });
      runs.get(path)!.text = text; last = path;
    }
    n.content?.forEach((c, i) => read(c, path + '.' + i));
  };
  read(content, '0');
  runs.last = last;
  const draw = (n: JSONContent, path: string): JSONContent => !n.content ? n : { ...n, content: n.content.map((c, i) => {
    const at = path + '.' + i, own = c.type === 'text' ? runs.get(at) : undefined;
    if (!own) return draw(c, at);
    const settled = at !== last && own.runs.every(r => now - r.at > SETTLED_MS);
    if (settled) { own.runs = [{ size: own.text.length, at: 0 }]; return c; }
    let from = 0;
    // Kept together, so what comes after them stays where it is on the page.
    return { type: 'aiLive', attrs: { k: 'runs' }, content: own.runs.map((r, k) => {
      const text = own.text.slice(from, from += r.size), end = pen && at === last && k === own.runs.length - 1;
      return r.at ? { ...c, text, marks: [...(c.marks ?? []), { type: 'aiLive', attrs: { k: 'new', ...(end ? { pen: true } : {}) } }] } : { ...c, text };
    }) };
  }) };
  return draw(content, '0');
}
