import type { Editor, JSONContent } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { chartAsks } from '../tools/nodes';
import type { ChartFigure, Figure } from './figures';

// “Add questions” writes questions with answers from a chart's figures. When the chart changes, the ones still as they were
// written change with it, in place and with the same ids. Any other question after the chart is the teacher's own to check.

const numbersOf = (f: ChartFigure) => JSON.stringify([f.categories, f.series.map((s) => [s.name, s.values]), f.unit ?? '']);
/** What a question says and takes as right, without its ids and its look. */
const sign = (n: JSONContent): string => n.type === 'mcq' ? JSON.stringify([n.attrs?.prompt, n.attrs?.options, n.attrs?.correct])
  : JSON.stringify([(n.content ?? []).map((c) => (c.type === 'gap' ? { a: c.attrs?.answers } : c.text ?? '')).filter((x) => x !== '')]);

/** `changed`: how many questions were put right. `check`: whether others stand after the chart. */
export function keepChartAnswers(editor: Editor, pos: number, before: Figure, now: Figure): { changed: number; check: boolean } {
  const none = { changed: 0, check: false };
  if (before.kind !== 'chart' || now.kind !== 'chart' || numbersOf(before) === numbersOf(now)) return none;
  const old = chartAsks(before), next = chartAsks(now), { doc, tr } = editor.state, found: { at: number; node: PMNode; to: JSONContent }[] = [];
  let check = false;
  doc.nodesBetween(Math.min(pos + 1, doc.content.size), doc.content.size, (node, at) => {
    if (at <= pos || (node.type.name !== 'mcq' && !(node.isTextblock && node.children.some((c) => c.type.name === 'gap')))) return true;
    const i = old.findIndex((o) => sign(o.node) === sign(node.toJSON() as JSONContent)), to = i < 0 ? undefined : next.find((x) => x.asks === old[i].asks)?.node;
    if (i >= 0) old.splice(i, 1);
    if (to) { if (sign(to) !== sign(node.toJSON() as JSONContent)) found.push({ at, node, to }); } else check = true;
    return false;
  });
  for (const { at, node, to } of found.reverse()) {
    if (node.type.name === 'mcq') { tr.setNodeMarkup(at, undefined, { ...node.attrs, ...to.attrs, id: node.attrs.id }); continue; }
    const was = node.children.find((c) => c.type.name === 'gap')!;
    tr.replaceWith(at + 1, at + 1 + node.content.size, (to.content ?? []).map((c) => editor.schema.nodeFromJSON(c.type === 'gap' ? { ...c, attrs: { ...was.attrs, ...c.attrs, id: was.attrs.id } } : c)));
  }
  if (found.length) editor.view.dispatch(tr);
  return { changed: found.length, check };
}

/** The line for the teacher; none when nothing needs saying. */
export const chartSays = ({ changed, check }: { changed: number; check: boolean }) => {
  const did = changed === 1 ? 'The answer to 1 question changed with the chart.' : `The answers to ${changed} questions changed with the chart.`;
  return check ? `${changed ? did : 'The chart has changed.'} Check the answers to ${changed ? 'the other' : 'your'} questions.` : changed ? did : '';
};
