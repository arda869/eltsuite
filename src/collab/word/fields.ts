import type { JSONContent } from '@tiptap/react';
import type { ParagraphChild } from 'docx';
import { indexLines, LIST_NAMES, listOf, refText, GONE, type RefNode, type Show } from '../refs';
import { headList } from './ListView';
import { paperKey, paperRefs } from './paper';

// Captions, cross-references, contents, lists of tables and the index in a Word file: Word's own fields, which it can
// update, with what they say now already in them.
type Docx = typeof import('docx');
const el = (D: Docx, name: string, attributes: Record<string, string>, children: unknown[] = []) => new D.BuilderElement({ name, attributes: Object.fromEntries(Object.entries(attributes).map(([k, value]) => [k, { key: k, value }])), children: children as never }) as unknown as ParagraphChild;
type Look = { bold?: boolean; sup?: boolean };
const run = (D: Docx, text: string, look: Look = {}) => new D.TextRun({ text, ...(look.bold ? { bold: true } : {}), ...(look.sup ? { superScript: true } : {}) }) as unknown as ParagraphChild;
const simple = (D: Docx, code: string, now: string, look: Look = {}) => el(D, 'w:fldSimple', { 'w:instr': ` ${code} ` }, now ? [run(D, now, look)] : []);
const char = (D: Docx, type: 'begin' | 'separate' | 'end') => el(D, 'w:r', {}, [el(D, 'w:fldChar', { 'w:fldCharType': type })]);
const code = (D: Docx, text: string) => el(D, 'w:r', {}, [el(D, 'w:instrText', { 'xml:space': 'preserve' }, [text])]);
const mark = (k: string) => '_Ref' + k.replace(/\W/g, '').slice(0, 30);

// What is pointed to, and so needs a place of its own in the file; and the page numbers, worked out beforehand.
let wanted = new Map<JSONContent, string>(), pages = new Map<string, string>();
export function planFields(doc: JSONContent, numbers: Map<string, string>) {
  wanted = new Map(); pages = numbers;
  const walk = (n: JSONContent) => {
    if (n.type === 'crossRef') { const t = paperRefs.byId.get(String(n.attrs?.target ?? '')); if (t) wanted.set(t.node, mark(t.id)); }
    if (n.type === 'toc' && n.attrs?.pages && listOf(n.attrs.of) === 'headings') headList(paperRefs).forEach((h) => { if (!wanted.has(h.node)) wanted.set(h.node, mark(paperKey(h.node))); });
    n.content?.forEach(walk);
  };
  walk(doc);
}
const pageNow = (nodes: RefNode[]) => pages.get(nodes.map((n) => paperKey(n)).filter(Boolean).join(' ')) ?? '';
/** A cross-reference, a bookmark or an index entry, inside a paragraph. */
export function fieldDocx(D: Docx, n: JSONContent): ParagraphChild {
  if (n.type === 'bookmark') return wanted.has(n) ? new D.Bookmark({ id: wanted.get(n)!, children: [run(D, '')] }) : run(D, '');
  if (n.type === 'indexEntry') return simple(D, `XE "${[n.attrs?.term, n.attrs?.sub].filter(Boolean).map((t) => String(t).replace(/["\\:]/g, ' ').trim()).join(':')}"`, '');
  const t = paperRefs.byId.get(String(n.attrs?.target ?? '')), show = (n.attrs?.show ?? 'num') as Show;
  if (!t) return run(D, `[${GONE.toLowerCase()}]`);
  const at = mark(t.id), note = t.kind === 'footnote' || t.kind === 'endnote', text = refText(t, show, () => pageNow([t.node])) ?? '';
  if (show === 'page') return simple(D, `PAGEREF ${at} \\h`, text);
  if (note) return simple(D, `NOTEREF ${at} \\f \\h`, text, { sup: true });
  if (show === 'num' && t.num) return simple(D, t.kind === 'caption' ? `REF ${at} \\h` : `REF ${at} \\w \\h`, text);
  // Word has no field for a caption's words alone, or a number with its words: these stay as they are now.
  if (show === 'text' && t.kind !== 'caption' && t.kind !== 'bookmark') return simple(D, `REF ${at} \\h`, text);
  return run(D, text);
}
/** A paragraph's words, with its label and number if it is a caption, and a place to point to if something does. */
export function wrapRef(D: Docx, n: JSONContent, words: ParagraphChild[]): ParagraphChild[] {
  const at = wanted.get(n), label = paperRefs.caps.get(n);
  const holds = (kids: ParagraphChild[]) => (at ? [new D.Bookmark({ id: at, children: kids as never }) as unknown as ParagraphChild] : kids);
  if (!label) return holds(words);
  const [kind, i] = label.split(' ');
  return [...holds([run(D, kind + ' '), simple(D, `SEQ ${kind} \\* ARABIC`, i)]), run(D, '. '), ...words];
}
export const wrapNote = (D: Docx, n: JSONContent, note: ParagraphChild): ParagraphChild => (wanted.has(n) ? (new D.Bookmark({ id: wanted.get(n)!, children: [note as never] }) as unknown as ParagraphChild) : note);
/** A contents list, a list of tables or the index: one field with a line for each entry. `room` is the text's width in twips. */
export function listDocx(D: Docx, n: JSONContent, o: { font: string; size: number; room: number }) {
  const of = listOf(n.attrs?.of), numbered = !!n.attrs?.pages || of === 'index', words = (text: string, more: object = {}) => new D.TextRun({ text, font: o.font, size: o.size, ...more });
  type Row = { text: string; left: number; nodes: RefNode[]; letter?: boolean };
  const rows: Row[] = of === 'index' ? indexLines(paperRefs.entries).flatMap((g) => [{ text: g.letter, left: 0, nodes: [], letter: true } as Row, ...g.lines.flatMap((l) => [{ text: l.term, left: 0, nodes: l.nodes }, ...l.subs.map((s) => ({ text: s.term, left: 360, nodes: s.nodes }))])])
    : of === 'headings' ? headList(paperRefs).map((h) => ({ text: (h.num ? h.num + ' ' : '') + h.text, left: (h.level - 1) * 360, nodes: [h.node] })) : paperRefs.all.filter((t) => t.cap === of).map((t) => ({ text: [t.num, t.text].filter(Boolean).join('. '), left: 0, nodes: [t.node] }));
  const instr = of === 'index' ? ' INDEX \\e ", " \\h "A" \\c "1" ' : of === 'headings' ? ` TOC \\o "1-3" \\h \\z \\u${numbered ? '' : ' \\n'} ` : ` TOC \\h \\z \\c "${of}"${numbered ? '' : ' \\n'} `;
  const out = [new D.Paragraph({ spacing: { after: 120 }, children: [words(LIST_NAMES[of], { bold: true, size: o.size + 2 })] })];
  if (!rows.length) return out;
  rows.forEach((r, i) => {
    const page = numbered && r.nodes.length ? pageNow(r.nodes) : '', sep = of === 'index' ? ', ' : '\t';
    out.push(new D.Paragraph({
      spacing: { after: 60, ...(r.letter ? { before: 120 } : {}) }, ...(r.left ? { indent: { left: r.left } } : {}), ...(r.letter ? { keepNext: true } : {}),
      ...(numbered && of !== 'index' ? { tabStops: [{ type: D.TabStopType.RIGHT, position: o.room, leader: D.LeaderType.DOT }] } : {}),
      children: [...(i ? [] : [char(D, 'begin'), code(D, instr), char(D, 'separate')]), words(r.text, r.letter ? { bold: true } : {}), ...(page ? (sep === '\t' ? [new D.TextRun({ children: [new D.Tab(), page], font: o.font, size: o.size })] : [words(sep + page)]) : []), ...(i === rows.length - 1 ? [char(D, 'end')] : [])] as never,
    }));
  });
  return out;
}
