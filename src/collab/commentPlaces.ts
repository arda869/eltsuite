import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Extension, type Editor } from '@tiptap/core';
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, ySyncPluginKey } from 'y-prosemirror';
import * as Y from 'yjs';
import { commentSpots } from './suggest';
import { tabFragments } from './tabs';

// Where each comment’s words are. Somebody who can write in the document marks them in the text. Somebody who can
// only comment can’t change the text at all, so their comment remembers the place itself (`spot`), which moves with
// the words as others write. Either way the words are lit only while the comment is open.

export type Spot = { tab: string; a: string; b: string };
type Said = { resolved?: boolean; spot?: Spot };
type Look = { tab: string; threads: Record<string, Said> | null };
const KEY = new PluginKey<DecorationSet>('commentPlaces');
type Mapping = Parameters<typeof absolutePositionToRelativePosition>[2];
const sync = (editor: Editor) => { const s = ySyncPluginKey.getState(editor.state) as { type: Y.XmlFragment; doc: Y.Doc; binding?: { mapping: Mapping } } | undefined; return s?.binding ? { ...s, mapping: s.binding.mapping } : null; };

export function spotAt(editor: Editor, tab: string, from: number, to: number): Spot | null {
  const s = sync(editor);
  if (!s) return null;
  const rel = (p: number) => JSON.stringify(Y.relativePositionToJSON(absolutePositionToRelativePosition(p, s.type, s.mapping)));
  return { tab, a: rel(from), b: rel(to) };
}
function rangeOf(editor: Editor, spot: Spot) {
  const s = sync(editor);
  if (!s) return null;
  try {
    const abs = (x: string) => relativePositionToAbsolutePosition(s.doc, s.type, Y.createRelativePositionFromJSON(JSON.parse(x)), s.mapping), from = abs(spot.a), to = abs(spot.b);
    return from !== null && to !== null && to > from && to <= editor.state.doc.content.size ? { from, to } : null;
  } catch { return null; }
}
/** Every comment with words in the open tab, in reading order. */
export function placesOf(editor: Editor, tab: string, threads: Record<string, Said>) {
  const marked = commentSpots(editor.state.doc), more = Object.entries(threads).flatMap(([id, t]) => { if (t.spot?.tab !== tab || marked.some((m) => m.id === id)) return []; const r = rangeOf(editor, t.spot); return r ? [{ id, ...r, text: editor.state.doc.textBetween(r.from, r.to, ' ') }] : []; });
  return [...marked, ...more].sort((a, b) => a.from - b.from);
}

/** A comment on a whole thing: a picture or a table, not words. */
export const isWhole = (editor: Editor, r: { from: number; to: number }) => { const n = editor.state.doc.nodeAt(r.from); return !!n && !n.isText && r.from + n.nodeSize === r.to; };

const idIn = (v: unknown, k: string) => (k.startsWith('comment') && v && typeof v === 'object' ? (v as { id?: string }).id : undefined);
const texts = (f: Y.XmlFragment | Y.XmlElement, out: Y.XmlText[] = []): Y.XmlText[] => { f.toArray().forEach((n) => { if (n instanceof Y.XmlText) out.push(n); else if (n instanceof Y.XmlElement) texts(n, out); }); return out; };
/** The tab a comment’s words are in, when they are in one. */
export function tabOfComment(doc: Y.Doc, id: string, spot?: Spot): string | null {
  for (const { tab, fragment } of tabFragments(doc)) if (texts(fragment).some((t) => t.toDelta().some((d: { attributes?: object }) => Object.entries(d.attributes ?? {}).some(([k, v]) => idIn(v, k) === id)))) return tab.id;
  return spot && tabFragments(doc).some((t) => t.tab.id === spot.tab) ? spot.tab : null;
}
/** Takes a comment’s mark off its words, whichever tab they are in. The words stay. What comes back marks them again,
 *  wherever they are by then. */
export function unmarkComment(doc: Y.Doc, id: string): () => void {
  const was: { from: Y.RelativePosition; to: Y.RelativePosition; key: string; mark: object }[] = [];
  doc.transact(() => tabFragments(doc).forEach(({ fragment }) => texts(fragment).forEach((t) => {
    let at = 0;
    for (const d of t.toDelta() as { insert: string | object; attributes?: object }[]) {
      const n = typeof d.insert === 'string' ? d.insert.length : 1;
      for (const [k, v] of Object.entries(d.attributes ?? {})) if (idIn(v, k) === id) {
        was.push({ from: Y.createRelativePositionFromTypeIndex(t, at), to: Y.createRelativePositionFromTypeIndex(t, at + n, -1), key: k, mark: v });
        t.format(at, n, { [k]: null });
      }
      at += n;
    }
  })));
  return () => doc.transact(() => was.forEach(({ from, to, key, mark }) => {
    const a = Y.createAbsolutePositionFromRelativePosition(from, doc), b = Y.createAbsolutePositionFromRelativePosition(to, doc);
    if (a && b && a.type === b.type && b.index > a.index) (a.type as Y.XmlText).format(a.index, b.index - a.index, { [key]: mark });
  }));
}

/** A document’s text for a copy of it, without the marks of comments the copy doesn’t have. */
export function withoutComments(state: Uint8Array): Uint8Array {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  const ids = new Set<string>();
  tabFragments(doc).forEach(({ fragment }) => texts(fragment).forEach((t) => t.toDelta().forEach((d: { attributes?: object }) => Object.entries(d.attributes ?? {}).forEach(([k, v]) => { const id = idIn(v, k); if (id) ids.add(id); }))));
  if (!ids.size) return state;
  ids.forEach((id) => unmarkComment(doc, id));
  return Y.encodeStateAsUpdate(doc);
}

/** Lights the words of the comments people left without a mark, and puts out the marks nobody’s open comment is behind. */
export const CommentPlaces = Extension.create<{ get: () => Look }>({
  name: 'commentPlaces',
  addOptions: () => ({ get: () => ({ tab: 'default', threads: null }) }),
  addProseMirrorPlugins() {
    const { get } = this.options, editor = this.editor as Editor;
    return [new Plugin<DecorationSet>({
      key: KEY,
      state: { init: () => DecorationSet.empty, apply: (tr, was) => (tr.getMeta(KEY) as DecorationSet | undefined) ?? (tr.docChanged ? was.map(tr.mapping, tr.doc) : was) },
      props: { decorations: (s) => KEY.getState(s) },
      view: () => {
        let last = '', timer = 0;
        const draw = () => {
          if (editor.isDestroyed) return;
          const { tab, threads } = get();
          if (!threads) return;
          const list = placesOf(editor, tab, threads).map((p) => ({ ...p, on: !!threads[p.id] && !threads[p.id].resolved, mark: !!threads[p.id]?.spot }));
          // A comment marked as done never puts out the words of an open one.
          const lit = list.filter((p) => p.on), want = list.flatMap((p) => p.on ? (p.mark ? [p] : []) : isWhole(editor, p) ? [p]
            : lit.reduce((left, o) => left.flatMap((r) => (o.to <= r.from || o.from >= r.to ? [r] : [{ ...r, to: o.from }, { ...r, from: o.to }].filter((x) => x.to > x.from))), [p])), now = JSON.stringify(want.map((p) => [p.id, p.from, p.to, p.on]));
          if (now === last) return;
          last = now;
          editor.view.dispatch(editor.state.tr.setMeta(KEY, DecorationSet.create(editor.state.doc, want.map((p) => isWhole(editor, p) ? (p.on ? Decoration.node(p.from, p.to, { class: 'cm-whole', 'data-comment': p.id }) : Decoration.node(p.from, p.to, {})) : Decoration.inline(p.from, p.to, p.on ? { nodeName: 'span', class: 'cm-mark', 'data-comment': p.id } : { nodeName: 'span', class: 'cm-off' })))).setMeta('addToHistory', false));
        };
        const later = () => { window.clearTimeout(timer); timer = window.setTimeout(draw, 60); };
        later();
        editor.on('commentThreads' as never, later as never);
        return { update: later, destroy: () => { window.clearTimeout(timer); editor.off('commentThreads' as never, later as never); } };
      },
    })];
  },
});
