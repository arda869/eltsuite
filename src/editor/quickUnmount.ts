import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import './quickNodeViews';
import type { DirectEditorProps, EditorView } from '@tiptap/pm/view';

// When an editor leaves the screen (another task is opened), Tiptap's EditorContent first redraws the
// whole document without its node views, only for the editor to be destroyed straight after. On a long
// task that redraw is a large part of the time a switch takes. This cleanup runs before EditorContent
// unmounts (a parent's layout cleanup comes first) and skips only that redraw; every other change goes
// through. If the editor comes back (React's development double mount), the skip is taken off again.
//
// On its way in, the same: putting the node views in (or taking them out) asks the browser what is selected on the
// page, and to answer it works out the look of the whole page first, once for every editor in the task. An editor the
// cursor isn't in has nothing selected in it, so it isn't asked.
const NOTHING = { focusNode: null, focusOffset: 0, anchorNode: null, anchorOffset: 0 };
type Quick = EditorView & { domSelectionRange?: () => unknown };
export function useQuickUnmount(editor: Editor | null) {
  const leaving = useRef(false);
  useMemo(() => {
    if (!editor || editor.isDestroyed) return;
    const view = editor.view as Quick, base = view.setProps;
    view.setProps = (props: Partial<DirectEditorProps>) => {
      const only = Object.keys(props).join() === 'nodeViews';
      if (only && leaving.current && !Object.keys(props.nodeViews ?? {}).length) return;
      if (!only || view.hasFocus()) return base.call(view, props);
      view.domSelectionRange = () => NOTHING;
      try { base.call(view, props); } finally { delete view.domSelectionRange; }
    };
  }, [editor]);
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    leaving.current = false;
    // The elements in the text (a box, a picture) are drawn with the text, not a moment after it, which moved the
    // lines under them. EditorContent only starts drawing them when it is first told of one, so it is told now.
    (editor as unknown as { contentComponent?: { removeRenderer(id: string): void } | null }).contentComponent?.removeRenderer('');
    return () => { leaving.current = true; };
  }, [editor]);
}
