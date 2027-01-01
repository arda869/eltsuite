import { atOnce, named, steps } from './atOnce';
import { spaceOf } from './copy';
import { carryMedia, remap } from './fullcopy';
import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, writeBatch, type DocumentData } from 'firebase/firestore';
import { addItem, type ClassDoc, type Item } from './classes';
import { db } from './firebase';
import type { ActivityIdentity } from './identity';
import type { LessonMode } from './lessonMode';
import { fileLesson, loadPlan, placePlan } from './lessonPlanStore';
import { lessonTaskBody } from './libtasks';
import { ownDocuments } from './ownDocuments';
import { bodyRef } from './privateBodyRef';
import { newSharedDoc } from './sharedDocs';
import { versionsIn } from './taskParts';
import { newInteraction, type InteractionBy, type InteractionNote } from './interactionChoice';
import { addTask, allOrNone, newId, taskRef, tasksCol, type PaperLook } from './tasks';

// A lesson between a class and My Files, with its tasks, their answers and their versions.

export type LessonRow = { family?: string; variant?: string; variants?: string[]; hidden?: boolean; locked?: boolean; id: string; order: number; kind: 'task' | 'section'; title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent; print?: PaperLook | null; layout?: 'single' | 'two' | 'two-wide' | 'media'; colScroll?: 'separate' | 'together'; interaction?: import('./interaction').Interaction | null; interactionBy?: InteractionBy | null; interactionNote?: InteractionNote | null; teacherNotes?: string; teacherNotesDoc?: JSONContent | null; anchor?: string; identity?: ActivityIdentity | null };
const rowsCol = (id: string) => collection(db, 'sharedDocs', id, 'tasks');
const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

/** What makes tasks versions of each other. */
const linksOf = (d: DocumentData) => Object.fromEntries(['family', 'variant', 'variants', 'dist'].filter((k) => d[k] !== undefined).map((k) => [k, d[k]]));

// A class lesson, copied into Files.
export async function saveLessonToFiles(owner: { uid: string; name: string }, classId: string, itemId: string, title: string) {
  const id = await newSharedDoc(owner, 'lesson', title, '', { originClassId: classId, originItemId: itemId });
  const s = await getDocs(query(tasksCol(classId, itemId), orderBy('order')));
  const b = writeBatch(db), ids = Object.fromEntries(s.docs.map((t) => [t.id, newId()])), linked = versionsIn(s.docs.map((t) => ({ id: t.id, data: t.data() })), ids, 'file');
  let i = 0;
  for (const t of s.docs) {
    const d = linked[i];
    const body = d.kind === 'section' ? null : await lessonTaskBody({ classId, itemId, taskId: t.id });
    b.set(doc(rowsCol(id), ids[t.id]), JSON.parse(JSON.stringify({ ...linksOf(d), ...(d.hidden || d.exam ? { hidden: true } : {}), ...(d.locked ? { locked: true } : {}), order: i++, kind: d.kind === 'section' ? 'section' : 'task', anchor: d.anchor || t.id, ...(d.identity ? { identity: d.identity } : {}), ...newInteraction({ ...d, id: ids[t.id], content: body?.content }), title: String(d.title ?? ''), instructions: String(d.instructions ?? ''), instrDoc: d.instrDoc ?? null, print: d.print ?? null, layout: d.layout ?? 'single', colScroll: d.colScroll ?? 'separate', content: body?.content ?? EMPTY })));
  }
  await b.commit();
  return id;
}

export async function addToClass(fileId: string, rows: LessonRow[], c: ClassDoc, title: string, type: Item['type'] = 'lesson', mode?: LessonMode, at?: (part: number) => void) {
  const contents = await ownDocuments(rows.map((r) => r.content));
  // A lesson in My Files keeps its pictures and sounds with its owner, where the class's learners can't open them: the class gets copies.
  const from = await spaceOf(`file:${fileId}`), words = (r: LessonRow) => [r.instrDoc, r.teacherNotesDoc];
  // A bingo nobody has chosen a number of cards for prints one for each of the class's learners.
  const many = Math.min(100, c.learnerCount ?? 0), cards = (n: JSONContent | null | undefined): void => { if (n?.type === 'communicativeActivity' && n.attrs?.kind === 'bingo' && many && n.attrs.settings && !n.attrs.settings.printCards) n.attrs = { ...n.attrs, settings: { ...n.attrs.settings, printCards: many } }; n?.content?.forEach(cards); }, withCards = (n: JSONContent) => (cards(n), n);
  const map = await carryMedia(from, c.id, [contents, rows.map(words)]);
  rows = rows.map((r, i) => ({ ...r, content: withCards(remap(contents[i], map) as JSONContent), ...(r.instrDoc ? { instrDoc: remap(r.instrDoc, map) as JSONContent } : {}), ...(r.teacherNotesDoc ? { teacherNotesDoc: remap(r.teacherNotesDoc, map) as JSONContent } : {}) }));
  const itemId = doc(collection(db, 'classes', c.id, 'items')).id, step = steps(rows.length + 1, at);
  const ids: Record<string, string> = Object.fromEntries(rows.map((r) => [r.id, newId()])), linked = versionsIn(rows.map((r) => ({ id: r.id, data: r })), ids, 'another class');
  // The lesson itself is written last: until every task is in, it isn't in the class at all.
  await allOrNone(c.id, itemId, Object.values(ids), async () => {
  await atOnce(rows, (r, i) => named(r.title, (async () => {
    const taskId = await addTask(c.id, itemId, i, r.kind, { title: r.title, instructions: r.instructions, content: r.content ?? EMPTY }, { id: ids[r.id] });
    // Its versions stay one set. Those nobody has been given yet are kept from learners.
    if (linked[i].restricted) await setDoc(bodyRef(c.id, itemId, taskId), { content: (await getDoc(taskRef(c.id, itemId, taskId))).data()?.content ?? EMPTY });
    // The row's anchor goes with it, so references between its tasks still find them in the class.
    await updateDoc(taskRef(c.id, itemId, taskId), JSON.parse(JSON.stringify({ ...linksOf(linked[i]), ...(linked[i].restricted ? { restricted: true, allowed: [], content: null } : {}), ...(r.hidden ? { hidden: true } : {}), ...(r.locked ? { locked: true } : {}), anchor: r.anchor || r.id, ...(r.identity ? { identity: r.identity } : {}), ...newInteraction(r), ...(r.instrDoc ? { instrDoc: r.instrDoc } : {}), ...(r.print ? { print: r.print } : {}), layout: r.layout ?? 'single', colScroll: r.colScroll ?? 'separate' })));
    if (r.teacherNotes) await setDoc(doc(taskRef(c.id, itemId, taskId), 'private', 'notes'), { text: r.teacherNotes, doc: r.teacherNotesDoc ?? null });
    step(null);
  })()));
  await placePlan(await loadPlan(...fileLesson(fileId)), c.id, itemId, ids, 'other');
  // It starts in the file's mode; the class can change it in the lesson's details.
  step(await addItem(c.id, null, title, Date.now(), type, null, { ...(mode ? { mode } : {}), fromFile: fileId }, itemId));
  });
  return itemId;
}
