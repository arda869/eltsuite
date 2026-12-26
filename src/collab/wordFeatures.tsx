import { inWords, spoken } from '../../functions/emoji/teaching.js';
import { useEffect, useRef, useState } from 'react';
import { listOf } from './refs';
import { headList, listNodes, ListView } from './word/ListView';
import { goTo, pagesOf, refsNow, useRefs } from './word/refNodes';
import { Mark, Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { onlySuggests } from './suggest';
import { ParagraphFlow } from './paragraphFlow';

// What Word has that Collab didn't: superscript and subscript, footnotes, a table of contents,
// change case, bigger and smaller text, and reading aloud. Downloads and printing handle each
// (see export.ts).

// ---------------------------------------------------------------------------------- superscript, subscript
export const Superscript = Mark.create({
  name: 'superscript',
  excludes: 'subscript',
  parseHTML: () => [{ tag: 'sup' }, { style: 'vertical-align=super' }],
  renderHTML: ({ HTMLAttributes }) => ['sup', HTMLAttributes, 0],
  addKeyboardShortcuts() { return { 'Mod-.': () => this.editor.commands.toggleMark(this.name) }; },
});
export const Subscript = Mark.create({
  name: 'subscript',
  excludes: 'superscript',
  parseHTML: () => [{ tag: 'sub' }, { style: 'vertical-align=sub' }],
  renderHTML: ({ HTMLAttributes }) => ['sub', HTMLAttributes, 0],
  addKeyboardShortcuts() { return { 'Mod-,': () => this.editor.commands.toggleMark(this.name) }; },
});

// ---------------------------------------------------------------------------------- footnotes
// A footnote is a small number in the text; its words live with it. The numbers count up through
// the document on screen (a CSS counter) and when downloaded or printed (numberFootnotes).
function FootnoteView({ node, updateAttributes, editor, deleteNode }: NodeViewProps) {
  const [open, setOpen] = useState(!node.attrs.text && editor.isEditable), end = node.attrs.kind === 'end', what = end ? 'Endnote' : 'Footnote', small = what.toLowerCase();
  const [text, setText] = useState(String(node.attrs.text ?? ''));
  const ref = useRef<HTMLSpanElement>(null);
  // Words go into the document a moment after they are typed, and at once when the box closes, however it closes.
  const typed = useRef<string | null>(null), can = editor.isEditable && !onlySuggests(editor);
  const save = () => { const t = typed.current; typed.current = null; if (t !== null && t !== node.attrs.text) updateAttributes({ text: t }); };
  const saveNow = useRef(save);
  saveNow.current = save;
  useEffect(() => { if (typed.current === null) setText(String(node.attrs.text ?? '')); }, [node.attrs.text]);
  useEffect(() => { if (typed.current === null) return; const t = window.setTimeout(() => saveNow.current(), 500); return () => window.clearTimeout(t); }, [text]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as globalThis.Node)) { saveNow.current(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const area = useRef<HTMLTextAreaElement>(null);
  // The editor takes focus back after inserting; move it into the box once that has happened.
  useEffect(() => { if (!open || !editor.isEditable) return; const t = window.setTimeout(() => area.current?.focus(), 30); return () => window.clearTimeout(t); }, [open, editor]);
  return (
    <NodeViewWrapper as="span" className="doc-fn-wrap" contentEditable={false} ref={ref}>
      <button type="button" className={'doc-fn' + (end ? ' is-end' : '')} title={node.attrs.text || `Empty ${small}`} aria-label={`${what}: ${node.attrs.text || 'empty'}`} onClick={() => setOpen((v) => !v)} />
      {open && (
        <span className="doc-fn-pop" role="dialog" aria-label={what}>
          <b>{what}</b>
          <textarea ref={area} readOnly={!can} value={text} rows={3} placeholder={`Write the ${small}…`} aria-label={`${what} text`}
            onChange={(e) => { typed.current = e.target.value; setText(e.target.value); }} onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); save(); setOpen(false); editor.commands.focus(); } }} />
          {can && (
            <span className="doc-fn-row">
              <button type="button" className="btn small-btn" onClick={() => { save(); setOpen(false); editor.commands.focus(); }}>Done</button>
              <button type="button" className="btn small-btn ghost" onClick={() => { deleteNode(); editor.commands.focus(); }}>Remove {small}</button>
              <button type="button" className="btn small-btn ghost" onClick={() => { save(); updateAttributes({ kind: end ? 'foot' : 'end' }); }}>Make it {end ? 'a footnote' : 'an endnote'}</button>
            </span>
          )}
        </span>
      )}
    </NodeViewWrapper>
  );
}
export const Footnote = Node.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({
    text: { default: '' },
    // 'end': an endnote, listed after the text. `id` is there when a cross-reference points to it.
    kind: { default: 'foot', parseHTML: (el) => (el.getAttribute('data-kind') === 'end' ? 'end' : 'foot'), renderHTML: (a) => (a.kind === 'end' ? { 'data-kind': 'end' } : {}) },
    id: { default: '', parseHTML: (el) => el.getAttribute('data-id') ?? '', renderHTML: (a) => (a.id ? { 'data-id': a.id } : {}) },
  }),
  // Before superscript, which would take it for raised words.
  parseHTML: () => [{ tag: 'sup[data-footnote]', priority: 60, getAttrs: (el) => ({ text: (el as HTMLElement).getAttribute('data-text') ?? '' }) }],
  renderHTML: ({ HTMLAttributes, node }) => ['sup', mergeAttributes(HTMLAttributes, { 'data-footnote': '', 'data-text': node.attrs.text })],
  renderText: () => '',
  addNodeView: () => ReactNodeViewRenderer(FootnoteView),
  // After the words that are chosen, never in their place.
  addKeyboardShortcuts() {
    const add = (attrs: object) => this.editor.chain().setTextSelection(this.editor.state.selection.to).insertContent({ type: this.name, attrs: { text: '', ...attrs } }).run();
    return { 'Mod-Alt-f': () => add({}), 'Mod-Alt-d': () => add({ kind: 'end' }) };
  },
});

// ---------------------------------------------------------------------------------- table of contents
function TocView({ editor, node, selected }: NodeViewProps) {
  const of = listOf(node.attrs.of), read = () => { const refs = refsNow(editor), heads = of === 'headings' ? headList(refs) : [], nodes = listNodes(of, heads, refs); return { refs, heads, nodes }; };
  const now = read(), wants = of === 'index' || !!node.attrs.pages;
  const paged = useRefs(editor, () => (wants ? read().nodes.map((n) => pagesOf(editor.view, [n])) : [])).some(Boolean);
  const name = of === 'index' ? 'Index' : of === 'headings' ? 'Table of contents' : `List of ${of.toLowerCase()}s`;
  return (
    <NodeViewWrapper as="nav" className={'doc-toc' + (selected ? ' on' : '')} contentEditable={false} aria-label={name} data-drag-handle="">
      <ListView of={of} heads={now.heads} refs={now.refs} paged={paged} pages={(n) => (wants ? pagesOf(editor.view, n) : null)} go={(n) => goTo(editor, n)} />
    </NodeViewWrapper>
  );
}
export const TableOfContents = Node.create({
  name: 'toc',
  group: 'block',
  atom: true,
  draggable: true,
  // What it lists (headings unless it says so), and whether with page numbers: older ones have none.
  addAttributes: () => ({
    of: { default: null, parseHTML: (el) => { const v = el.getAttribute('data-of'); return v && listOf(v) !== 'headings' ? v : null; }, renderHTML: (a) => (a.of ? { 'data-of': a.of } : {}) },
    pages: { default: null, parseHTML: (el) => el.getAttribute('data-pages') === 'true' || null, renderHTML: (a) => (a.pages ? { 'data-pages': 'true' } : {}) },
  }),
  parseHTML: () => [{ tag: 'nav[data-toc]' }],
  renderHTML: ({ HTMLAttributes }) => ['nav', mergeAttributes(HTMLAttributes, { 'data-toc': '' })],
  addNodeView: () => ReactNodeViewRenderer(TocView),
});
// Footnotes in reading order, numbered from 1, for downloads and printing.
let footnoteNumbers = new WeakMap<JSONContent, number>();
export function numberFootnotes(doc: JSONContent): { n: number; text: string }[] {
  footnoteNumbers = new WeakMap();
  const list: { n: number; text: string }[] = [];
  const walk = (n: JSONContent) => { if (n.type === 'footnote' && n.attrs?.kind !== 'end') { footnoteNumbers.set(n, list.length + 1); list.push({ n: list.length + 1, text: String(n.attrs?.text ?? '') }); } (n.content ?? []).forEach(walk); };
  walk(doc);
  return list;
}
export const footnoteNumber = (n: JSONContent) => footnoteNumbers.get(n) ?? 0;

// ---------------------------------------------------------------------------------- change case, text size
export type CaseKind = 'sentence' | 'lower' | 'upper' | 'title';
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-–—“"(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
// Sentence case: a capital after the start of the selection and after . ! ? (as Word does).
const small = (t: string) => t.replace(/İ/g, 'i').toLowerCase(); // one letter, not an i with a second dot
function caseOf(text: string, kind: CaseKind, startsSentence: { v: boolean }) {
  if (kind === 'lower') return small(text);
  if (kind === 'upper') return text.toUpperCase();
  if (kind === 'title') return titleCase(text);
  let out = '';
  for (const ch of small(text)) {
    if (startsSentence.v && /\p{L}/u.test(ch)) { out += ch.toUpperCase(); startsSentence.v = false; } else out += ch;
    if (/[.!?]/.test(ch)) startsSentence.v = true;
  }
  return out;
}
// Changes the selected words' case; each run keeps its own formatting.
export function changeCase(editor: Editor, kind: CaseKind) {
  const { from, to, empty } = editor.state.selection;
  if (empty) return false;
  const tr = editor.state.tr, starts = { v: true }, edits: { from: number; to: number; text: string; marks: readonly import('@tiptap/pm/model').Mark[] }[] = [];
  editor.state.doc.nodesBetween(from, to, (n, pos) => {
    if (!n.isText) { if (n.isBlock) starts.v = true; return; }
    const a = Math.max(from, pos), b = Math.min(to, pos + n.nodeSize);
    const slice = n.text!.slice(a - pos, b - pos), next = caseOf(slice, kind, starts);
    if (next !== slice) edits.push({ from: a, to: b, text: next, marks: n.marks });
  });
  for (const e of edits.reverse()) tr.replaceWith(e.from, e.to, editor.schema.text(e.text, e.marks));
  if (!edits.length) return false;
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
// One step bigger or smaller on Word's list of sizes, from the size at the cursor.
export function stepTextSize(editor: Editor, dir: 1 | -1, base = 11) {
  const now = Number(editor.getAttributes('fontStyle').pt) || base;
  const next = dir > 0 ? SIZES.find((s) => s > now) ?? 96 : [...SIZES].reverse().find((s) => s < now) ?? 6;
  return editor.chain().focus().setMark('fontStyle', { ...editor.getAttributes('fontStyle'), pt: next }).run();
}

// ---------------------------------------------------------------------------------- read aloud
// The selection (or the document from the cursor) read by the device's own voice. Nothing is sent anywhere.
export function readAloud(editor: Editor): boolean {
  const synth = window.speechSynthesis;
  if (!synth) return false;
  if (synth.speaking) { synth.cancel(); return true; }
  const { from, to, empty } = editor.state.selection;
  const text = editor.state.doc.textBetween(empty ? from : from, empty ? editor.state.doc.content.size : to, '\n', ' ').trim();
  if (!text) return false;
  const say = new SpeechSynthesisUtterance(spoken(text));
  say.lang = 'en-GB';
  synth.speak(say);
  return true;
}
export const isReading = () => !!window.speechSynthesis?.speaking;

// The document's words as a .txt file.
export function downloadText(text: string, title: string) {
  const url = URL.createObjectURL(new Blob([inWords(text)], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${(title || 'Document').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Document'}.txt` });
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const WORD_EXTENSIONS = [Superscript, Subscript, Footnote, TableOfContents, ParagraphFlow];
