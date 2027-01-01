// A deleted task waits in Recently deleted for 30 days: it is put there in the write that deletes it, and its Undo takes it
// out again. What learners did with it is kept apart, by the task's id, so it comes back with the task. The server clears
// both when the time is up (functions/learning/task-bin.js).
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData, type DocumentReference, type WriteBatch } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth, db } from './firebase';
import { fileLessonOf, notesRef, taskRef, type Task } from './tasks';

type Links = Partial<Pick<Task, 'variants' | 'family' | 'variant' | 'dist'>>;
export type DeletedTask = { id: string; itemId: string; title: string; taskIds: string[]; deletedAt: number; purgingAt?: number; /** A version alone: the task it belongs to, as it was. */ main?: { id: string; was: Links } | null };
type Row = { itemId: string; task: string; part: string; data: DocumentData };

const binCol = (classId: string) => { const file = fileLessonOf(classId); return file ? collection(db, 'sharedDocs', file, 'deletedTasks') : collection(db, 'classes', classId, 'deletedTasks'); };
const placeOf = (classId: string, itemId: string, r: Row) => (r.part === 'notes' ? notesRef(classId, itemId, r.task) : r.part ? doc(taskRef(classId, itemId, r.task), 'private', r.part) : taskRef(classId, itemId, r.task));

/** What one deleted task needs in the bin. `first` of its family also writes what the list shows. */
export function intoBin(classId: string, itemId: string, out: Task[], main?: { id: string; was: Links }) {
  const families = new Map<string, { ref: DocumentReference; tasks: Task[] }>();
  for (const t of out) if (t.kind !== 'section') {
    const f = main?.id ?? t.family ?? t.id;
    if (!families.has(f)) families.set(f, { ref: doc(binCol(classId)), tasks: [] });
    families.get(f)!.tasks.push(t);
  }
  const of = (t: Task) => [...families.values()].find((f) => f.tasks.includes(t));
  const rows = (kept: [DocumentReference, DocumentData][]) => kept.map(([ref, data]) => ({ part: ref.parent.id === 'tasks' ? '' : ref.parent.id === 'taskNotes' ? 'notes' : ref.id, data }));
  return {
    put: (b: WriteBatch, t: Task, kept: [DocumentReference, DocumentData][]) => {
      const f = of(t); if (!f) return;
      if (f.tasks[0] === t) b.set(f.ref, {
        itemId, title: (t.title || 'Untitled task') + (main && f.tasks.length === 1 && t.variant ? ` · ${t.variant}` : ''), taskIds: f.tasks.map((x) => x.id), deletedAt: Date.now(), by: auth.currentUser?.uid ?? '', at: serverTimestamp(),
        main: main ? { id: main.id, was: JSON.parse(JSON.stringify(main.was)) as Links } : null,
      });
      rows(kept).forEach((r) => b.set(doc(f.ref, 'kept', `${t.id}_${r.part || 'task'}`), { itemId, task: t.id, ...r }));
    },
    out: (b: WriteBatch, t: Task, kept: [DocumentReference, DocumentData][]) => {
      const f = of(t); if (!f) return;
      rows(kept).forEach((r) => b.delete(doc(f.ref, 'kept', `${t.id}_${r.part || 'task'}`)));
      if (f.tasks.at(-1) === t) b.delete(f.ref);
    },
  };
}

/** The tasks deleted from a class's lessons, or from one lesson. */
export const watchDeletedTasks = (classId: string, itemId: string | undefined, then: (list: DeletedTask[]) => void, failed: () => void) =>
  onSnapshot(itemId ? query(binCol(classId), where('itemId', '==', itemId)) : binCol(classId),
    (s) => then(s.docs.map((d) => ({ id: d.id, ...d.data() }) as DeletedTask).filter((d) => !d.purgingAt)), failed);

/** Puts a task back where it was, with its versions, answers and notes. */
export async function restoreTask(classId: string, t: DeletedTask) {
  const bin = doc(binCol(classId), t.id), file = fileLessonOf(classId);
  const [now, kept, lesson, main] = await Promise.all([getDoc(bin), getDocs(collection(bin, 'kept')), file ? null : getDoc(doc(db, 'classes', classId, 'items', t.itemId)), t.main ? getDoc(taskRef(classId, t.itemId, t.main.id)) : null]);
  if (!now.exists()) return; // put back from another page a moment ago
  if (now.data().purgingAt || (lesson && !lesson.exists())) throw new Error('This task can’t go back.');
  const b = writeBatch(db), here = main?.exists() ? main.data() as Task : null;
  // A version whose task has gone since comes back as a task of its own.
  const alone = !!t.main && !here;
  for (const d of kept.docs) {
    const r = d.data() as Row;
    if (r.itemId !== t.itemId) continue;
    b.set(placeOf(classId, t.itemId, r), !r.part && alone ? { ...r.data, family: null, variant: null, variants: [], dist: null } : r.data);
    b.delete(d.ref);
  }
  if (here && t.main) {
    const was = t.main.was, all = [...new Set([...(here.variants ?? []), ...t.taskIds])], order = was.variants ?? [];
    all.sort((a, c) => (order.indexOf(a) + 1 || 99) - (order.indexOf(c) + 1 || 99));
    b.update(taskRef(classId, t.itemId, t.main.id), { variants: all, family: t.main.id, variant: here.variant ?? was.variant ?? 'A', dist: here.dist && here.variants?.length ? here.dist : was.dist ?? deleteField() });
  }
  b.delete(bin);
  await b.commit();
}

/** For good, with what learners did in it. */
export async function eraseTask(classId: string, t: DeletedTask) {
  if (!fileLessonOf(classId)) { await httpsCallable(getFunctions(app, 'us-central1'), 'deletedLesson', { timeout: 300_000 })({ action: 'eraseTask', classId, itemId: t.id }); return; }
  const bin = doc(binCol(classId), t.id), b = writeBatch(db);
  (await getDocs(collection(bin, 'kept'))).docs.forEach((d) => b.delete(d.ref)); b.delete(bin);
  await b.commit();
}
