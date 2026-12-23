import { mergeAttributes, Node, type Editor, type JSONContent } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { useEditorClass } from './context';
import { UiIcon } from '../components/UiIcon';
import { PictureDialog } from './Picture';
import { contactOf, ReadingPiece } from './ReadingFrame';
import { boxInStyle, isBlank, isReading, line, moreOf, newPiece, para, piece, placeholder, pricePrefix, READING, type LineAs, type ReadingStyle } from './readingLooks';

// The pieces of the reading looks (readingLooks.ts) while editing: a person, a question, a place, an ad, a
// section of a menu, and the single lines in them. Enter and Tab go from line to line, as in a form.

/** The place for a photo that isn't there yet. Learners and paper never see it. */
export function PhotoPlace({ label, onPick, className = '' }: { label: string; onPick: (src: string, alt: string, credit: string) => void; className?: string }) {
  const { classId } = useEditorClass();
  const [open, setOpen] = useState(false);
  return (
    <span className={'bx-add-photo ' + className} contentEditable={false}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(true)}><UiIcon name="picture" size={20} /><b>{label}</b></button>
      {open && <PictureDialog classId={classId} onClose={() => setOpen(false)} pick={{ title: label, options: null, open: true, onPick: (src, about) => { setOpen(false); onPick(src, about.alt ?? '', about.credit ?? ''); } }} />}
    </span>
  );
}

/** The text box a position is in: where it starts, and the box itself. */
function boxAround(state: EditorState, pos: number): { pos: number; node: PMNode } | null {
  const $p = state.doc.resolve(pos);
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === 'textBox') return { pos: $p.before(d), node: $p.node(d) };
  return null;
}
const styleOf = (n: PMNode | undefined | null) => String(n?.attrs.style ?? '');

function PartView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const pos = typeof getPos === 'function' ? getPos() : undefined;
  const box = typeof pos === 'number' && pos <= editor.state.doc.content.size ? boxAround(editor.state, pos) : null;
  const style = styleOf(box?.node);
  const m = moreOf(box?.node.attrs);
  return (
    <NodeViewWrapper className="bx-part-node">
      <ReadingPiece
        kind={String(node.attrs.kind)}
        n={1}
        editing
        src={String(node.attrs.src ?? '')}
        alt={String(node.attrs.alt ?? '')}
        style={style}
        contact={style === 'ads' && m.strips ? contactOf(node.toJSON() as JSONContent) || 'How to get in touch' : ''}
        photo={editor.isEditable ? <PhotoPlace label="Add a photo" onPick={(src, alt) => updateAttributes({ src, alt })} /> : null}
      >
        <NodeViewContent className="bx-edit" />
      </ReadingPiece>
    </NodeViewWrapper>
  );
}

export const TextBoxPart = Node.create({
  name: 'textBoxPart',
  content: '(block | boxLine)+',
  defining: true,
  isolating: true,
  selectable: false,
  addAttributes: () => ({ kind: { default: 'item' }, src: { default: '' }, suiteRef: { default: '', renderHTML: () => ({}) }, alt: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-text-box-part]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-text-box-part': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(PartView),
});

export const BoxLine = Node.create({
  name: 'boxLine',
  content: 'inline*',
  defining: true,
  priority: 1010, // its lines are read before an ordinary paragraph is
  addAttributes: () => ({ as: { default: 'title', parseHTML: (el) => el.getAttribute('data-as') || 'title', renderHTML: (a) => ({ 'data-as': a.as }) } }),
  parseHTML: () => [{ tag: 'p[data-box-line]', priority: 60, context: 'textBoxPart/' }],
  renderHTML: ({ node, HTMLAttributes }) => ['p', mergeAttributes(HTMLAttributes, { 'data-box-line': '', class: `bx-l bx-${node.attrs.as}` }), ['span', 0]],
  addProseMirrorPlugins: () => [typingPlaces()],
  addKeyboardShortcuts() {
    const run = (f: (s: EditorState) => Transaction | true | null) => ({ editor }: { editor: Editor }) => {
      const tr = f(editor.state);
      if (tr && tr !== true) editor.view.dispatch(tr.scrollIntoView());
      return !!tr;
    };
    return { Enter: run(enter), Tab: run((s) => tab(s, 1)), 'Shift-Tab': run((s) => tab(s, -1)), Backspace: run(backspace), Delete: run(del) };
  },
});

// ------------------------------------------------------------------ typing places

function typingPlaces() {
  const key = new PluginKey<DecorationSet>('boxLines');
  const build = (doc: PMNode) => {
    const out: Decoration[] = [];
    doc.descendants((box, pos) => {
      if (box.type.name !== 'textBox') return !box.isTextblock;
      const style = styleOf(box);
      if (!isReading(style)) return false;
      const m = moreOf(box.attrs);
      let items = 0, results = 0;
      const empty = (n: PMNode, at: number, ph: string) => { if (ph && n.isTextblock && !n.content.size) out.push(Decoration.node(at, at + n.nodeSize, { class: 'bx-empty', 'data-ph': ph })); };
      box.forEach((part, off, i) => {
        const at = pos + 1 + off;
        if (part.type.name !== 'textBoxPart') { if (i === 0 && box.childCount === 1) empty(part, at, placeholder(style, 'text')); return; }
        const result = part.attrs.kind === 'result';
        const n = result ? ++results : ++items;
        out.push(Decoration.node(at, at + part.nodeSize, { class: `bx-at k${((n - 1) % 4) + 1}${result ? ' bx-at-result' : ''}`, style: `--bx-i: ${n}` }));
        const blocks: PMNode[] = [];
        part.forEach((l) => { if (l.type.name !== 'boxLine') blocks.push(l); });
        part.forEach((l, o) => {
          const p = at + 1 + o;
          if (l.type.name === 'boxLine') {
            empty(l, p, placeholder(style, l.attrs.as as LineAs));
            const sign = l.attrs.as === 'price' ? pricePrefix(l.textContent, m) : '';
            if (sign) out.push(Decoration.node(p, p + l.nodeSize, { class: 'bx-signed', style: `--bx-sign: "${sign}"` }));
          } else if (blocks.length === 1) empty(l, p, placeholder(style, result ? 'result' : 'text'));
        });
      });
      return false;
    });
    return DecorationSet.create(doc, out);
  };
  return new Plugin<DecorationSet>({
    key,
    state: { init: (_, s) => build(s.doc), apply: (tr, old, _o, s) => (tr.docChanged ? build(s.doc) : old) },
    props: { decorations: (s) => key.getState(s) },
  });
}

// ------------------------------------------------------------------ the keyboard

type At = { part: PMNode; partPos: number; line: PMNode; linePos: number; index: number; box: PMNode; boxPos: number; partIndex: number; style: ReadingStyle; atStart: boolean; atEnd: boolean };
function where(state: EditorState): At | null {
  const { $from, empty } = state.selection;
  if (!empty || !(state.selection instanceof TextSelection) || $from.depth < 2) return null;
  const d = $from.depth - 1;
  const part = $from.node(d);
  if (part.type.name !== 'textBoxPart' || d < 1) return null;
  const box = $from.node(d - 1);
  const style = styleOf(box);
  if (box.type.name !== 'textBox' || !isReading(style) || !READING[style].part) return null;
  return { part, partPos: $from.before(d), line: $from.parent, linePos: $from.before(d + 1), index: $from.index(d), box, boxPos: $from.before(d - 1), partIndex: $from.index(d - 1), style, atStart: $from.parentOffset === 0, atEnd: $from.parentOffset === $from.parent.content.size };
}
const put = (tr: Transaction, pos: number, bias = 1) => tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(pos, tr.doc.content.size))), bias));
const make = (state: EditorState, json: JSONContent) => state.schema.nodeFromJSON(json);
const DISH: LineAs[] = ['dish', 'price', 'desc'];

/** The next piece's first line, or a new piece when this is the last. */
function onward(state: EditorState, w: At, tr: Transaction = state.tr): Transaction | true {
  const after = w.partPos + w.part.nodeSize;
  const next = w.partIndex + 1 < w.box.childCount ? w.box.child(w.partIndex + 1) : null;
  if (next?.type.name === 'textBoxPart' && next.attrs.kind === w.part.attrs.kind) return put(tr, after + 1);
  if (w.part.attrs.kind === 'result' || piecesIn(w.box).length >= READING[w.style].part!.max) return next ? put(tr, after + 1) : tr.docChanged ? tr : true;
  return put(tr.insert(after, make(state, newPiece(w.style))), after + 1);
}
function enter(state: EditorState): Transaction | true | null {
  const w = where(state);
  if (!w) return null;
  const next = w.index + 1 < w.part.childCount ? w.part.child(w.index + 1) : null;
  const end = w.linePos + w.line.nodeSize;
  if (w.line.type.name !== 'boxLine') {
    // At the end of an answer in an interview, Enter asks the next question.
    if (w.style === 'interview' && !next && w.atEnd && w.line.isTextblock) return w.line.content.size ? onward(state, w) : true;
    // In the text before a last line (a tip, how to get in touch), an empty line goes on to it.
    if (next?.type.name === 'boxLine' && w.line.type.name === 'paragraph' && !w.line.content.size) return put(w.index > 1 ? state.tr.delete(w.linePos, end) : state.tr, w.index > 1 ? w.linePos + 1 : end + 1);
    return null;
  }
  const as = w.line.attrs.as as LineAs;
  if (as === 'option') {
    if (!w.line.content.size) {
      const others = childrenOf(w.part).filter((n) => n.attrs.as === 'option').length;
      if (next || others < 2) return next ? put(state.tr, end + 1) : onward(state, w);
      // An empty answer after the others: the question is finished, so go on to the next one.
      const rest = w.part.copy(w.part.content.cut(0, w.linePos - w.partPos - 1));
      return onward(state, { ...w, part: rest }, state.tr.delete(w.linePos, end));
    }
    if (w.atEnd && next?.attrs.as === 'option' && !next.content.size) return put(state.tr, end + 1);
    return state.tr.split(state.selection.from);
  }
  if (DISH.includes(as)) {
    if (as === 'dish' && !w.line.content.size && w.index > 1) {
      // An empty dish: this section is finished, so start the next one.
      const g = dishGroup(w);
      const tr = state.tr.delete(g.from, g.to);
      const after = tr.mapping.map(w.partPos + w.part.nodeSize);
      const more = w.partIndex + 1 < w.box.childCount;
      return put(more ? tr : tr.insert(after, make(state, newPiece('menu'))), after + 1);
    }
    const hidden = moreOf(w.box.attrs).descs === false;
    if (next && DISH.includes(next.attrs.as) && !(hidden && next.attrs.as === 'desc')) return put(state.tr, end + 1);
    const g = dishGroup(w);
    if (g.to < w.partPos + w.part.nodeSize - 1) return put(state.tr, g.to + 1);
    return put(state.tr.insert(g.to, ['dish', 'price', 'desc'].map((l) => make(state, line(l as LineAs)))), g.to + 1);
  }
  if (next) return put(state.tr, end + 1);
  if (as === 'title') return put(state.tr.insert(end, make(state, para())), end + 1);
  return onward(state, w);
}
/** The dish the caret is on: its name, price and description. */
function dishGroup(w: At) {
  let from = w.linePos, i = w.index;
  while (i > 0 && w.part.child(i).attrs.as !== 'dish' && DISH.includes(w.part.child(i - 1).attrs.as)) from -= w.part.child(--i).nodeSize;
  let to = from, j = i;
  do to += w.part.child(j++).nodeSize; while (j < w.part.childCount && ['price', 'desc'].includes(w.part.child(j).attrs.as));
  return { from, to, first: i, count: j - i };
}
function tab(state: EditorState, dir: 1 | -1): Transaction | true | null {
  const w = where(state);
  if (!w || w.line.type.name !== 'boxLine') return null;
  if (dir > 0) return w.index + 1 < w.part.childCount ? put(state.tr, w.linePos + w.line.nodeSize + 1) : enter(state);
  return w.index > 0 ? put(state.tr, w.linePos - 1, -1) : true;
}
function backspace(state: EditorState): Transaction | true | null {
  const w = where(state);
  if (!w || !w.atStart) return null;
  const isLine = w.line.type.name === 'boxLine';
  const back = () => put(state.tr, w.linePos - 1, -1);
  if (!isLine) return w.index > 0 && w.part.child(w.index - 1).type.name === 'boxLine' ? back() : null;
  if (w.line.content.size) return w.index > 0 ? back() : true;
  const as = w.line.attrs.as as LineAs;
  if (as === 'title' && w.index === 0) {
    // Nothing in this piece: Backspace takes it away, as it does an empty line.
    if (!isBlank(w.part.toJSON() as JSONContent) || piecesIn(w.box).length < 2) return true;
    return put(state.tr.delete(w.partPos, w.partPos + w.part.nodeSize), w.partPos - 1, -1);
  }
  if (as === 'option') return childrenOf(w.part).filter((n) => n.attrs.as === 'option').length > 1 ? put(state.tr.delete(w.linePos, w.linePos + w.line.nodeSize), w.linePos - 1, -1) : back();
  if (as === 'dish') {
    const g = dishGroup(w);
    const blank = Array.from({ length: g.count }, (_, i) => w.part.child(g.first + i)).every((n) => !n.content.size);
    if (blank && childrenOf(w.part).filter((n) => n.attrs.as === 'dish').length > 1) return put(state.tr.delete(g.from, g.to), g.from - 1, -1);
  }
  return back();
}
/** Delete at the end of a line never pulls the next line up into it. */
function del(state: EditorState): Transaction | true | null {
  const w = where(state);
  if (!w || !w.atEnd) return null;
  const next = w.index + 1 < w.part.childCount ? w.part.child(w.index + 1) : null;
  return w.line.type.name === 'boxLine' || next?.type.name === 'boxLine' ? true : null;
}

// ------------------------------------------------------------------ changing a box

const childrenOf = (n: PMNode) => { const out: PMNode[] = []; n.forEach((c) => out.push(c)); return out; };
export type PieceAt = { node: PMNode; pos: number };
/** A box's pieces with where they are, counted from the box. */
export function piecesIn(box: PMNode, kind = 'item'): PieceAt[] {
  const out: PieceAt[] = [];
  box.forEach((n, off) => { if (n.type.name === 'textBoxPart' && n.attrs.kind === kind) out.push({ node: n, pos: off + 1 }); });
  return out;
}

/** Change a box's style. The words come along, whatever the two styles are made of. */
export function setBoxStyle(editor: Editor, pos: number, style: string) {
  const box = editor.state.doc.nodeAt(pos);
  if (box?.type.name !== 'textBox' || box.attrs.style === style) return;
  const next = editor.schema.nodeFromJSON(boxInStyle(box.toJSON() as JSONContent, style));
  const tr = editor.state.tr;
  const chosen = editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos;
  if (next.content.eq(box.content)) tr.setNodeMarkup(pos, undefined, next.attrs);
  else {
    tr.replaceWith(pos, pos + box.nodeSize, next);
    if (chosen) tr.setSelection(NodeSelection.create(tr.doc, pos));
    else put(tr, pos + 1);
  }
  editor.view.dispatch(tr);
}
export function addPiece(editor: Editor, pos: number, kind: 'item' | 'result' = 'item') {
  const box = editor.state.doc.nodeAt(pos);
  if (!box || !isReading(box.attrs.style)) return;
  const all = piecesIn(box, kind);
  const last = all[all.length - 1] ?? (kind === 'result' ? piecesIn(box).pop() : undefined);
  const at = pos + (last ? last.pos + last.node.nodeSize : 1 + box.content.size);
  const made = kind === 'result' ? piece([para()], 'result') : newPiece(box.attrs.style as ReadingStyle);
  const tr = put(editor.state.tr.insert(at, editor.schema.nodeFromJSON(made)), at + 1);
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}
export function removePiece(editor: Editor, pos: number, piecePos: number) {
  const at = pos + piecePos;
  const n = editor.state.doc.nodeAt(at);
  if (n?.type.name !== 'textBoxPart') return;
  editor.view.dispatch(editor.state.tr.delete(at, at + n.nodeSize));
}
export const setPiece = (editor: Editor, at: number, attrs: Record<string, unknown>) => {
  const n = editor.state.doc.nodeAt(at);
  if (n?.type.name === 'textBoxPart') editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...n.attrs, ...attrs }));
};
/** A new sign for a menu's prices. A sign typed by hand makes way for it. */
export function setCurrency(editor: Editor, pos: number, currency: string) {
  const box = editor.state.doc.nodeAt(pos);
  if (!box) return;
  const tr = editor.state.tr;
  const typed: number[] = [];
  box.descendants((n, off) => {
    if (n.type.name !== 'boxLine') return true;
    if (n.attrs.as === 'price' && /^[£€$]\d/.test(n.textContent)) typed.push(pos + 1 + off + 1);
    return false;
  });
  typed.reverse().forEach((at) => tr.delete(at, at + 1));
  tr.setNodeMarkup(pos, undefined, { ...box.attrs, more: { ...moreOf(box.attrs), currency } });
  editor.view.dispatch(tr);
}
