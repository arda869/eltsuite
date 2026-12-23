import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';
import { indentsOf } from './DocumentStructure';
import { flowOf, leadsExercise, type PageFlow } from './pagination';
import type { DocStyles, Layout } from './documentLayout';
import { styleKey, type StyleKey } from './styles';

// How the text at the cursor or in the selection looks, for the pane at the right (TextPane.tsx) and the toolbar.
// Each part is its value, or `undefined` where the selection has more than one.
export type { StyleKey };
export type Mixed<T> = T | undefined;
const one = <T,>(list: T[]): Mixed<T> => (list.every((x) => x === list[0]) ? list[0] : undefined);

export const styleKeyOf = (n: PMNode, styles?: DocStyles): StyleKey => styleKey(n.type.name, n.attrs, styles);

/** The paragraphs and headings the cursor or the selection is in. None when an item is chosen instead. */
export function textBlocks(editor: Editor): { node: PMNode; pos: number }[] {
  const { selection, doc } = editor.state, out: { node: PMNode; pos: number }[] = [];
  if (selection instanceof NodeSelection && selection.node.isAtom) return out;
  for (const r of selection.ranges) doc.nodesBetween(r.$from.pos, r.$to.pos, (node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') out.push({ node, pos });
  });
  return out;
}

type Font = { family: string | null; pt: number | null };
// The font marks of the words selected, or of what is typed next.
function fontMarks(editor: Editor): { font: Font; block: PMNode | null; pos: number }[] {
  const { selection, doc, storedMarks } = editor.state, out: { font: Font; block: PMNode | null; pos: number }[] = [];
  const read = (marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[]): Font => { const a = marks.find((m) => m.type.name === 'fontStyle')?.attrs; return { family: (a?.family as string) ?? null, pt: (a?.pt as number) ?? null }; };
  if (selection.empty) return [{ font: read(storedMarks ?? selection.$from.marks()), block: selection.$from.parent, pos: selection.$from.depth ? selection.$from.before() : 0 }];
  for (const r of selection.ranges) doc.nodesBetween(r.$from.pos, r.$to.pos, (node, pos, parent) => {
    if (node.isText) out.push({ font: read(node.marks), block: parent, pos: doc.resolve(pos).before() });
  });
  return out.length ? out : [{ font: read(selection.$from.marks()), block: selection.$from.parent, pos: selection.$from.depth ? selection.$from.before() : 0 }];
}

// The size a paragraph's own look gives its words, in points: a heading is larger than the document's text.
function styleSize(editor: Editor, block: PMNode | null, pos: number, layout: Layout): number {
  if (!block) return layout.pt;
  const own = layout.styles?.[styleKeyOf(block, layout.styles)]?.pt;
  if (own) return own;
  if (block.type.name !== 'heading' && !block.attrs.pstyle) return layout.pt;
  const el = editor.view.nodeDOM(pos), root = editor.view.dom;
  const size = el instanceof HTMLElement ? parseFloat(getComputedStyle(el).fontSize) : 0, base = parseFloat(getComputedStyle(root).fontSize);
  return size && base ? Math.round((size / base) * layout.pt * 2) / 2 : layout.pt;
}

/** The font (null: the document's) and the size of the text, as shown. */
export function fontNow(editor: Editor, layout: Layout): { family: Mixed<string | null>; pt: Mixed<number> } {
  const runs = fontMarks(editor);
  return {
    family: one(runs.map((r) => r.font.family ?? layout.styles?.[r.block ? styleKeyOf(r.block, layout.styles) : 'p']?.family ?? null)),
    pt: one(runs.map((r) => r.font.pt ?? styleSize(editor, r.block, r.pos, layout))),
  };
}

/** Changes the font or the size and leaves the other as it is, word by word where the selection has several. */
export function applyFont(editor: Editor, patch: Partial<Font>) {
  const { selection, schema, doc } = editor.state, type = schema.marks.fontStyle;
  if (selection.empty) {
    const asWritten = !!editor.getAttributes('fontStyle').asWritten, next = { ...fontMarks(editor)[0].font, ...patch, ...(asWritten ? { asWritten } : {}) }, c = editor.chain().focus();
    if (!next.family && !next.pt && !asWritten) c.unsetMark('fontStyle').run(); else c.setMark('fontStyle', next).run();
    return;
  }
  const tr = editor.state.tr;
  for (const r of selection.ranges) doc.nodesBetween(r.$from.pos, r.$to.pos, (node, pos) => {
    if (!node.isText) return;
    const from = Math.max(pos, r.$from.pos), to = Math.min(pos + node.nodeSize, r.$to.pos), a = node.marks.find((m) => m.type === type)?.attrs;
    const next = { ...a, family: (a?.family as string) ?? null, pt: (a?.pt as number) ?? null, ...patch };
    if (!next.family && !next.pt && !a?.asWritten) tr.removeMark(from, to, type); else tr.addMark(from, to, type.create(next));
  });
  editor.view.dispatch(tr);
  editor.commands.focus();
}

/** True when some of the selection has this mark or look and some does not. */
export function markMixed(editor: Editor, name: string, attr?: string): boolean {
  const { selection, doc } = editor.state, seen = new Set<unknown>();
  if (selection.empty) return false;
  for (const r of selection.ranges) doc.nodesBetween(r.$from.pos, r.$to.pos, (node) => {
    if (!node.isText) return;
    const m = node.marks.find((x) => x.type.name === name);
    seen.add(m ? (attr ? m.attrs[attr] : true) : null);
  });
  return seen.size > 1;
}

export type ParagraphLook = {
  style: Mixed<StyleKey>; align: Mixed<string>; line: Mixed<string>; before: Mixed<number | null>; after: Mixed<number | null>;
  left: Mixed<number>; right: Mixed<number>; first: Mixed<number>; flow: { [K in keyof PageFlow]: Mixed<boolean> };
};
export function paragraphNow(editor: Editor, styles?: DocStyles): ParagraphLook | null {
  const list = textBlocks(editor);
  if (!list.length) return null;
  const of = <T,>(f: (n: PMNode, pos: number) => T) => one(list.map((b) => f(b.node, b.pos)));
  const flows = list.map(({ node, pos }) => {
    const f = { ...flowOf(node.type.name, node.attrs) };
    if (!f.keepNext) {
      const $at = editor.state.doc.resolve(pos);
      if (leadsExercise(node.type.name, node.attrs, node.textContent, $at.parent.maybeChild($at.index() + 1)?.type.name)) f.keepNext = true;
    }
    return f;
  });
  const flow = (k: keyof PageFlow) => one(flows.map((f) => f[k]));
  return {
    style: of((n) => styleKeyOf(n, styles)),
    align: of((n) => (n.attrs.textAlign as string) || 'left'),
    line: of((n) => (n.attrs.lineHeight as string) ?? ''),
    before: of((n) => (n.attrs.spaceBefore as number) ?? null),
    after: of((n) => (n.attrs.spaceAfter as number) ?? null),
    left: of((n) => indentsOf(n.attrs).left), right: of((n) => indentsOf(n.attrs).right), first: of((n) => indentsOf(n.attrs).first),
    flow: { keepNext: flow('keepNext'), keepLines: flow('keepLines'), widowControl: flow('widowControl'), breakBefore: flow('breakBefore') },
  };
}

/** Changes every paragraph in the selection, in one step to undo. The cursor stays where the teacher is typing. */
export function setParagraph(editor: Editor, change: (n: PMNode) => Record<string, unknown>) {
  const tr = editor.state.tr;
  for (const { node, pos } of textBlocks(editor)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...change(node) });
  if (tr.docChanged) editor.view.dispatch(tr);
}
