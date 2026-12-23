import type { JSONContent } from '@tiptap/react';
import type { Layout } from '../documentLayout';
import { boxesOf } from '../box';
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
export const paperBlock = (n: JSONContent) => paragraphAttrs(n.attrs, boxes.get(n));
let used = false;
export function preparePaper(doc: JSONContent, layout?: Layout) {
  paperNumbers = numberJson(doc, layout?.headNumbers);
  marks = new Map();
  boxes = boxesOf(doc, layout?.styles);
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
export const paperCss = (scope: string) => (used ? numberingCss(scope) : '');
