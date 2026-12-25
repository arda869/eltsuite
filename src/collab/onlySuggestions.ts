import type { Schema } from '@tiptap/pm/model';
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import * as Y from 'yjs';
import { compare, readFor, tabsOf } from '../../functions/collab/suggest-check.js';
import { keepAsSuggestion, type Who } from './suggestMerge';

// For somebody who can only suggest: their page keeps to what the server saves for them (functions/collab/suggest-check.js).

/**
 * Undo and Redo for somebody who can only suggest. Undo takes back what they did, whatever has happened to it since: a
 * suggestion somebody has accepted is part of the text now, so taking it out is no longer theirs to do. Such a step is
 * put back at once and forgotten, and the next one can be undone.
 */
export function guardUndo(undo: Y.UndoManager, doc: Y.Doc, uid: string, on: () => boolean, kept: () => void = () => {}) {
  const real = { undo: undo.undo.bind(undo), redo: undo.redo.bind(undo) };
  const guarded = (way: 'undo' | 'redo') => () => {
    if (!on()) return real[way]();
    const before = readFor(doc, uid), step = real[way]();
    if (!step || !compare(before, readFor(doc, uid), () => true)) return step;
    real[way === 'undo' ? 'redo' : 'undo']();
    undo[way === 'undo' ? 'undoStack' : 'redoStack'].pop();
    kept();
    return null;
  };
  undo.undo = guarded('undo');
  undo.redo = guarded('redo');
}

/**
 * Two people wrote in the same line at the same moment, and what came of it is more than suggestions: a word of the
 * other's went, or this person's lost its mark. `base` is the shared text without what isn't saved yet. The text as it is
 * now is made a suggestion on it again, as at each key: their words stay, marked, and everybody else's come back.
 */
export function rebaseSuggestions(base: Y.Doc, doc: Y.Doc, schema: Schema, who: Who): Uint8Array {
  doc.transact(() => {
    for (const name of tabsOf(base)) {
      const was = base.getXmlFragment(name), now = doc.getXmlFragment(name);
      if (!was.length || !now.length) continue;
      const kept = keepAsSuggestion(yXmlFragmentToProseMirrorRootNode(was, schema), yXmlFragmentToProseMirrorRootNode(now, schema), who).doc;
      updateYFragment(doc, now, kept, { mapping: new Map(), isOMark: new Map() });
    }
  }, 'rebase');
  return Y.encodeStateAsUpdate(doc, Y.encodeStateVector(base));
}
