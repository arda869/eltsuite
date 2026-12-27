// Undo for whole tasks, while the lesson is open: one deleted comes back and one moved goes back, with Undo (the
// button, the Edit menu or Ctrl+Z) when nothing in the text is newer. A notice offers a deleted task back too.
// What was deleted is kept here, in the open page, as it was read just before: the task, its other versions,
// its answer key and its notes. Learners' answers are kept apart from the task and are never deleted with it.
import { useSyncExternalStore } from 'react';
import { collection, deleteField, doc, getDoc, getDocs, writeBatch, type DocumentData, type DocumentReference } from 'firebase/firestore';
import { showUndo, undone } from '../components/UndoToast';
import { db } from './firebase';
import { unlinkedMain } from './groups';
import type { Keep } from './taskAhead';
import { deleteTaskIn, fileLessonOf, notesRef, taskRef, type Task } from './tasks';

/** `label` says what Undo does (“Bring back “Warm-up””), `at` when the change was made. */
export type TaskUndo = { lesson: string; label: string; at: number; back: () => Promise<void> };
let gone: TaskUndo[] = [];
const listeners = new Set<() => void>();
const set = (next: TaskUndo[]) => { gone = next; listeners.forEach((f) => f()); };
/** `ahead`: what it undoes goes from the screen at once, so its notice needn't wait for it. */
function push(lesson: string, label: string, undo: () => Promise<void>, ahead = true) {
  const entry: TaskUndo = { lesson, label, at: Date.now(), back: async () => {
    if (!gone.includes(entry)) return;
    // Off the list at once, so that pressing Undo again takes back the change before it.
    const here = gone.indexOf(entry);
    set(gone.filter((g) => g !== entry));
    if (ahead) undone(entry.back);
    try { await undo(); } catch (e) {
      console.error(e);
      set([...gone.slice(0, here), entry, ...gone.slice(here)]);
      showUndo('We couldn’t undo that just now. Check your connection and try again.', entry.back);
      if (!ahead) throw e;
      return;
    }
    undone(entry.back);
  } };
  set([...gone, entry].slice(-20));
  return entry.back;
}
/** The change it was for couldn't be kept: there is nothing to undo. */
const forget = (back: () => Promise<void>) => { set(gone.filter((g) => g.back !== back)); undone(back); };
/** Any other change to a lesson’s tasks that Undo takes back in one step. */
export const taskStep = (classId: string, itemId: string, label: string, undo: () => Promise<void>) => push(lessonKey(classId, itemId), label, undo, false);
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

/** Deletes a task with its versions, or one version of it, and offers it back. It goes from the screen at once; `keep`
 *  puts it back there if it couldn't be deleted. */
export async function deleteTaskWithUndo(classId: string, itemId: string, tasks: Task[], fam: Task[], t: Task, keep: Keep, onBack: (id: string) => void) {
  const version = fam.length > 1 && fam[0].id !== t.id;
  const out = version ? [t] : fam;
  // The main task lists its versions and who gets which, so taking one out changes it too.
  const main = version ? fam[0] : null, without = version ? unlinkedMain(tasks, t) : null;
  const links = main && { variants: main.variants ?? null, family: main.family ?? null, variant: main.variant ?? null, dist: main.dist ?? null };
  let kept: [DocumentReference, DocumentData][] = [];
  const section = t.kind === 'section';
  const name = section ? `the section heading “${t.title}”` : version ? `version ${t.variant ?? ''} of “${t.title || 'Untitled task'}”` : `“${t.title || 'Untitled task'}”`;
  const back = push(lessonKey(classId, itemId), `Bring back ${name}`, async () => {
    const put = keep({ add: out, ...(main && links ? { change: { [main.id]: links as Partial<Task> } } : {}) }, async () => {
      const b = writeBatch(db);
      for (const [ref, data] of kept) b.set(ref, data);
      if (main && links) b.update(taskRef(classId, itemId, main.id), Object.fromEntries(Object.entries(links).map(([k, v]) => [k, v ?? deleteField()])));
      await b.commit();
    });
    onBack(t.id);
    await put;
  });
  const done = keep({ gone: out.map((x) => x.id), ...(main && without ? { change: { [main.id]: without as Partial<Task> } } : {}) }, async () => {
    kept = (await Promise.all(out.map((x) => readTask(classId, itemId, x.id)))).flat();
    const b = writeBatch(db);
    if (main && without) b.update(taskRef(classId, itemId, main.id), without);
    for (const x of out) deleteTaskIn(b, classId, itemId, x.id);
    await b.commit();
  });
  showUndo(section ? `Removed ${name}. Its tasks stay.` : `Deleted ${name}.`, back);
  try { await done; } catch (e) { forget(back); throw e; }
}

/** A task was copied under itself, or a version of it was made: Undo takes that out again. `gone` is what to take out,
 *  `main` the task whose list of versions goes back to how it was. */
export function madeWithUndo(classId: string, itemId: string, label: string, said: string, gone: string[], keep: Keep, onBack: () => void, main?: { id: string; was: Partial<Task> }) {
  const back = push(lessonKey(classId, itemId), label, async () => {
    onBack();
    await keep({ gone, ...(main ? { change: { [main.id]: main.was } } : {}) }, async () => {
      const b = writeBatch(db);
      if (main) b.update(taskRef(classId, itemId, main.id), Object.fromEntries(Object.entries(main.was).map(([k, v]) => [k, v ?? deleteField()])));
      for (const id of gone) deleteTaskIn(b, classId, itemId, id);
      await b.commit();
    });
  });
  showUndo(said, back);
  return () => forget(back);
}

/** Tasks were moved: Undo puts every task back where it was. Gives a way to forget it, if the move couldn't be kept. */
export function movedWithUndo(classId: string, itemId: string, t: Task, was: Record<string, number>, keep: Keep) {
  const back = push(lessonKey(classId, itemId), `Move “${t.title || 'Untitled task'}” back`, () => keep({ change: Object.fromEntries(Object.entries(was).map(([id, order]) => [id, { order }])) }, async () => {
    // Only the tasks still there: one deleted since comes back with its own Undo.
    const still = await Promise.all(Object.keys(was).map(async (id) => (await getDoc(taskRef(classId, itemId, id)).catch(() => null))?.exists() ?? false));
    const b = writeBatch(db);
    Object.entries(was).forEach(([id, order], i) => { if (still[i]) b.update(taskRef(classId, itemId, id), { order }); });
    await b.commit();
  }));
  return () => forget(back);
}

/** Any other change to a task that shows at once, with its notice: one list, so Undo always takes back the last thing done.
 *  Gives a way to forget it, if it couldn't be kept. */
export function changedWithUndo(classId: string, itemId: string, label: string, said: string, undo: () => Promise<void>) {
  const back = push(lessonKey(classId, itemId), label, undo);
  showUndo(said, back);
  return () => forget(back);
}

/** The last change to this lesson's tasks that Undo can take back. */
export function useLastTaskUndo(classId: string, itemId: string): TaskUndo | null {
  const lesson = lessonKey(classId, itemId);
  return useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => gone.filter((g) => g.lesson === lesson).at(-1) ?? null);
}
