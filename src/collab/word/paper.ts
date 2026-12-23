import type { JSONContent } from '@tiptap/react';
import type { Layout } from '../documentLayout';
import { boxesOf } from '../box';
import { GONE, indexLines, LIST_NAMES, listOf, refData, refText, type RefNode, type Refs, type Show } from '../refs';
import { headList, listNodes } from './ListView';
import { pageHole } from './pageNumbers';
import { indentCss } from '../indents';
import { bulletMark, numberingCss, numberJson, type Numbers } from '../numbering';

// A paragraph or heading on paper: what was set on it by hand, as attributes for its tag (export.ts).
const ALIGN = ['left', 'right', 'center', 'justify'], pt = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 400;
export const attrText = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function paragraphAttrs(a: Record<string, unknown> | undefined, box = ''): string {
  const line = Number(a?.lineHeight);
  const css = [
    ALIGN.includes(String(a?.textAlign)) ? `text-align:${a!.textAlign}` : '', indentCss(a),
    a?.lineHeight && line >= 0.5 && line <= 10 ? `line-height:${line}` : '', pt(a?.spaceBefore) ? `margin-top:${a!.spaceBefore}pt` : '', pt(a?.spaceAfter) ? `margin-bottom:${a!.spaceAfter}pt` : '', box,
  ].filter(Boolean).join(';');
  return (css ? ` style="${css}"` : '') + (a?.pstyle ? ` data-pstyle="${attrText(String(a.pstyle))}"` : '');
}

// ------------------------------------------------------------------------------------------ numbers on paper
// The document being printed or downloaded: its lists' and headings' numbers, worked out once (numbering.ts).
export let paperNumbers: Numbers<JSONContent> = { items: new Map(), lists: new Map(), heads: new Map(), base: 1 };
let marks = new Map<JSONContent, string>(), boxes = new Map<JSONContent, string>();
export let paperRefs: Refs = { all: [], byId: new Map(), caps: new Map(), foot: [], end: [], notes: new Map(), entries: [] };
// What something on paper points to by its page (contents, an index, “see page 4”) has a key to be found by.
let keys = new Map<JSONContent, string>();
export const paperKey = (n: JSONContent) => keys.get(n) ?? '';
const refId = (n: JSONContent) => (keys.has(n) ? ` data-ref-id="${keys.get(n)}"` : '');
export const paperBlock = (n: JSONContent) => paragraphAttrs(n.attrs, boxes.get(n)) + refId(n) + (n.attrs?.noLines ? ' data-no-lines' : '') + (paperRefs.caps.has(n) ? ` data-cap-kind="${n.attrs!.cap}"` : '');
export const capHtml = (n: JSONContent) => (paperRefs.caps.has(n) ? `<b class="cap-n">${paperRefs.caps.get(n)}. </b>` : '');
export const paperWords = (n: JSONContent) => (paperRefs.caps.has(n) ? paperRefs.caps.get(n) + '. ' : '');
let used = false;
export function preparePaper(doc: JSONContent, layout?: Layout) {
  paperNumbers = numberJson(doc, layout?.headNumbers);
  marks = new Map();
  boxes = boxesOf(doc, layout?.styles);
  paperRefs = refData(doc, layout?.headNumbers);
  keys = new Map();
  const point = (n: JSONContent) => { if (!keys.has(n)) keys.set(n, 'k' + keys.size); };
  const seek = (n: JSONContent) => {
    if (n.type === 'crossRef' && n.attrs?.show === 'page') { const t = paperRefs.byId.get(String(n.attrs.target)); if (t) point(t.node); }
    if (n.type === 'toc') { const of = listOf(n.attrs?.of); if (of === 'index' || n.attrs?.pages) listNodes(of, headList(paperRefs), paperRefs).forEach(point); }
    n.content?.forEach(seek);
  };
  seek(doc);
  used = paperNumbers.heads.size > 0;
  for (const [list, l] of paperNumbers.lists) if (l.drawn) { used = true; for (const li of list.content ?? []) { const i = paperNumbers.items.get(li); if (i) marks.set(li, i.label); } }
  const walk = (n: JSONContent) => { const m = n.type === 'bulletList' ? bulletMark(n.attrs?.bullet) : null; if (m) { used = true; n.content?.forEach((li) => marks.set(li, m)); } n.content?.forEach(walk); };
  walk(doc);
}
const span = (t: string | undefined) => (t ? `<span class="num">${attrText(t)}</span>` : '');
export const markHtml = (li: JSONContent) => span(marks.get(li));
export const headNumHtml = (h: JSONContent) => span(paperNumbers.heads.get(h)?.label);
const FORMATS = new Set(['a', 'A', 'i', 'I']);
/** A list's tag. An older list prints with the tag it always had, and now its own first number and letters too. */
export function listTag(n: JSONContent): string {
  if (n.type === 'bulletList') { const b = String(n.attrs?.bullet ?? ''); return bulletMark(b) ? '<ul class="num-own">' : /^(disc|circle|square)$/.test(b) ? `<ul style="list-style-type:${b}">` : '<ul>'; }
  const l = paperNumbers.lists.get(n), type = String(n.attrs?.listType ?? '1'), start = l?.start ?? Number(n.attrs?.start ?? 1);
  if (l?.drawn) return `<ol class="num-own" style="--num-w:${l.width}em">`;
  return `<ol${FORMATS.has(type) ? ` type="${type}"` : ''}${start !== 1 ? ` start="${start}"` : ''}>`;
}
const REF_CSS = (at: string) => `${at} .cap-n{font-weight:600}${at} [data-cap-kind]:not([data-keep-next="true"]){break-before:avoid}${at} .toc-row{display:flex;align-items:baseline;gap:2mm}${at} .toc-row::after{content:'';order:1;flex:1;border-bottom:1px dotted #a9a49d;transform:translateY(-1mm)}${at} .toc-row>.pg-no{order:2}`
  + `${at} .doc-ends{margin-top:8mm;border-top:.5pt solid #999;padding-top:3mm;font-size:.88em}${at} .doc-ends ol{list-style:none;margin:0;padding:0}${at} .doc-ends li{margin:0 0 1.5mm}${at} .toc-ix{margin:0 0 1mm;break-inside:avoid}${at} .toc-ix.sub{margin-left:6mm}${at} .toc-ix .pg-no{margin-left:2mm}${at} .toc-ixl{margin:3mm 0 1mm;font-weight:700;break-after:avoid}`;
export const paperCss = (scope: string) => (used ? numberingCss(scope) : '') + (paperRefs.all.length || paperRefs.entries.length ? REF_CSS(scope) : '');

// ------------------------------------------------------------------------------------------ references on paper
const holes = (nodes: RefNode[]) => pageHole(nodes.map((n) => keys.get(n)!).filter(Boolean));
/** A cross-reference, a note's number or an index entry's place, as it prints. Null for anything else. */
export function refHtml(n: JSONContent): string | null {
  if (n.type === 'indexEntry' || n.type === 'bookmark') return keys.has(n) ? `<span${refId(n)}></span>` : '';
  if (n.type === 'footnote') return `<sup class="fn-ref"${refId(n)}>${paperRefs.notes.get(n)?.label ?? ''}</sup>`;
  if (n.type !== 'crossRef') return null;
  const t = paperRefs.byId.get(String(n.attrs?.target ?? '')), show = (n.attrs?.show ?? 'num') as Show;
  if (!t) return `[${GONE.toLowerCase()}]`;
  if (show === 'page') return holes([t.node]);
  const text = attrText(refText(t, show, () => null) ?? '');
  return (t.kind === 'footnote' || t.kind === 'endnote') && show === 'num' ? `<sup>${text}</sup>` : text;
}
/** A contents list, a list of tables or the index, as it prints. */
export function listHtml(n: JSONContent): string {
  const of = listOf(n.attrs?.of), pages = !!n.attrs?.pages, top = `<p class="toc-h"><b>${LIST_NAMES[of]}</b></p>`;
  if (of === 'index') return `<nav class="toc">${top}${indexLines(paperRefs.entries).map((g) => `<p class="toc-ixl">${attrText(g.letter)}</p>${g.lines.map((l) => `<p class="toc-ix">${attrText(l.term)}${holes(l.nodes)}</p>${l.subs.map((s) => `<p class="toc-ix sub">${attrText(s.term)}${holes(s.nodes)}</p>`).join('')}`).join('')}`).join('')}</nav>`;
  const rows = of === 'headings' ? headList(paperRefs) : paperRefs.all.filter((t) => t.cap === of).map((t) => ({ level: 1, num: t.num, text: t.text, node: t.node }));
  return `<nav class="toc">${top}${rows.map((h) => `<p class="toc-l${h.level}${pages ? ' toc-row' : ''}" style="margin:0 0 1.5mm ${(h.level - 1) * 6}mm">${pages ? '<span>' : ''}${h.num ? `<span class="num">${attrText(h.num)}</span> ` : ''}${attrText(h.text)}${pages ? `</span>${holes([h.node])}` : ''}</p>`).join('')}</nav>`;
}
/** The endnotes, after the text. */
export const endsHtml = () => (paperRefs.end.length ? `<section class="doc-ends"><p><b>Endnotes</b></p><ol>${paperRefs.end.map((e) => `<li><sup>${e.label}</sup> ${attrText(e.text)}</li>`).join('')}</ol></section>` : '');
/** Whether the pages must be laid out here before they print, so their numbers can be written in. */
export const needsPages = (html: string) => html.includes('data-pages-for=');
