// Undo for whole tasks, while the lesson is open: one deleted comes back and one moved goes back, with Undo (the
// button, the Edit menu or Ctrl+Z) when nothing in the text is newer. A notice offers a deleted task back too.
// What was deleted is kept here, in the open page, as it was read just before: the task, its other versions,
// its answer key and its notes. Learners' answers are kept apart from the task and are never deleted with it.
import { useSyncExternalStore } from 'react';
import { collection, deleteField, doc, getDoc, getDocs, writeBatch, type DocumentData, type DocumentReference } from 'firebase/firestore';
import { showUndo, undone } from '../components/UndoToast';
import { db } from './firebase';
import { unlinkVariant } from './groups';
import { deleteTask, fileLessonOf, notesRef, taskRef, type Task } from './tasks';

/** `label` says what Undo does (“Bring back “Warm-up””), `at` when the change was made. */
export type TaskUndo = { lesson: string; label: string; at: number; back: () => Promise<void> };
let gone: TaskUndo[] = [];
const listeners = new Set<() => void>();
const set = (next: TaskUndo[]) => { gone = next; listeners.forEach((f) => f()); };
function push(lesson: string, label: string, undo: () => Promise<void>) {
  const entry: TaskUndo = { lesson, label, at: Date.now(), back: async () => {
    if (!gone.includes(entry)) return;
    await undo();
    set(gone.filter((g) => g !== entry));
    undone(entry.back);
  } };
  set([...gone, entry].slice(-20));
  return entry.back;
}
/** Any other change to a lesson’s tasks that Undo takes back in one step. */
export const taskStep = (classId: string, itemId: string, label: string, undo: () => Promise<void>) => push(lessonKey(classId, itemId), label, undo);
const lessonKey = (classId: string, itemId: string) => `${classId}/${itemId}`;

/** A task as it is saved: the task itself, its answers and its notes. */
export async function readTask(classId: string, itemId: string, id: string): Promise<[DocumentReference, DocumentData][]> {
  const ref = taskRef(classId, itemId, id);
  const file = !!fileLessonOf(classId);
  const [task, own, notes] = await Promise.all([
    getDoc(ref),
    file ? null : getDocs(collection(ref, 'private')),
    getDoc(notesRef(classId, itemId, id)).catch(() => null),
  ]);
  return [
    ...(task.exists() ? [[ref, task.data()] as [DocumentReference, DocumentData]] : []),
    ...(own?.docs.map((d) => [doc(ref, 'private', d.id), d.data()] as [DocumentReference, DocumentData]) ?? []),
    ...(notes?.exists() ? [[notesRef(classId, itemId, id), notes.data()] as [DocumentReference, DocumentData]] : []),
  ];
}

/** Deletes a task with its versions, or one version of it, and offers it back. */
export async function deleteTaskWithUndo(classId: string, itemId: string, tasks: Task[], fam: Task[], t: Task, onBack: (id: string) => void) {
  const version = fam.length > 1 && fam[0].id !== t.id;
  const out = version ? [t] : fam;
  const kept = (await Promise.all(out.map((x) => readTask(classId, itemId, x.id)))).flat();
  // The main task lists its versions and who gets which, so taking one out changes it too.
  const main = version ? fam[0] : null;
  const links = main && { variants: main.variants ?? deleteField(), family: main.family ?? deleteField(), variant: main.variant ?? deleteField(), dist: main.dist ?? deleteField() };
  if (version) await unlinkVariant(classId, itemId, tasks, t);
  for (const x of out) await deleteTask(classId, itemId, x.id);
  const section = t.kind === 'section';
  const name = section ? `the section heading “${t.title}”` : version ? `version ${t.variant ?? ''} of “${t.title || 'Untitled task'}”` : `“${t.title || 'Untitled task'}”`;
  const back = push(lessonKey(classId, itemId), `Bring back ${name}`, async () => {
    const b = writeBatch(db);
    for (const [ref, data] of kept) b.set(ref, data);
    if (main && links) b.update(taskRef(classId, itemId, main.id), links);
    await b.commit();
    onBack(t.id);
  });
  showUndo(section ? `Removed ${name}. Its tasks stay.` : `Deleted ${name}.`, back);
}

/** A task was copied under itself: Undo takes the copy (and its versions) out again. */
export function copiedWithUndo(classId: string, itemId: string, t: Task, ids: string[], onBack: () => void) {
  const name = `“${t.title || 'Untitled task'}”`;
  const back = push(lessonKey(classId, itemId), `Take out the copy of ${name}`, async () => {
    onBack();
    for (const id of ids) await deleteTask(classId, itemId, id);
  });
  showUndo(`Copied ${name}. The copy is under it.`, back);
}

/** A task was moved: Undo puts every task back where it was. */
export function movedWithUndo(classId: string, itemId: string, t: Task, was: Map<string, number>) {
  push(lessonKey(classId, itemId), `Move “${t.title || 'Untitled task'}” back`, async () => {
    // Only the tasks still there: one deleted since comes back with its own Undo.
    const still = await Promise.all([...was].map(async ([id]) => (await getDoc(taskRef(classId, itemId, id)).catch(() => null))?.exists() ?? false));
    const b = writeBatch(db);
    [...was].forEach(([id, order], i) => { if (still[i]) b.update(taskRef(classId, itemId, id), { order }); });
    await b.commit();
  });
}

/** The last change to this lesson's tasks that Undo can take back. */
export function useLastTaskUndo(classId: string, itemId: string): TaskUndo | null {
  const lesson = lessonKey(classId, itemId);
  return useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => gone.filter((g) => g.lesson === lesson).at(-1) ?? null);
}
