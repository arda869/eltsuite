import type { JSONContent } from '@tiptap/core';
import { fieldMarks } from '../running';
import { cleanName, valueOf } from './table';

// Fills a document's fields in for each person, one after the other, each starting on a new page.
type Row = Record<string, string>;
export const fieldName = (n: { attrs?: Record<string, unknown> | null }) => cleanName(n.attrs?.name) || 'Field';
export const fieldText = (n: { attrs?: Record<string, unknown> | null }) => `«${fieldName(n)}»`;
export function fieldsIn(doc: JSONContent): string[] {
  const out = new Set<string>();
  const walk = (n: JSONContent) => { if (n.type === 'mergeField') out.add(fieldName(n)); n.content?.forEach(walk); };
  walk(doc);
  return [...out];
}
// Comments stay behind, and suggestions are read as accepted, as in every download.
const LEFT = new Set(['comment', 'suggestIns', 'suggestDel']);
const isBlank = (n: JSONContent) => n.type === 'paragraph' && !n.content?.length;

function filled(n: JSONContent, row: Row): JSONContent[] {
  const all = fieldMarks(n), marks = n.marks || all.length ? all.filter((m) => !LEFT.has(m.type)) : undefined;
  if (all.some((m) => m.type === 'suggestDel')) return [];
  if (n.type === 'mergeField') {
    const v = valueOf(row, fieldName(n)), text = v === undefined ? fieldText(n) : v.trim();
    return text ? text.split(/\r\n?|\n/).flatMap((t, i): JSONContent[] => [...(i ? [{ type: 'hardBreak' }] : []), ...(t ? [{ type: 'text', text: t, ...(marks?.length ? { marks } : {}) }] : [])]) : [{ type: 'mergeGone' }];
  }
  const out: JSONContent = { ...n, ...(marks ? { marks } : {}) };
  if (marks && !marks.length) delete out.marks;
  if (n.attrs?.fmt) out.attrs = { ...n.attrs, fmt: marks?.length ? JSON.stringify(marks) : null };
  if (n.type === 'bookmark') out.attrs = { ...n.attrs, id: Math.random().toString(36).slice(2, 9) };
  if (n.content) {
    const had = n.content.some((c) => c.type === 'mergeField');
    let kids = n.content.flatMap((c) => filled(c, row));
    if (had) {
      // Nothing to write: a line that held only that goes, and so does one of the two spaces round it.
      const kept: JSONContent[] = [];
      let gone = false, eat = false;
      for (const k of kids) {
        if (k.type === 'mergeGone') { const a = kept[kept.length - 1]; gone = true; eat = !a || a.type === 'hardBreak' || (a.type === 'text' && /\s$/.test(a.text ?? '')); continue; }
        const text = eat && k.type === 'text' ? k.text!.replace(/^\s/, '') : k.text;
        eat = false;
        if (k.type !== 'text' || text) kept.push(k.type === 'text' ? { ...k, text } : k);
      }
      kids = kept;
      if (gone && n.type === 'paragraph' && !kids.some((k) => k.type !== 'hardBreak' && (k.type !== 'text' || k.text?.trim()))) return [{ type: 'mergeLine' }];
    }
    // A line that went is taken out where something else is left beside it.
    const left = kids.filter((k) => k.type !== 'mergeLine');
    out.content = kids.length === left.length ? kids : left.length && !(n.type === 'listItem' && left[0].type !== 'paragraph') ? left : [{ type: 'paragraph' }, ...left];
  }
  return [out];
}
export function fillOne(doc: JSONContent, row: Row): JSONContent[] {
  const out = filled({ type: 'doc', content: structuredClone(doc.content ?? []) }, row)[0].content ?? [];
  while (out.length > 1 && isBlank(out[out.length - 1])) out.pop();
  return out;
}
export function fillAll(doc: JSONContent, rows: Row[]): JSONContent {
  return { type: 'doc', content: rows.flatMap((r, i) => [...(i ? [{ type: 'docPageBreak' }] : []), ...fillOne(doc, r)]) };
}
