import { Extension, type Editor } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { PLACEABLE, readPlace, type Place } from './place';
import { bend, clearThings, gapEl, layThings, placedIn, placeThings, pointAt, readWords, ROOM, type Flow, type Gap, type Laid, type Thing } from './placeFlow';

// The `place` of a thing in a document, and the editor's side of placeFlow.ts: the gaps are widgets,
// so the shared text never changes, and what stands where is worked out again on each device.
const KEY = new PluginKey<{ things: DecorationSet; gaps: DecorationSet }>('docPlace');
const marks = (doc: PMNode) => {
  const out: Decoration[] = [];
  doc.descendants((n, pos) => {
    if (n.attrs.place && readPlace(n.attrs.place)) out.push(Decoration.node(pos, pos + n.nodeSize, { 'data-place': JSON.stringify(n.attrs.place) }));
    return !n.isTextblock || n.childCount > 0;
  });
  return DecorationSet.create(doc, out);
};
type GapAt = Gap & { pos: number };

export const PlaceAttr = Extension.create({
  name: 'docPlace',
  addGlobalAttributes: () => [{
    types: PLACEABLE.filter((t) => t !== 'docShape') as unknown as string[],
    attributes: {
      place: {
        default: null,
        parseHTML: (el: HTMLElement) => readPlace(el.getAttribute('data-place') ?? el.querySelector(':scope > [data-place]')?.getAttribute('data-place')),
        renderHTML: (a: { place?: Place | null }) => (a.place ? { 'data-place': JSON.stringify(a.place) } : {}),
      },
    },
  }],
  addProseMirrorPlugins() {
    return [new Plugin({
      key: KEY,
      state: {
        init: (_, state) => ({ things: marks(state.doc), gaps: DecorationSet.empty }),
        apply(tr, was, _old, state) {
          const set = tr.getMeta(KEY) as GapAt[] | undefined;
          if (!tr.docChanged && !set) return was;
          return {
            things: tr.docChanged ? marks(state.doc) : was.things,
            gaps: set ? DecorationSet.create(state.doc, set.map((g) => Decoration.widget(g.pos, () => { const el = gapEl(document, g); el.classList.remove('pl-live'); return el; }, { side: -1, marks: [], ignoreSelection: true, key: `gap-${g.w}-${g.nl}` }))) : was.gaps.map(tr.mapping, tr.doc),
          };
        },
      },
      props: {
        decorations(state) { const s = KEY.getState(state); return s ? s.things.add(state.doc, s.gaps.find()) : null; },
        handleDOMEvents: {
          // A thing behind the words is chosen where nothing is written over it, or with Alt.
          mousedown(view, e) {
            if (e.button || !view.editable) return false;
            const over = (e.target as Element).closest?.('p, h1, h2, h3, h4, li, table, .react-renderer');
            if (over && view.dom.contains(over) && !e.altKey) return false;
            const el = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('.pl-behind')).find((x) => x && view.dom.contains(x));
            if (!el) return false;
            let pos = -1;
            view.state.doc.descendants((n, p) => { if (pos < 0 && n.attrs.place && view.nodeDOM(p) === el) pos = p; return pos < 0; });
            if (pos < 0) return false;
            e.preventDefault();
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
            view.focus();
            return true;
          },
        },
      },
    })];
  },
});

const positionOf = (editor: Editor, el: HTMLElement, at: number): number | null => {
  const p = pointAt(readWords(el), at, el);
  if (!p) return null;
  try { return editor.view.posAtDOM(p.node, p.offset); } catch { return null; }
};

/** Lays the placed things of one page area out, in the editor or in a document being read. Kept by
 * Paper (pages.tsx), which calls `words` before it finds its page breaks and `things` after. */
export class Placer {
  private back: () => void = () => undefined;
  private shown: Thing[] = [];
  private gaps = '[]';
  on = false;
  constructor(private root: HTMLElement, private editor?: Editor) {}
  /** Anything here that stands free? */
  any() { return placedIn(this.root).length > 0; }
  /** The words go round the things. `mutate` changes the page without the editor reading it back. */
  words(flow: Omit<Flow, 'root' | 'copy'>, mutate: (fn: () => void) => void) {
    const ed = this.editor && !this.editor.isDestroyed && this.root.contains(this.editor.view.dom) && this.editor.view.dom.getClientRects().length ? this.editor : undefined;
    if (ed?.view.composing && this.on) return;
    let laid: Laid[] = [];
    const room = flow.env.width >= ROOM && this.any();
    mutate(() => {
      this.back();
      this.back = () => undefined;
      this.shown = [];
      if (!room) { if (this.on) clearThings(this.root); this.on = false; return; }
      const out = layThings({ ...flow, root: this.root, copy: true }, !ed);
      this.on = true;
      this.shown = out.things;
      laid = out.laid;
      if (!ed) this.back = out.undo;
    });
    if (!ed) return;
    const at: GapAt[] = [];
    for (const l of laid) for (const g of l.gaps) { const pos = positionOf(ed, l.el, g.at); if (pos !== null) at.push({ ...g, pos }); }
    const key = JSON.stringify(at);
    if (key !== this.gaps || (at.length > 0 && !KEY.getState(ed.state)?.gaps.find().length)) {
      this.gaps = key;
      ed.view.dispatch(ed.state.tr.setMeta(KEY, at).setMeta('addToHistory', false));
    }
    mutate(() => laid.forEach(bend));
  }
  /** The things go to their places. */
  things(measure: Flow['measure'], at: (page: number, x: number, y: number) => { x: number; y: number }) {
    if (this.on) placeThings(this.shown, measure, (s) => at(s.page, s.x, s.y));
  }
  elements() { return this.shown.map((t) => t.el); }
  clear() { this.back(); this.back = () => undefined; if (this.on) clearThings(this.root); this.on = false; this.shown = []; this.gaps = '[]'; }
}
