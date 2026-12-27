import type { Editor } from '@tiptap/core';
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, ySyncPluginKey } from 'y-prosemirror';
import * as Y from 'yjs';

// A place in a shared text that keeps to its words while others write. ProseMirror’s own mapping can’t: the whole
// text is put in again when somebody else’s change arrives.
export type Rel = Y.RelativePosition;
type Sync = { type: Y.XmlFragment; doc: Y.Doc; binding?: { mapping: Parameters<typeof absolutePositionToRelativePosition>[2] } } | undefined;
const syncOf = (editor: Editor) => ySyncPluginKey.getState(editor.state) as Sync;

export const writesIn = (editor: Editor, text: Y.XmlFragment) => syncOf(editor)?.type === text;
export function holdPlace(editor: Editor, pos: number): Rel | null {
  const s = syncOf(editor);
  return s?.binding ? (absolutePositionToRelativePosition(pos, s.type, s.binding.mapping) as Rel) : null;
}
/** Where it is now, or null when it can’t be found. */
export function placeNow(editor: Editor, held: Rel | null): number | null {
  const s = syncOf(editor);
  if (!s?.binding || !held) return null;
  try { const at = relativePositionToAbsolutePosition(s.doc, s.type, held, s.binding.mapping); return at === null ? null : Math.min(at, editor.state.doc.content.size); } catch { return null; }
}
/** A place kept as text (the spot of a comment). */
export const relOf = (kept: string) => Y.createRelativePositionFromJSON(JSON.parse(kept)) as Rel;
/** How much room the cursor keeps from the edges of what it scrolls in: below the bar at the top, whatever its height now. */
export const underBar = (editor: { current: Editor | null }, room: number) => ({
  get top() { const e = editor.current; return room + (e && !e.isDestroyed ? parseFloat(getComputedStyle(e.view.dom).getPropertyValue('--cd-bar-bottom')) || 0 : 0); },
  bottom: room + 16, left: 5, right: 5,
});
