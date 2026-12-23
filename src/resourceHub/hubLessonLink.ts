import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { familyOf, isVariant } from '../lib/groups';
import { mediaDoc } from '../lib/media';
import type { Task } from '../lib/tasks';
import { getResourceDraft, publishResource, saveResourceDraft, sendResourceForReview, validateResource, type HubEditorSection, type HubResourceDraft, type HubResourceEdition } from './hubEditorData';

/* A Resource Hub lesson or activity is published from a standalone lesson (a lesson file in My Files),
 * made in the same lesson editor as Classes. Publishing copies what the lesson holds now: each task
 * becomes a learner section, and its notes (the Notes pane under the task) become a teacher section
 * after it. The Hub keeps its own copy, so teachers see the published edition until you publish again. */

const blankDoc = (): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph' }] });
const paragraphs = (text: string): JSONContent => ({ type: 'doc', content: text.split(/\n+/).map(line => line.trim()).filter(Boolean).map(line => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })) });
/** “Learner A” for a lettered version, or the name the teacher gave it. */
const versionName = (task: Task) => { const name = task.variant?.trim() || 'A'; return /^[A-Z]$/.test(name) ? `Learner ${name}` : name; };
const hasText = (node: JSONContent | null | undefined): boolean => !!node && ((typeof node.text === 'string' && !!node.text.trim()) || (!!node.attrs?.id && !['doc', 'paragraph'].includes(node.type ?? '')) || !!node.content?.some(hasText));

/** Pictures saved in the lesson live in its owner's own space, which other teachers can't read:
 * the published copy carries them in the content itself. */
async function carryPictures(content: JSONContent, owner: string): Promise<JSONContent> {
  const ids = new Set<string>();
  const find = (node: JSONContent) => {
    const src = node.attrs?.src;
    if (['picture', 'image', 'textBox', 'textBoxPart'].includes(node.type ?? '') && typeof src === 'string' && src.startsWith('media:')) ids.add(src.slice(6));
    node.content?.forEach(find);
  };
  find(content);
  if (!ids.size) return content;
  const data = new Map<string, string>();
  await Promise.all([...ids].map(async id => {
    const snap = await getDoc(mediaDoc('user:' + owner, id)).catch(() => null);
    const value = snap?.get('data');
    if (typeof value === 'string' && value.startsWith('data:image/')) data.set(id, value);
  }));
  const swap = (node: JSONContent): JSONContent => {
    const src = node.attrs?.src;
    const next = ['picture', 'image', 'textBox', 'textBoxPart'].includes(node.type ?? '') && typeof src === 'string' && src.startsWith('media:') && data.has(src.slice(6)) ? { ...node, attrs: { ...node.attrs, src: data.get(src.slice(6)) } } : node;
    return next.content ? { ...next, content: next.content.map(swap) } : next;
  };
  return swap(content);
}

/** The lesson's tasks as Resource Hub sections, in lesson order. */
export async function sectionsFromLesson(fileId: string): Promise<{ title: string; sections: HubEditorSection[] }> {
  const file = await getDoc(doc(db, 'sharedDocs', fileId));
  if (!file.exists()) throw new Error('We couldn’t find that lesson. It may have been deleted.');
  const owner = String(file.get('owner') ?? '');
  const rows = (await getDocs(collection(db, 'sharedDocs', fileId, 'tasks'))).docs
    .map(item => ({ ...(item.data() as Omit<Task, 'id'>), id: item.id }) as Task)
    .filter(task => task.kind !== 'section' && !(task.starter && !hasText(task.content)))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  // A task's versions (Learner A, Learner B) follow it, in their own order, and stay a set in the Hub.
  const mains = rows.filter(task => !isVariant(task) || !rows.some(main => main.id === task.family));
  const ordered = mains.flatMap(main => familyOf(rows, main));
  const versions = (task: Task) => { const main = familyOf(rows, task)[0]; return familyOf(rows, task).filter(item => !item.hidden).length > 1 ? main.id : ''; };
  const sections: HubEditorSection[] = [];
  // Notes wait until a task's last version, so the versions stay together.
  let waiting: HubEditorSection[] = [];
  for (const [index, task] of ordered.entries()) {
    const content = task.content?.type === 'doc' ? await carryPictures(task.content, owner) : blankDoc();
    const meta = Object.fromEntries(([['layout', task.layout], ['afterCheck', task.afterCheck], ['showScore', task.showScore], ['colScroll', task.colScroll], ['anchor', task.anchor ?? undefined], ['paper', task.print?.place ? { place: task.print.place } : undefined]] as const).filter(([, value]) => value !== undefined));
    if (!task.hidden) sections.push({
      id: task.id, title: task.title?.trim() || 'Task', audience: 'learner', kind: 'task',
      instructions: task.instructions ?? '', instrDoc: task.instrDoc ?? null,
      ...(task.print?.instr?.trim() || task.print?.instrDoc ? { printInstructions: task.print?.instr ?? '', printInstrDoc: task.print?.instrDoc ?? null } : {}),
      ...(task.identity ? { identity: task.identity } : {}),
      ...(versions(task) ? { versionGroup: versions(task), versionLabel: versionName(task) } : {}),
      ...(Object.keys(meta).length ? { suiteScriptTaskMeta: meta } : {}),
      content,
    });
    const notes = await getDoc(doc(db, 'sharedDocs', fileId, 'taskNotes', task.id)).catch(() => null);
    const text = String(notes?.get('text') ?? '').trim();
    const noteDoc = notes?.get('doc') as JSONContent | null | undefined;
    // A hidden task is for the teacher only: its content goes with its notes.
    const teacherContent = task.hidden && hasText(content) ? content : null;
    if (text || teacherContent) waiting.push({
      id: task.id + '-notes', title: `Notes · ${task.title?.trim() || 'Task'}`, audience: 'teacher', kind: 'notes', instructions: '',
      content: { type: 'doc', content: [...(teacherContent?.content ?? []), ...((noteDoc?.type === 'doc' && hasText(noteDoc) ? noteDoc : text ? paragraphs(text) : blankDoc()).content ?? [])] },
    });
    const next = ordered[index + 1];
    if (!next || !versions(task) || versions(next) !== versions(task)) { sections.push(...waiting); waiting = []; }
  }
  return { title: String(file.get('title') ?? ''), sections };
}

/** A short fingerprint of what would be published, to tell when the lesson has changed since. */
export function sectionsHash(sections: HubEditorSection[]): string {
  const text = JSON.stringify(sections);
  let hash = 5381;
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

/** What Publish does: copies what the lesson holds now into the draft, and publishes the draft. `check`
 * runs on the finished copy before anything is saved. The release publishes with it too. */
export async function publishFromLesson(draft: HubResourceDraft, savedRevision: number, uid: string, check?: (ready: HubResourceDraft) => Promise<void>): Promise<{ edition: HubResourceEdition; draft: HubResourceDraft | null }> {
  const { sections } = await sectionsFromLesson(draft.sourceFile!);
  const ready = { ...draft, sections, sourceHash: sectionsHash(sections) };
  const problems = validateResource(ready);
  if (problems.length) throw new Error(problems.join(' '));
  await check?.(ready);
  const next = await saveResourceDraft(ready, savedRevision);
  await sendResourceForReview(draft.id, next.revision);
  const edition = await publishResource(draft.id, next.revision + 1, uid);
  return { edition, draft: await getResourceDraft(draft.id) };
}

/** Drafts made in the old Resource Hub editor, which is gone: not linked to a lesson. Published
 * editions stay as they are, so teachers keep seeing them. */
export const isOldDraft = (draft: HubResourceDraft) => !draft.sourceFile;
export async function purgeOldDrafts(drafts: HubResourceDraft[]): Promise<number> {
  const old = drafts.filter(isOldDraft);
  for (const draft of old) await deleteDoc(doc(db, 'resourceHubDrafts', draft.id));
  return old.length;
}
