import type { Editor, JSONContent } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';

/** The content as the editor writes it: every setting said, and no empty line after the last part, which the editor
 *  puts there itself. */
export const asEditorWrites = (editor: Editor | null | undefined) => (content: JSONContent): JSONContent => {
  let doc = content;
  try { if (editor) doc = editor.schema.nodeFromJSON(content).toJSON() as JSONContent; } catch { /* compared as it is */ }
  const parts = [...(doc.content ?? [])];
  while (parts.length > 1 && parts.at(-1)?.type === 'paragraph' && !parts.at(-1)?.content?.length) parts.pop();
  return { ...doc, content: parts };
};

/** Puts a colleague's changes into the task that is open. Only the parts that are different are drawn again, so the
 *  cursor and Undo stay with what this teacher is writing. Gives back the content as it is now. */
export function bringIn(editor: Editor, content: JSONContent): JSONContent {
  const { doc, tr } = editor.state, next = editor.schema.nodeFromJSON(content);
  const kids = (n: PMNode) => { const out: PMNode[] = []; n.forEach((c) => out.push(c)); return out; };
  const was = kids(doc), now = kids(next);
  // Which parts stay, by the longest run of the same ones in order.
  const w = now.length + 1, best = new Uint32Array((was.length + 1) * w);
  for (let i = was.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) best[i * w + j] = was[i].eq(now[j]) ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  const changes: { from: number; to: number; put: PMNode[] }[] = [];
  let pos = 0, open: (typeof changes)[number] | null = null;
  const change = () => (open ??= (changes.push({ from: pos, to: pos, put: [] }), changes[changes.length - 1]));
  for (let i = 0, j = 0; i < was.length || j < now.length;) {
    if (i < was.length && j < now.length && was[i].eq(now[j])) { open = null; pos += was[i].nodeSize; i++; j++; }
    else if (j < now.length && (i === was.length || best[i * w + j + 1] >= best[(i + 1) * w + j])) change().put.push(now[j++]);
    else { const c = change(); pos += was[i].nodeSize; c.to = pos; i++; }
  }
  for (const c of changes.reverse()) tr.replaceWith(c.from, c.to, c.put);
  if (tr.docChanged) editor.view.dispatch(tr.setMeta('preventUpdate', true).setMeta('addToHistory', false));
  return editor.getJSON();
}
