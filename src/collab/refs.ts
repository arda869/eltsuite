import type { JSONContent } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { listLabel } from '../lib/listLabel';
import { numberJson } from './numbering';

// What a document can refer to, and what each is called now: captions (“Table 2”), headings, numbered items, bookmarks,
// footnotes and endnotes, and the entries of its index. Worked out from the content each time, so a cross-reference is
// never out of date; the page, Viewing, print, the PDF and Word all read it from here.
export type CapKind = 'Table' | 'Figure' | 'Chart' | 'Picture';
export const CAP_KINDS: CapKind[] = ['Table', 'Figure', 'Chart', 'Picture'];
export const isCap = (k: unknown): k is CapKind => CAP_KINDS.includes(k as CapKind);
export type RefKind = 'caption' | 'heading' | 'item' | 'bookmark' | 'footnote' | 'endnote';
export type Show = 'num' | 'text' | 'both' | 'page';
export type RefNode = JSONContent & { /** Where it is in the editor's document. */ pos?: number };
export type Target = { id: string; kind: RefKind; /** “Table 2”, “1.2”, “3b”, “iv”; empty when it has no number. */ num: string; text: string; cap?: CapKind; node: RefNode };
export type Note = { label: string; text: string; id: string; node: RefNode };
export type Entry = { term: string; sub: string; node: RefNode };
export type Refs = {
  /** Everything that can be referred to, in reading order. */ all: Target[]; byId: Map<string, Target>; caps: Map<RefNode, string>;
  foot: Note[]; end: Note[]; notes: Map<RefNode, Note>; entries: Entry[];
};
export const REF_KINDS: { k: RefKind; label: string }[] = [{ k: 'caption', label: 'Captions' }, { k: 'heading', label: 'Headings' }, { k: 'item', label: 'Numbered items' }, { k: 'bookmark', label: 'Bookmarks' }, { k: 'footnote', label: 'Footnotes' }, { k: 'endnote', label: 'Endnotes' }];
/** What a reference to each kind of thing can show. The first is what it shows unless the teacher chooses. */
export function showsFor(kind: RefKind, numbered = true): { k: Show; label: string }[] {
  const page = { k: 'page' as const, label: 'Page number' };
  if (kind === 'caption') return [{ k: 'num', label: 'Label and number' }, { k: 'text', label: 'Caption words' }, { k: 'both', label: 'Whole caption' }, page];
  if (kind === 'heading') return numbered ? [{ k: 'text', label: 'Heading words' }, { k: 'num', label: 'Heading number' }, { k: 'both', label: 'Number and words' }, page] : [{ k: 'text', label: 'Heading words' }, page];
  if (kind === 'item') return [{ k: 'num', label: 'Number' }, { k: 'text', label: 'Words' }, page];
  if (kind === 'bookmark') return [{ k: 'text', label: 'Bookmark name' }, page];
  return [{ k: 'num', label: 'Number' }, page];
}
export const GONE = 'Missing reference';
/** What a cross-reference says. Null when what it pointed to is no longer in the document. */
export function refText(t: Target | undefined, show: Show, page: (id: string) => string | null | undefined): string | null {
  if (!t) return null;
  if (show === 'page') return page(t.id) || '–';
  if (show === 'text') return t.text || t.num;
  if (show === 'both') return [t.num, t.text].filter(Boolean).join(t.kind === 'caption' ? '. ' : ' ');
  return t.num || t.text;
}
// Words crossed out by a suggestion are not part of a name.
export const plain = (n: JSONContent): string => (n.type === 'text' ? (n.marks?.some((m) => m.type === 'suggestDel') ? '' : n.text ?? '') : n.type === 'ipa' || n.type === 'sym' ? String(n.attrs?.text ?? '') : n.type === 'hardBreak' ? ' ' : (n.content ?? []).map(plain).join(''));
// A heading somebody has only suggested taking out is still a heading, by its own words, until the change is accepted.
const headWords = (n: JSONContent): string => plain(n).trim() || JSON.stringify(n).includes('"suggestDel"') && plain(JSON.parse(JSON.stringify(n, (k, v) => (k === 'marks' ? undefined : v))) as JSONContent).trim() || '';

export function refData(doc: RefNode, head: string | null | undefined): Refs {
  const nums = numberJson(doc, head), all: Target[] = [], caps = new Map<RefNode, string>(), foot: Note[] = [], end: Note[] = [], notes = new Map<RefNode, Note>(), entries: Entry[] = [], count: Record<string, number> = {};
  const walk = (n: RefNode, item: { ref: string } | null) => {
    const a = n.attrs ?? {}, id = String(a.anchor ?? '');
    if (n.type === 'heading') { const text = headWords(n); if (text && !a.tabTitle) all.push({ id, kind: 'heading', num: (nums.heads.get(n)?.label ?? '').replace(/\.$/, ''), text, node: n }); }
    else if (n.type === 'paragraph') {
      if (isCap(a.cap)) { const i = (count[a.cap] = (count[a.cap] ?? 0) + 1), num = `${a.cap} ${i}`; caps.set(n, num); all.push({ id, kind: 'caption', cap: a.cap, num, text: plain(n).trim(), node: n }); }
      else if (item) all.push({ id, kind: 'item', num: item.ref, text: plain(n).trim(), node: n });
    } else if (n.type === 'bookmark') all.push({ id: String(a.id ?? ''), kind: 'bookmark', num: '', text: String(a.label || 'Bookmark'), node: n });
    else if (n.type === 'footnote') {
      const last = a.kind === 'end', list = last ? end : foot, note: Note = { label: last ? listLabel(end.length + 1, 'i') : String(foot.length + 1), text: String(a.text ?? ''), id: String(a.id ?? ''), node: n };
      list.push(note); notes.set(n, note);
      all.push({ id: note.id, kind: last ? 'endnote' : 'footnote', num: note.label, text: note.text, node: n });
    } else if (n.type === 'indexEntry' && String(a.term ?? '').trim()) entries.push({ term: String(a.term).trim(), sub: String(a.sub ?? '').trim(), node: n });
    n.content?.forEach((c, i) => walk(c, n.type === 'listItem' && !i ? nums.items.get(n) ?? null : null));
  };
  walk(doc, null);
  const byId = new Map<string, Target>();
  // A copied paragraph brings its anchor with it: the first is the one meant.
  for (const t of all) if (t.id && !byId.has(t.id)) byId.set(t.id, t);
  return { all, byId, caps, foot, end, notes, entries };
}

/** The index, sorted: each word with its entries, and the words under it. */
export type IndexLine = { term: string; nodes: RefNode[]; subs: { term: string; nodes: RefNode[] }[] };
export function indexLines(entries: Entry[]): { letter: string; lines: IndexLine[] }[] {
  const by = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }), lines: IndexLine[] = [];
  const find = <L extends { term: string }>(list: L[], term: string, make: () => L) => { let l = list.find((x) => !by(x.term, term)); if (!l) list.push((l = make())); return l; };
  for (const e of entries) {
    const l = find(lines, e.term, () => ({ term: e.term, nodes: [], subs: [] }));
    if (e.sub) find(l.subs, e.sub, () => ({ term: e.sub, nodes: [] })).nodes.push(e.node); else l.nodes.push(e.node);
  }
  lines.sort((a, b) => by(a.term, b.term)).forEach((l) => l.subs.sort((a, b) => by(a.term, b.term)));
  const out: { letter: string; lines: IndexLine[] }[] = [];
  for (const l of lines) { const c = l.term.normalize('NFD').replace(/^[^\p{L}\p{N}]+/u, '')[0]?.toUpperCase() ?? '#', letter = /\p{L}/u.test(c) ? c : '#'; if (out[out.length - 1]?.letter !== letter) out.push({ letter, lines: [] }); out[out.length - 1].lines.push(l); }
  return out;
}
/** Page numbers in order, each once: 2, 5–7. `pages` counts from 0. */
export function pageList(pages: number[], label: (page: number) => string): string {
  const all = [...new Set(pages)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < all.length;) { let j = i; while (all[j + 1] === all[j] + 1) j++; if (j - i >= 2) { out.push(`${label(all[i])}–${label(all[j])}`); i = j + 1; } else out.push(label(all[i++])); }
  return out.join(', ');
}
export type ListOf = 'headings' | CapKind | 'index';
export const LIST_NAMES: Record<ListOf, string> = { headings: 'Contents', Table: 'Tables', Figure: 'Figures', Chart: 'Charts', Picture: 'Pictures', index: 'Index' };
export const listOf = (v: unknown): ListOf => (isCap(v) || v === 'index' ? v : 'headings');

// The editor's document as plain content that knows where each part is, and what it refers to: once for each version.
export function withPos(doc: PMNode): RefNode {
  const node = (n: PMNode, pos: number, inside: number): RefNode => {
    if (n.isText) return { type: 'text', text: n.text, pos, ...(n.marks.length ? { marks: n.marks.map((m) => ({ type: m.type.name })) } : {}) };
    const content: RefNode[] = [];
    n.forEach((c, off) => content.push(node(c, inside + off, inside + off + 1)));
    return { type: n.type.name, attrs: n.attrs, pos, content };
  };
  return node(doc, -1, 0);
}
const known = new WeakMap<PMNode, Map<string, Refs>>();
export function refsOf(doc: PMNode, head: string | null): Refs {
  const key = head ?? '', had = known.get(doc)?.get(key);
  if (had) return had;
  const out = refData(withPos(doc), head);
  if (!known.has(doc)) known.set(doc, new Map());
  known.get(doc)!.set(key, out);
  return out;
}
export const newAnchor = () => 'r' + Math.random().toString(36).slice(2, 10);
