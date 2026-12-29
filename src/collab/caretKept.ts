import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type * as Y from 'yjs';
import { ySyncPluginKey } from 'y-prosemirror';

// On a busy computer the browser says that the cursor has moved a tenth of a second after it did. When somebody else’s
// words, or their cursor, came in between, the page was drawn with the old place, and what was typed next went there.
// So the page is asked where the cursor is just before either is put in.
type Seen = { flush: () => void; flushSoon: () => void; pendingRecords: () => unknown[]; currentSelection: { eq: (s: unknown) => boolean } };
type Inner = { domObserver: Seen; domSelectionRange: () => unknown; docView: unknown };
export function readCaret(view: EditorView) {
  const v = view as unknown as Inner, o = v.domObserver;
  if (!v.docView || !view.editable || view.composing || !view.hasFocus()) return;
  if (o.pendingRecords().length) return o.flushSoon(); // words just typed: the editor reads them itself
  if (!o.currentSelection.eq(v.domSelectionRange())) o.flush();
}

type Binding = { doc: Y.Doc; beforeTransactionSelection: unknown; beforeAllTransactions: () => void };
type Aware = { on: (k: 'change', f: () => void) => void; off: (k: 'change', f: () => void) => void };
/** Before the shared cursors in the list of extensions, by its priority. */
export const CaretKept = Extension.create<{ awareness: Aware | null }>({
  name: 'caretKept',
  priority: 1100,
  addOptions: () => ({ awareness: null }),
  addProseMirrorPlugins() {
    const aware = this.options.awareness;
    return [new Plugin({
      view: (view) => {
        const binding = () => (ySyncPluginKey.getState(view.state) as { binding?: Binding } | undefined)?.binding;
        const doc = binding()?.doc;
        const words = () => {
          const b = binding();
          if (!b || doc?._transaction?.local !== false) return;
          const was = view.state.selection;
          readCaret(view);
          // The place to go back to was taken a moment ago, from before the cursor moved.
          if (!was.eq(view.state.selection)) { b.beforeTransactionSelection = null; b.beforeAllTransactions(); }
        };
        const cursors = () => void setTimeout(() => readCaret(view));
        doc?.on('beforeAllTransactions', words);
        aware?.on('change', cursors);
        return { destroy: () => { doc?.off('beforeAllTransactions', words); aware?.off('change', cursors); } };
      },
    })];
  },
});
