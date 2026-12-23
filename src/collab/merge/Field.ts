import { Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { yUndoPluginKey } from 'y-prosemirror';
import { FMT, keepLook } from '../keepLook';
import { fieldName, fieldText } from './fill';
import { cleanName, valueOf } from './table';
import './merge.css';

// A field in a document, such as «First name», for a mail merge. Only documents have it. While a teacher looks at one
// person, it shows that person's words on their screen only: the document keeps the field.
const looking = new WeakMap<Editor, Record<string, string>>(), drawn = new WeakMap<Editor, Set<() => void>>();
export function lookAt(editor: Editor, row: Record<string, string> | null) {
  if (!row && !looking.has(editor)) return;
  if (row) looking.set(editor, row); else looking.delete(editor);
  drawn.get(editor)?.forEach((f) => f());
}
export const MergeField = Node.create({
  name: 'mergeField',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ fmt: FMT, name: { default: '', parseHTML: (el: HTMLElement) => cleanName(el.getAttribute('data-merge-field')), renderHTML: (a: { name: string }) => ({ 'data-merge-field': a.name }) } }),
  addProseMirrorPlugins() { return [keepLook(this.type)]; },
  parseHTML: () => [{ tag: 'span[data-merge-field]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['span', mergeAttributes(HTMLAttributes, { class: 'mf' }), fieldText(node)],
  renderText: ({ node }) => fieldText(node),
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('span'), ed = editor as Editor;
      dom.contentEditable = 'false';
      let now: PMNode = node;
      const draw = () => {
        const row = looking.get(ed), v = row && valueOf(row, fieldName(now));
        dom.className = 'mf' + (v === undefined ? '' : ' is-filled') + (row && v === undefined ? ' is-missing' : '');
        dom.textContent = v === undefined ? fieldText(now) : v.trim() || '\u200b';
        dom.title = v === undefined ? '' : fieldName(now);
      };
      const all = drawn.get(ed) ?? new Set(); drawn.set(ed, all); all.add(draw); draw();
      return { dom, update: (n) => { if (n.type.name !== 'mergeField') return false; now = n; draw(); return true; }, destroy: () => { all.delete(draw); }, ignoreMutation: () => true };
    };
  },
});
/** Puts a field in at the cursor, looking like the words round it. One undo takes it out. */
export function insertField(editor: Editor, name: string) {
  const undo = yUndoPluginKey.getState(editor.state)?.undoManager as { stopCapturing: () => void } | undefined;
  const { state } = editor, marks = (state.storedMarks ?? state.selection.$from.marks()).filter((m) => !['comment', 'suggestIns', 'suggestDel', 'link'].includes(m.type.name));
  undo?.stopCapturing();
  editor.chain().focus().insertContent({ type: 'mergeField', attrs: { name }, ...(marks.length ? { marks: marks.map((m) => m.toJSON()) } : {}) }).run();
  undo?.stopCapturing();
}
