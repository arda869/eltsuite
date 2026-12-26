import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import { Selection } from '@tiptap/pm/state';
import { Decoration, type DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { Node as PmNode } from '@tiptap/pm/model';

// Everyone's cursors. One that rests between two blocks (a picture, a table or a page break is chosen, or it is before
// the first line) would stand on a line of its own there and push the text down for everybody else. It is drawn in
// the nearest line of words instead, so a cursor never moves anything.

type Drawn = Decoration & { type?: { toDOM?: (view: EditorView, getPos: () => number | undefined) => HTMLElement } };

export function cursorsInLines(set: DecorationSet, doc: PmNode): DecorationSet {
  const between = set.find().filter((d) => d.from === d.to && !doc.resolve(d.from).parent.inlineContent) as Drawn[];
  if (!between.length) return set;
  const moved = between.flatMap((d) => {
    const at = doc.resolve(d.from), line = Selection.findFrom(at, 1, true) ?? Selection.findFrom(at, -1, true), draw = d.type?.toDOM;
    return line && draw ? [Decoration.widget(line.from, draw, d.spec)] : [];
  });
  return set.remove(between).add(doc, moved);
}

export const Cursors = CollaborationCursor.extend({
  addProseMirrorPlugins() {
    const plugins = this.parent?.() ?? [];
    for (const plugin of plugins) {
      const drawn = plugin.props.decorations;
      let was: DecorationSet | null = null, now: DecorationSet | null = null;
      if (drawn) plugin.props.decorations = function (state) {
        const set = drawn.call(this, state) as DecorationSet | null;
        if (set !== was || !now) { was = set; now = set && cursorsInLines(set, state.doc); }
        return now;
      };
    }
    return plugins;
  },
});
