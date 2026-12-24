import type { JSONContent } from '@tiptap/react';
import type { PaperInstruction } from './paperInstruction';
import type { PlainTask } from './plain/task';
import { isSuiteScript, parseSuiteScript, suiteScriptMessageSafe, type SuiteScriptTypes } from './suiteScript';
import { parseSuiteScriptBundle, type SuiteScriptTaskDraft } from './suiteScriptBundle';
import { resolveSuiteScriptContent } from './suiteScriptResolve';
import type { SuiteScriptDestination } from './suiteScriptReferences';

// The older text form (“SuiteScript v1”). Nothing writes it any more, but text saved in it still pastes.

export { isSuiteScript as isOldScript };
/** A task from a paste, with what only the older form could carry. */
export type PastedTask = PlainTask & Partial<Pick<SuiteScriptTaskDraft, 'identity' | 'anchor'>> & { paper?: SuiteScriptTaskDraft['paper'] & PaperInstruction };

const words = (n: JSONContent): string => (n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(words).join(''));

/** The old reader’s own words are for its old editor: say which line, and what to do. */
const incomplete = (errors: string[]) => { const line = /\bline (\d+)/i.exec(errors[0] ?? '')?.[1]; return `This text is in our older form, and ${line ? `something on line ${line}` : 'part of it'} isn’t complete. Copy it again, from its first line to its last, or make the task again with “Use your own AI”.`; };

const where = (space: string): SuiteScriptDestination => (space && !space.startsWith('user:') && !space.startsWith('file:') ? { mode: 'class', classId: space } : { mode: 'private' });
async function resolved(content: JSONContent[], space: string): Promise<JSONContent[]> {
  const out = await resolveSuiteScriptContent(content, where(space));
  if (out.warnings.length) throw new Error('It has a picture, a recording or a file that you can’t open or that is gone. Take it out of the text, or add yours from My Files.');
  return out.content;
}
/** Whether an older text holds whole tasks. */
export const oldScriptTasks = (text: string) => isSuiteScript(text) && /^\s*@(?:task|activity)\(/m.test(text);

export async function readOldScript(text: string, types: SuiteScriptTypes, space: string): Promise<JSONContent[]> {
  const read = parseSuiteScript(text, types);
  if (read.errors.length) throw new Error(incomplete(read.errors));
  return space.startsWith('chat:') ? suiteScriptMessageSafe(read.content) : resolved(read.content, space);
}
export async function readOldTasks(text: string, types: SuiteScriptTypes, space: string): Promise<PastedTask[]> {
  const { bundle, errors } = parseSuiteScriptBundle(text, types);
  if (!bundle || errors.length) throw new Error(incomplete(errors));
  return Promise.all((bundle.kind === 'task' ? [bundle.task] : bundle.activity.tasks).map(async (t) => {
    const [instructions, content, notes, onPaper] = await Promise.all([t.instructions, t.content, t.teacherNotes, t.paperInstructions].map((x) => resolved(x, space)));
    return {
      title: t.title, instructions, content, notes,
      ...(t.kind === 'section' ? { kind: 'section' as const } : {}), ...(t.version ? { version: t.version } : {}), ...(t.layout ? { layout: t.layout } : {}), ...(t.afterCheck ? { afterCheck: t.afterCheck } : {}),
      ...(t.showScore === undefined ? {} : { showScore: t.showScore }), ...(t.hidden ? { hidden: true } : {}), ...(t.locked ? { locked: true } : {}), ...(t.colScroll ? { colScroll: t.colScroll } : {}),
      ...(t.identity ? { identity: t.identity } : {}), ...(t.anchor ? { anchor: t.anchor } : {}), // An instruction of its own for paper still prints (lib/paperInstruction.ts).
      ...(t.paper || onPaper.some((n) => n.content?.length) ? { paper: { ...t.paper, ...(onPaper.some((n) => n.content?.length) ? { instr: onPaper.map(words).join('\n').trim(), instrDoc: { type: 'doc', content: onPaper } } : {}) } } : {}),
    };
  }));
}
