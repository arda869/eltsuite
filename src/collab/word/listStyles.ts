import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode, ResolvedPos } from '@tiptap/pm/model';
import type { ListType } from '../../lib/listLabel';
import { bulletMark, isScheme, numbersOf, type Scheme } from '../numbering';

// Lists with a scheme for all their levels, lists that go on from the one before, bullets, and numbered headings:
// what they are in the document, and their numbers on the page (numbering.ts works them out).
export const numbersKey = new PluginKey<DecorationSet>('doc-numbers');
export type NumberStore = { headNumbers: string | null };
export const headNumbersOf = (editor: Editor) => (editor.storage as { listStyles?: NumberStore }).listStyles?.headNumbers ?? null;

function draw(doc: PMNode, head: string | null): DecorationSet {
  const n = numbersOf(doc, head), out: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') { const h = n.heads.get(pos); if (h) out.push(Decoration.node(pos, pos + node.nodeSize, { 'data-num': h.label })); return false; }
    if (node.type.name === 'orderedList') {
      const l = n.lists.get(pos);
      if (l?.drawn) { out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'num-own', style: `--num-w:${l.width}em` })); node.forEach((li, off) => { const at = pos + 1 + off, i = n.items.get(at); if (i) out.push(Decoration.node(at, at + li.nodeSize, { 'data-num': i.label })); }); }
    } else if (node.type.name === 'bulletList' && bulletMark(node.attrs.bullet)) {
      const mark = bulletMark(node.attrs.bullet)!;
      out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'num-own' }));
      node.forEach((li, off) => out.push(Decoration.node(pos + 1 + off, pos + 1 + off + li.nodeSize, { 'data-num': mark })));
    }
    return !node.isTextblock;
  });
  return DecorationSet.create(doc, out);
}
export const ListStyles = Extension.create<object, NumberStore>({
  name: 'listStyles', priority: 1010,
  addStorage: () => ({ headNumbers: null }),
  addGlobalAttributes: () => [
    { types: ['orderedList'], attributes: {
      scheme: { default: null, parseHTML: (el) => (isScheme(el.getAttribute('data-scheme')) ? el.getAttribute('data-scheme') : null), renderHTML: (a) => (a.scheme ? { 'data-scheme': a.scheme } : {}) },
      follow: { default: null, parseHTML: (el) => el.getAttribute('data-follow') === 'true' || null, renderHTML: (a) => (a.follow ? { 'data-follow': 'true' } : {}) },
    } },
    { types: ['bulletList'], attributes: { bullet: { default: null, parseHTML: (el) => el.getAttribute('data-bullet') || null, renderHTML: (a) => (a.bullet ? { 'data-bullet': a.bullet } : {}) } } },
    { types: ['heading'], attributes: { headNum: { default: null, parseHTML: (el) => el.getAttribute('data-head-num') || null, renderHTML: (a) => (a.headNum != null && a.headNum !== '' ? { 'data-head-num': String(a.headNum) } : {}) } } },
  ],
  addKeyboardShortcuts() {
    // Tab and Shift+Tab at the start of a numbered heading change its level, as they do an item's in a list.
    const level = (by: 1 | -1) => () => {
      const { $from, empty } = this.editor.state.selection, n = $from.parent;
      if (!empty || $from.parentOffset || n.type.name !== 'heading' || !this.storage.headNumbers || n.attrs.headNum === 'off' || this.editor.isActive('table')) return false;
      const next = Math.min(6, Math.max(1, Number(n.attrs.level) + by));
      return next === n.attrs.level || this.editor.commands.updateAttributes('heading', { level: next });
    };
    return { Tab: level(1), 'Shift-Tab': level(-1) };
  },
  addProseMirrorPlugins() {
    const store = this.storage;
    return [new Plugin<DecorationSet>({
      key: numbersKey,
      state: { init: (_c, state: EditorState) => draw(state.doc, store.headNumbers), apply: (tr, old, _o, state) => (tr.docChanged || tr.getMeta(numbersKey) ? draw(state.doc, store.headNumbers) : old) },
      props: { decorations: (state) => numbersKey.getState(state) },
    })];
  },
});
/** The document's heading numbers, from its layout. */
export function setHeadNumbers(editor: Editor, head: string | null) {
  const store = (editor.storage as { listStyles?: NumberStore }).listStyles;
  if (!store || store.headNumbers === head) return;
  store.headNumbers = head;
  editor.view.dispatch(editor.state.tr.setMeta(numbersKey, true).setMeta('addToHistory', false));
}

// ------------------------------------------------------------------------------------------ changing lists
type Found = { node: PMNode; pos: number };
const upTo = ($p: ResolvedPos, name: string): Found[] => { const out: Found[] = []; for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === name) out.push({ node: $p.node(d), pos: $p.before(d) }); return out; };
export type ListNow = { ordered: boolean; scheme: Scheme | null; type: ListType; start: number; follow: boolean; canFollow: boolean; bullet: string } | null;
/** The list the cursor is in: the nearest one, with the scheme of all its levels. */
export function listNow(editor: Editor): ListNow {
  const { $from } = editor.state.selection;
  let near: Found | null = null;
  for (let d = $from.depth; d > 0 && !near; d--) if (['orderedList', 'bulletList'].includes($from.node(d).type.name)) near = { node: $from.node(d), pos: $from.before(d) };
  if (!near) return null;
  if (near.node.type.name === 'bulletList') return { ordered: false, scheme: null, type: '1', start: 1, follow: false, canFollow: false, bullet: near.node.attrs.bullet ?? '' };
  const n = numbersOf(editor.state.doc, headNumbersOf(editor)), l = n.lists.get(near.pos), a = near.node.attrs;
  // Only a list with one before it at its level can go on from it.
  let canFollow = false;
  for (const [pos, x] of n.lists) if (pos < near.pos && x.level === l?.level && !(pos < near.pos && editor.state.doc.nodeAt(pos)!.nodeSize + pos > near.pos)) canFollow = true;
  return { ordered: true, scheme: l?.scheme ?? null, type: (a.listType as ListType) || '1', start: l?.start ?? 1, follow: a.follow === true, canFollow, bullet: '' };
}
const change = (editor: Editor, f: (tr: Transaction, $from: ResolvedPos) => void) => { /* Focus first: it sends a step of its own. */ editor.view.focus(); const tr = editor.state.tr; f(tr, tr.selection.$from); if (tr.docChanged) editor.view.dispatch(tr); };
/** A scheme for the whole list the cursor is in, or one style of number for this level of it. Makes the list if there is none. */
export function setNumbering(editor: Editor, v: Scheme | ListType) {
  if (!editor.isActive('orderedList')) editor.chain().focus().toggleOrderedList().run();
  change(editor, (tr, $from) => {
    const lists = upTo($from, 'orderedList');
    if (!lists.length) return;
    const outer = lists[lists.length - 1], near = lists[0];
    if (isScheme(v)) lists.forEach((l) => tr.setNodeMarkup(l.pos, undefined, { ...l.node.attrs, scheme: l === outer ? v : null }));
    else {
      // The levels keep the numbers they show; only this one changes.
      if (lists.some((l) => l.node.attrs.scheme)) lists.forEach((l) => tr.setNodeMarkup(l.pos, undefined, { ...l.node.attrs, scheme: null }));
      tr.setNodeMarkup(near.pos, undefined, { ...near.node.attrs, scheme: null, listType: v });
    }
  });
}
export function setBullet(editor: Editor, bullet: string) {
  if (!editor.isActive('bulletList')) editor.chain().focus().toggleBulletList().run();
  change(editor, (tr, $from) => { const l = upTo($from, 'bulletList')[0]; if (l) tr.setNodeMarkup(l.pos, undefined, { ...l.node.attrs, bullet: bullet === 'disc' ? null : bullet }); });
}
/** Start at a number, or go on from the list before. */
export function setListStart(editor: Editor, p: { start?: number; follow?: boolean; listType?: ListType }) {
  change(editor, (tr, $from) => {
    const l = upTo($from, 'orderedList')[0];
    if (!l) return;
    const follow = p.follow ? true : null;
    // A list that goes on looks like the one it goes on from.
    let look = {};
    if (follow) {
      const n = numbersOf(tr.doc, null), me = n.lists.get(l.pos);
      let before: number | null = null;
      for (const [pos, x] of n.lists) if (pos < l.pos && x.level === me?.level) before = pos;
      const from = before === null ? null : tr.doc.nodeAt(before);
      if (from && me?.level === 0) look = { scheme: from.attrs.scheme ?? null, listType: from.attrs.listType };
    }
    tr.setNodeMarkup(l.pos, undefined, { ...l.node.attrs, ...look, follow, start: p.start ?? (follow ? 1 : l.node.attrs.start ?? 1), ...(p.listType && !isScheme(l.node.attrs.scheme) ? { listType: p.listType } : {}) });
  });
}
export const setHeadNum = (editor: Editor, headNum: string | null) => change(editor, (tr, $from) => { if ($from.parent.type.name === 'heading') tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, headNum }); });
