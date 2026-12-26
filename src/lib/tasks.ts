import {rehomeActivityPictures} from '../communicative/privatePictures';
import {
  FieldPath,
  collection,
  deleteDoc,
  doc,
  getDoc, getDocFromCache,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { waitingFlag } from './needs';
import { db } from './firebase';
import { hasUnresolvedActivities, splitKey, type AnswerKey, type Responses } from './questions';
import { turner } from './keptPlaces';
import { mergeMark } from './markKeeping';
import { newerOnly, type SaveChange } from './responseSaveQueue';
import type { Audience, Dist } from './groups';
import { noteFeature } from '../discovery/store';
export * from './questions';

export type Task = {
  spelling?: import('../spelling/model').Spelling;
  id: string;
  kind?: 'task' | 'section'; // sections are headings in the task list
  starter?: boolean; // task 1 of a blank lesson, made when it opened; learners never see it while it is empty
  title: string;
  instructions: string;
  instrDoc?: JSONContent | null; // the instruction as rich text, when it has any formatting
  content: JSONContent | null;
  order: number;
  updatedAt?: { toMillis: () => number } | null; // its words or its right answers were last changed
  save?: string; // the last save of those (newSave)
  hidden: boolean;
  locked: boolean;
  afterCheck?: 'reveal' | 'retry' | 'none'; // show the correct answers, only right/wrong so learners try again, or no checking at all
  grouping?: string | null; // the group set (classes/{c}/groupSets) learners work in for this task; none = the whole class
  interaction?: import('./interaction').Interaction | null; // taught live: on their own, in pairs or groups, or as a class (lib/interaction.ts); none = the task's own start
  layout?: 'single' | 'two' | 'two-wide' | 'media';
  ylIcon?: import('../lessons/young').YoungIconSetting; // young learners: the task's icon ('auto', an icon, or 'none')
  showScore?: boolean; // show learners their score after checking (default on) // column widths when the task has a column break
  colScroll?: 'separate' | 'together';
  // Groups and versions (see lib/groups.ts)
  audience?: Audience;
  family?: string | null; // id of the main task when this task has versions
  variant?: string | null; // version label: A, B, C or Easier, Standard, Challenge
  variants?: string[]; // on the main task: its other versions, in order
  dist?: Dist | null; // on the main task: how versions are given out
  distKept?: Dist | null; // how they were given out before the task was done as a whole class
  allowed?: string[] | null; // learner ids who may open it (null = everyone)
  restricted?: boolean; // content lives in private/body
  exam?: { minutes: number | null; single?: boolean } | null; // exam mode for this task
  examReleased?: boolean; // the teacher has released the results
  lib?: { uid: string; id: string } | null; // linked to a task in the teacher's resources library
  print?: PaperLook | null; // how it looks on the printed worksheet
  anchor?: string | null; // a stable name other tasks' references use; kept when the task is copied
  fromHub?: boolean; // copied from the Resource Hub, so a printed page doesn't call it the teacher's own work
  identity?: import('./identity').ActivityIdentity | null; // its activity type: name, colour, icon
};
// How a task prints: the length of its gaps, the space for writing, and its own instruction on paper.
// show: on paper and on screen (the default), only on paper (learners don't see it online), or only on screen (not printed).
// breakBefore: on paper only, the task starts in the next column or on a new page (set in the Paper view).
// place: the task's activity prints on a worksheet of its own, or in the lesson; not set, where it prints best (src/communicative/paperKinds.ts).
export type PaperLook = { gap?: 'fit' | 'short' | 'medium' | 'long'; lines?: number | null; instr?: string; instrDoc?: JSONContent | null; show?: 'both' | 'paper' | 'screen'; icon?: import('../lessons/young').YoungAction | 'same' | 'none'; breakBefore?: 'column' | 'page' | null; place?: 'sheet' | 'lesson' | null };

// One lesson editor for classes and lesson files. A lesson file (a standalone lesson in My Files) is
// addressed as the class "file:<fileId>": its tasks are sharedDocs/<fileId>/tasks, each keeps its answers
// in its own content (there are no learners reading it), and its notes are sharedDocs/<fileId>/taskNotes.
export const FILE_LESSON = 'file:';
export const fileLessonOf = (classId: string): string | null => (classId.startsWith(FILE_LESSON) ? classId.slice(FILE_LESSON.length) : null);
export const lessonBase = (classId: string, itemId: string): [string, ...string[]] => {
  const file = fileLessonOf(classId);
  return file ? ['sharedDocs', file] : ['classes', classId, 'items', itemId];
};
export const tasksCol = (classId: string, itemId: string) => collection(db, ...lessonBase(classId, itemId), 'tasks');
export const taskRef = (classId: string, itemId: string, taskId: string) => doc(db, ...lessonBase(classId, itemId), 'tasks', taskId);
export const keyRef = (classId: string, itemId: string, taskId: string) =>
  doc(db, ...lessonBase(classId, itemId), 'tasks', taskId, 'private', 'key');
export const activityContentRef = (classId: string, itemId: string, taskId: string) =>
  doc(db, ...lessonBase(classId, itemId), 'tasks', taskId, 'private', 'activities');
export const bodyRef = (classId: string, itemId: string, taskId: string) =>
  doc(db, ...lessonBase(classId, itemId), 'tasks', taskId, 'private', 'body');

export const newId = () => Math.random().toString(36).slice(2, 10);

// Saving ---------------------------------------------------------------------

export async function addTask(classId: string, itemId: string, order: number, kind: 'task' | 'section' = 'task', init?: { title: string; instructions: string; content: JSONContent }, opts?: { id?: string; starter?: boolean }) {
  if(hasUnresolvedActivities(init?.content)) throw new Error('The activity cards could not be loaded. Reopen the original task before copying it.');
  const file = !!fileLessonOf(classId);
  if(init && !file) init={...init,content:await rehomeActivityPictures(init.content,classId)};
  const ref = opts?.id ? doc(tasksCol(classId, itemId), opts.id) : doc(tasksCol(classId, itemId));
  const batch = writeBatch(db);
  const { content, key, activities } = init ? (file ? { content: init.content, key: {}, activities: {} } : splitKey(init.content)) : { content: { type: 'doc', content: [{ type: 'paragraph' }] } as JSONContent, key: {}, activities: {} };
  batch.set(ref, {
    kind,
    title: init?.title ?? (kind === 'section' ? 'New section' : 'New task'),
    instructions: init?.instructions ?? '',
    content,
    order,
    hidden: false,
    locked: false,
    ...(opts?.starter ? { starter: true } : {}),
    createdAt: serverTimestamp(),
  });
  if (!file) {
    batch.set(keyRef(classId, itemId, ref.id), key);
    batch.set(activityContentRef(classId, itemId, ref.id), { nodes: activities });
  }
  await batch.commit();
  return ref.id;
}

// The learners' copy as it is saved now, for the places its answers stand in (keptPlaces.ts). The editor is
// listening to the task, so the browser has it; a question taken out and brought back is remembered here.
const takenOut = new Map<string, Map<string, JSONContent>>();
async function learnersCopy(classId: string, itemId: string, taskId: string, restricted?: boolean): Promise<JSONContent> {
  const ref = restricted ? bodyRef(classId, itemId, taskId) : taskRef(classId, itemId, taskId);
  const content = (await getDocFromCache(ref).then((s) => (s.exists() ? s : getDoc(ref))).catch(() => getDoc(ref))).data()?.content as JSONContent | undefined;
  return withTakenOut(classId, itemId, taskId, content);
}
/** The learners' copy, with the questions taken out of it since the lesson was opened. */
export function withTakenOut(classId: string, itemId: string, taskId: string, content?: JSONContent): JSONContent {
  const id = cacheId(classId, itemId, taskId), seen = takenOut.get(id) ?? new Map<string, JSONContent>();
  const note = (n: JSONContent) => { if (n.attrs?.id && turner(n)) seen.set(String(n.attrs.id), n); n.content?.forEach(note); };
  if (content) note(content);
  takenOut.set(id, seen);
  return { type: 'doc', content: [...(content ? [content] : []), ...seen.values()] };
}

/** Which save of a task this is. A page that listens to the task can tell its own saves from a colleague's. */
export const newSave = () => newId() + newId();
export async function saveTask(classId: string, itemId: string, taskId: string, patch: { title?: string; instructions?: string; instrDoc?: JSONContent | null; content?: JSONContent; restricted?: boolean }) {
  if (patch.content && hasUnresolvedActivities(patch.content)) throw new Error('The activity cards are still loading. Wait for them to appear, then save again. Your saved cards have not changed.');
  const file = !!fileLessonOf(classId);
  if(patch.content && !file) patch={...patch,content:await rehomeActivityPictures(patch.content,classId)};
  const batch = writeBatch(db);
  const data: { [k: string]: any } = { updatedAt: serverTimestamp(), save: newSave() }; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (patch.title !== undefined) data.title = patch.title;
  if (patch.instructions !== undefined) data.instructions = patch.instructions;
  if (patch.instrDoc !== undefined) data.instrDoc = patch.instrDoc;
  let split: ReturnType<typeof splitKey> | null = null;
  if (patch.content && file) data.content = patch.content;
  else if (patch.content) {
    split = splitKey(patch.content, false, await learnersCopy(classId, itemId, taskId, patch.restricted));
    const { content, key, activities } = split;
    if (patch.restricted) batch.set(bodyRef(classId, itemId, taskId), { content });
    else data.content = content;
    batch.set(keyRef(classId, itemId, taskId), key);
    batch.set(activityContentRef(classId, itemId, taskId), { nodes: activities });
  }
  batch.update(taskRef(classId, itemId, taskId), data);
  await batch.commit();
  if (split) rememberKey(classId, itemId, taskId, split.key, split.activities);
  if (!file && patch.content && JSON.stringify(patch.content).includes('"text"')) noteFeature('lessons', classId + ':' + itemId);
}

export const setTaskFlags = (classId: string, itemId: string, taskId: string, patch: Partial<Pick<Task, 'content' | 'spelling' | 'hidden' | 'locked' | 'order' | 'afterCheck' | 'grouping' | 'interaction' | 'layout' | 'colScroll' | 'title' | 'showScore' | 'audience' | 'dist' | 'distKept' | 'variant' | 'exam' | 'examReleased' | 'print' | 'ylIcon' | 'identity' | 'anchor'>>) =>
  updateDoc(taskRef(classId, itemId, taskId), patch);

export async function deleteTask(classId: string, itemId: string, taskId: string) {
  keyCache.delete(cacheId(classId, itemId, taskId));
  if (fileLessonOf(classId)) {
    await deleteDoc(notesRef(classId, itemId, taskId)).catch(() => {});
    await deleteDoc(taskRef(classId, itemId, taskId));
    return;
  }
  await deleteDoc(activityContentRef(classId, itemId, taskId)).catch(() => {});
  await deleteDoc(keyRef(classId, itemId, taskId)).catch(() => {});
  await deleteDoc(doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId, 'private', 'body')).catch(() => {});
  await deleteDoc(taskRef(classId, itemId, taskId));
}

// The last answer key read or saved for each task in this tab, so a task opens at once in the editor.
// It is only a starting point: the editor always reads the key again and uses that copy.
const keyCache = new Map<string, AnswerKey>();
const cacheId = (classId: string, itemId: string, taskId: string) => `${classId}/${itemId}/${taskId}`;
export const cachedKey = (classId: string, itemId: string, taskId: string): AnswerKey | undefined => fileLessonOf(classId) ? {} : keyCache.get(cacheId(classId, itemId, taskId));
export const rememberKey = (classId: string, itemId: string, taskId: string, key: AnswerKey, nodes: Record<string, unknown>) =>
  void keyCache.set(cacheId(classId, itemId, taskId), withActivities({ ...key }, nodes));
export const withActivities = (key: AnswerKey, nodes: Record<string, unknown>) => {
  for (const [id, node] of Object.entries(nodes)) key[id] = { kind: 'activity', node: node as JSONContent };
  return key;
};

export async function loadKey(classId: string, itemId: string, taskId: string): Promise<AnswerKey> {
  if (fileLessonOf(classId)) return {}; // a lesson file's answers are in its content
  const [s, activities] = await Promise.all([getDoc(keyRef(classId, itemId, taskId)), getDoc(activityContentRef(classId, itemId, taskId)).catch(() => null)]);
  // Learners can read the normal key after checking; they cannot read this
  // document. Its contents are added only to the teacher's in-memory editor key.
  const key = withActivities({ ...(s.exists() ? s.data() : {}) } as AnswerKey, activities?.data()?.nodes ?? {});
  keyCache.set(cacheId(classId, itemId, taskId), key);
  return { ...key };
}

// Reads the keys of a lesson's other tasks while nothing else is happening, one at a time.
export async function prefetchKeys(classId: string, itemId: string, taskIds: string[], stop: () => boolean) {
  for (const id of taskIds) {
    if (stop()) return;
    if (keyCache.has(cacheId(classId, itemId, id))) continue;
    await loadKey(classId, itemId, id).catch(() => {});
  }
}

// Learner answers --------------------------------------------------------------

export type Mark = { score: number | null; max?: number; comment: string; crit?: Record<string, number | null> }; // crit: score per rubric criterion
export type Correction = { status: 'open' | 'resubmitted' | 'approved'; before?: string; at: number };
export type AnswerDoc = { /** It came from a copy done together in a live lesson (functions/learning/shared-copy.js): which, and when the group checked it. */ shared?: { copy: string; print: string; done?: number; name?: string }; /** A survey with names was sent in this task (src/lib/surveyWork.ts). Never saved. */ survey?: boolean; ungradedIds?: string[]; /** In a handed-in exam: long answers left empty, and what each is out of. */ blank?: Record<string, number>; learnerUid: string; learnerId: string; itemId: string; taskId: string; responses: Responses; checked: boolean; checkedParts?: string[]; score?: number; total?: number; marks?: Record<string, Mark>; corrections?: Record<string, Correction>; submittedAt?: number; examSubmittedMs?: number; late?: boolean; attempts?: number; updatedAt?: { toMillis: () => number }; toMark?: string[]; waiting?: boolean };

// The answer's "waiting" flag follows each mark and correction, so the Classes list counts
// only what still needs the teacher (src/lib/needs.ts).
const waitingPatch = (a: AnswerDoc | undefined, next: Pick<AnswerDoc, 'marks' | 'corrections'>) => {
  if (!a) return {};
  const waiting = waitingFlag({ toMark: a.toMark, marks: next.marks ?? a.marks, corrections: next.corrections ?? a.corrections });
  return waiting === !!a.waiting ? {} : { waiting };
};

export async function setCorrection(classId: string, taskId: string, learnerUid: string, qid: string, c: Correction) {
  const a = (await getDoc(answerRef(classId, taskId, learnerUid)).catch(() => null))?.data() as AnswerDoc | undefined;
  await updateDoc(answerRef(classId, taskId, learnerUid), { [`corrections.${qid}`]: c, ...waitingPatch(a, { corrections: { ...(a?.corrections ?? {}), [qid]: c } }) });
}

// The teacher's mark and comment for a long answer. `was` is what the teacher saw before changing it: what another
// teacher has changed since stays, and if both changed the same thing nothing is saved and the other mark is given back.
export async function saveMark(classId: string, taskId: string, learnerUid: string, qid: string, mark: Mark, was?: Mark | null): Promise<Mark | null> {
  const ref = answerRef(classId, taskId, learnerUid);
  const theirs = await runTransaction(db, async (tx) => {
    const a = (await tx.get(ref)).data() as AnswerDoc | undefined, now = a?.marks?.[qid] ?? null;
    const key = typeof a?.itemId === 'string' ? (await tx.get(keyRef(classId, a.itemId, taskId))).data() : undefined;
    const mine: Mark = key?.[qid]?.ungraded ? { score: null, comment: mark.comment } : mark;
    const both = was === undefined ? { mark: mine, clash: false } : mergeMark(was, mine, now);
    if (both.clash) return now;
    tx.update(ref, { [`marks.${qid}`]: both.mark, ...waitingPatch(a, { marks: { ...(a?.marks ?? {}), [qid]: both.mark } }) });
    return null;
  });
  if (!theirs && (mark.score !== null || mark.comment.trim())) noteFeature('assessment', classId + ':' + taskId + ':' + learnerUid);
  return theirs;
}

export const answerRef = (classId: string, taskId: string, uid: string) => doc(db, 'classes', classId, 'answers', `${taskId}_${uid}`);

export async function saveResponses(classId: string, base: Omit<AnswerDoc, 'checked' | 'responses'>, responses: Responses, checked = false, score?: { score: number; total: number }, extra: Partial<AnswerDoc> = {}) {
  const answers = Object.fromEntries(Object.entries(responses).map(([id, r]) => [id, savable(r) ?? null])), ids = Object.keys(answers);
  // A time-tracking record may already exist without a checked field. Only the
  // assessment service can mark an answer checked; autosave must not add it.
  const rest = savable({ ...base, ...(checked ? { checked } : {}), ...(score ?? {}), ...extra }) as Record<string, unknown>;
  await setDoc(
    answerRef(classId, base.taskId, base.learnerUid),
    { ...rest, responses: answers, updatedAt: serverTimestamp() },
    // Each answer is saved whole, in place of the one before: merged into it, a part a learner took away would come back.
    { mergeFields: [...Object.keys(rest), 'updatedAt', ...(ids.length ? ids.map((id) => new FieldPath('responses', id)) : ['responses'])] },
  );
}
/** Saves the answers changed on this device. After a wait, or in an exam, it looks at what is there first: a newer answer
 *  from another device stays, and is given back. */
export async function saveChanged(classId: string, base: Omit<AnswerDoc, 'checked' | 'responses'>, responses: Responses, change: SaveChange): Promise<Responses | void> {
  if (!change.held) return saveResponses(classId, base, responses);
  const ref = answerRef(classId, base.taskId, base.learnerUid);
  return runTransaction(db, async (tx) => {
    const there = (await tx.get(ref)).data() as AnswerDoc | undefined, theirs = there?.responses ?? {};
    const { save, left } = newerOnly(responses, change, theirs, there?.updatedAt?.toMillis() ?? 0), ids = Object.keys(save);
    if (ids.length) tx.set(ref, { ...base, responses: Object.fromEntries(ids.map((id) => [id, savable(save[id]) ?? null])), updatedAt: serverTimestamp() }, { mergeFields: [...Object.keys(base), 'updatedAt', ...ids.map((id) => new FieldPath('responses', id))] });
    return Object.fromEntries(left.map((id) => [id, theirs[id]])) as Responses;
  });
}
/** An answer as the database takes it: it turns down the whole save if any part of one is undefined. */
export function savable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => savable(x) ?? null);
  if (!v || Object.prototype.toString.call(v) !== '[object Object]') return v;
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, savable(x)]));
}

// Teacher notes for a task, kept apart from what learners can read.
export const notesRef = (classId: string, itemId: string, taskId: string) => {
  const file = fileLessonOf(classId);
  return file ? doc(db, 'sharedDocs', file, 'taskNotes', taskId) : doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId, 'private', 'notes');
};
export async function loadNotes(classId: string, itemId: string, taskId: string) {
  const s = await getDoc(notesRef(classId, itemId, taskId));
  return (s.data()?.text as string) ?? '';
}
export async function saveNotes(classId: string, itemId: string, taskId: string, text: string, doc?: JSONContent | null) {
  await setDoc(notesRef(classId, itemId, taskId), { text, ...(doc ? { doc } : { doc: null }), updatedAt: serverTimestamp() });
  if (text.trim() && !fileLessonOf(classId)) noteFeature('notes', classId + ':' + itemId + ':' + taskId);
}
// Rich notes: the formatted document plus plain text (used for export and the "has notes" dot).
export async function loadNoteDoc(classId: string, itemId: string, taskId: string): Promise<{ text: string; doc: JSONContent | null }> {
  const s = await getDoc(notesRef(classId, itemId, taskId));
  return { text: (s.data()?.text as string) ?? '', doc: (s.data()?.doc as JSONContent) ?? null };
}

// Version history: a snapshot of the task (with answers) at most every few minutes, last 30 kept.
export type Version = { id: string; title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent; at?: { toMillis: () => number }; by?: string };
const versionsCol = (classId: string, itemId: string, taskId: string) => collection(db, ...lessonBase(classId, itemId), 'tasks', taskId, 'versions');
export async function addVersion(classId: string, itemId: string, taskId: string, v: { title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent; by: string }) {
  await setDoc(doc(versionsCol(classId, itemId, taskId)), { ...v, instrDoc: v.instrDoc ?? null, at: serverTimestamp() });
  const all = await getDocs(query(versionsCol(classId, itemId, taskId), orderBy('at', 'desc')));
  await Promise.all(all.docs.slice(30).map((d) => deleteDoc(d.ref)));
}
export async function listVersions(classId: string, itemId: string, taskId: string): Promise<Version[]> {
  const all = await getDocs(query(versionsCol(classId, itemId, taskId), orderBy('at', 'desc')));
  return all.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Version, 'id'>) }));
}
