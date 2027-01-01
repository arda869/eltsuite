import { Extension } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// A multiple choice as a list has its question in the same line, before the options. While there is none, the line says so.
export const AskHere = Extension.create({
  name: 'askHere',
  addProseMirrorPlugins: () => [new Plugin({
    props: {
      decorations(state) {
        const out: Decoration[] = [];
        state.doc.descendants((n, pos) => {
          if (n.type.name !== 'paragraph') return true;
          const first = n.firstChild;
          if (n.childCount === 1 && first?.type.name === 'choice' && first.attrs.display === 'radio') out.push(Decoration.node(pos, pos + n.nodeSize, { class: 'ask-here' }));
          return false;
        });
        return DecorationSet.create(state.doc, out);
      },
    },
  })],
});
