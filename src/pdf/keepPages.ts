import { Extension } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';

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
    }),
  ],
});
