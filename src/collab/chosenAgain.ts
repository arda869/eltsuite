import { Extension } from '@tiptap/core';
import { NodeSelection, Plugin, type Transaction } from '@tiptap/pm/state';
import { relativePositionToAbsolutePosition, ySyncPluginKey } from 'y-prosemirror';

// When the shared text changes, y-prosemirror puts the selection back where it was. With a picture, a shape or an
// equation chosen, it takes for granted that the thing is still there: undoing its insertion, or someone else
// deleting it, threw, and the change never showed. Here a thing that has gone leaves the cursor in its place.
type Kept = { type: string; anchor: unknown; head: unknown } | null;
type Binding = { doc: never; type: never; mapping: never; beforeTransactionSelection: Kept; _tr: Transaction };
const done = new WeakSet<object>();
function mind(b: Binding | null | undefined) {
  if (!b || done.has(b)) return;
  done.add(b);
  const tr = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(b), '_tr')?.get;
  if (!tr) return;
  let kept = b.beforeTransactionSelection, last: Transaction | null = null;
  Object.defineProperty(b, '_tr', { configurable: true, get() { last = tr.call(b) as Transaction; return last; } });
  Object.defineProperty(b, 'beforeTransactionSelection', {
    configurable: true,
    set(v: Kept) { kept = v; if (!v) last = null; },
    get() {
      if (kept?.type !== 'node' || !last?.docChanged || !kept.anchor) return kept;
      const at = relativePositionToAbsolutePosition(b.doc, b.type, kept.anchor, b.mapping), node = at === null || at > last.doc.content.size ? null : last.doc.resolve(at).nodeAfter;
      return node && !node.isText && NodeSelection.isSelectable(node) ? kept : { ...kept, type: 'text' };
    },
  });
}
export const ChosenAgain = Extension.create({
  name: 'chosenAgain',
  addProseMirrorPlugins() {
    const look = (v: { state: Parameters<typeof ySyncPluginKey.getState>[0] }) => mind((ySyncPluginKey.getState(v.state) as { binding?: Binding } | undefined)?.binding);
    return [new Plugin({ view: (v) => { look(v); return { update: look }; } })];
  },
});
