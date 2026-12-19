import { useState } from 'react';
import { NodeSelection } from '@tiptap/pm/state';
import type { NodeViewProps } from '@tiptap/react';

// Changes an element's attributes from its own view and keeps it selected. (An item with no text
// of its own, such as a gap, is replaced when it changes, which would otherwise drop the selection
// and put its bar away while the teacher is still working on it.)
export function updateKeep(p: Pick<NodeViewProps, 'editor' | 'getPos' | 'node'>, attrs: Record<string, unknown>) {
  const pos = typeof p.getPos === 'function' ? p.getPos() : undefined;
  if (typeof pos !== 'number') return;
  const now = p.editor.state.doc.nodeAt(pos);
  if (!now) return;
  const sel = p.editor.state.selection;
  const tr = p.editor.state.tr.setNodeMarkup(pos, undefined, { ...now.attrs, ...attrs });
  if (sel instanceof NodeSelection && sel.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
  p.editor.view.dispatch(tr);
}

// Whether a view is being worked on: selected, or the teacher is typing in one of its boxes.
export function focusedIn(p: Pick<NodeViewProps, 'editor' | 'getPos'>) {
  const pos = typeof p.getPos === 'function' ? p.getPos() : undefined;
  const dom = typeof pos === 'number' ? p.editor.view.nodeDOM(pos) : null;
  return !!(dom instanceof Element && dom.contains(document.activeElement));
}

// A block shows its editing form while it is selected or while the teacher works in one of its boxes,
// and shows as learners see it otherwise. No Edit or Done buttons: click away (or Escape) and it rests.
export function useWorking(selected: boolean, start = false) {
  const [inside, setInside] = useState(start);
  const props = {
    onFocus: () => setInside(true),
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setInside(false);
    },
  };
  return [selected || inside, props] as const;
}
