import { copyName, freeCopyName } from './copyName';
import { lessonSpace } from './media';
import { atOnce, ifLetIn, named, steps } from './atOnce';
import { collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, writeBatch, type DocumentData, type WriteBatch } from 'firebase/firestore';
import { db } from './firebase';
import { allOrNone, deleteTaskIn, fileLessonOf, notesRef, tasksCol, writeShares, type Task } from './tasks';
import { carryMedia, remap } from './fullcopy';
import { newId } from './tasks';
import { forAnyone, partsFor, readTaskParts, versionsIn, writeTaskParts, type TaskParts } from './taskParts';
import { copiedExam, copyOfTask, withoutExam } from './itemKind';
import type { LessonMode } from './lessonMode';
import { copiedToo, mayCopy } from '../beside/copies';
import { copiedDoc } from '../beside/docIn';
import { copyStage, loadPlan, placePlan } from './lessonPlanStore';

// Shared documents and slides in a copied task: keep working on the same ones, start with a
// copy of what has been written so far, or start empty.
export type CollabCopy = 'same' | 'copy' | 'empty';
type Node = { type?: string; attrs?: Record<string, unknown>; content?: Node[] };
export const hasCollab = (n: unknown): boolean => {
  const x = n as Node | undefined;
  return !!x && (x.type === 'collab' || (x.content ?? []).some(hasCollab));
};
async function rewriteCollab<T>(content: T, mode: CollabCopy): Promise<T> {
  if (mode === 'same' || !hasCollab(content)) return content;
  const { copyState } = await import('../collab/provider');
  const walk = async (n: Node): Promise<Node> => {
    if (n.type === 'collab' && n.attrs?.docKey) {
      const old = String(n.attrs.docKey);
      const key = newId();
      if (mode === 'copy') await Promise.all([ifLetIn(copyState(old, key)), ifLetIn(copyState(`${old}~t`, `${key}~t`))]);
      else await ifLetIn(copyState(`${old}~t`, `${key}~t`)); // starting slides come along
      return { ...n, attrs: { ...n.attrs, docKey: key } };
    }
    return n.content ? { ...n, content: await Promise.all(n.content.map(walk)) } : n;
  };
  return (await walk(content as Node)) as T;
}

/** Where a lesson keeps its pictures and sounds: its class, or for a lesson file its owner's files. */
export async function spaceOf(classId: string): Promise<string> {
  const file = fileLessonOf(classId);
  return file ? lessonSpace(file, String((await getDoc(doc(db, 'sharedDocs', file))).get('owner') ?? '')) : classId;
}

// Pictures and sounds belong to a class, so a copy into another class takes copies of them.
async function partsOf(fromClass: string, itemId: string, taskId: string, saved: DocumentData, toClass: string): Promise<TaskParts> {
  const { data, key, ...more } = await readTaskParts(fromClass, itemId, taskId, saved), map = await carryMedia(await spaceOf(fromClass), await spaceOf(toClass), [data.content, key]);
  return partsFor(toClass, { ...more, data: { ...(fromClass === toClass ? data : forAnyone(data)), content: remap(data.content, map) }, key: remap(key, map) as DocumentData });
}

// Copies tasks (content, answer key and teacher notes) into a lesson, at the end. Versions copied together stay together.
// Gives the new ids, in the same order.
export async function copyTasks(fromClass: string, fromItem: string, taskIds: string[], toClass: string, toItem: string, /** Beside the ones they are copies of: their names say so. */ asCopies = false, collab: CollabCopy = 'same', at?: (part: number) => void): Promise<string[]> {
  const [existing, ...found] = await Promise.all([getDocs(tasksCol(toClass, toItem)), ...taskIds.map((id) => Promise.all([getDoc(doc(tasksCol(fromClass, fromItem), id)), getDoc(notesRef(fromClass, fromItem, id))]))]);
  if (found.some(([t]) => !t.exists())) throw new Error('missing');
  let order = existing.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  const refs = taskIds.map(() => doc(tasksCol(toClass, toItem))), ids = Object.fromEntries(taskIds.map((id, i) => [id, refs[i].id]));
  const names = existing.docs.map((d) => String(d.data().title ?? '')), step = steps(taskIds.length + 1, at);
  const made = await atOnce(taskIds, async (id, i) => {
    const { data: d0, ...more } = step(await named(found[i][0].data()?.title, partsOf(fromClass, fromItem, id, found[i][0].data() as DocumentData, toClass)));
    // No exam mode in the copy; one made from an exam-mode task starts hidden (copyOfTask).
    const data: DocumentData = { ...copyOfTask(d0), content: await named(d0.title, rewriteCollab(d0.content, collab)) };
    // Keep its anchor in another lesson, so references copied with it still find it; a second copy
    // in the same lesson is a new activity with its own.
    data.anchor = fromClass === toClass && fromItem === toItem ? refs[i].id : data.anchor || id;
    return { parts: more as Omit<TaskParts, 'data'>, row: { id, data } };
  });
  const parts = made.map((m) => m.parts), linked = versionsIn(made.map((m) => m.row), ids, fromClass === toClass ? 'same class' : 'another class'), batch = writeBatch(db);
  for (const [i, data] of linked.entries()) writeTaskParts(batch, toClass, toItem, refs[i].id, { ...parts[i], data: { ...data, title: asCopies ? copyName(data.title ?? '', names) : data.title ?? '', order: order++, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } }, found[i][1].exists() ? found[i][1].data() : undefined);
  // Their aims and minutes first: if those can't be copied there is no copy, rather than one that seems whole.
  await atOnce(taskIds, (id, i) => copyStage([fromClass, fromItem, id], [toClass, toItem, refs[i].id]));
  await batch.commit();
  return refs.map((r) => r.id);
}
/** One task, with its versions when it is the first of them. Gives the task's new id. */
export async function copyTask(fromClass: string, fromItem: string, taskId: string, toClass: string, toItem: string, /** Beside the ones they are copies of: their names say so. */ asCopies = false, collab: CollabCopy = 'same', at?: (part: number) => void): Promise<string> {
  const saved = (await getDocs(tasksCol(fromClass, fromItem))).docs, versions = ((saved.find((d) => d.id === taskId)?.data().variants ?? []) as string[]).filter((id) => saved.some((d) => d.id === id));
  return (await copyTasks(fromClass, fromItem, [taskId, ...versions], toClass, toItem, asCopies, collab, at))[0];
}

// A copy of a task in its own lesson, with all its versions. The lesson shows the copies from `copiesOf` at once, in
// the place given, and `duplicateTasks` makes them there from what is saved.
type Copies = { ids: string[]; to: string[]; order: number };
const FAMILY = ['family', 'variants', 'dist'];
/** Links between the versions, for the copies: each id that was copied becomes its copy's. */
const renewed = (v: unknown, c: Copies): unknown => typeof v === 'string' ? (c.ids.includes(v) ? c.to[c.ids.indexOf(v)] : v)
  : Array.isArray(v) ? v.map((x) => renewed(x, c)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, renewed(x, c)])) : v;
const asCopy = (data: DocumentData, i: number, c: Copies, title: string): DocumentData => ({
  ...copyOfTask(data), ...Object.fromEntries(FAMILY.filter((f) => data[f] !== undefined).map((f) => [f, renewed(data[f], c)])),
  title, anchor: c.to[i], order: c.order,
});
/** `fam`: the task, then its versions. */
export function copiesOf(classId: string, itemId: string, fam: Task[], order: number, /** The names of the tasks there. */ taken: string[] = []): Copies & { tasks: Task[] } {
  const c = { ids: fam.map((t) => t.id), to: fam.map(() => doc(tasksCol(classId, itemId)).id), order };
  return { ...c, tasks: fam.map(({ id: _id, ...t }, i) => ({ id: c.to[i], ...asCopy(t, i, c, copyName(t.title ?? '', taken)) }) as Task) }; // eslint-disable-line @typescript-eslint/no-unused-vars
}
export async function duplicateTasks(classId: string, itemId: string, sets: (Copies & { tasks?: Task[] })[], others: Record<string, number> = {}): Promise<void> {
  const at = (id: string) => doc(tasksCol(classId, itemId), id), all = sets.flatMap((copies) => copies.ids.map((id, i) => ({ copies, id, i, to: copies.to[i] })));
  const shares = await Promise.all(all.map(async ({ copies, id, i, to }) => {
    const [t, n] = await Promise.all([getDoc(at(id)), getDoc(notesRef(classId, itemId, id)).catch(() => null)]);
    if (!t.exists()) throw new Error('missing');
    const { data: d0, ...more } = await partsOf(classId, itemId, id, t.data() as DocumentData, classId), shown = copies.tasks?.[i], data = asCopy(d0, i, copies, shown?.title ?? copyName(String(d0.title ?? '')));
    // Hidden or locked as it was when it was copied, whatever was changed in the first one since.
    if (shown) Object.assign(data, { hidden: !!shown.hidden, locked: !!shown.locked });
    data.content = await rewriteCollab(data.content, 'copy');
    const notes = n?.exists() ? n.data() : undefined;
    return { writes: 5, size: JSON.stringify([data, more, notes]).length, back: (b: WriteBatch) => deleteTaskIn(b, classId, itemId, to),
      put: (b: WriteBatch) => writeTaskParts(b, classId, itemId, to, { ...more, data: { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } }, notes) };
  }));
  await writeShares([...shares, ...Object.entries(others).map(([id, order]) => ({ writes: 1, put: (b: WriteBatch) => void b.update(at(id), { order }), back: () => {} }))]);
  await atOnce(all, ({ id, to }) => copyStage([classId, itemId, id], [classId, itemId, to]).catch(() => {}));
}

// Copies a whole lesson with all its tasks into a class (the same one for "Duplicate").
export async function copyLesson(fromClass: string, itemId: string, toClass: string, opts: { title?: string; topicId?: string | null; type?: 'lesson' | 'homework' | 'exam' | 'practice'; mode?: LessonMode; collab?: CollabCopy; /** How far it is, 0 to 1. */ at?: (part: number) => void } = {}) {
  // Prepare every task before creating the lesson. If private media cannot be
  // read, the copy stops with a visible error and no incomplete lesson appears.
  const [item, all, tasks, plan] = await Promise.all([getDoc(doc(db, 'classes', fromClass, 'items', itemId)), getDocs(collection(db, 'classes', toClass, 'items')), getDocs(query(tasksCol(fromClass, itemId), orderBy('order'))), loadPlan(fromClass, itemId)]);
  if (!item.exists()) throw new Error('missing');
  const order = all.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  // When it was worked on, and its words for Search, are its own: the copy gets new ones.
  const { searchAt: _s, worked: _w, ...data } = item.data() as DocumentData; // eslint-disable-line @typescript-eslint/no-unused-vars
  const asked = opts.type ?? (data.type === 'exam' ? 'exam' : undefined);
  // An older exam's copy is self-practice, and a test's is a test.
  const as = asked === 'exam' ? copiedExam(data) : asked ? { type: asked } : null;
  await mayCopy(data, fromClass, toClass, opts.collab ?? 'same');
  const newRef = doc(collection(db, 'classes', toClass, 'items'));
  const ids: Record<string, string> = {}, step = steps(tasks.docs.length * 2 + 1, opts.at);
  const prepared = await atOnce(tasks.docs, async (t): Promise<{ id: string; parts: TaskParts; notes?: DocumentData }> => {
    const [n, { data: d0, ...more }] = step(await named(t.data().title, Promise.all([getDoc(notesRef(fromClass, itemId, t.id)), partsOf(fromClass, itemId, t.id, t.data(), toClass)])));
    return { id: t.id, parts: { ...more, data: { ...withoutExam(d0), anchor: d0.anchor || t.id, content: await named(d0.title, rewriteCollab(d0.content, opts.collab ?? 'same')) } }, ...(n.exists() ? { notes: n.data() } : {}) };
  });
  const batch = writeBatch(db);
  for (const { id } of prepared) ids[id] = doc(tasksCol(toClass, newRef.id)).id;
  batch.set(newRef, {
    ...data,
    title: opts.title ? freeCopyName(opts.title, all.docs.filter((d) => !d.data().deletedAt).map((d) => String(d.data().title ?? ''))) : data.title,
    ...(as ? { exam: null, examReleased: false, due: null, boardPages: [], tool: null, ...as } : {}),
    ...(opts.mode ? { mode: opts.mode } : {}),
    topicId: toClass === fromClass ? (opts.topicId !== undefined ? opts.topicId : data.topicId ?? null) : opts.topicId ?? null,
    order,
    hidden: true, // a copy starts hidden so learners don't see it before it is ready
    taskCount: tasks.docs.filter((t) => t.data().kind !== 'section' && !t.data().hidden && !(t.data().family && t.data().family !== t.id)).length,
    createdAt: serverTimestamp(),
    // A PDF each learner writes on is one task, and the copy has a task of its own. A question in the copy has answers of its own.
    ...(data.givenPdf ? { givenPdf: { ...data.givenPdf, task: ids[data.givenPdf.task] ?? data.givenPdf.task } } : {}),
    ...(data.ask ? { ask: { ...data.ask, id: newId(), closed: false } } : {}),
    ...copiedDoc(data, prepared[0]?.parts.data.content),
  });
  const linked = versionsIn(prepared.map(({ id, parts }) => ({ id, data: parts.data })), ids, toClass === fromClass ? 'same class' : 'another class');
  // The lesson itself is written last: until every task is in, it isn't in the class at all.
  await allOrNone(toClass, newRef.id, Object.values(ids), async () => {
    await atOnce(prepared, async ({ id, parts, notes }, i) => {
      const b = writeBatch(db);
      writeTaskParts(b, toClass, newRef.id, ids[id], { ...parts, data: { ...linked[i], createdAt: serverTimestamp() } }, notes);
      step(await named(linked[i].title, b.commit()));
    });
    await placePlan(plan, toClass, newRef.id, ids, toClass === fromClass ? 'same' : 'other');
    step(await batch.commit());
  });
  await copiedToo(data, [fromClass, itemId], [toClass, newRef.id], prepared[0]?.parts.data.content);
  return newRef.id;
}
