import type { Editor, JSONContent } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { closeHistory } from '@tiptap/pm/history';
import { Step, StepMap, StepResult } from '@tiptap/pm/transform';
import type { Transaction } from '@tiptap/pm/state';

// A change AI made to the open task, put into its editor as one step of what the teacher has written there. The task isn't
// loaded again, so Undo takes the change back like any edit, and then the typing before it. The task's name, instruction
// and notes are outside the editor: they travel with the step, so Undo and Redo change them with the words.

/** What a task has around its content. */
export type Around = { title: string; instructions: string; instrDoc: JSONContent | null; /** Only when the change was to the notes too. */ notes?: { text: string; doc: JSONContent | null } };

/** Changes nothing in the editor: it holds what is around it, before and after. */
class AroundStep extends Step {
  constructor(readonly from: Around, readonly to: Around) { super(); }
  apply(doc: PMNode) { return StepResult.ok(doc); }
  getMap() { return StepMap.empty; }
  invert() { return new AroundStep(this.to, this.from); }
  map() { return this; }
  toJSON() { return { stepType: 'around', from: this.from, to: this.to }; }
}

export function putAiChange(editor: Editor, content: JSONContent, from: Around, to: Around) {
  const { state } = editor, next = editor.schema.nodeFromJSON(content), tr = closeHistory(state.tr);
  if (!next.eq(state.doc)) tr.replaceWith(0, state.doc.content.size, next.content);
  editor.view.dispatch(tr.step(new AroundStep(from, to)));
}

/** What is around the task after this change, undo or redo; null when the change was only to the words. */
export const aroundOf = (tr: Transaction): Around | null => (tr.steps.filter((s): s is AroundStep => s instanceof AroundStep).at(-1)?.to ?? null);
