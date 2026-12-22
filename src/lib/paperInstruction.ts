import type { JSONContent } from '@tiptap/react';

// A task has one instruction, for screen and paper. Before that a teacher could save a second one for
// paper (tasks: print.instr and print.instrDoc; sub-tasks: paperInstr; Resource Hub sections:
// printInstructions and printInstrDoc), and SuiteScript's @paperInstructions() still writes those fields.
// Nothing in the editor makes a new one, but a saved one replaces the instruction on paper, as it always
// did, until the teacher removes it there (“Use the same on paper”). Print, PDF, Word and the Paper view
// all decide it here, so what the editor shows as “On paper: …” is what prints.

export type PaperInstruction = { instr?: string; instrDoc?: JSONContent | null };

// A formatted instruction with something in it. SuiteScript stores a paper document for every task,
// empty when the script has no @paperInstructions(): that is no paper instruction.
const filled = (doc: JSONContent | null | undefined): JSONContent | null => (doc?.content?.some((block) => !!block.content?.length) ? doc : null);

/** What prints as a task's instruction: the saved paper instruction when there is one, else the task's own.
 *  Plain paper words print plain; a formatted paper instruction prints with its formatting. */
export function taskInstructionOnPaper(t: { instructions?: string; instrDoc?: JSONContent | null; print?: PaperInstruction | null }) {
  const paperInstr = t.print?.instr?.trim();
  return { instructions: paperInstr || t.instructions, instrDoc: filled(t.print?.instrDoc) ?? (paperInstr ? null : t.instrDoc) };
}

/** A sub-task's saved paper instruction, or '' when it has none (its own instruction prints). */
export const subTaskPaperInstruction = (attrs: Record<string, unknown> | null | undefined): string =>
  typeof attrs?.paperInstr === 'string' ? attrs.paperInstr.trim() : '';

/** A Resource Hub section's instruction as the Paper view prints it: its saved print instruction when there is one. */
export function hubInstructionOnPaper(s: { instructions: string; instrDoc?: JSONContent | null; printInstructions?: string; printInstrDoc?: JSONContent | null }) {
  const paperInstr = s.printInstructions?.trim();
  const paperDoc = filled(s.printInstrDoc);
  return { instructions: paperInstr || s.instructions, instrDoc: (paperInstr || paperDoc ? paperDoc : s.instrDoc) ?? null };
}

const wordsOf = (node: JSONContent): string =>
  node.type === 'text' ? node.text ?? '' : node.type === 'hardBreak' ? ' ' : (node.content ?? []).map(wordsOf).join(node.type === 'doc' ? ' ' : '');

/** The words of a task's saved paper instruction, for the editor's “On paper: …” line. null when the
 *  task has none; '' when it has one with no words to show (a picture or a sound alone). */
export function savedPaperInstruction(print: PaperInstruction | null | undefined): string | null {
  const text = print?.instr?.trim();
  if (text) return text;
  const doc = filled(print?.instrDoc);
  return doc ? wordsOf(doc).replace(/\s+/g, ' ').trim() : null;
}

/** The task's paper settings with the saved paper instruction taken out: the task has one instruction again. */
export const withoutPaperInstruction = <P extends PaperInstruction>(print: P | null | undefined): P =>
  ({ ...(print ?? {}), instr: '', instrDoc: null }) as P;
