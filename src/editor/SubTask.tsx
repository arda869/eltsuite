import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import type { JSONContent } from '@tiptap/react';
import { useSyncExternalStore } from 'react';
import { registerElement } from './elementKinds';
import { RichAttrField } from './RichAttrField';
import { PaperInstrLine } from './PaperInstrLine';
import { subTaskPaperInstruction } from '../lib/paperInstruction';

// Sub-tasks inside a task: a, b, c. Each has its own instruction line and its own content. On screen,
// learners see sub-task a first and open the next one with a small button; on paper they are all there,
// lettered under the exercise.

export const subLetter = (i: number) => String.fromCharCode(97 + (i % 26));

// The letter of the sub-task at a position: how many sub-tasks come before it in the task.
function letterAt(doc: NodeViewProps['editor']['state']['doc'], pos: number) {
  let n = 0;
  doc.descendants((node, p) => {
    if (p >= pos) return false;
    if (node.type.name === 'subTask') n++;
    return true;
  });
  return subLetter(n);
}

function SubTaskView({ node, updateAttributes, editor, getPos, selected }: NodeViewProps) {
  const pos = typeof getPos === 'function' ? getPos() : 0;
  const letter = letterAt(editor.state.doc, pos ?? 0);
  return (
    <NodeViewWrapper className={'subtask-node' + (selected ? ' is-selected' : '')}>
      <div className="st-ed-head" contentEditable={false}>
        <b className="st-l" aria-label={`Sub-task ${letter}`}>
          {letter}
        </b>
        <RichAttrField attrs={node.attrs} field="instr" update={updateAttributes} className="st-instr-input" label={`Instruction for sub-task ${letter}`} name={`sub-task ${letter} instruction`} placeholder="The instruction for this part" />
      </div>
      {/* A paper instruction saved before tasks had one instruction: it still prints, so it is shown.
          Taking it away is an edit like any other (Ctrl+Z brings it back). */}
      {!!subTaskPaperInstruction(node.attrs) && <PaperInstrLine sub text={subTaskPaperInstruction(node.attrs)} onSame={editor.isEditable ? () => updateAttributes({ paperInstr: '' }) : undefined} />}
      <NodeViewContent className="st-ed-body" />
    </NodeViewWrapper>
  );
}

export const SubTask = Node.create({
  name: 'subTask',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: '' },
    instr: { default: '' },
    // Older files only: a task has one instruction now. A saved one still prints in place of instr, and
    // the sub-task shows it with “Use the same on paper” to take it away (src/lib/paperInstruction.ts).
    paperInstr: { default: '' },
  }),
  parseHTML: () => [{ tag: 'section[data-subtask]' }],
  renderHTML: ({ HTMLAttributes }) => ['section', mergeAttributes(HTMLAttributes, { 'data-subtask': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(SubTaskView),
});

export const newSubTask = (instr = ''): JSONContent => ({ type: 'subTask', attrs: { id: 'st' + Math.random().toString(36).slice(2, 10), instr }, content: [{ type: 'paragraph' }] });

// The sub-tasks of a task, in order, with their letters.
export function subTasksOf(doc: JSONContent | null | undefined) {
  const out: JSONContent[] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'subTask') out.push(n);
    n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return out;
}

// ------------------------------------------------------------------ on screen

// Which sub-tasks are open, on this screen. Shared by the task's header (where the a, b, c
// instructions are) and its body (where each part's questions are).
let opened = new Set<string>();
const listeners = new Set<() => void>();
const openSub = (id: string) => {
  opened = new Set(opened).add(id);
  listeners.forEach((l) => l());
};
export function useOpenSubs() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => opened,
  );
}
const idOf = (n: JSONContent, i: number) => String(n.attrs?.id || 'st' + i);
// A sub-task shows when it is the first, or when it has been opened, or when everything shows (answers checked).
export const subShown = (subs: JSONContent[], i: number, open: Set<string>, all = false) => !!subs[i] && (all || i === 0 || open.has(idOf(subs[i], i)));

// The button at the end of an open part that opens the next one.
export function NextSub({ subs, i }: { subs: JSONContent[]; i: number }) {
  const n = subs[i + 1];
  if (!n) return null;
  return (
    <button type="button" className="st-next" onClick={() => openSub(idOf(n, i + 1))}>
      Next: part {subLetter(i + 1)}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

registerElement('subTask', { name: 'Sub-task', within: true });
