import { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Extension, Node, mergeAttributes, type Editor } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { GONE, isCap, newAnchor, pageList, refsOf, refText, type CapKind, type RefNode, type Refs, type Show, type Target } from '../refs';
import { headNumbersOf, numbersKey } from './listStyles';
import { EndnoteList } from './ListView';
import { pageLabel, pageOf, usePaged } from './pageNumbers';
import '../text-pane.css';

// Captions, cross-references and index entries in the editor. What each says comes from refs.ts.
export const refsNow = (editor: Editor): Refs => refsOf(editor.state.doc, headNumbersOf(editor));
/** The element of a part of the document. */
export const domAt = (view: EditorView, pos: number | undefined): Element | null => { if (pos === undefined) return null; const n = view.nodeDOM(pos); return n instanceof Element ? n : n?.parentElement ?? null; };
/** Goes to a part of the document and puts the cursor there. */
export function goTo(editor: Editor, n: RefNode | undefined) {
  if (n?.pos === undefined) return;
  const text = ['paragraph', 'heading'].includes(n.type ?? '');
  editor.view.focus();
  editor.chain().setTextSelection(n.pos + (text ? 1 : 0)).run();
  domAt(editor.view, n.pos)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
/** The pages some parts are on, as a list of numbers. Null in a pageless document. */
export function pagesOf(view: EditorView, nodes: RefNode[]): string | null {
  const els = nodes.map((n) => domAt(view, n.pos)).filter(Boolean) as Element[], pages = els.map((e) => pageOf(e));
  if (!els.length || pages[0] === null) return null;
  return pageList(pages as number[], (p) => pageLabel(els[0], p) ?? '');
}
/** Draws again when the text, its numbers or its pages change. */
export function useRefs<T>(editor: Editor, read: () => T): T {
  const [v, setV] = useState(0);
  useEffect(() => {
    const f = ({ transaction: t }: { transaction: Transaction }) => { if (t.docChanged || t.getMeta(numbersKey)) setV((n) => n + 1); };
    editor.on('transaction', f);
    return () => { editor.off('transaction', f); };
  }, [editor]);
  return usePaged(read, [editor, v]);
}

// ------------------------------------------------------------------------------------------ captions and anchors
const key = new PluginKey<{ doc: unknown; set: DecorationSet }>('doc-captions');
function draw(state: EditorState, head: string | null): DecorationSet {
  const refs = refsOf(state.doc, head), out: Decoration[] = [];
  for (const [n, label] of refs.caps) out.push(Decoration.node(n.pos!, n.pos! + state.doc.nodeAt(n.pos!)!.nodeSize, { 'data-cap-label': label + '. ' }));
  return DecorationSet.create(state.doc, out);
}
const uses = (state: EditorState) => { let yes = false; state.doc.descendants((n) => { if (yes) return false; if (n.attrs.cap || (n.type.name === 'footnote' && n.attrs.kind === 'end')) yes = true; return !yes; }); return yes; };
export const RefParts = Extension.create({
  name: 'refParts',
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: {
    // A caption's kind; its label and number are drawn before its words and are not in the text.
    cap: { default: null, keepOnSplit: false, parseHTML: (el) => { const v = el.getAttribute('data-cap-kind'); return isCap(v) ? v : null; }, renderHTML: (a) => (a.cap ? { 'data-cap-kind': a.cap } : {}) },
    anchor: { default: null, keepOnSplit: false, parseHTML: (el) => el.getAttribute('data-anchor') || null, renderHTML: (a) => (a.anchor ? { 'data-anchor': a.anchor } : {}) },
  } }],
  addProseMirrorPlugins() {
    const editor = this.editor, head = () => headNumbersOf(editor);
    return [new Plugin<{ doc: unknown; set: DecorationSet }>({
      key,
      state: { init: (_c, s: EditorState) => ({ doc: s.doc, set: uses(s) ? draw(s, null) : DecorationSet.empty }), apply: (tr, old, _o, s) => (tr.docChanged ? { doc: s.doc, set: uses(s) ? draw(s, null) : DecorationSet.empty } : old) },
      props: { decorations: (s) => key.getState(s)?.set },
      // The endnotes, listed after the text. They are written where they are referred to.
      view: (view) => {
        let root: Root | null = null, box: HTMLElement | null = null, last = '';
        const update = (v: EditorView, before?: EditorState) => {
          if (before && before.doc === v.state.doc) return;
          const refs = uses(v.state) ? refsOf(v.state.doc, head()) : null, words = refs?.end.length ? JSON.stringify(refs.end.map((e) => [e.text, e.node.pos])) : '';
          if (words === last) return;
          last = words;
          if (!words) { const r = root; window.setTimeout(() => r?.unmount()); box?.remove(); root = null; box = null; return; }
          if (!box) { box = document.createElement('section'); box.className = 'doc-ends'; box.setAttribute('aria-label', 'Endnotes'); box.contentEditable = 'false'; v.dom.parentElement?.append(box); root = createRoot(box); }
          root!.render(<EndnoteList refs={refs!} go={(n) => goTo(editor, n)} />);
        };
        window.setTimeout(() => { if (!editor.isDestroyed) update(view); });
        return { update, destroy: () => { const r = root; window.setTimeout(() => r?.unmount()); box?.remove(); } };
      },
    })];
  },
});
/** Makes sure a part of the document can be referred to, and says how: the anchor it carries. */
export function anchorOf(editor: Editor, t: Target): string {
  if (t.id) return t.id;
  const id = newAnchor(), node = editor.state.doc.nodeAt(t.node.pos!);
  if (!node) return '';
  editor.view.dispatch(editor.state.tr.setNodeMarkup(t.node.pos!, undefined, { ...node.attrs, [node.type.name === 'footnote' ? 'id' : 'anchor']: id }));
  return id;
}

/** A caption for the table, picture or chart the cursor is in or at, or a caption here. Above a table and under a picture. */
export function addCaption(editor: Editor) {
  editor.view.focus();
  const { state } = editor, { selection: sel, doc } = state, $from = sel.$from;
  let at = -1, kind: CapKind = 'Figure', above = false;
  const kindOf = (name: string): CapKind | null => (name === 'table' ? 'Table' : /chart/i.test(name) ? 'Chart' : /picture|image|figure|diagram|map|canvas|shape/i.test(name) ? 'Figure' : null);
  if (sel instanceof NodeSelection && kindOf(sel.node.type.name)) {
    const inline = sel.node.isInline;
    kind = kindOf(sel.node.type.name)!; above = kind === 'Table'; at = above ? sel.from : inline ? $from.after() : sel.to;
  } else for (let d = $from.depth; d > 0 && at < 0; d--) if ($from.node(d).type.name === 'table') { kind = 'Table'; above = true; at = $from.before(d); }
  const para = $from.parent;
  // In an ordinary line, that line becomes the caption; an empty one takes the kind of what is next to it.
  if (at < 0 && para.type.name === 'paragraph') {
    const i = $from.index($from.depth - 1), box = $from.node($from.depth - 1), next = box.maybeChild(i + 1), prev = i ? box.child(i - 1) : null;
    const k = (next && kindOf(next.type.name) === 'Table' ? 'Table' : prev && kindOf(prev.type.name)) || (next && kindOf(next.type.name)) || 'Figure';
    editor.view.dispatch(state.tr.setNodeMarkup($from.before(), undefined, { ...para.attrs, cap: k, pstyle: 'caption', keepNext: next && kindOf(next.type.name) === 'Table' ? true : para.attrs.keepNext }));
    return true;
  }
  if (at < 0) at = $from.depth ? $from.after(1) : sel.to;
  const $at = doc.resolve(at), type = state.schema.nodes.paragraph;
  if (!$at.parent.canReplaceWith($at.index(), $at.index(), type)) return false;
  editor.chain().insertContentAt(at, { type: 'paragraph', attrs: { cap: kind, pstyle: 'caption', ...(above ? { keepNext: true } : {}) } }).setTextSelection(at + 1).scrollIntoView().run();
  return true;
}
export function setCap(editor: Editor, cap: CapKind | null) {
  editor.view.focus();
  const { $from } = editor.state.selection;
  if ($from.parent.type.name === 'paragraph') editor.view.dispatch(editor.state.tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, cap }));
}

// ------------------------------------------------------------------------------------------ cross-references
export type RefAttrs = { target: string; show: Show; last: string };
function CrossRefView({ node, editor, selected }: NodeViewProps) {
  const a = node.attrs as RefAttrs;
  const now = useRefs(editor, () => { const t = refsNow(editor).byId.get(a.target); return { text: refText(t, a.show, () => pagesOf(editor.view, [t!.node])), kind: t?.kind }; });
  const note = now.kind === 'footnote' || now.kind === 'endnote';
  return (
    <NodeViewWrapper as="span" className={'doc-xref' + (now.text === null ? ' is-gone' : '') + (selected ? ' on' : '')} contentEditable={false}
      title={now.text === null ? `This pointed to ${a.last ? `“${a.last}”` : 'something'} that is no longer in the document. Click it to choose something else.` : a.show === 'page' && now.text === '–' ? 'The page number shows in Pages view and in print.' : undefined}>
      {now.text === null ? GONE : note && a.show === 'num' ? <sup>{now.text}</sup> : now.text}
    </NodeViewWrapper>
  );
}
export const CrossRef = Node.create({
  name: 'crossRef', group: 'inline', inline: true, atom: true, marks: '_',
  addAttributes: () => ({
    target: { default: '', parseHTML: (el) => el.getAttribute('data-target') ?? '', renderHTML: (a) => ({ 'data-target': a.target }) },
    show: { default: 'num', parseHTML: (el) => { const v = el.getAttribute('data-show'); return ['num', 'text', 'both', 'page'].includes(v ?? '') ? v : 'num'; }, renderHTML: (a) => ({ 'data-show': a.show }) },
    // What it said when it was made, to say what is missing if that goes.
    last: { default: '', parseHTML: (el) => el.textContent ?? '', renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: 'span[data-xref]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes, { 'data-xref': '' }), String(node.attrs.last ?? '')],
  renderText: ({ node }) => String(node.attrs.last ?? ''),
  addNodeView: () => ReactNodeViewRenderer(CrossRefView),
});
/** Changes something that stands in the text, and keeps it chosen if it was. */
export function setAt(editor: Editor, pos: number, name: string, attrs: Record<string, unknown>) {
  const { state } = editor, node = state.doc.nodeAt(pos), chosen = state.selection instanceof NodeSelection && state.selection.from === pos;
  if (node?.type.name !== name) return;
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs }, node.marks);
  editor.view.dispatch(chosen ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr);
}
/** Puts a cross-reference in the text, or changes the one chosen. */
export function insertRef(editor: Editor, t: Target, show: Show) {
  const { selection } = editor.state, old = selection instanceof NodeSelection && selection.node.type.name === 'crossRef' ? selection.from : null;
  editor.view.focus();
  const target = anchorOf(editor, t), attrs = { target, show, last: (refText(t, 'num', () => null) ?? '').slice(0, 80) };
  if (old !== null) setAt(editor, old, 'crossRef', attrs);
  else editor.chain().insertContent({ type: 'crossRef', attrs }).run();
}

// ------------------------------------------------------------------------------------------ index entries
function IndexEntryView({ node, editor, selected }: NodeViewProps) {
  if (!editor.isEditable) return <NodeViewWrapper as="span" className="doc-ix-none" />;
  const words = [node.attrs.term, node.attrs.sub].filter(Boolean).join(', ');
  return <NodeViewWrapper as="span" className={'doc-ix' + (selected ? ' on' : '')} contentEditable={false} role="img" aria-label={`Index entry: ${words}`} title={`Index entry: ${words}. Learners don’t see this, and it doesn’t print.`} />;
}
export const IndexEntry = Node.create({
  name: 'indexEntry', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({
    term: { default: '', parseHTML: (el) => el.getAttribute('data-term') ?? '', renderHTML: (a) => ({ 'data-term': a.term }) },
    sub: { default: '', parseHTML: (el) => el.getAttribute('data-sub') ?? '', renderHTML: (a) => (a.sub ? { 'data-sub': a.sub } : {}) },
  }),
  parseHTML: () => [{ tag: 'span[data-index-entry]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-index-entry': '' })],
  renderText: () => '',
  addNodeView: () => ReactNodeViewRenderer(IndexEntryView),
});
/** Marks the word selected, or the word the cursor is in, for the index. */
export function markEntry(editor: Editor) {
  editor.view.focus();
  const { state } = editor, { from, to, $from, empty } = state.selection;
  let term = state.doc.textBetween(from, to, ' ').trim().slice(0, 120), at = to;
  if (empty && $from.parent.isTextblock) {
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc'), after = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, undefined, '\ufffc');
    const a = /[\p{L}\p{N}'’-]*$/u.exec(before)?.[0] ?? '', b = /^[\p{L}\p{N}'’-]*/u.exec(after)?.[0] ?? '';
    term = a + b; at = to + b.length;
  }
  const tr = state.tr.insert(at, state.schema.nodes.indexEntry.create({ term }));
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
}
export const selectedNode = (editor: Editor, ...names: string[]) => { const s = editor.state.selection; return s instanceof NodeSelection && names.includes(s.node.type.name) ? s : null; };
export const REF_NODES = [RefParts, CrossRef, IndexEntry];
