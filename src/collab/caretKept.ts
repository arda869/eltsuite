import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import * as Y from 'yjs';
import { getRelativeSelection, ySyncPluginKey } from 'y-prosemirror';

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

type Place = { type: string; anchor: Y.RelativePosition; head: Y.RelativePosition };
type Binding = { doc: Y.Doc; beforeTransactionSelection: unknown };
/** A place held by the letter before it, or by the start of its line: what somebody else writes there comes after it. */
export function heldBefore(doc: Y.Doc, at: Y.RelativePosition): Y.RelativePosition {
  const now = Y.createAbsolutePositionFromRelativePosition(at, doc);
  if (!now) return at;
  if (now.type instanceof Y.XmlText) return Y.createRelativePositionFromTypeIndex(now.type, now.index, -1);
  return at.type && !at.item && now.type._length === 0 ? new Y.RelativePosition(at.type, null, null, -1) : at; // an empty line
}
// Two people who write at the same spot would each be carried to the end of the other’s words, and their sentences cut
// into each other. So the cursor stays after one’s own last letter, and the end of the words chosen after the last of them.
function placeOf(b: Binding, view: EditorView) {
  const place = getRelativeSelection(b as never, view.state) as unknown as Place | null, { anchor, head } = view.state.selection;
  if (!place?.anchor || !place.head || place.type !== 'text') return place;
  return { ...place, anchor: anchor >= head ? heldBefore(b.doc, place.anchor) : place.anchor, head: head >= anchor ? heldBefore(b.doc, place.head) : place.head };
}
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
          readCaret(view);
          b.beforeTransactionSelection = placeOf(b, view);
        };
        const cursors = () => void setTimeout(() => readCaret(view));
        doc?.on('beforeAllTransactions', words);
        aware?.on('change', cursors);
        return { destroy: () => { doc?.off('beforeAllTransactions', words); aware?.off('change', cursors); } };
      },
    })];
  },
});
