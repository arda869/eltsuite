import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { yUndoPluginKey } from 'y-prosemirror';
import * as Y from 'yjs';

// Undo pressed until the page is empty: the editor then puts an empty paragraph there, and that counted as something
// new, so everything taken back could no longer be brought back with Redo. An empty paragraph on an empty page is
// nobody's writing, and Undo doesn't note it.
export function onlyBlankLine(tr: Y.Transaction): boolean {
  if (tr.deleteSet.clients.size) return false;
  for (const type of tr.changed.keys()) {
    if (!(type instanceof Y.XmlFragment) || type instanceof Y.XmlElement || type.length !== 1) return false;
    const line = type.get(0), id = line._item?.id;
    if (!(line instanceof Y.XmlElement) || line.nodeName !== 'paragraph' || line.length || !id || id.clock < (tr.beforeState.get(id.client) ?? 0)) return false;
  }
  return tr.changed.size > 0;
}

/** Watches an undo manager; what comes back stops it. Once Redo has the writing back, the empty paragraph goes again. */
export function keepRedo(undo: Y.UndoManager) {
  let blank: Y.XmlElement | null = null;
  undo.captureTransaction = (tr) => {
    if (!onlyBlankLine(tr)) return true;
    blank = ([...tr.changed.keys()][0] as unknown as Y.XmlFragment).get(0) as Y.XmlElement;
    return false;
  };
  const back = ({ type }: { type: string }) => {
    const line = blank, page = line?.parent as Y.XmlFragment | null | undefined;
    blank = null;
    if (type !== 'redo' || !line || line._item?.deleted || line.length || !page?.doc || page.length < 2) return;
    const at = page.toArray().indexOf(line);
    if (at >= 0) page.doc.transact(() => page.delete(at, 1), 'keepRedo');
  };
  undo.on('stack-item-popped', back);
  return () => undo.off('stack-item-popped', back);
}

export const KeepRedo = Extension.create({
  name: 'keepRedo',
  addProseMirrorPlugins: () => [new Plugin({
    view: (view) => {
      const undo = (yUndoPluginKey.getState(view.state) as { undoManager?: Y.UndoManager } | undefined)?.undoManager;
      return undo ? { destroy: keepRedo(undo) } : {};
    },
  })],
});
