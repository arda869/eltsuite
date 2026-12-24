import { Extension, type Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import * as Y from 'yjs';
import { ySyncPluginKey, yUndoPluginKey } from 'y-prosemirror';
import { keepFont, type DocStyles, type Layout, type TextStyle } from '../documentLayout';
import { isOwn, styleKey, type StyleKey } from '../styles';
import { indentsOf } from '../DocumentStructure';
import { fontNow, textBlocks } from '../textLook';

// Which style a paragraph or heading has (styles.ts says how each looks). The text itself is never changed.
export const ParagraphStyle = Extension.create({
  name: 'paragraphStyle', priority: 110,
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: {
    pstyle: { default: null, parseHTML: (el) => el.getAttribute('data-pstyle') || null, renderHTML: (a) => (a.pstyle ? { 'data-pstyle': a.pstyle } : {}) },
  } }],
  addKeyboardShortcuts() {
    return {
      // After a title, a subtitle, a caption or a heading comes ordinary writing.
      Enter: () => {
        const { $from, empty } = this.editor.state.selection, n = $from.parent, k = n.attrs.pstyle as string | null;
        if (!empty || !k || $from.parentOffset !== n.content.size || !n.content.size) return false;
        if (n.type.name !== 'heading' && !['title', 'subtitle', 'caption'].includes(k)) return false;
        return this.editor.chain().splitBlock().command(({ tr, dispatch }) => {
          const at = tr.selection.$from;
          if (dispatch && at.parent.type.name === 'paragraph') tr.setNodeMarkup(at.before(), undefined, { ...at.parent.attrs, pstyle: null });
          return true;
        }).run();
      },
    };
  },
});

/** Gives the paragraphs in the selection a style. What was set by hand on them stays. */
export function setTextStyle(editor: Editor, k: StyleKey, styles?: DocStyles) {
  const { schema } = editor.state, base = isOwn(k) ? styles?.[k]?.base ?? 'p' : k, level = /^h([1-6])$/.exec(base)?.[1];
  editor.view.focus();
  const tr = editor.state.tr, type = level ? schema.nodes.heading : schema.nodes.paragraph, pstyle = /^(p|h[1-6])$/.test(k) ? null : k;
  for (const { node, pos } of textBlocks(editor)) {
    const at = tr.mapping.map(pos), $at = tr.doc.resolve(at), i = $at.index();
    // A list’s own line, or a table that takes no headings, stays the kind of paragraph it is.
    const as = type === node.type || $at.parent.canReplaceWith(i, i + 1, type) ? type : node.type;
    const { level: _l, ...rest } = node.attrs; void _l;
    tr.setNodeMarkup(at, as, { ...rest, ...(as === schema.nodes.heading ? { level: Number(level ?? node.attrs.level) || 1 } : {}), pstyle });
  }
  // The text has the cursor before it is drawn again, or the browser puts it somewhere else.
  if (tr.docChanged) editor.view.dispatch(tr.scrollIntoView());
}

export const styleAt = (editor: Editor, styles?: DocStyles): StyleKey => { const n = editor.state.selection.$from.parent; return styleKey(n.type.name, n.attrs, styles); };

const FONT_MARKS = ['fontStyle', 'textColor', 'bold', 'italic', 'underline'];
/** How the paragraph at the cursor looks, as a style: its font and colour where the cursor is, and its own spacing. */
export function lookNow(editor: Editor, layout: Layout): TextStyle {
  const n = editor.state.selection.$from.parent, i = indentsOf(n.attrs), font = editor.getAttributes('fontStyle') as { family?: string | null; pt?: number | null };
  const on = (m: string) => (editor.isActive(m) ? true : undefined);
  const own = layout.styles?.[styleAt(editor, layout.styles)] ?? {};
  // What was not set by hand here stays as the style has it. Headings are bold by their style, not by a mark.
  return JSON.parse(JSON.stringify({
    ...own, family: font.family ?? own.family ?? null, pt: font.pt ?? own.pt ?? null, color: (editor.getAttributes('textColor') as { color?: string }).color ?? own.color ?? null,
    bold: on('bold') ?? own.bold, italic: on('italic') ?? own.italic, underline: on('underline') ?? own.underline,
    align: n.attrs.textAlign ?? own.align, line: n.attrs.lineHeight ?? own.line, before: n.attrs.spaceBefore ?? own.before, after: n.attrs.spaceAfter ?? own.after,
    left: i.left || own.left, right: i.right || own.right, first: i.first || own.first,
  }));
}
/** What was set by hand on the paragraph at the cursor, now that its style has it: so the style leads from here on. */
export function clearDirect(tr: Transaction, node: PMNode, pos: number, look: TextStyle) {
  const { marks } = tr.doc.type.schema;
  node.forEach((t, off) => {
    if (!t.isText) return;
    const from = pos + 1 + off, to = from + t.nodeSize;
    for (const m of t.marks) {
      if (!FONT_MARKS.includes(m.type.name)) continue;
      const same = m.type.name === 'fontStyle' ? (!m.attrs.family || m.attrs.family === look.family) && (!m.attrs.pt || m.attrs.pt === look.pt)
        : m.type.name === 'textColor' ? m.attrs.color === look.color : look[m.type.name as 'bold'] === true;
      if (same) tr.removeMark(from, to, marks[m.type.name]);
    }
  });
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, textAlign: null, lineHeight: null, spaceBefore: null, spaceAfter: null, indent: 0, indentPx: null, firstLine: null, indentRight: null });
}

// ------------------------------------------------------------------------------------------ one step to undo
type Undo = { stopCapturing: () => void; addToScope: (t: unknown) => void };
export const undoOf = (editor: Editor | null) => (editor && !editor.isDestroyed ? (yUndoPluginKey.getState(editor.state)?.undoManager as Undo | undefined) : undefined);
/** Undo in the text also takes back what is set for the whole document: its styles, numbering and page. */
export function undoLayout(editor: Editor | null, doc: Y.Doc) { undoOf(editor)?.addToScope(doc.getMap('layout')); }
let last = { keys: '', at: 0 };
/** Changes the layout so that one Undo takes it back. Dragging a margin or typing a size is one step, not one per key. */
export function setLayoutStep(editor: Editor | null, doc: Y.Doc, patch: Partial<Layout>, together = false, what = '') {
  const undo = undoOf(editor), keys = Object.keys(patch).join() + what, now = Date.now();
  if (!together && !(keys === last.keys && now - last.at < 700)) undo?.stopCapturing();
  last = { keys, at: now };
  const m = doc.getMap('layout');
  doc.transact(() => Object.entries(keepFont(m.toJSON() as Partial<Layout>, patch)).forEach(([k, v]) => (v === undefined ? m.delete(k) : m.set(k, v))), ySyncPluginKey);
  if (!together) window.setTimeout(() => { if (last.at === now) undo?.stopCapturing(); }, 700);
}
/** The style of the paragraph at the cursor becomes how that paragraph looks, for every paragraph of its style. */
export function updateToMatch(editor: Editor, doc: Y.Doc, layout: Layout, k = styleAt(editor, layout.styles), more: TextStyle = {}, name?: string) {
  editor.view.focus();
  const look = { ...lookNow(editor, layout), ...more }, { $from } = editor.state.selection, tr = editor.state.tr;
  if (name) look.name = name;
  undoOf(editor)?.stopCapturing();
  setLayoutStep(editor, doc, { styles: { ...(layout.styles ?? {}), [k]: look } }, true);
  clearDirect(tr, $from.parent, $from.before(), look);
  if (name) tr.setNodeMarkup($from.before(), undefined, { ...tr.doc.nodeAt($from.before())!.attrs, pstyle: k });
  if (tr.docChanged) editor.view.dispatch(tr.setMeta('addToHistory', true));
  undoOf(editor)?.stopCapturing();
}
export { fontNow };
