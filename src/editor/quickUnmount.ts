import { useLayoutEffect, useMemo } from 'react';
import type { Editor } from '@tiptap/react';
import type { DirectEditorProps, EditorView } from '@tiptap/pm/view';

// When an editor leaves the screen (another task is opened), Tiptap's EditorContent first redraws the
// whole document without its node views, only for the editor to be destroyed straight after. On a long
// task that redraw is a large part of the time a switch takes. This cleanup runs before EditorContent
// unmounts (a parent's layout cleanup comes first) and skips only that redraw; every other change goes
// through. If the editor comes back (React's development double mount), the skip is taken off again.
//
// On its way in, the same: putting the node views in asks the browser what is selected on the page, and to answer it
// works out the look of the whole page first, once for every editor in the task. An editor that isn't on the page yet
// has nothing selected in it, so it isn't asked.
const NOTHING = { focusNode: null, focusOffset: 0, anchorNode: null, anchorOffset: 0 };
export function useQuickUnmount(editor: Editor | null) {
  useMemo(() => {
    if (!editor || editor.isDestroyed) return;
    const own = editor as unknown as { createNodeViews: () => void }, base = own.createNodeViews;
    own.createNodeViews = () => {
      const view = editor.view as unknown as { domSelectionRange?: () => unknown; hasFocus(): boolean };
      if (view.hasFocus()) return base.call(editor);
      view.domSelectionRange = () => NOTHING;
      try { base.call(editor); } finally { delete view.domSelectionRange; }
    };
  }, [editor]);
  useLayoutEffect(() => {
    const view: EditorView | null = editor && !editor.isDestroyed ? editor.view : null;
    if (!view) return;
    const own = view as { setProps?: unknown };
    if (Object.prototype.hasOwnProperty.call(own, 'setProps')) delete own.setProps;
    return () => {
      const base = Object.getPrototypeOf(view).setProps as (props: Partial<DirectEditorProps>) => void;
      own.setProps = (props: Partial<DirectEditorProps>) => {
        const keys = Object.keys(props);
        if (keys.length === 1 && keys[0] === 'nodeViews' && !Object.keys(props.nodeViews ?? {}).length) return;
        base.call(view, props);
      };
    };
  }, [editor]);
}
