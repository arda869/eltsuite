import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, getDoc, getDocs, type DocumentReference } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { familyOf, isVariant } from '../lib/groups';
import { gapLength } from '../lib/gapLength';
import { mediaDoc } from '../lib/media';
import type { MiniGame } from '../minigames/model';
import type { Task } from '../lib/tasks';
import { getResourceDraft, publishResource, saveResourceDraft, validateResource, type HubEditorSection, type HubResourceDraft, type HubResourceEdition } from './hubEditorData';

/* A Resource Hub lesson or activity is published from a standalone lesson (a lesson file in My Files),
 * made in the same lesson editor as Classes. Publishing copies what the lesson holds now: each task
 * becomes a learner section, and its notes (the Notes pane under the task) become a teacher section
 * after it. The Hub keeps its own copy, so teachers see the published edition until you publish again. */

const blankDoc = (): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph' }] });
const paragraphs = (text: string): JSONContent => ({ type: 'doc', content: text.split(/\n+/).map(line => line.trim()).filter(Boolean).map(line => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })) });
/** How the task prints that its copy keeps: where, and the length chosen for its gaps. A length that fits the answers
 * stays behind: nothing measured from an answer is published. */
const paperOf = (task: Task) => {
  const gap = gapLength(task.print?.gap), paper = { ...(task.print?.place ? { place: task.print.place } : {}), ...(gap ? { gap } : {}) };
  return Object.keys(paper).length ? paper : undefined;
};
/** “Learner A” for a lettered version, or the name the teacher gave it. */
const versionName = (task: Task) => { const name = task.variant?.trim() || 'A'; return /^[A-Z]$/.test(name) ? `Learner ${name}` : name; };
const hasText = (node: JSONContent | null | undefined): boolean => !!node && ((typeof node.text === 'string' && !!node.text.trim()) || (!!node.attrs?.id && !['doc', 'paragraph'].includes(node.type ?? '')) || !!node.content?.some(hasText));

/** One part of the lesson. If it can't be read, all of it stops: a lesson is never published with a part left out. */
const partOf = (ref: DocumentReference) => getDoc(ref).catch(cause => {
  console.error(cause);
  throw new Error('We couldn’t read all of this lesson, so it can’t be published yet. Check your connection and try again.');
});

/** Pictures saved in the lesson live in its owner's own space, which other teachers can't read:
 * the published copy carries them in the content itself. */
async function carryPictures(content: JSONContent, owner: string, title: string): Promise<JSONContent> {
  const ids = new Set<string>();
  const find = (node: JSONContent) => {
    const src = node.attrs?.src;
    if (['picture', 'image', 'textBox', 'textBoxPart'].includes(node.type ?? '') && typeof src === 'string' && src.startsWith('media:')) ids.add(src.slice(6));
    // A minigame keeps its pictures beside its words (src/minigames/dress.ts).
    if (node.type === 'miniGame') for (const item of (node.attrs?.mini as MiniGame | null)?.items ?? []) for (const own of [...(item.p ?? []), ...(item.cp ?? [])]) if (own?.startsWith('media:')) ids.add(own.slice(6));
    node.content?.forEach(find);
  };
  find(content);
  if (!ids.size) return content;
  const data = new Map<string, string>();
  await Promise.all([...ids].map(async id => {
    const value = (await partOf(mediaDoc('user:' + owner, id))).get('data');
    if (typeof value !== 'string' || !value.startsWith('data:image/')) throw new Error(`A picture in “${title}” is missing. Remove it from the task or add it again, then publish.`);
    data.set(id, value);
  }));
  const swap = (node: JSONContent): JSONContent => {
    const src = node.attrs?.src;
    const next = ['picture', 'image', 'textBox', 'textBoxPart'].includes(node.type ?? '') && typeof src === 'string' && src.startsWith('media:') && data.has(src.slice(6)) ? { ...node, attrs: { ...node.attrs, src: data.get(src.slice(6)) } } : node;
    if (next.type === 'miniGame' && Array.isArray((next.attrs?.mini as MiniGame | null)?.items)) {
      const { aside, ...mini } = next.attrs!.mini as MiniGame, own = (list: string[]) => list.map(p => (p?.startsWith('media:') && data.get(p.slice(6))) || p);
      return { ...next, attrs: { ...next.attrs, mini: { ...mini, items: mini.items.map(({ kept, ...item }) => ({ ...item, ...(item.p ? { p: own(item.p) } : {}), ...(item.cp ? { cp: own(item.cp) } : {}) })) } } };
    }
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
    const content = task.content?.type === 'doc' ? await carryPictures(task.content, owner, task.title?.trim() || 'Task') : blankDoc();
    const meta = Object.fromEntries(([['layout', task.layout], ['afterCheck', task.afterCheck], ['showScore', task.showScore], ['colScroll', task.colScroll], ['anchor', task.anchor ?? undefined], ['paper', paperOf(task)], ['interaction', task.interactionBy === 'auto' ? undefined : task.interaction ?? undefined]] as const).filter(([, value]) => value !== undefined));
    if (!task.hidden) sections.push({
      id: task.id, title: task.title?.trim() || 'Task', audience: 'learner', kind: 'task',
      instructions: task.instructions ?? '', instrDoc: task.instrDoc ?? null,
      ...(task.print?.instr?.trim() || task.print?.instrDoc ? { printInstructions: task.print?.instr ?? '', printInstrDoc: task.print?.instrDoc ?? null } : {}),
      ...(task.identity ? { identity: task.identity } : {}),
      ...(versions(task) ? { versionGroup: versions(task), versionLabel: versionName(task) } : {}),
      ...(Object.keys(meta).length ? { suiteScriptTaskMeta: meta } : {}),
      content,
    });
    const notes = await partOf(doc(db, 'sharedDocs', fileId, 'taskNotes', task.id));
    const text = String(notes.get('text') ?? '').trim();
    const noteDoc = notes.get('doc') as JSONContent | null | undefined;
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
  const edition = await publishResource(draft.id, next.revision, uid);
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
