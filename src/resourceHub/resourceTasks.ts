import type { JSONContent } from '@tiptap/react';
import type { ImportedTask } from '../lib/textformat';
import type { HubActivity } from './catalog';
import { gapLength } from '../lib/gapLength';
import { versionLetter } from '../lib/identity';
import type { HubEditorSection } from './hubEditorData';

const plainText = (node: JSONContent): string => node.text ?? (node.content ?? []).map(child => plainText(child) + (['paragraph', 'heading', 'listItem', 'tableRow'].includes(child.type ?? '') ? '\n' : '')).join('');

/** What a teacher section says: its content without the answers we make ourselves, with its instruction first. */
export function teacherSectionNotes(section: HubEditorSection): { text: string; doc: JSONContent } | null {
  const manual = (section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true);
  const text = [section.instructions.trim(), plainText({ type: 'doc', content: manual }).trim()].filter(Boolean).join('\n\n');
  if (!text) return null;
  return { text, doc: { type: 'doc', content: [...(section.instructions.trim() ? [{ type: 'paragraph', content: [{ type: 'text', text: section.instructions.trim() }] }] : []), ...manual] } };
}

/** Learner A, Learner B… (or the versions' own names), when an activity's tasks come in versions: each learner has a whole
 * sheet of their own. Empty when everyone has the same tasks. */
export function learnersIn(activity: HubActivity): string[] {
  const own = (activity.editorSections ?? []).filter(section => section.audience === 'learner' && section.versionGroup && section.versionLabel);
  const names = [...new Set(own.map(section => section.versionLabel!))];
  return names.length > 1 ? names.every(name => versionLetter(name)) ? names.sort() : names : [];
}

/** Published learner sections retain their rich editor content; teacher sections become private notes. */
export function publishedTasks(activity: HubActivity, selected: Set<string>): ImportedTask[] {
  const sections = activity.editorSections ?? [];
  // A task's own notes (made with it, `<task>-notes`) go back to that task, with their headings and steps.
  const own = new Map<string, { text: string; doc: JSONContent }>();
  for (const section of sections) {
    const task = section.audience === 'teacher' && section.id.endsWith('-notes') ? section.id.slice(0, -'-notes'.length) : '';
    const notes = task && selected.has(task) && sections.some(item => item.id === task && item.audience === 'learner') ? teacherSectionNotes(section) : null;
    if (notes) own.set(task, notes);
  }
  // The notes of a task that wasn't chosen stay behind with it.
  const mains = new Set(sections.filter(section => section.audience === 'learner').map(section => section.id));
  const standaloneNotes = sections.filter(section => section.audience === 'teacher' && !(section.id.endsWith('-notes') && mains.has(section.id.slice(0, -'-notes'.length)))).flatMap(section => {
    const notes = teacherSectionNotes(section);
    // A generated key belongs beside its learner task, rather than as a duplicate hidden task.
    if (!notes) return [];
    return [{ line: 0, kind: 'task', title: section.title || 'Teacher notes', instructions: '', content: { type: 'doc', content: [] }, notes: notes.text, notesDoc: notes.doc, hidden: true, locked: false } as ImportedTask];
  });
  const chosen = sections.filter(section => section.audience === 'learner' && selected.has(section.id));
  // One learner's sheet on its own still says whose it is.
  const ownSheets = learnersIn(activity).length > 0;
  const learnerTasks: ImportedTask[] = chosen.map((section, index) => ({
    id: section.id, anchor: section.id, fromHub: true, ...(section.identity ? { identity: section.identity } : {}), line: index + 1, kind: 'task', title: section.title, instructions: section.instructions, instrDoc: section.instrDoc ?? null,
    ...(section.versionGroup && (ownSheets || chosen.filter(item => item.versionGroup === section.versionGroup).length > 1) ? { family: section.versionGroup, variant: section.versionLabel || String.fromCharCode(65 + index) } : {}),
    content: structuredClone(section.content),
    ...(own.has(section.id) ? { notes: own.get(section.id)!.text, notesDoc: own.get(section.id)!.doc } : {}),
    // Class export prints these answers from the private key directly after this task.
    hidden: false, locked: false,
    ...(section.suiteScriptTaskMeta?.interaction ? { interaction: section.suiteScriptTaskMeta.interaction } : {}),
    ...(section.printInstructions?.trim() || section.printInstrDoc || section.suiteScriptTaskMeta?.paper?.place || gapLength(section.suiteScriptTaskMeta?.paper?.gap) ? { print: {
      ...(section.printInstructions?.trim() || section.printInstrDoc ? { instr: section.printInstructions?.trim() ?? '', instrDoc: section.printInstrDoc ?? null } : {}),
      ...(section.suiteScriptTaskMeta?.paper?.place ? { place: section.suiteScriptTaskMeta.paper.place } : {}),
      ...(gapLength(section.suiteScriptTaskMeta?.paper?.gap) ? { gap: gapLength(section.suiteScriptTaskMeta?.paper?.gap) } : {}),
    } } : {}),
  }));
  return [...standaloneNotes, ...learnerTasks].map((task, index) => ({ ...task, line: index + 1 }));
}

/** The parts of an activity a teacher can copy into a lesson: its learner sections. */
export function learnerParts(activity: HubActivity): { id: string; title: string; detail: string }[] {
  return (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => ({ id: section.id, title: section.versionLabel ? `${section.title} · ${section.versionLabel}` : section.title, detail: section.instructions || '' }));
}

/** The tasks to copy for the chosen parts, with teacher notes and keys kept private. */
export function tasksFor(activity: HubActivity, selected: Set<string>): ImportedTask[] {
  return publishedTasks(activity, selected);
}
