// Undo for whole tasks, while the lesson is open: one deleted comes back and one moved goes back, with Undo (the
// button, the Edit menu or Ctrl+Z) when nothing in the text is newer. A notice offers a deleted task back too.
// What was deleted is kept here, in the open page, as it was read just before: the task, its other versions,
// its answer key and its notes. It also waits in Recently deleted for 30 days (taskBin.ts). Learners' answers, their marks and comments, exams handed in, activities, recordings and
// the task's earlier versions are kept apart from it, by its id, and are never deleted with it: it comes back to all of them.
// What Undo took back, Redo does again, until something else is changed.
import { useSyncExternalStore } from 'react';
import { collection, deleteField, doc, getDoc, getDocs, type DocumentData, type DocumentReference, type WriteBatch } from 'firebase/firestore';
import { showUndo, undone } from '../components/UndoToast';
import { unlinkedMain } from './groups';
import { intoBin } from './taskBin';
import type { Keep } from './taskAhead';
import { deleteTaskIn, fileLessonOf, notesRef, taskRef, writeShares, type Task } from './tasks';

/** `label` says what Undo does (“Bring back “Warm-up””), `at` when the change was made. */
export type TaskUndo = { lesson: string; label: string; at: number; back: () => Promise<void> };
/** What Undo took back last: `again` does it once more, and Undo can take it back again. */
export type TaskRedo = { lesson: string; label: string; at: number; again: () => Promise<void> };
let gone: TaskUndo[] = [], undoneNow: TaskRedo[] = [];
const listeners = new Set<() => void>();
const set = (next: TaskUndo[], redo = undoneNow) => { gone = next; undoneNow = redo; listeners.forEach((f) => f()); };
const othersRedo = (lesson: string) => undoneNow.filter((r) => r.lesson !== lesson);
/** `ahead`: what it undoes goes from the screen at once, so its notice needn't wait for it. `again`: does it once more after Undo;
 *  without it there is nothing to redo. */
function push(lesson: string, label: string, undo: () => Promise<void>, ahead = true, again?: () => Promise<void>) {
  const entry: TaskUndo = { lesson, label, at: Date.now(), back: async () => {
    if (!gone.includes(entry)) return;
    // Off the list at once, so that pressing Undo again takes back the change before it.
    const here = gone.indexOf(entry);
    const redo: TaskRedo = { lesson, label, at: Date.now(), again: async () => {
      if (!undoneNow.includes(redo)) return;
      const was = undoneNow;
      set([...gone, Object.assign(entry, { at: Date.now() })].slice(-20), undoneNow.filter((r) => r !== redo));
      try { await again!(); } catch (e) {
        console.error(e);
        set(gone.filter((g) => g !== entry), was);
        showUndo('We couldn’t do that again. Check your connection and try again.', redo.again);
      }
    } };
    // Changes are done again in the order they were made, so one that can't be ends the list.
    set(gone.filter((g) => g !== entry), again ? [...undoneNow, redo] : othersRedo(lesson));
    if (ahead) undone(entry.back);
    try { await undo(); } catch (e) {
      console.error(e);
      set([...gone.slice(0, here), entry, ...gone.slice(here)], undoneNow.filter((r) => r !== redo));
      showUndo('We couldn’t undo the change. Check your connection and try again.', entry.back);
      if (!ahead) throw e;
      return;
    }
    undone(entry.back);
  } };
  set([...gone, entry].slice(-20), othersRedo(lesson));
  return entry.back;
}
/** Something was written after the last Undo: there is nothing to do again. */
export const nothingToRedo = (lesson: string) => void (undoneNow.some((r) => r.lesson === lesson) && set(gone, othersRedo(lesson)));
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

type Kept = [DocumentReference, DocumentData][];
const links = (t: Task): Partial<Task> => ({ variants: t.variants ?? null, family: t.family ?? null, variant: t.variant ?? null, dist: t.dist ?? null }) as Partial<Task>;
/** What a setting was, as it is saved: one that wasn't there is taken off. */
const asSaved = (was: Partial<Task>) => Object.fromEntries(Object.entries(was).map(([k, v]) => [k, v ?? deleteField()]));

/** The same settings as in `like`, as they are in `data`. */
const valuesOf = (data: DocumentData | undefined, like: Partial<Task>) => Object.fromEntries(Object.keys(like).map((k) => [k, data?.[k] ?? null])) as Partial<Task>;

/** Deletes tasks and offers them back. They go from the screen at once; `keep` puts them back there if they couldn't be
 *  deleted. `main`: a task that stays and is changed with them. */
async function deleteAndOffer(classId: string, itemId: string, out: Task[], { name, said, main }: { name: string; said: string; main?: { id: string; now: Partial<Task>; was: Partial<Task> } }, keep: Keep, onBack: () => void) {
  let kept: Kept[] = [];
  const size = (k: Kept) => JSON.stringify(k.map(([, data]) => data)).length;
  const set = (k: Kept) => (b: WriteBatch) => k.forEach(([ref, data]) => b.set(ref, data)), gone = (id: string) => (b: WriteBatch) => deleteTaskIn(b, classId, itemId, id);
  const change = (patch: Partial<Task>, was = false) => (b: WriteBatch) => void b.update(taskRef(classId, itemId, main!.id), was ? asSaved(patch) : patch);
  const bin = intoBin(classId, itemId, out, main);
  const back = push(lessonKey(classId, itemId), `Restore ${name}`, async () => {
    const put = keep({ add: out, ...(main ? { change: { [main.id]: main.was } } : {}) }, () => writeShares([
      ...(main ? [{ writes: 1, put: change(main.was, true), back: change(main.now) }] : []),
      ...kept.map((k, i) => ({ writes: k.length * 2 + 1, size: size(k), put: (b: WriteBatch) => { set(k)(b); bin.out(b, out[i], k); }, back: (b: WriteBatch) => { gone(out[i].id)(b); bin.put(b, out[i], k); } })),
    ]));
    onBack();
    await put;
  });
  const done = keep({ gone: out.map((x) => x.id), ...(main ? { change: { [main.id]: main.now } } : {}) }, async () => {
    kept = await Promise.all(out.map((x) => readTask(classId, itemId, x.id)));
    await writeShares([
      ...(main ? [{ writes: 1, put: change(main.now), back: change(main.was, true) }] : []),
      ...out.map((x, i) => ({ writes: 6 + kept[i].length, size: size(kept[i]), put: (b: WriteBatch) => { bin.put(b, x, kept[i]); gone(x.id)(b); }, back: (b: WriteBatch) => { set(kept[i])(b); bin.out(b, x, kept[i]); } })),
    ]);
  });
  showUndo(said, back);
  try { await done; } catch (e) { forget(back); throw e; }
}
/** Deletes a task with its versions, or one version of it. */
export function deleteTaskWithUndo(classId: string, itemId: string, tasks: Task[], fam: Task[], t: Task, keep: Keep, onBack: (id: string) => void) {
  const version = fam.length > 1 && fam[0].id !== t.id, section = t.kind === 'section';
  // The main task lists its versions and who gets which, so taking one out changes it too.
  const without = version ? unlinkedMain(tasks, t) : null;
  const name = section ? `the section heading “${t.title}”` : version ? `version ${t.variant ?? ''} of “${t.title || 'Untitled task'}”` : `“${t.title || 'Untitled task'}”`;
  return deleteAndOffer(classId, itemId, version ? [t] : fam, {
    name, said: section ? `Removed ${name}. Its tasks are still here.` : `Deleted ${name}.`,
    ...(without ? { main: { id: fam[0].id, now: without as Partial<Task>, was: links(fam[0]) } } : {}),
  }, keep, () => onBack(t.id));
}
/** Takes every version but the first out of a task, so that everyone has the same. One Undo brings them all back. */
export function deleteVersionsWithUndo(classId: string, itemId: string, fam: Task[], name: string, keep: Keep, onBack: (id: string) => void) {
  return deleteAndOffer(classId, itemId, fam.slice(1), { name, said: `Deleted ${name}.`, main: { id: fam[0].id, now: { variants: [], family: null, variant: null, dist: null } as unknown as Partial<Task>, was: links(fam[0]) } }, keep, () => onBack(fam[0].id));
}
/** Deletes several tasks and headings, each task with its versions. `name` says what they are: “3 tasks”. */
export const deleteSeveralWithUndo = (classId: string, itemId: string, out: Task[], name: string, keep: Keep, onBack: () => void) => deleteAndOffer(classId, itemId, out, { name, said: `Deleted ${name}.` }, keep, onBack);

/** A task was copied under itself, or a version of it was made: Undo takes that out again. `gone` is what to take out,
 *  `main` the task whose list of versions goes back to how it was. */
export function madeWithUndo(classId: string, itemId: string, label: string, said: string, gone: string[], keep: Keep, onBack: () => void, main?: { id: string; was: Partial<Task> }, also?: { act: string; run: () => void }) {
  // What was made, as it is when it is taken out: Redo puts that back.
  let kept: Kept[] = [], now: Partial<Task> = {}, takenOut: Promise<unknown> = Promise.resolve();
  const back = push(lessonKey(classId, itemId), label, async () => {
    onBack();
    await (takenOut = keep({ gone, ...(main ? { change: { [main.id]: main.was } } : {}) }, async () => {
      kept = await Promise.all(gone.map((id) => readTask(classId, itemId, id)));
      now = main ? valuesOf((await getDoc(taskRef(classId, itemId, main.id))).data(), main.was) : {};
      await writeShares([
        ...(main ? [{ writes: 1, put: (b: WriteBatch) => void b.update(taskRef(classId, itemId, main.id), asSaved(main.was)), back: () => {} }] : []),
        ...gone.map((id, i) => ({ writes: 5, put: (b: WriteBatch) => deleteTaskIn(b, classId, itemId, id), back: (b: WriteBatch) => kept[i].forEach(([ref, data]) => b.set(ref, data)) })),
      ]);
    }));
  }, true, async () => (await takenOut, keep({ add: kept.flatMap((k, i) => (k[0] ? [{ ...k[0][1], id: gone[i] } as Task] : [])), ...(main ? { change: { [main.id]: now } } : {}) }, () => writeShares([
    ...(main ? [{ writes: 1, put: (b: WriteBatch) => void b.update(taskRef(classId, itemId, main.id), asSaved(now)), back: (b: WriteBatch) => void b.update(taskRef(classId, itemId, main.id), asSaved(main.was)) }] : []),
    ...kept.map((k, i) => ({ writes: k.length, put: (b: WriteBatch) => k.forEach(([ref, data]) => b.set(ref, data)), back: (b: WriteBatch) => deleteTaskIn(b, classId, itemId, gone[i]) })),
  ]))));
  showUndo(said, back, false, also);
  return () => forget(back);
}

/** Settings of several tasks, shown at once and kept in one write. */
export const settingsWritten = (classId: string, itemId: string, now: Record<string, Partial<Task>>, was: Record<string, Partial<Task>>) =>
  writeShares(Object.keys(now).map((id) => ({ writes: 1, put: (b) => void b.update(taskRef(classId, itemId, id), asSaved(now[id])), back: (b) => void b.update(taskRef(classId, itemId, id), asSaved(was[id] ?? {})) })));
/** Several tasks' settings or places were changed: Undo puts each one back as it was, without its own notice when nothing
 *  is `said`. Gives a way to forget it, if the change couldn't be kept. */
export function severalWithUndo(classId: string, itemId: string, label: string, said: string, was: Record<string, Partial<Task>>, keep: Keep) {
  let now: Record<string, Partial<Task>> = {}, putBack: Promise<unknown> = Promise.resolve();
  const write = (to: Record<string, Partial<Task>>, before?: (there: Record<string, DocumentData>) => void) => keep({ change: to }, async () => {
    // Only the tasks still there: one deleted since comes back with its own Undo.
    const still = Object.fromEntries((await Promise.all(Object.keys(to).map(async (id) => [id, (await getDoc(taskRef(classId, itemId, id)).catch(() => null))?.data()] as const))).filter((x): x is readonly [string, DocumentData] => !!x[1]));
    before?.(still);
    await settingsWritten(classId, itemId, Object.fromEntries(Object.entries(to).filter(([id]) => still[id])), {});
  });
  const back = push(lessonKey(classId, itemId), label, () => { const p = write(was, (there) => { now = Object.fromEntries(Object.entries(there).map(([id, d]) => [id, valuesOf(d, was[id])])); }); putBack = p; return p; }, true, async () => (await putBack, write(now)));
  if (said) showUndo(said, back);
  return () => forget(back);
}

/** Any other change to a task that shows at once, with its notice: one list, so Undo always takes back the last thing done.
 *  `again` does it once more, for Redo. Gives a way to forget it, if it couldn't be kept. */
export function changedWithUndo(classId: string, itemId: string, label: string, said: string, undo: () => Promise<void>, again?: () => Promise<void>) {
  const back = push(lessonKey(classId, itemId), label, undo, true, again);
  showUndo(said, back);
  return () => forget(back);
}

/** The last change to this lesson's tasks that Undo can take back. */
export function useLastTaskUndo(classId: string, itemId: string): TaskUndo | null {
  const lesson = lessonKey(classId, itemId);
  return useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => gone.filter((g) => g.lesson === lesson).at(-1) ?? null);
}
/** What Undo took back last in this lesson, for Redo. */
export function useLastTaskRedo(classId: string, itemId: string): TaskRedo | null {
  const lesson = lessonKey(classId, itemId);
  return useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => undoneNow.filter((r) => r.lesson === lesson).at(-1) ?? null);
}
