import type { JSONContent } from '@tiptap/react';
import { doc, getDoc, runTransaction, type DocumentData } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { suiteScriptCopyNodes } from '../lib/suiteScriptCopy';
import { resolveSuiteScriptContent } from '../lib/suiteScriptResolve';
import { suiteScriptSnapshotMatches } from '../lib/suiteScriptApply';
import type { SuiteScriptBundle, SuiteScriptTaskDraft } from '../lib/suiteScriptBundle';

type BaselineTask = { task: Record<string, unknown>; notes: Record<string, unknown> | null };
export type FileSuiteBaseline = { file: Record<string, unknown>; tasks: Map<string, BaselineTask> };
const nodes = (value: unknown, fallback = ''): JSONContent[] => value && typeof value === 'object' && (value as JSONContent).type === 'doc' ? (value as JSONContent).content ?? [] : fallback ? [{ type: 'paragraph', content: [{ type: 'text', text: fallback }] }] : [];
const documentOf = (content: JSONContent[]): JSONContent => ({ type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] });
const plain = (content: JSONContent[]): string => content.map(node => node.text ?? plain(node.content ?? [])).join(' ');
const clean = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

export async function loadFileSuiteScript(fileId: string, ids: string[], kind: 'task' | 'activity'): Promise<{ bundle: SuiteScriptBundle; baseline: FileSuiteBaseline }> {
  if (!auth.currentUser || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length) throw new Error('Open a Lesson file and choose its tasks.');
  const file = await getDoc(doc(db, 'sharedDocs', fileId));
  if (!file.exists() || file.get('kind') !== 'lesson' || file.get('deletedAt')) throw new Error('This Lesson file is unavailable.');
  const baseline: FileSuiteBaseline = { file: file.data(), tasks: new Map() };
  const tasks = await Promise.all(ids.map(async id => {
    const [task, note] = await Promise.all([getDoc(doc(db, 'sharedDocs', fileId, 'tasks', id)), getDoc(doc(db, 'sharedDocs', fileId, 'taskNotes', id))]);
    if (!task.exists()) throw new Error('A task was removed. Open the lesson again.');
    const data = task.data(), notes = note.exists() ? note.data() : null;
    baseline.tasks.set(id, { task: data, notes });
    const paper = data.print as Record<string, unknown> | undefined;
    const sections = await Promise.all([nodes(data.instrDoc, String(data.instructions ?? '')), nodes(data.content), nodes(notes?.doc, String(notes?.text ?? '')), nodes(paper?.instrDoc, String(paper?.instr ?? ''))].map(content => suiteScriptCopyNodes(content, auth.currentUser!.uid, `user:${file.get('owner')}`)));
    return clean({ title: String(data.title ?? ''), kind: data.kind === 'section' ? 'section' : 'task', layout: data.layout, colScroll: data.colScroll, anchor: data.anchor, ...(data.identity ? { identity: data.identity } : {}), ...(paper ? { paper: { gap: paper.gap, lines: paper.lines, show: paper.show, icon: paper.icon } } : {}), instructions: sections[0], content: sections[1], teacherNotes: sections[2], paperInstructions: sections[3] } as SuiteScriptTaskDraft);
  }));
  const bundle: SuiteScriptBundle = kind === 'task' ? { kind: 'task', task: tasks[0] } : { kind: 'activity', activity: { title: String(file.get('title') ?? ''), ...(file.get('suiteScriptMeta') ?? {}), tasks } };
  return { bundle, baseline };
}

export async function saveFileSuiteScript(fileId: string, ids: string[], bundle: SuiteScriptBundle, baseline: FileSuiteBaseline, validate: (content: JSONContent) => void): Promise<FileSuiteBaseline> {
  const tasks = bundle.kind === 'task' ? [bundle.task] : bundle.activity.tasks;
  if (!auth.currentUser || !ids.length || ids.length !== tasks.length || new Set(ids).size !== ids.length) throw new Error('Keep one script task for each destination task.');
  const prepared = await Promise.all(tasks.map(async task => {
    if (task.hidden || task.locked || task.audience && task.audience.mode !== 'all' || task.afterCheck !== undefined || task.showScore !== undefined) throw new Error('Class audience and checking settings are available in a Class lesson. Keep this standalone lesson’s task settings.');
    const resolved = await Promise.all([task.instructions, task.content, task.teacherNotes, task.paperInstructions].map(content => resolveSuiteScriptContent(content, { mode: 'private' })));
    const warnings = resolved.flatMap(result => result.warnings);
    if (warnings.length) throw new Error(warnings.join(' '));
    resolved.forEach(result => validate(documentOf(result.content)));
    const patch = clean({ title: task.title, kind: task.kind, layout: task.layout ?? 'single', colScroll: task.colScroll ?? 'separate', ...(task.anchor ? { anchor: task.anchor } : {}), ...(task.identity ? { identity: task.identity } : {}), instructions: plain(resolved[0].content), instrDoc: documentOf(resolved[0].content), content: documentOf(resolved[1].content), print: { ...task.paper, instr: plain(resolved[3].content), instrDoc: documentOf(resolved[3].content) } });
    const notes = { text: plain(resolved[2].content), doc: documentOf(resolved[2].content) };
    return { task: patch, notes };
  }));
  return runTransaction(db, async tx => {
    const fileRef = doc(db, 'sharedDocs', fileId);
    const currentFile = await tx.get(fileRef);
    if (!currentFile.exists() || currentFile.get('deletedAt')) throw new Error('This lesson was removed. Your source is still here.');
    if (bundle.kind === 'activity' && !suiteScriptSnapshotMatches(currentFile.data(), baseline.file)) throw new Error('The lesson details changed outside SuiteScript. Reopen the lesson to review the latest version.');
    const current = await Promise.all(ids.map(async id => ({ id, task: await tx.get(doc(db, 'sharedDocs', fileId, 'tasks', id)), notes: await tx.get(doc(db, 'sharedDocs', fileId, 'taskNotes', id)) })));
    for (const row of current) {
      const expected = baseline.tasks.get(row.id);
      if (!expected || !row.task.exists() || !suiteScriptSnapshotMatches(row.task.data(), expected.task) || row.notes.exists() !== !!expected.notes || row.notes.exists() && !suiteScriptSnapshotMatches(row.notes.data(), expected.notes!)) throw new Error('A task or its private notes changed outside SuiteScript. Reopen the task to review the latest version.');
    }
    const nextTasks = new Map(baseline.tasks);
    current.forEach((row, index) => {
      const changes = prepared[index];
      tx.update(row.task.ref, changes.task as DocumentData);
      tx.set(row.notes.ref, changes.notes);
      nextTasks.set(row.id, { task: { ...row.task.data(), ...changes.task }, notes: changes.notes });
    });
    let nextFile = currentFile.data();
    if (bundle.kind === 'activity') {
      const { title, level, aim, minutes, summary, focus } = bundle.activity;
      const patch = { title, suiteScriptMeta: clean({ level, aim, minutes, summary, focus }) };
      tx.update(fileRef, patch); nextFile = { ...nextFile, ...patch };
    }
    return { file: nextFile, tasks: nextTasks };
  });
}
