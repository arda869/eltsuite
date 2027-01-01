import { Extension, type JSONContent } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { numberedExamples, numberQuestions, paragraphLead, questionLabel, questionLeads } from '../lib/questionNumbers';

// The lesson editor shows each question's number in the whole task, worked out by the same function
// as the learners' screen (src/lib/questionNumbers.ts), so the editor, the learners' view and paper
// agree. A question in the text gets `data-qn` and `--qn` (its number, or '' for none; the CSS
// draws it), a sentence numbered at its start gets `data-qn-lead`, and a question drawn as learners see it
// (src/editor/AtRest.tsx) reads its number from the decoration's spec.

export type NumberSpec = { qnN: number; qnListed: boolean };

function decorate(doc: PMNode): DecorationSet {
  const json = doc.toJSON() as JSONContent;
  const q = numberQuestions(json);
  const leads = questionLeads(json);
  const plainExamples = numberedExamples(json);
  const decos: Decoration[] = [];
  // The document and its JSON have the same children, one for one.
  const visit = (node: PMNode, j: JSONContent | undefined, pos: number) => {
    if (!j) return;
    const id = node.attrs?.id as string | undefined;
    if (id && q.numbers[id] !== undefined) {
      const spec: NumberSpec = { qnN: q.numbers[id], qnListed: q.listed.has(id) || (node.type.name === 'writing' && leads.following.has(id)) };
      // The label goes on the node view's outer element; its question reads it as --qn.
      const label = questionLabel(q, id);
      decos.push(Decoration.node(pos, pos + node.nodeSize, { 'data-qn': label, style: `--qn: "${label}"` }, spec));
    }
    // An example in a line with its own number shows no 0.
    if (plainExamples.has(j)) decos.push(Decoration.node(pos, pos + node.nodeSize, { 'data-qn-plain': '' }));
    // A numbered list goes on from the questions and lists before it, as learners see it.
    if (node.type.name === 'orderedList' && (node.attrs.start ?? 1) === 1) {
      const start = q.starts.get(j) ?? 1;
      if (start !== 1) decos.push(Decoration.node(pos, pos + node.nodeSize, { start: String(start) }));
    }
    if (node.type.name === 'paragraph') {
      const { lead } = paragraphLead(j, leads);
      const label = lead ? questionLabel(q, lead) : '';
      if (label) decos.push(Decoration.node(pos, pos + node.nodeSize, { 'data-qn-lead': label }));
    }
    node.forEach((child, offset, i) => visit(child, j.content?.[i], pos + 1 + offset));
  };
  doc.forEach((child, offset, i) => visit(child, json.content?.[i], offset));
  return DecorationSet.create(doc, decos);
}

const key = new PluginKey<DecorationSet>('questionNumbering');

export const QuestionNumbering = Extension.create({
  name: 'questionNumbering',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});

/** A question's number in the whole task, from its node view's decorations. */
export function numberFromDecorations(decorations: readonly { spec?: unknown }[] | undefined): NumberSpec | null {
  const spec = decorations?.find((d) => typeof (d.spec as NumberSpec | undefined)?.qnN === 'number')?.spec as NumberSpec | undefined;
  return spec ?? null;
}
