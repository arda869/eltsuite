import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { boxCss, readBox, SIDES, type Box, type Edge, type Side } from '../box';
import type { DocStyles } from '../documentLayout';
import { textBlocks, type Mixed } from '../textLook';

// Borders and shading as part of a paragraph: `box`, drawn on the page with its neighbours' (box.ts).
const key = new PluginKey<DecorationSet>('paragraph-box');
type Store = { styles?: DocStyles };
function draw(doc: PMNode, styles?: DocStyles) {
  const out: Decoration[] = [];
  doc.descendants((n, pos, parent, i) => {
    if (!n.isTextblock) return true;
    if (n.attrs.box) {
      const p = (x: PMNode | null | undefined) => (x ? { type: x.type.name, attrs: x.attrs } : null), css = boxCss(p(n)!, i ? p(parent!.child(i - 1)) : null, p(parent!.maybeChild(i + 1)), styles);
      if (css) out.push(Decoration.node(pos, pos + n.nodeSize, { class: 'is-boxed', style: css }));
    }
    return false;
  });
  return DecorationSet.create(doc, out);
}
export const ParagraphBox = Extension.create<object, Store>({
  name: 'paragraphBox',
  addStorage: () => ({}),
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: { box: {
    default: null,
    parseHTML: (el) => readBox(el.getAttribute('data-box')),
    renderHTML: (a) => { const b = readBox(a.box); return b ? { 'data-box': JSON.stringify(b) } : {}; },
  } } }],
  addProseMirrorPlugins() {
    const store = this.storage;
    return [new Plugin<DecorationSet>({
      key,
      state: { init: (_c, s: EditorState) => draw(s.doc, store.styles), apply: (tr, old, _o, s) => (tr.docChanged || tr.getMeta(key) ? draw(s.doc, store.styles) : old) },
      props: { decorations: (s) => key.getState(s) },
    })];
  },
});
/** The document's styles say how much space there is between joined paragraphs. */
export function setBoxStyles(editor: Editor, styles?: DocStyles) {
  const store = (editor.storage as { paragraphBox?: Store }).paragraphBox;
  if (!store || store.styles === styles) return;
  store.styles = styles;
  editor.view.dispatch(editor.state.tr.setMeta(key, true).setMeta('addToHistory', false));
}

export type SideChoice = 'all' | Side;
const one = <T,>(list: T[]): Mixed<T> => (list.length && list.every((x) => JSON.stringify(x) === JSON.stringify(list[0])) ? list[0] : undefined);
/** The borders and shading of the paragraphs chosen; undefined where they differ. */
export function boxNow(editor: Editor, side: SideChoice) {
  const boxes = textBlocks(editor).map(({ node }) => readBox(node.attrs.box)), sides = side === 'all' ? SIDES : [side];
  return { edge: one(boxes.flatMap((b) => sides.map((s) => b?.[s] ?? null))), pad: one(boxes.map((b) => b?.pad ?? null)), fill: one(boxes.map((b) => b?.fill ?? null)), any: boxes.some(Boolean), lines: boxes.some((b) => b && SIDES.some((s) => b[s])) };
}
const PEN: Edge = { w: 1, c: '#262420', s: 'solid' };
/** Changes borders (null takes them away), the space inside and the shading of the paragraphs chosen. */
export function setBox(editor: Editor, side: SideChoice, p: { edge?: Partial<Edge> | null; pad?: number | null; fill?: string | null }) {
  editor.view.focus();
  const tr = editor.state.tr;
  for (const { node, pos } of textBlocks(editor)) {
    const b: Box = { ...(readBox(node.attrs.box) ?? {}) }, near = SIDES.map((s) => b[s]).find(Boolean) ?? PEN;
    if (p.edge !== undefined) for (const s of side === 'all' ? SIDES : [side]) { if (p.edge === null) delete b[s]; else b[s] = { ...(b[s] ?? near), ...p.edge }; }
    if (p.pad !== undefined) { if (p.pad === null) delete b.pad; else b.pad = p.pad; }
    if (p.fill !== undefined) { if (p.fill === null) delete b.fill; else b.fill = p.fill; }
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, box: readBox(b) });
  }
  if (tr.docChanged) editor.view.dispatch(tr);
}
export function clearBox(editor: Editor) {
  editor.view.focus();
  const tr = editor.state.tr;
  for (const { node, pos } of textBlocks(editor)) if (node.attrs.box) tr.setNodeMarkup(pos, undefined, { ...node.attrs, box: null });
  if (tr.docChanged) editor.view.dispatch(tr);
}
