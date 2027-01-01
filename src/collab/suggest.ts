import { Extension, Mark } from '@tiptap/core';
import { Plugin, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { ReplaceStep, Transform } from '@tiptap/pm/transform';
import type { MarkType, Node as PMNode } from '@tiptap/pm/model';
import { ySyncPluginKey } from 'y-prosemirror';
import { keepAsSuggestion, overOf, placeOf } from './suggestMerge';

// Suggesting and commenting, as in Google Docs.
// Suggesting: what you type is marked as your suggestion, and what you delete is crossed out
// instead of removed, until someone accepts or rejects it.
// Commenting: the text cannot be changed; you can only add comments to a selection.

export type Author = { by: string; name: string; color: string };
export type CollabMode = 'edit' | 'suggest' | 'comment' | 'view';

// `block`: the whole paragraph came or went, so it goes with its words (Compare, and changes from a Word file).
const authorAttrs = { by: { default: '' }, name: { default: '' }, color: { default: '' }, block: { default: null } };

export const SuggestIns = Mark.create({
  name: 'suggestIns',
  inclusive: false,
  excludes: 'suggestDel',
  addAttributes: () => authorAttrs,
  // A line break or a tab isn’t words, so it can’t be marked: one put in while suggesting says itself whose it is.
  addGlobalAttributes: () => [{ types: ['hardBreak', 'docTab'], attributes: { sg: { default: null, rendered: false, parseHTML: () => null } } }],
  parseHTML: () => [{ tag: 'ins[data-s]' }],
  renderHTML: ({ HTMLAttributes }) => ['ins', { 'data-s': '', class: 'sg-ins', title: `Suggested by ${HTMLAttributes.name}`, style: `--sg:${HTMLAttributes.color}` }, 0],
});
export const SuggestDel = Mark.create({
  name: 'suggestDel',
  inclusive: false,
  excludes: 'suggestIns',
  // `over`: whose suggested words these were when somebody else crossed them out, so they can be a suggestion again.
  addAttributes: () => ({ ...authorAttrs, over: { default: null, rendered: false } }),
  parseHTML: () => [{ tag: 'del[data-s]', priority: 60 }],
  renderHTML: ({ HTMLAttributes }) => ['del', { 'data-s': '', class: 'sg-del', title: `${HTMLAttributes.name} suggests deleting this`, style: `--sg:${HTMLAttributes.color}` }, 0],
});
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',
  addAttributes: () => ({ id: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-comment]', getAttrs: (el) => ({ id: (el as HTMLElement).getAttribute('data-comment') }) }],
  renderHTML: ({ HTMLAttributes }) => ['span', { 'data-comment': HTMLAttributes.id, class: 'cm-mark' }, 0],
});

const fromSync = (tr: Transaction) => !!tr.getMeta(ySyncPluginKey)?.isChangeOrigin;

// Cross out [from, to): your own suggestions there are simply removed.
function strike(tr: Transaction, from: number, to: number, a: Author, ins: MarkType, del: MarkType) {
  const own: [number, number][] = [];
  const others: [number, number, object | null][] = [];
  tr.doc.nodesBetween(from, to, (n: PMNode, pos: number) => {
    if (!n.isInline) return true;
    const a0 = Math.max(from, pos);
    const b0 = Math.min(to, pos + n.nodeSize);
    if (b0 <= a0) return false;
    const mine = n.marks.find((m) => m.type === ins && m.attrs.by === a.by);
    if (mine) own.push([a0, b0]);
    else if (!n.marks.some((m) => m.type === del)) others.push([a0, b0, overOf(n.marks, ins)]);
    return false;
  });
  others.forEach(([x, y, over]) => tr.addMark(x, y, del.create({ ...a, over })));
  [...own].reverse().forEach(([x, y]) => tr.delete(x, y));
}

// How far one press of Backspace or Delete reaches: a letter (an emoji is one), or with Ctrl a word, or with ⌘ the line.
export function reach(line: string, at: number, back: boolean, by: 'letter' | 'word' | 'line'): number {
  const side = back ? line.slice(0, at) : line.slice(at);
  if (by === 'line') return side.length;
  if (by === 'word') return (back ? /(?:[\p{L}\p{N}\p{M}’']+|[^\p{L}\p{N}\p{M}\s]+|)\s*$/u : /^\s*(?:[\p{L}\p{N}\p{M}’']+|[^\p{L}\p{N}\p{M}\s]+|)/u).exec(side)![0].length;
  const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(side)];
  return (back ? parts[parts.length - 1] : parts[0])?.segment.length ?? 0;
}

function marking(doc: PMNode, to: PMNode): Transform | null {
  if (doc.content.size !== to.content.size) return null;
  const tr = new Transform(doc);
  to.descendants((n, pos) => {
    if (!n.isText) return;
    doc.nodesBetween(pos, pos + n.nodeSize, (was, at) => {
      if (!was.isText) return;
      const a = Math.max(pos, at), b = Math.min(pos + n.nodeSize, at + was.nodeSize);
      was.marks.filter((m) => !m.isInSet(n.marks)).forEach((m) => tr.removeMark(a, b, m));
      n.marks.filter((m) => !m.isInSet(was.marks)).forEach((m) => tr.addMark(a, b, m));
    });
  });
  return tr.doc.eq(to) ? tr : null;
}
// The text turned into another, changing only what differs: a letter where it can, else the blocks it is in.
function become(tr: Transaction, to: PMNode): Transaction | null {
  const doc = tr.doc, from = doc.content.findDiffStart(to.content);
  if (from === null) return null;
  // The same words, only marked: nothing is put in again, so a word still being composed on the keyboard isn’t broken off.
  const marked = marking(doc, to);
  if (marked) { marked.steps.forEach((x) => tr.step(x)); return tr; }
  let { a, b } = doc.content.findDiffEnd(to.content)!;
  const over = from - Math.min(a, b);
  if (over > 0) { a += over; b += over; }
  const step = new ReplaceStep(from, a, to.slice(from, b));
  if (step.apply(doc).doc?.eq(to)) return tr.step(step);
  let s = 0, e = 0;
  while (s < doc.childCount && s < to.childCount && doc.child(s).eq(to.child(s))) s++;
  while (e < doc.childCount - s && e < to.childCount - s && doc.child(doc.childCount - 1 - e).eq(to.child(to.childCount - 1 - e))) e++;
  const at = (n: PMNode, i: number) => { let p = 0; for (let k = 0; k < i; k++) p += n.child(k).nodeSize; return p; };
  return tr.step(new ReplaceStep(at(doc, s), at(doc, doc.childCount - e), to.slice(at(to, s), at(to, to.childCount - e))));
}

type Get = () => { mode: CollabMode; author: Author };
/** `denied` hears of a change that isn’t a suggestion: it was left out. */
export function suggestionsPlugin(get: Get, denied: () => void = () => {}) {
  const turns = new WeakMap<Transaction, number>();
  return new Plugin({
    filterTransaction: (tr) => {
      const { mode } = get();
      if (!tr.docChanged || fromSync(tr) || tr.getMeta('collab-ok')) return true;
      return mode === 'edit' || mode === 'suggest';
    },
    // Everything somebody does while suggesting comes through here, whatever button, key or window did it:
    // it becomes a suggestion, or it doesn’t happen (suggestMerge.ts).
    appendTransaction(trs, old, state) {
      const { mode, author } = get();
      if (mode !== 'suggest') return null;
      let was = old.doc, changed = false;
      for (const t of trs) { if (!t.docChanged) continue; if (fromSync(t) || t.getMeta('collab-ok')) { was = t.doc; changed = false; } else changed = true; }
      if (!changed || was.eq(state.doc)) return null;
      const root = (trs[0].getMeta('appendedTransaction') as Transaction | undefined) ?? trs[0], turn = (turns.get(root) ?? 0) + 1;
      turns.set(root, turn);
      if (turn > 6) return null; // two parts of the editor pulling against each other: stop there
      const { $anchor, $head } = state.selection, words = state.selection instanceof TextSelection;
      const kept = keepAsSuggestion(was, state.doc, { by: author.by, name: author.name, color: author.color }, words ? [$anchor, $head].map(($p) => ({ node: $p.parent, offset: $p.parentOffset })) : []);
      if (kept.refused && !trs.some((t) => t.getMeta('appendedTransaction'))) denied();
      const tr = become(state.tr, kept.doc);
      if (!tr) return null;
      // Nothing of it could stay: they are where they were, in the same cell or with the same words chosen.
      if (kept.doc.eq(was) && was.eq(old.doc)) return tr.setSelection(Selection.fromJSON(tr.doc, old.selection.toJSON())).setMeta('collab-ok', true);
      const [x, y] = kept.at.map((c) => placeOf(kept.doc, c));
      if (words && x != null && y != null && (tr.selection.anchor !== x || tr.selection.head !== y)) tr.setSelection(TextSelection.create(tr.doc, x, y));
      return tr.setMeta('collab-ok', true);
    },
  });
}

// Backspace and Delete, so the cursor moves past what they cross out and the next press takes the next letter.
function deletePlugin(get: Get) {
  return new Plugin({
    props: {
      handleKeyDown(view, e) {
        const { mode, author } = get(), { selection } = view.state;
        if (mode !== 'suggest' || (e.key !== 'Backspace' && e.key !== 'Delete') || !(selection instanceof TextSelection)) return false;
        const { ins, del } = types(view.state);
        const { from, to, empty, $from } = selection;
        const tr = view.state.tr;
        if (empty) {
          const back = e.key === 'Backspace';
          if (back ? $from.parentOffset === 0 : $from.parentOffset === $from.parent.content.size) return false;
          const n = reach($from.parent.textBetween(0, $from.parent.content.size, '', '\ufffc'), $from.parentOffset, back, e.metaKey ? 'line' : e.ctrlKey || e.altKey ? 'word' : 'letter');
          if (!n) return false;
          const a = back ? from - n : from, b = a + n;
          // A picture, a note or a break isn’t words: that goes the usual way, and stays unless it is theirs.
          let words = true;
          view.state.doc.nodesBetween(a, b, (x) => { if (x.isInline && !x.isText) words = false; });
          if (!words) return false;
          strike(tr, a, b, author, ins, del);
          tr.setSelection(TextSelection.create(tr.doc, back ? tr.mapping.map(a, -1) : tr.mapping.map(b)));
        } else {
          if (!selection.$from.sameParent(selection.$to)) return false;
          let words = true;
          view.state.doc.nodesBetween(from, to, (x) => { if (x.isInline && !x.isText) words = false; });
          if (!words) return false;
          strike(tr, from, to, author, ins, del);
          tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(from, -1)));
        }
        e.preventDefault();
        view.dispatch(tr.setMeta('collab-ok', true).scrollIntoView());
        return true;
      },
      // Writing with an input method (Japanese, Chinese, Korean) over chosen words: they are crossed out before it starts,
      // so that what it writes goes into a place of its own.
      handleDOMEvents: {
        compositionstart(view) {
          const { selection } = view.state;
          if (get().mode === 'suggest' && selection instanceof TextSelection && !selection.empty) {
            view.dispatch(view.state.tr.deleteSelection());
            view.dispatch(view.state.tr.setStoredMarks([view.state.schema.marks.suggestIns.create(get().author)]));
          }
          return false;
        },
      },
      // Dragging words somewhere else is taking them out and putting them in: cut and paste do that as suggestions.
      handleDrop: () => get().mode === 'suggest' || get().mode === 'comment',
    },
  });
}

const types = (s: EditorState) => ({ ins: s.schema.marks.suggestIns, del: s.schema.marks.suggestDel, cm: s.schema.marks.comment });

type Options = { get: Get; denied: () => void };
const options = (): Options => ({ get: () => ({ mode: 'edit' as CollabMode, author: { by: '', name: '', color: '' } }), denied: () => {} });
// First in line, so it sees each change as it was made, before anything else adds to it.
const SuggestRule = Extension.create<Options>({ name: 'suggestRule', priority: 10000, addOptions: options, addProseMirrorPlugins() { return [suggestionsPlugin(this.options.get, this.options.denied)]; } });
export const Suggestions = Extension.create<Options>({
  name: 'suggestions',
  addOptions: options,
  addExtensions() { return [SuggestRule.configure(this.options)]; },
  addProseMirrorPlugins() { return [deletePlugin(this.options.get)]; },
});

/** This person’s changes become suggestions, so what isn’t words (a note, a picture’s settings) is not theirs to change. */
export const onlySuggests = (editor: { extensionManager: { extensions: { name: string; options: unknown }[] } }) => (editor.extensionManager.extensions.find((e) => e.name === 'suggestions')?.options as Options | undefined)?.get().mode === 'suggest';

// ------------------------------------------------------------------ the list beside the text

export type Suggestion = { kind: 'ins' | 'del'; from: number; to: number; text: string } & Author;
export function listSuggestions(doc: PMNode): Suggestion[] {
  const out: Suggestion[] = [];
  doc.descendants((n, pos) => {
    if (!n.isInline) return true;
    for (const m of n.marks) {
      if (m.type.name !== 'suggestIns' && m.type.name !== 'suggestDel') continue;
      const kind = m.type.name === 'suggestIns' ? 'ins' : 'del';
      const last = out[out.length - 1];
      const text = n.isText ? n.text ?? '' : '•';
      if (last && last.kind === kind && last.by === m.attrs.by && last.to === pos) (last.to = pos + n.nodeSize), (last.text += text);
      else out.push({ kind, from: pos, to: pos + n.nodeSize, text, by: m.attrs.by, name: m.attrs.name, color: m.attrs.color });
    }
    return false;
  });
  return out;
}

// Takes words out, and the paragraph (list item, row) that only held them when they were all of it.
function take(tr: Transaction, from: number, to: number) {
  let whole = true;
  tr.doc.nodesBetween(from, to, (n) => { if (n.isInline && !n.marks.some((m) => m.attrs.block)) whole = false; });
  tr.delete(from, to);
  let $p = tr.doc.resolve(from);
  if (!whole || !$p.parent.isTextblock || $p.parent.content.size) return;
  let d = $p.depth;
  const cell = (n: PMNode) => n.type.name === 'tableCell' || n.type.name === 'tableHeader';
  while (d > 1 && $p.node(d - 1).childCount === 1 && !cell($p.node(d - 1))) d--;
  if (d > 1 && cell($p.node(d - 1)) && $p.node(d - 1).childCount === 1) {
    // A cell stays, empty, until its whole row is.
    const row = $p.node(d - 2);
    if (row.textContent || row.childCount < 1) return;
    d = $p.node(d - 3).childCount === 1 ? d - 3 : d - 2;
  }
  if ($p.node(d - 1).childCount === 1) return; // the last paragraph of a document or a box
  tr.delete($p.before(d), $p.after(d));
}

export function resolveSuggestion(state: EditorState, s: Pick<Suggestion, 'kind' | 'from' | 'to'>, accept: boolean): Transaction {
  const { ins, del } = types(state);
  const tr = state.tr;
  const keep = (s.kind === 'ins') === accept;
  if (keep) {
    // Somebody’s suggested words that somebody else had crossed out are a suggestion again.
    const back: [number, number, object][] = [];
    if (s.kind === 'del') tr.doc.nodesBetween(s.from, s.to, (n, p) => { const over = n.marks.find((m) => m.type === del)?.attrs.over; if (over) back.push([Math.max(p, s.from), Math.min(p + n.nodeSize, s.to), over]); });
    tr.removeMark(s.from, s.to, s.kind === 'ins' ? ins : del);
    back.forEach(([a, b, over]) => tr.addMark(a, b, ins.create(over)));
  } else take(tr, s.from, s.to);
  return tr.setMeta('collab-ok', true);
}

export function resolveAll(state: EditorState, accept: boolean): Transaction {
  const list = listSuggestions(state.doc);
  const { ins, del } = types(state);
  const tr = state.tr;
  // Words somebody suggested and somebody else crossed out go either way.
  const both: [number, number][] = [];
  if (!accept) tr.doc.descendants((n, p) => { if (n.marks.some((m) => m.type === del && m.attrs.over)) both.push([p, p + n.nodeSize]); });
  both.reverse().forEach(([a, b]) => take(tr, a, b));
  (both.length ? listSuggestions(tr.doc) : list).reverse().forEach((s) => {
    const keep = (s.kind === 'ins') === accept;
    if (keep) tr.removeMark(s.from, s.to, s.kind === 'ins' ? ins : del);
    else take(tr, s.from, s.to);
  });
  return tr.setMeta('collab-ok', true);
}

// Where each comment is in the text, in reading order.
export function commentSpots(doc: PMNode): { id: string; from: number; to: number; text: string }[] {
  const out = new Map<string, { id: string; from: number; to: number; text: string }>();
  doc.descendants((n, pos) => {
    if (!n.isInline) return true;
    n.marks.forEach((m) => {
      if (m.type.name !== 'comment') return;
      const c = out.get(m.attrs.id);
      if (c) (c.to = pos + n.nodeSize), (c.text += n.text ?? '');
      else out.set(m.attrs.id, { id: m.attrs.id, from: pos, to: pos + n.nodeSize, text: n.text ?? '' });
    });
    return false;
  });
  return [...out.values()];
}
