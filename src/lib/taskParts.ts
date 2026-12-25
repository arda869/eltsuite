import { doc, getDoc, serverTimestamp, type DocumentData, type WriteBatch } from 'firebase/firestore';
import { rehomeActivityPictures } from '../communicative/privatePictures';
import { ownClassIds } from './clip';
import { bodyRef } from './privateBodyRef';
import { mergeKey, splitKey, type AnswerKey } from './questions';
import { activityContentRef, fileLessonOf, keyRef, notesRef, tasksCol } from './tasks';

// A task in a class is kept in parts learners can't all read: its answers, the cards of its activities, and the
// content of a task only some learners may open. Every copy of a task reads and writes them here, so none is left behind.

export type TaskParts = { data: DocumentData; /** Its answers, with the cards of its activities (as loadKey gives them). */ key: DocumentData; /** From a lesson file: its answers are still in the content. */ whole?: boolean };

export async function readTaskParts(classId: string, itemId: string, taskId: string, data: DocumentData): Promise<TaskParts> {
  if (fileLessonOf(classId)) return { data, key: {}, whole: true };
  const [k, a, b] = await Promise.all([getDoc(keyRef(classId, itemId, taskId)), getDoc(activityContentRef(classId, itemId, taskId)), data.restricted ? getDoc(bodyRef(classId, itemId, taskId)) : null]);
  const cards = Object.entries((a.data()?.nodes ?? {}) as Record<string, unknown>).map(([id, node]) => [id, { kind: 'activity', node }]);
  return { data: data.restricted ? { ...data, content: b?.data()?.content ?? data.content ?? null } : data, key: { ...(k.data() ?? {}), ...Object.fromEntries(cards) } };
}

/** Without who may open it: the learners and groups of one class mean nothing in another. */
export function forAnyone(data: DocumentData): DocumentData {
  const { audience: _a, allowed: _l, restricted: _r, ...rest } = data; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest;
}

/** The parts of a copy, ready to write: its activities' pictures where the new class can read them, and new ids for
 *  what a class keeps by the element's own id. */
export async function partsFor(toClass: string, parts: TaskParts): Promise<TaskParts> {
  const own = ownClassIds(parts);
  return fileLessonOf(toClass) ? own : await rehomeActivityPictures(own, toClass);
}

export function writeTaskParts(batch: WriteBatch, classId: string, itemId: string, taskId: string, { data, key, whole }: TaskParts, notes?: DocumentData) {
  const ref = doc(tasksCol(classId, itemId), taskId), stamped = { createdAt: serverTimestamp(), ...data };
  if (notes) batch.set(notesRef(classId, itemId, taskId), notes);
  if (fileLessonOf(classId)) return void batch.set(ref, { ...stamped, content: data.content ? whole ? data.content : mergeKey(data.content, key as AnswerKey) : null });
  const split = whole && data.content ? splitKey(data.content) : null, answers: DocumentData = { ...split?.key }, nodes: DocumentData = { ...split?.activities };
  for (const [id, entry] of Object.entries(key)) if (entry?.kind === 'activity') nodes[id] = entry.node; else answers[id] = entry;
  const content = split?.content ?? data.content ?? null;
  batch.set(ref, { ...stamped, content: data.restricted ? null : content });
  if (data.restricted) batch.set(bodyRef(classId, itemId, taskId), { content });
  batch.set(keyRef(classId, itemId, taskId), answers);
  batch.set(activityContentRef(classId, itemId, taskId), { nodes });
}
