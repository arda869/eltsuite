import type { JSONContent } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { listLabel, type ListType } from '../lib/listLabel';

// The numbers of a document's lists and headings, worked out once from its content: the page, Viewing, print, the
// PDF, Word, the contents and the outline all show what this says. Numbers are never written into the text.
//
// A numbered list has a scheme for all its levels (`scheme`), or, as lists always had, one style of number of its
// own (`listType`, `start`). `follow` goes on from the numbered list before it.
export type Scheme = 'legal' | 'outline' | 'upper';
export type HeadScheme = 'legal' | 'outline' | 'unit';
export const SCHEMES: { k: Scheme; label: string }[] = [{ k: 'legal', label: '1, 1.1, 1.1.1' }, { k: 'outline', label: '1, a, i' }, { k: 'upper', label: 'A, 1, a' }];
export const LIST_TYPES: { k: ListType; label: string }[] = [{ k: '1', label: '1, 2, 3' }, { k: 'a', label: 'a, b, c' }, { k: 'A', label: 'A, B, C' }, { k: 'i', label: 'i, ii, iii' }, { k: 'I', label: 'I, II, III' }];
export const HEAD_SCHEMES: { k: HeadScheme; label: string }[] = [{ k: 'legal', label: '1, 1.1, 1.1.1' }, { k: 'outline', label: 'I, A, 1, a' }, { k: 'unit', label: 'Unit 1, 1.1, 1.1.1' }];
export const BULLETS: { k: string; label: string; mark: string }[] = [
  { k: 'disc', label: 'Round', mark: '•' }, { k: 'circle', label: 'Open circle', mark: '◦' }, { k: 'square', label: 'Square', mark: '▪' }, { k: 'dash', label: 'Dash', mark: '–' },
  { k: 'arrow', label: 'Arrow', mark: '➢' }, { k: 'tick', label: 'Tick', mark: '✓' }, { k: 'star', label: 'Star', mark: '★' },
];
/** Bullets the browser does not draw by itself. */
export const DRAWN_BULLETS = new Set(['dash', 'arrow', 'tick', 'star']);
export const bulletMark = (k: unknown) => (DRAWN_BULLETS.has(String(k)) ? BULLETS.find((b) => b.k === k)!.mark : null);

const CYCLE: Record<'outline' | 'upper', ListType[]> = { outline: ['1', 'a', 'i'], upper: ['A', '1', 'a', 'i'] };
const HEAD_CYCLE: ListType[] = ['I', 'A', '1', 'a', 'i', '1'];
/** The style of number a scheme has at a level (0 is the first). */
export const schemeType = (s: Scheme, level: number): ListType => (s === 'legal' ? '1' : CYCLE[s][level % CYCLE[s].length]);
export const headType = (s: HeadScheme, level: number): ListType => (s === 'outline' ? HEAD_CYCLE[Math.min(level, 5)] : '1');
export const isScheme = (s: unknown): s is Scheme => s === 'legal' || s === 'outline' || s === 'upper';
export const isHeadScheme = (s: unknown): s is HeadScheme => s === 'legal' || s === 'outline' || s === 'unit';

type Reader<T> = { type: (t: T) => string; attrs: (t: T) => Record<string, unknown>; kids: (t: T) => T[] };
export type ItemNumber = { /** As drawn: “1.1”, “a.”. */ label: string; /** As a reference says it: “1.1”, “2a”. */ ref: string; level: number; n: number };
export type ListNumbers = { level: number; scheme: Scheme | null; start: number; /** Our own numbers, not the browser's. */ drawn: boolean; /** The widest number, in ems. */ width: number; run: number };
export type HeadNumber = { label: string; level: number; counts: number[]; restarts: boolean };
export type Numbers<T> = { items: Map<T, ItemNumber>; lists: Map<T, ListNumbers>; heads: Map<T, HeadNumber>; /** The lowest heading level numbered. */ base: number };

const startOf = (v: unknown) => { const n = Number(v); return v !== null && v !== undefined && Number.isFinite(n) && n >= 0 && n < 100000 ? Math.floor(n) : 1; };
export function numberTree<T>(root: T, r: Reader<T>, head: HeadScheme | null): Numbers<T> {
  const items = new Map<T, ItemNumber>(), lists = new Map<T, ListNumbers>(), heads = new Map<T, HeadNumber>();
  // Where the last list at each level stopped, and which run of numbers it was part of.
  const last: { n: number; run: number }[] = [];
  let runs = 0;
  const all: { t: T; level: number; num: unknown; title: boolean }[] = [];
  const visit = (t: T, path: { n: number; label: string }[], scheme: Scheme | null) => {
    const type = r.type(t), a = r.attrs(t);
    // Each tab counts from 1, as it does on screen, with or without its name as a heading.
    if (type === 'docPageBreak' && a.tabStart) { all.push({ t, level: 1, num: null, title: true }); last.length = 0; return; }
    if (type === 'heading') { all.push({ t, level: Math.min(6, Math.max(1, Number(a.level) || 1)), num: a.headNum, title: !!a.tabTitle }); if (a.tabTitle) last.length = 0; return; }
    if (type === 'orderedList') {
      const level = path.length, own = isScheme(a.scheme) ? a.scheme : scheme, before = last[level];
      const follows = a.follow === true && !!before, start = follows ? before.n + 1 : startOf(a.start), run = follows ? before.run : ++runs;
      const kids = r.kids(t).filter((k) => r.type(k) === 'listItem'), numType = own ? schemeType(own, level) : ((a.listType as ListType) || '1');
      let widest = 0;
      last.length = Math.min(last.length, level + 1);
      kids.forEach((k, i) => {
        const n = start + i, one = listLabel(n, numType);
        const label = own === 'legal' ? (level ? [...path.map((p) => p.n), n].join('.') : `${n}.`) : `${one}.`;
        const ref = own === 'legal' ? [...path.map((p) => p.n), n].join('.') : path.map((p) => p.label).join('') + one;
        widest = Math.max(widest, label.length);
        items.set(k, { label, ref, level, n });
        r.kids(k).forEach((c) => visit(c, [...path, { n, label: one }], own));
        last.length = level + 1;
      });
      last[level] = { n: start + Math.max(0, kids.length - 1), run };
      lists.set(t, { level, scheme: own, start, drawn: !!own || follows, width: Math.max(1.4, Math.round((widest * 0.5 + 0.4) * 10) / 10), run });
      return;
    }
    r.kids(t).forEach((c) => visit(c, path, scheme));
  };
  visit(root, [], null);
  const counted = all.filter((h) => !h.title && h.num !== 'off'), base = counted.length ? Math.min(...counted.map((h) => h.level)) : 1;
  if (head) {
    let counts: number[] = [];
    for (const h of all) {
      if (h.title) { counts = []; continue; }
      if (h.num === 'off') continue;
      const level = h.level - base, again = h.num !== null && h.num !== undefined && h.num !== '' && Number.isFinite(Number(h.num));
      counts.length = Math.min(counts.length, level + 1);
      for (let i = 0; i < level; i++) counts[i] = counts[i] || 1;
      counts[level] = again ? startOf(h.num) : (counts[level] || 0) + 1;
      const label = head === 'outline' ? listLabel(counts[level], headType(head, level)) + '.' : (head === 'unit' && level === 0 ? 'Unit ' : '') + counts.join('.');
      heads.set(h.t, { label, level, counts: [...counts], restarts: again });
    }
  }
  return { items, lists, heads, base };
}

const JSON_READER: Reader<JSONContent> = { type: (n) => n.type ?? '', attrs: (n) => n.attrs ?? {}, kids: (n) => n.content ?? [] };
export const numberJson = (doc: JSONContent, head: unknown): Numbers<JSONContent> => numberTree(doc, JSON_READER, isHeadScheme(head) ? head : null);

// In the editor, by position: worked out once for each version of the document.
export type At = { node: PMNode; pos: number };
export type DocNumbers = { items: Map<number, ItemNumber>; lists: Map<number, ListNumbers>; heads: Map<number, HeadNumber>; base: number };
const PM_READER: Reader<At> = {
  type: (t) => t.node.type.name, attrs: (t) => t.node.attrs,
  kids: (t) => { const out: At[] = [], inside = t.node.type.name === 'doc' ? 0 : t.pos + 1; if (!t.node.isTextblock) t.node.forEach((node, off) => { if (!node.isTextblock || node.type.name === 'heading') out.push({ node, pos: inside + off }); }); return out; },
};
const known = new WeakMap<PMNode, Map<string, DocNumbers>>();
export function numbersOf(doc: PMNode, head: unknown): DocNumbers {
  const key = isHeadScheme(head) ? head : '', had = known.get(doc)?.get(key);
  if (had) return had;
  const n = numberTree<At>({ node: doc, pos: -1 }, PM_READER, key || null), byPos = <V,>(m: Map<At, V>) => new Map([...m].map(([t, v]) => [t.pos, v]));
  const out = { items: byPos(n.items), lists: byPos(n.lists), heads: byPos(n.heads), base: n.base };
  if (!known.has(doc)) known.set(doc, new Map());
  known.get(doc)!.set(key, out);
  return out;
}

/** The same on screen, in Viewing and on paper. In the editor the number is drawn from `data-num`; elsewhere it is a `.num` in the text. */
export const numberingCss = (scope: string) => {
  const at = (sel: string, on: string) => `${scope} ${sel}>.num,${scope} ${sel}[data-num]::before{${on}}`;
  return `${scope} :is(ol,ul).num-own{list-style:none;padding-inline-start:var(--num-w,1.4em)}${scope} .num-own>li{position:relative}${scope} [data-num]::before{content:attr(data-num)}`
    + at('.num-own>li', 'position:absolute;inset-inline-end:100%;top:0;margin-inline-end:.45em;white-space:nowrap') + at(':is(h1,h2,h3,h4,h5,h6)', 'margin-inline-end:.55em');
};
