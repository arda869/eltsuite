import { useEffect, useRef, useState } from 'react';
import { numberJson, numbersOf } from './numbering';
import { headNumbersOf, numbersKey } from './word/listStyles';
import { Mark, Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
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
  const [open, setOpen] = useState(!node.attrs.text && editor.isEditable);
  const [text, setText] = useState(String(node.attrs.text ?? ''));
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => setText(String(node.attrs.text ?? '')), [node.attrs.text]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as globalThis.Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const area = useRef<HTMLTextAreaElement>(null);
  // The editor takes focus back after inserting; move it into the box once that has happened.
  useEffect(() => { if (!open || !editor.isEditable) return; const t = window.setTimeout(() => area.current?.focus(), 30); return () => window.clearTimeout(t); }, [open, editor]);
  const save = () => { if (text !== node.attrs.text) updateAttributes({ text }); };
  return (
    <NodeViewWrapper as="span" className="doc-fn-wrap" contentEditable={false} ref={ref}>
      <button type="button" className="doc-fn" title={node.attrs.text || 'Empty footnote'} aria-label={`Footnote: ${node.attrs.text || 'empty'}`} onClick={() => setOpen((v) => !v)} />
      {open && (
        <span className="doc-fn-pop" role="dialog" aria-label="Footnote">
          <b>Footnote</b>
          <textarea ref={area} readOnly={!editor.isEditable} value={text} rows={3} placeholder="Write the footnote…" aria-label="Footnote text"
            onChange={(e) => setText(e.target.value)} onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); save(); setOpen(false); editor.commands.focus(); } }} />
          {editor.isEditable && (
            <span className="doc-fn-row">
              <button type="button" className="btn small-btn" onClick={() => { save(); setOpen(false); editor.commands.focus(); }}>Done</button>
              <button type="button" className="btn small-btn ghost" onClick={() => { deleteNode(); editor.commands.focus(); }}>Remove footnote</button>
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
  addAttributes: () => ({ text: { default: '' } }),
  parseHTML: () => [{ tag: 'sup[data-footnote]', getAttrs: (el) => ({ text: (el as HTMLElement).getAttribute('data-text') ?? '' }) }],
  renderHTML: ({ HTMLAttributes, node }) => ['sup', mergeAttributes(HTMLAttributes, { 'data-footnote': '', 'data-text': node.attrs.text })],
  renderText: () => '',
  addNodeView: () => ReactNodeViewRenderer(FootnoteView),
  addKeyboardShortcuts() { return { 'Mod-Alt-f': () => this.editor.commands.insertContent({ type: this.name, attrs: { text: '' } }) }; },
});

// ---------------------------------------------------------------------------------- table of contents
type Heading = { level: number; text: string; pos: number; num?: string };
const headingsOf = (editor: Editor): Heading[] => {
  const out: Heading[] = [], nums = numbersOf(editor.state.doc, headNumbersOf(editor)).heads;
  editor.state.doc.descendants((n, pos) => { if (n.type.name !== 'heading' || Number(n.attrs.level) > 3) return; const text = n.textBetween(0, n.content.size, ' ', () => '').trim(); if (text) out.push({ level: Number(n.attrs.level) || 1, text, pos, num: nums.get(pos)?.label }); });
  return out;
};
function TocView({ editor, selected }: NodeViewProps) {
  const [heads, setHeads] = useState<Heading[]>(() => headingsOf(editor));
  useEffect(() => {
    const update = () => setHeads(headingsOf(editor));
    // Also when the headings’ numbers are switched on or off.
    const redrawn = ({ transaction: t }: { transaction: { getMeta: (k: typeof numbersKey) => unknown } }) => { if (t.getMeta(numbersKey)) update(); };
    editor.on('update', update); editor.on('transaction', redrawn);
    return () => { editor.off('update', update); editor.off('transaction', redrawn); };
  }, [editor]);
  const go = (h: Heading) => {
    editor.chain().setTextSelection(h.pos + 1).run();
    (editor.view.nodeDOM(h.pos) as HTMLElement | null)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <NodeViewWrapper as="nav" className={'doc-toc' + (selected ? ' on' : '')} contentEditable={false} aria-label="Table of contents" data-drag-handle="">
      <b className="doc-toc-h">Contents</b>
      {heads.length ? (
        <ol className="doc-toc-list">
          {heads.map((h, i) => <li key={i} className={'lv' + h.level}><button type="button" onClick={() => go(h)}>{h.num && <span className="doc-toc-num">{h.num}</span>}{h.text}</button></li>)}
        </ol>
      ) : <p className="doc-toc-empty">Headings appear here. Use Heading 1, 2 or 3 in the text and the contents update as you write.</p>}
    </NodeViewWrapper>
  );
}
export const TableOfContents = Node.create({
  name: 'toc',
  group: 'block',
  atom: true,
  draggable: true,
  parseHTML: () => [{ tag: 'nav[data-toc]' }],
  renderHTML: ({ HTMLAttributes }) => ['nav', mergeAttributes(HTMLAttributes, { 'data-toc': '' })],
  addNodeView: () => ReactNodeViewRenderer(TocView),
});
// The headings a downloaded table of contents lists, from the document's JSON.
export function tocEntries(doc: JSONContent, head: string | null = null): { level: number; text: string; num?: string; node: JSONContent }[] {
  const out: { level: number; text: string; num?: string; node: JSONContent }[] = [], nums = numberJson(doc, head).heads;
  const text = (n: JSONContent): string => n.type === 'text' ? n.text ?? '' : (n.content ?? []).map(text).join('');
  const walk = (n: JSONContent) => { if (n.type === 'heading') { const t = text(n).trim(); if (t && !(Number(n.attrs?.level) > 3)) out.push({ level: Number(n.attrs?.level) || 1, text: t, num: nums.get(n)?.label, node: n }); } else (n.content ?? []).forEach(walk); };
  walk(doc);
  return out;
}

// Footnotes in reading order, numbered from 1, for downloads and printing.
let footnoteNumbers = new WeakMap<JSONContent, number>();
export function numberFootnotes(doc: JSONContent): { n: number; text: string }[] {
  footnoteNumbers = new WeakMap();
  const list: { n: number; text: string }[] = [];
  const walk = (n: JSONContent) => { if (n.type === 'footnote') { footnoteNumbers.set(n, list.length + 1); list.push({ n: list.length + 1, text: String(n.attrs?.text ?? '') }); } (n.content ?? []).forEach(walk); };
  walk(doc);
  return list;
}
export const footnoteNumber = (n: JSONContent) => footnoteNumbers.get(n) ?? 0;

// ---------------------------------------------------------------------------------- change case, text size
export type CaseKind = 'sentence' | 'lower' | 'upper' | 'title';
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-–—“"(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
// Sentence case: a capital after the start of the selection and after . ! ? (as Word does).
function caseOf(text: string, kind: CaseKind, startsSentence: { v: boolean }) {
  if (kind === 'lower') return text.toLowerCase();
  if (kind === 'upper') return text.toUpperCase();
  if (kind === 'title') return titleCase(text);
  let out = '';
  for (const ch of text.toLowerCase()) {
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
    if (next !== slice && next.length === slice.length) edits.push({ from: a, to: b, text: next, marks: n.marks });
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
  const say = new SpeechSynthesisUtterance(text);
  say.lang = 'en-GB';
  synth.speak(say);
  return true;
}
export const isReading = () => !!window.speechSynthesis?.speaking;

// The document's words as a .txt file.
export function downloadText(text: string, title: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${(title || 'Document').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Document'}.txt` });
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const WORD_EXTENSIONS = [Superscript, Subscript, Footnote, TableOfContents, ParagraphFlow];
