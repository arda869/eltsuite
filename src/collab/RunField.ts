import { Extension, Node, mergeAttributes, type Editor } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { Mark as PMMark } from '@tiptap/pm/model';
import { ySyncPluginKey } from 'y-prosemirror';
import { FIELDS, type FieldKind } from './running';

// A field in a header or footer: the page number, the number of pages, the date, the title, the
// author or the organisation's logo. It shows its value for the page you are writing on, and is
// filled in on every page (running.ts). You select, format and delete it as one letter.

type Values = Partial<Record<FieldKind, string>>;
type Store = { values: Values; views: Set<() => void> };
const labelOf = (k: string) => FIELDS.find((f) => f.k === k)?.label ?? 'Field';
const packed = (marks: readonly PMMark[]) => (marks.length ? JSON.stringify(marks.map((m) => m.toJSON())) : null);

export const RunField = Node.create<object, Store>({
  name: 'runField', group: 'inline', inline: true, atom: true, selectable: true,
  addStorage: () => ({ values: {}, views: new Set() }),
  // fmt: the field's bold, colour and size. Shared text keeps formatting for words only, so a field
  // carries a copy of its own, kept in step by the plugin below.
  addAttributes: () => ({
    kind: { default: 'page', parseHTML: (el: HTMLElement) => el.getAttribute('data-run-field') || 'page', renderHTML: (a: { kind: string }) => ({ 'data-run-field': a.kind }) },
    fmt: { default: null, rendered: false },
  }),
  parseHTML: () => [{ tag: 'span[data-run-field]' }],
  renderHTML({ HTMLAttributes, node }) { return ['span', mergeAttributes(HTMLAttributes), this.storage.values[node.attrs.kind as FieldKind] ?? '']; },
  renderText({ node }) { return this.storage.values[node.attrs.kind as FieldKind] ?? ''; },
  addNodeView() {
    const store = this.storage;
    return ({ node }) => {
      const kind = node.attrs.kind as FieldKind, dom = document.createElement('span');
      dom.className = 'run-field run-field-' + kind;
      dom.contentEditable = 'false';
      dom.title = labelOf(kind);
      const show = () => {
        const v = store.values[kind] ?? '';
        if (kind === 'logo') {
          const img = document.createElement('img');
          img.src = v; img.alt = 'Organisation logo';
          dom.replaceChildren(...(v ? [img] : [document.createTextNode('Organisation logo')]));
          dom.classList.toggle('is-empty', !v);
        } else { dom.textContent = v || labelOf(kind); dom.classList.toggle('is-empty', !v); }
      };
      show();
      store.views.add(show);
      return { dom, ignoreMutation: () => true, destroy: () => { store.views.delete(show); } };
    };
  },
  addProseMirrorPlugins() {
    const type = this.type;
    return [new Plugin({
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
        return tr.docChanged ? tr.setMeta('addToHistory', false) : null;
      },
    })];
  },
});

export function setFieldValues(editor: Editor, values: Values) {
  const store = editor.storage.runField as Store;
  store.values = values;
  store.views.forEach((show) => show());
}
// Puts fields, and any words between them, where the cursor is, in the look you are writing in.
export function insertFields(editor: Editor, parts: (FieldKind | { text: string })[]) {
  const { state } = editor, { selection } = state, marks = state.storedMarks ?? selection.$from.marks();
  const nodes = parts.map((p) => (typeof p === 'string' ? state.schema.nodes.runField.create({ kind: p }, null, marks) : state.schema.text(p.text, marks)));
  const tr = state.tr.deleteSelection();
  nodes.forEach((n) => { const at = tr.selection.from; tr.insert(at, n); });
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

// The keys of a header or footer: Tab moves on to the middle and then to the right edge, Escape goes
// back to the text, and there are no page breaks here.
export const RunKeys = Extension.create<{ close: () => void }>({
  name: 'runKeys', priority: 1000,
  addOptions: () => ({ close: () => {} }),
  addKeyboardShortcuts() {
    return {
      Escape: () => { this.options.close(); return true; },
      'Mod-Enter': () => true,
      Tab: () => {
        const { $from } = this.editor.state.selection;
        if (this.editor.isActive('table') || this.editor.isActive('listItem') || this.editor.isActive('taskItem') || $from.parent.type.name !== 'paragraph') return false;
        let tabs = 0;
        $from.parent.forEach((n) => { if (n.type.name === 'docTab') tabs++; });
        return tabs >= 2 ? true : this.editor.chain().insertContent({ type: 'docTab' }).run();
      },
    };
  },
});
