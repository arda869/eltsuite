import { Extension } from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { closeHistory } from '@tiptap/pm/history';
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

/** With a whole question, picture or box chosen, what puts the cursor just after it: pasting never takes its place. */
export function afterChosen(state: EditorState): Transaction | null {
  const sel = state.selection;
  if (!(sel instanceof NodeSelection)) return null;
  const $after = state.doc.resolve(sel.to);
  // One Undo takes the paste away and nothing before it.
  return closeHistory(state.tr.setSelection(sel.node.isInline ? TextSelection.create(state.doc, sel.to) : new GapCursor($after)));
}
export const PasteAfter = Extension.create({
  name: 'pasteAfter',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            // Before any of the ways to paste.
            paste: (view) => {
              const tr = view.editable && afterChosen(view.state);
              if (tr) {
                // A shared document keeps its own steps.
                const shared = view.state.plugins.find((p) => (p as unknown as { key: string }).key.startsWith('y-undo'));
                shared?.getState(view.state)?.undoManager?.stopCapturing();
                view.dispatch(tr);
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
