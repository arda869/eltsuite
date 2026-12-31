import { newInteraction } from './interactionChoice';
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

type Dist = { mode?: string; sameId?: string | null; roomMap?: Record<string, string>; roleMap?: string[]; picks?: Record<string, string> } & DocumentData;
/** Versions of a task stay one set in a copy: the links between them point at the copies (`ids`, old id → new), and a
 *  version copied without the others is a task of its own. In another class nobody has been given a version yet: its
 *  learners all have the same one until the teacher chooses there. `to` is where the copies go. Gives the tasks in order. */
export function versionsIn(tasks: { id: string; data: DocumentData }[], ids: Record<string, string>, to: 'same class' | 'another class' | 'file'): DocumentData[] {
  const sets = new Map<string, string[]>();
  for (const { id, data } of tasks) if (typeof data.family === 'string' && data.family && ids[id]) sets.set(data.family, [...(sets.get(data.family) ?? []), id]);
  const byId = new Map(tasks.map((t) => [t.id, t.data]));
  return tasks.map(({ id, data }) => {
    const { family, variant, variants: _v, dist: _d, distKept: _k, ...rest } = data; // eslint-disable-line @typescript-eslint/no-unused-vars
    if (typeof family !== 'string' || !family) return data;
    const set = sets.get(family) ?? [];
    // On its own: open to whoever the task is for.
    if (set.length < 2) return !data.audience || data.audience.mode === 'all' ? forAnyone(rest) : rest;
    const main = set.includes(family) ? family : set[0], listed = ((byId.get(main)?.variants ?? []) as string[]).filter((v) => v !== main && set.includes(v)), others = [...listed, ...set.filter((v) => v !== main && !listed.includes(v))];
    const renew = (d: Dist | null | undefined): Dist | null | undefined => {
      if (!d) return d;
      const one = (v?: string | null) => ids[v ?? ''] ?? ids[main], all = (m?: Record<string, string>) => m && Object.fromEntries(Object.entries(m).filter(([, v]) => ids[v]).map(([k, v]) => [k, ids[v]]));
      const { groupSetId, sheets, picks, roomMap, sameId, roleMap, ...more } = d, mine = to === 'same class';
      return { ...more, ...(sameId !== undefined ? { sameId: one(sameId) } : {}), ...(roleMap ? { roleMap: roleMap.map(one) } : {}), ...(mine ? { ...(groupSetId !== undefined ? { groupSetId } : {}), ...(sheets ? { sheets } : {}), ...(picks ? { picks: all(picks) } : {}), ...(roomMap ? { roomMap: all(roomMap) } : {}) } : {}) };
    };
    const lead = byId.get(main)!, dist = renew(lead.dist), kept = renew(lead.distKept);
    const linked: DocumentData = { ...rest, family: ids[main], ...(variant !== undefined ? { variant } : {}), ...(id === main ? { variants: others.map((v) => ids[v]), ...(dist !== undefined ? { dist } : {}), ...(kept !== undefined ? { distKept: kept } : {}) } : {}) };
    if (to !== 'another class' || dist?.mode === 'choose') return linked;
    return ids[id] === (!dist?.mode || dist.mode === 'same' ? dist?.sameId ?? ids[main] : ids[main]) ? linked : { ...linked, restricted: true, allowed: [] };
  });
}

/** The parts of a copy, ready to write: its activities' pictures where the new class can read them, and new ids for
 *  what a class keeps by the element's own id. */
export async function partsFor(toClass: string, parts: TaskParts): Promise<TaskParts> {
  const own = ownClassIds(parts);
  return fileLessonOf(toClass) ? own : await rehomeActivityPictures(own, toClass);
}

export function writeTaskParts(batch: WriteBatch, classId: string, itemId: string, taskId: string, { data, key, whole }: TaskParts, notes?: DocumentData) {
  // A copy is a new task: it brings the Interaction chosen for the first one, or nothing chosen yet.
  const { interaction: _i, interactionBy: _b, interactionNote: _n, ...rest } = data; // eslint-disable-line @typescript-eslint/no-unused-vars
  const ref = doc(tasksCol(classId, itemId), taskId), stamped: DocumentData = { createdAt: serverTimestamp(), ...rest, ...newInteraction({ ...data, id: taskId, content: data.content && !whole ? mergeKey(data.content, key as AnswerKey) : data.content }) };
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
