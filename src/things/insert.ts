import type { JSONContent } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as PMNode, Schema } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

// Putting copied elements in a text as one step of its own, which Undo takes back at once.

const nodesOf = (schema: Schema, content: JSONContent[]) => content.map((c) => { const n = schema.nodeFromJSON(c); n.check(); return n.isInline ? schema.nodes.paragraph.create(null, n) : n; });

/** Where whole elements can go near a place in the text: after its line, its list, its box or its table, whichever takes them first. */
export function roomFor(doc: PMNode, pos: number, nodes: PMNode[], topOnly: boolean): number | null {
  const $p = doc.resolve(pos), fits = (parent: PMNode, i: number) => nodes.every((n) => parent.canReplaceWith(i, i, n.type));
  let top = topOnly ? 1 : $p.depth;
  for (let d = 1; d <= $p.depth && d < top; d++) if (/List$/.test($p.node(d).type.name)) top = d;
  if (top >= $p.depth && !$p.parent.isTextblock && fits($p.parent, $p.index())) return pos;
  for (let d = Math.min(top, $p.depth); d >= 1; d--) if (fits($p.node(d - 1), $p.indexAfter(d - 1))) return $p.after(d);
  return $p.depth === 0 && fits(doc, $p.index()) ? pos : null;
}

/** The elements in place of what is between two points: a line with nothing else in it goes. Gives where they are, or null when
 *  nothing here can hold them. */
export function putElements(editor: Editor, from: number, to: number, content: JSONContent[], topOnly: boolean, step?: () => void): { from: number; to: number } | null {
  const { state, view } = editor, nodes = nodesOf(state.schema, content), $f = state.doc.resolve(from);
  let tr: Transaction = closeHistory(state.tr), at: number;
  const alone = $f.parent.isTextblock && from === $f.start() && to === $f.end(), parent = $f.depth ? $f.node($f.depth - 1) : null, i = $f.depth ? $f.index($f.depth - 1) : 0;
  const inList = Array.from({ length: $f.depth }, (_, d) => $f.node(d).type.name).some((n) => /List$/.test(n));
  if (alone && parent && !inList && (!topOnly || $f.depth === 1) && parent.canReplaceWith(i, i + 1, nodes[0].type) && nodes.every((n) => parent.canReplaceWith(i, i, n.type))) { at = $f.before(); tr = tr.delete(at, $f.after()).insert(at, nodes); }
  else {
    if (to > from) tr = tr.delete(from, to);
    const room = roomFor(tr.doc, tr.mapping.map(from), nodes, topOnly);
    if (room === null) return null;
    at = room;
    tr = tr.insert(at, nodes);
  }
  const end = at + nodes.reduce((n, x) => n + x.nodeSize, 0);
  // Somewhere to go on writing.
  if (end === tr.doc.content.size) tr = tr.insert(end, state.schema.nodes.paragraph.create());
  step?.();
  view.dispatch(tr.scrollIntoView());
  step?.();
  view.dispatch(closeHistory(view.state.tr));
  return { from: at, to: end };
}

/** Two points in the text, kept in their places while the teacher and others go on writing. */
export function follow(editor: Editor, from: number, to: number) {
  const at = { from, to, gone: false };
  const move = ({ transaction: t }: { transaction: Transaction }) => {
    if (!t.docChanged) return;
    const a = t.mapping.mapResult(at.from, 1), b = t.mapping.mapResult(at.to, -1);
    at.gone ||= at.to > at.from && b.pos <= a.pos; at.from = a.pos; at.to = Math.max(a.pos, b.pos);
  };
  editor.on('transaction', move);
  return { at, stop: () => { editor.off('transaction', move); } };
}

/** The last place a link stands as it was pasted, nearest to where that was. */
export function linkAt(doc: PMNode, link: string, near: number): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null;
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return;
    // Leaves count one character, as they do in positions.
    const text = n.textBetween(0, n.content.size, undefined, '\ufffc');
    if (text.length !== n.content.size) return;
    for (let i = text.indexOf(link); i >= 0; i = text.indexOf(link, i + 1)) {
      const from = pos + 1 + i;
      if (!best || Math.abs(from - near) < Math.abs(best.from - near)) best = { from, to: from + link.length };
    }
    return false;
  });
  return best;
}
