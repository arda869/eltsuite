import type { Editor } from '@tiptap/core';

/** Move the child at `from` of the node at `pos` to the place `to`, as one step (one undo). */
export function moveChild(editor: Editor, pos: number, from: number, to: number) {
  if (from === to) return;
  editor.commands.command(({ tr }) => {
    const parent = tr.doc.nodeAt(pos);
    if (!parent || from >= parent.childCount || to >= parent.childCount) return false;
    const at = (n: number, node = tr.doc.nodeAt(pos)!) => { let p = pos + 1; for (let i = 0; i < n; i++) p += node.child(i).nodeSize; return p; };
    const child = parent.child(from), start = at(from);
    tr.delete(start, start + child.nodeSize);
    tr.insert(at(to), child);
    return true;
  });
}
