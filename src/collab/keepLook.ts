import { Plugin } from '@tiptap/pm/state';
import type { Mark as PMMark, Node as PMNode } from '@tiptap/pm/model';
import { ySyncPluginKey } from 'y-prosemirror';

// The bold, colour and size of something that is not words: a field, an equation. Shared text keeps formatting for
// words only, so each carries a copy of its own (its `fmt`), and this keeps the two in step.
const packed = (marks: readonly PMMark[]) => (marks.length ? JSON.stringify(marks.map((m) => m.toJSON())) : null);
export const FMT = { default: null, rendered: false };
export const keepLook = (type: PMNode['type']) => new Plugin({
  appendTransaction(trs, _old, state) {
    if (!trs.some((t) => t.docChanged)) return null;
    const synced = trs.some((t) => t.docChanged && t.getMeta(ySyncPluginKey)), tr = state.tr;
    state.doc.descendants((n, pos) => {
      if (n.type !== type || packed(n.marks) === (n.attrs.fmt ?? null)) return;
      if (!synced) return void tr.setNodeMarkup(pos, undefined, { ...n.attrs, fmt: packed(n.marks) }, n.marks);
      let marks: PMMark[] = [];
      try { marks = (JSON.parse(n.attrs.fmt || '[]') as object[]).map((m) => state.schema.markFromJSON(m)); } catch { /* as plain */ }
      tr.setNodeMarkup(pos, undefined, n.attrs, marks);
    });
    // Our own change and its copy are one step to undo; putting a look back is not a change at all.
    return tr.docChanged ? (synced ? tr.setMeta('addToHistory', false) : tr) : null;
  },
});
