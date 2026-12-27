import { Extension, type Editor } from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { NodeSelection, Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { filePdfInfo } from './pdfData';

/** The PDF this file shows, or '' when its place in the document is empty. */
const srcOf = (s: EditorState) => String(s.doc.firstChild?.attrs.src ?? '');
/** Whether the cursor is in one text box, or on something chosen in the pages. */
const inOnePlace = ({ selection: s }: EditorState) => {
  if (s instanceof NodeSelection) return s.node.type.name !== 'pdfBlock';
  for (let d = s.$from.sharedDepth(s.to); d > 0; d--) if (s.$from.node(d).type.name === 'pdfBox') return true;
  return false;
};

// Writing belongs in a text box. A press on the page itself leaves the cursor outside every box, and a
// letter there would go in place of the pages. So keys write only in a box, and nothing done here
// takes the pages out of the file.
export const KeepPages = Extension.create({
  name: 'keepPages',
  priority: 1000,
  addProseMirrorPlugins: () => [
    new Plugin({
      key: new PluginKey('keepPages'),
      props: {
        // Nobody is writing: the tools' letters work.
        attributes: (state): Record<string, string> => (inOnePlace(state) ? {} : { 'data-letters': 'free' }),
        handleTextInput: (view) => !inOnePlace(view.state),
        // With the cursor in no box there is nowhere to go to: the page stays where the reader is.
        handleScrollToSelection: (view) => !inOnePlace(view.state),
        handleKeyDown: (view, e) => {
          if (!['Backspace', 'Delete', 'Enter'].includes(e.key) || inOnePlace(view.state)) return false;
          e.preventDefault();
          return true;
        },
      },
      filterTransaction: (tr, state) => {
        if (!tr.docChanged || tr.getMeta('y-sync$') || !srcOf(state)) return true;
        return !!tr.doc.firstChild?.attrs.src;
      },
      // Nothing was chosen, and then somebody else changed the pages, or the file has just opened: still nothing is.
      // (The shared document would put the cursor in the first box it finds.)
      appendTransaction: (trs, old, now) => {
        if (!trs.some((t) => t.getMeta('y-sync$')) || inOnePlace(old) || !inOnePlace(now) || now.doc.firstChild?.type.name !== 'pdfBlock') return null;
        return now.tr.setSelection(new GapCursor(now.doc.resolve(1)));
      },
    }),
  ],
});

// The pages of a file are its own, whatever its document says. One whose pages were written over, by an
// older copy of the app or on another device, or that never got them, gets them back: when it is opened, and while it is open.
export function healPages(editor: Editor, fileId: string, title: () => string): () => void {
  const own = 'file:' + fileId;
  let busy = false, tries = 0, later = 0;
  const heal = async () => {
    const from = srcOf(editor.state);
    // Pages shown from a class or from an address stay as they are.
    if (busy || editor.isDestroyed || !editor.isEditable || from === own || (from && !from.startsWith('file:'))) return;
    busy = true;
    const info = await filePdfInfo(fileId).catch(() => null);
    busy = false;
    if (editor.isDestroyed) return;
    if (!info?.pages?.length) { if (tries++ < 5) later = window.setTimeout(() => void heal(), 3000); return; }
    const now = editor.state.doc.firstChild;
    if (!now || now.type.name !== 'pdfBlock' || String(now.attrs.src ?? '') !== from) return;
    // A copy still names the file it was copied from, and has pages of its own: only the name changes. One
    // with no pages gets them all back, as the file has them now.
    editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...now.attrs, src: own, ...(from ? {} : { pages: info.pages, rev: info.rev ?? 0, title: now.attrs.title || title() }) }).setMeta('addToHistory', false).setMeta('collab-ok', true));
  };
  const watch = () => { if (!srcOf(editor.state)) { window.clearTimeout(later); later = window.setTimeout(() => void heal(), 50); } };
  void heal();
  editor.on('update', watch);
  return () => { window.clearTimeout(later); editor.off('update', watch); };
}
