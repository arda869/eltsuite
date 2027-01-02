import { Extension } from '@tiptap/core';
import type { JSONContent } from '@tiptap/react';
import type { Node } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

// Pictures waiting in a message stand on a line of their own, and there is always a line for words under them: wherever
// somebody presses in the box, what they type is the message. In a line with a picture at its end a browser wrote the
// words inside the picture's own frame, or in the description that pictures in a lesson have, and they were lost when the
// message was sent. An empty description isn't shown here (chat-picture.css); one pasted with its picture is, and is sent.
const isPicture = (n: Node | null | undefined) => n?.type.name === 'picture';
const onlyPictures = (n: Node) => n.type.name === 'paragraph' && !!n.childCount && Array.from({ length: n.childCount }, (_, i) => n.child(i)).every(isPicture);
const hasPicture = (n: Node | null | undefined) => n?.type.name === 'paragraph' && isPicture(n.lastChild);

/** Pictures added one after another share a line, and the last has a line for words after it. */
function tidy(state: EditorState): Transaction | null {
  const { doc, schema } = state, tr = state.tr;
  doc.forEach((n, at, i) => {
    const before = i ? doc.child(i - 1) : null;
    if (before && onlyPictures(n) && onlyPictures(before)) tr.join(tr.mapping.map(at));
  });
  for (let i = tr.doc.childCount - 1, at = tr.doc.content.size; i >= 0; i--) {
    const n = tr.doc.child(i);
    if (hasPicture(n) && (i === tr.doc.childCount - 1 || tr.doc.child(i + 1).type.name !== 'paragraph')) tr.insert(at, schema.nodes.paragraph.create());
    at -= n.nodeSize;
  }
  return tr.docChanged ? tr : null;
}
/** The cursor at a picture's end, or inside its empty description, goes to the words under it. */
function toWords(tr: Transaction): Transaction | null {
  const s = tr.selection;
  if (!(s instanceof TextSelection) || !s.empty || !s.$from.depth) return null;
  const line = s.$from.node(1), end = s.$from.end(1);
  const inside = s.$from.depth > 1 && isPicture(s.$from.parent) && !s.$from.parent.content.size;
  if (!hasPicture(line) || !(inside || s.from === end)) return null;
  return tr.setSelection(TextSelection.create(tr.doc, end + 2));
}
export const PictureWords = Extension.create({
  name: 'pictureWords',
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      // At the start of the words, Backspace takes out the picture over them.
      Backspace: () => {
        const { state, view } = this.editor, { $from, empty } = state.selection;
        if (!empty || $from.parentOffset || $from.depth !== 1) return false;
        const at = $from.before(1), pic = state.doc.resolve(at).nodeBefore;
        if (!hasPicture(pic)) return false;
        const tr = state.tr;
        if (pic!.childCount === 1) tr.delete(at - pic!.nodeSize, at); else tr.delete(at - 1 - pic!.lastChild!.nodeSize, at - 1);
        view.dispatch(tr.scrollIntoView());
        return true;
      },
    };
  },
  addProseMirrorPlugins: () => [new Plugin({
    appendTransaction: (_t, _was, state) => { const tr = tidy(state) ?? state.tr, moved = toWords(tr); return moved ?? (tr.docChanged ? tr : null); },
    props: {
      // A picture that was pressed keeps its place: the words go under it, not over it.
      handleTextInput(view, _from, _to, text) {
        const s = view.state.selection;
        if (!(s instanceof NodeSelection) || !isPicture(s.node)) return false;
        const at = s.$from.end(1) + 2 > view.state.doc.content.size ? view.state.doc.content.size - 1 : s.$from.end(1) + 2, tr = view.state.tr.insertText(text, at, at);
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + text.length)).scrollIntoView());
        return true;
      },
    },
  })],
});
/** The line kept for words goes, when nothing was written in it. */
export function withoutEmptyEnd(doc: JSONContent): JSONContent {
  const all = [...(doc.content ?? [])];
  while (all.length > 1 && all.at(-1)!.type === 'paragraph' && !all.at(-1)!.content?.length) all.pop();
  return all.length === doc.content?.length ? doc : { ...doc, content: all };
}
