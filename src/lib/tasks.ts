import { newInteraction } from './interactionChoice';
import { atOnce } from './atOnce';
import {rehomeActivityPictures} from '../communicative/privatePictures';
import { versionOf, type Versioned } from './versions';
import {
  FieldPath,
  collection,
  deleteDoc,
  deleteField,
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
  type WriteBatch,
} from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { copyBackMarks, waitingFlag } from './needs';
import { auth, db } from './firebase';
import { hasUnresolvedActivities, splitKey, type AnswerKey, type Responses } from './questions';
import { turner } from './keptPlaces';
import type { ExamRun } from './exam';
import { joinGiven, sharedWith, type ExamMarks, type Given } from './examResults';
import type { Item } from './classes';
import { mergeMark } from './markKeeping';
import { newerOnly, type SaveChange } from './responseSaveQueue';
import type { Audience, Dist } from './groups';
import { inTurns, type Share } from './taskAhead';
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
  interactionBy?: import('./interactionChoice').InteractionBy | null; // who chose it: 'open' nobody yet, 'auto' ELT Suite, 'teacher'; none = a task from before this
  interactionNote?: import('./interactionChoice').InteractionNote | null; // why it was chosen, or another way that may work better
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
  exam?: { minutes: number | null; single?: boolean; scripts?: boolean } | null; // exam mode for this task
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

export async function addTask(classId: string, itemId: string, order: number, kind: 'task' | 'section' = 'task', init?: { title: string; instructions: string; content: JSONContent }, opts?: { id?: string; starter?: boolean; /** Other tasks that move up to make room (placeFor). */ others?: Record<string, number> }) {
  if(hasUnresolvedActivities(init?.content)) throw new Error('We couldn’t load the activity cards. Open the original task again before you copy it.');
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
    ...newInteraction({ kind, content: init?.content }),
    createdAt: serverTimestamp(),
  });
  if (!file) {
    batch.set(keyRef(classId, itemId, ref.id), key);
    batch.set(activityContentRef(classId, itemId, ref.id), { nodes: activities });
  }
  for (const [id, to] of Object.entries(opts?.others ?? {})) batch.update(taskRef(classId, itemId, id), { order: to });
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
  if (patch.content && hasUnresolvedActivities(patch.content)) throw new Error('The activity cards are still loading. Wait a moment, then save again. Your saved cards are still here.');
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
}

export const setTaskFlags = (classId: string, itemId: string, taskId: string, patch: Partial<Pick<Task, 'content' | 'spelling' | 'hidden' | 'locked' | 'order' | 'afterCheck' | 'grouping' | 'interaction' | 'interactionBy' | 'interactionNote' | 'layout' | 'colScroll' | 'title' | 'showScore' | 'audience' | 'dist' | 'distKept' | 'variant' | 'exam' | 'examReleased' | 'print' | 'ylIcon' | 'identity' | 'anchor'>>): Promise<void> => {
  const write = () => updateDoc(taskRef(classId, itemId, taskId), patch);
  // A task's words are the editor's to show, not the list's.
  return showFlags && !('content' in patch) ? showFlags(classId, itemId, taskId, patch, write) : write();
};
/** The open lesson shows a task's settings as soon as they are changed, wherever that was, and puts them back if they
 *  can't be kept (LessonEditor). */
type ShowFlags = (classId: string, itemId: string, taskId: string, patch: Partial<Task>, write: () => Promise<void>) => Promise<void>;
let showFlags: ShowFlags | null = null;
export const flagsShownBy = (f: ShowFlags) => { showFlags = f; return () => { if (showFlags === f) showFlags = null; }; };

/** Everything a task has, in one write with whatever else goes with it: a task is never left with half of itself gone. */
export function deleteTaskIn(batch: WriteBatch, classId: string, itemId: string, taskId: string) {
  keyCache.delete(cacheId(classId, itemId, taskId));
  batch.delete(notesRef(classId, itemId, taskId));
  if (!fileLessonOf(classId)) for (const ref of [activityContentRef, keyRef, bodyRef]) batch.delete(ref(classId, itemId, taskId));
  batch.delete(taskRef(classId, itemId, taskId));
}
/** Tasks being written side by side into a lesson: if one can't be, those already there are taken out again, so a
 *  lesson never has half of what was copied. */
export async function allOrNone<T>(classId: string, itemId: string, taskIds: string[], write: () => Promise<T>): Promise<T> {
  try { return await write(); } catch (e) {
    await atOnce(taskIds, async (id) => {
      // Whatever goes wrong here, the reason to tell is why the copy stopped.
      try {
        const b = writeBatch(db);
        deleteTaskIn(b, classId, itemId, id);
        await b.commit();
      } catch (x) { console.error(x); }
    });
    throw e;
  }
}
/** One change to several tasks: all of it is kept, or none. `back` is what puts a share as it was. */
export async function writeShares(shares: (Share & { put: (b: WriteBatch) => void; back: (b: WriteBatch) => void })[]) {
  const done: typeof shares = [];
  for (const turn of inTurns(shares)) {
    const batch = writeBatch(db);
    turn.forEach((s) => s.put(batch));
    try { await batch.commit(); } catch (e) {
      for (const gone of inTurns(done)) { const b = writeBatch(db); gone.forEach((s) => s.back(b)); await b.commit().catch((x) => console.error(x)); }
      throw e;
    }
    done.push(...turn);
  }
}
export async function deleteTask(classId: string, itemId: string, taskId: string) {
  const batch = writeBatch(db);
  deleteTaskIn(batch, classId, itemId, taskId);
  await batch.commit();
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

// Reads the keys of a lesson's other tasks while nothing else is happening, a few at a time: in the lesson's order, so
// the tasks just after the open one are there first.
export async function prefetchKeys(classId: string, itemId: string, taskIds: string[], stop: () => boolean) {
  if (fileLessonOf(classId)) return; // nothing to read
  await atOnce(taskIds, async (id) => {
    if (stop() || keyCache.has(cacheId(classId, itemId, id))) return;
    await loadKey(classId, itemId, id).catch(() => {});
  }, 5);
}

// Learner answers --------------------------------------------------------------

export type Mark = { /** The name of the teacher who marked it. Older marks have none. */ by?: string; score: number | null; max?: number; comment: string; crit?: Record<string, number | null>; given?: true; /** When a copy of a PDF was given back (`copyBackMarks` in needs.ts). */ at?: number; /** What came back for each recording (src/pronunciation/model.ts). */ say?: import('../pronunciation/model').SayBack[]; /** The trainer's answers on a training form (src/training/whoFills.ts). */ fields?: Record<string, string> }; // crit: score per rubric criterion; given: feedback without a mark has gone to the learner
export type Correction = { status: 'open' | 'resubmitted' | 'approved'; before?: string; at: number; /** The teacher who asked for it. */ by?: string };
/** The teacher giving a mark, by name: a class can have a co-teacher and a cover teacher, and learners are told who marked. */
const byMe = (): { by?: string } => { const by = auth.currentUser?.displayName?.trim(); return by ? { by } : {}; };
export type AnswerDoc = { /** Marked since short and long forms in gaps count the same (lib/shortForms.ts). */ bothForms?: true; /** The teacher's screens only: marked, though it was never handed in (No checking; src/lib/reports.ts). Never saved. */ kept?: true; /** It came from a copy done together in a live lesson (functions/learning/shared-copy.js): which, and when the group checked it. */ shared?: { copy: string; print: string; done?: number; name?: string }; /** A survey with names was sent in this task (src/lib/surveyWork.ts). Never saved. */ survey?: boolean; /** They took part in a speaking activity in this task (src/lib/spokenWork.ts). Never saved. */ spoken?: boolean; ungradedIds?: string[]; /** In a handed-in exam: long answers left empty, and what each is out of. */ blank?: Record<string, number>; learnerUid: string; learnerId: string; itemId: string; taskId: string; responses: Responses; checked: boolean; checkedParts?: string[]; score?: number; total?: number; marks?: Record<string, Mark>; corrections?: Record<string, Correction>; submittedAt?: number; examSubmittedMs?: number; /** On an exam's hand-in: opened again by a teacher, or handed in again and not released yet. */ examOpenAgain?: number; examHeld?: boolean; late?: boolean; attempts?: number; /** The first try at work done again: its score, and the answers it is from (functions/learning/first-try.js). Older work has none. */ first?: { score: number; total: number; responses?: Responses }; updatedAt?: { toMillis: () => number }; toMark?: string[]; waiting?: boolean } & Versioned;

// The answer's "waiting" flag follows each mark and correction, so the Classes list counts
// only what still needs the teacher (src/lib/needs.ts).
const waitingPatch = (a: AnswerDoc | undefined, next: Pick<AnswerDoc, 'marks' | 'corrections'>) => {
  if (!a) return {};
  const waiting = waitingFlag({ toMark: a.toMark, marks: next.marks ?? a.marks, corrections: next.corrections ?? a.corrections });
  return waiting === !!a.waiting ? {} : { waiting };
};

// What a teacher gives by hand on an exam waits beside it (examMarks) until its results are released, where the learner
// can't read it; anywhere else it is on the learner's answer. The server moves it at the release (exam-given.js). Both
// places are read, and it is written in the one it belongs in now.
async function giveHand(classId: string, taskId: string, learnerUid: string, knownItem: string | undefined, change: (now: Required<Given>, ungraded: (qid: string) => boolean, answer: AnswerDoc | undefined) => Given | null) {
  const ref = answerRef(classId, taskId, learnerUid);
  await runTransaction(db, async (tx) => {
    const a = (await tx.get(ref)).data() as AnswerDoc | undefined, itemId = a?.itemId ?? knownItem;
    const item = itemId ? (await tx.get(doc(db, 'classes', classId, 'items', itemId))).data() as Pick<Item, 'type' | 'examReleased'> | undefined : undefined;
    const task = itemId ? (await tx.get(taskRef(classId, itemId, taskId))).data() as Pick<Task, 'exam' | 'examReleased'> | undefined : undefined;
    const key = itemId ? (await tx.get(keyRef(classId, itemId, taskId))).data() : undefined;
    const whole = item?.type === 'exam', exam = whole || !!task?.exam, scope = whole ? 'i_' + itemId : 't_' + taskId;
    const beside = doc(db, 'classes', classId, 'examMarks', `${scope}_${learnerUid}`);
    const record = exam ? (await tx.get(beside)).data() as ExamMarks | undefined : undefined, kept = record?.given?.[taskId];
    const next = change(joinGiven(kept, a), (qid) => !!key?.[qid]?.ungraded, a);
    if (!next) return;
    const all = { marks: next.marks ?? {}, corrections: next.corrections ?? {} }, toMark = a?.toMark ?? record?.tasks?.[taskId]?.toMark;
    const waiting = waitingPatch(a && { ...a, toMark }, all);
    const run = exam ? (await tx.get(doc(db, 'classes', classId, 'examRuns', `${scope}_${learnerUid}`))).data() as ExamRun | undefined : undefined;
    if (exam && !sharedWith(!!(whole ? item : task)?.examReleased, run)) {
      if (record) tx.update(beside, { [`given.${taskId}`]: all });
      else tx.set(beside, { scope, learnerUid, learnerId: a?.learnerId ?? '', itemId, given: { [taskId]: all } });
      const moved = { ...(a?.marks ? { marks: deleteField() } : {}), ...(a?.corrections ? { corrections: deleteField() } : {}), ...waiting };
      if (a && Object.keys(moved).length) tx.update(ref, moved);
      return;
    }
    tx.update(ref, { marks: all.marks, ...(Object.keys(all.corrections).length ? { corrections: all.corrections } : {}), ...waiting });
    if (kept) tx.update(beside, { [`given.${taskId}`]: deleteField() });
  });
}

/** Whether a task is an exam, or in one, and whether what teachers give on it is still kept from the learner. */
export async function examAt(classId: string, itemId: string, taskId: string, uid: string): Promise<{ exam: boolean; held: boolean }> {
  const [item, task] = await Promise.all([getDoc(doc(db, 'classes', classId, 'items', itemId)), getDoc(taskRef(classId, itemId, taskId))]);
  const whole = item.data()?.type === 'exam', exam = whole || !!task.data()?.exam;
  const run = exam ? (await getDoc(doc(db, 'classes', classId, 'examRuns', `${whole ? 'i_' + itemId : 't_' + taskId}_${uid}`))).data() as ExamRun | undefined : undefined;
  return { exam, held: exam && !sharedWith(!!(whole ? item : task).data()?.examReleased, run) };
}
/** A learner's copy of a PDF was given back: nothing on it waits any more, and the learner's Home says it came back. */
export const copyGivenBack = (classId: string, taskId: string, learnerUid: string, itemId: string) => giveHand(classId, taskId, learnerUid, itemId, (now, _, answer) => (answer ? { ...now, marks: copyBackMarks(now.marks, answer.toMark, byMe(), Date.now()) } : null));
export async function setCorrection(classId: string, taskId: string, learnerUid: string, qid: string, given: Correction) {
  const c = { ...given, ...byMe() };
  const a = (await getDoc(answerRef(classId, taskId, learnerUid)).catch(() => null))?.data() as AnswerDoc | undefined;
  if (a?.itemId && (await examAt(classId, a.itemId, taskId, learnerUid)).exam) return giveHand(classId, taskId, learnerUid, a.itemId, (now) => ({ ...now, corrections: { ...now.corrections, [qid]: c } }));
  await updateDoc(answerRef(classId, taskId, learnerUid), { [`corrections.${qid}`]: c, ...waitingPatch(a, { corrections: { ...(a?.corrections ?? {}), [qid]: c } }) });
}

// The teacher's mark and comment for a long answer. `was` is what the teacher saw before changing it: what another
// teacher has changed since stays, and if both changed the same thing nothing is saved and the other mark is given back.
// `version`: the one the teacher read (versionOf). A mark never goes on words handed in after it: it is refused.
export const NEWER_VERSION = 'newer-version';
export async function saveMark(classId: string, taskId: string, learnerUid: string, qid: string, mark: Mark, was?: Mark | null, itemId?: string, version?: number): Promise<Mark | null> {
  let theirs: Mark | null = null;
  await giveHand(classId, taskId, learnerUid, itemId, (now, ungraded, answer) => {
    theirs = null;
    if (version !== undefined && versionOf(answer, qid) !== version) throw Object.assign(new Error('A newer version was handed in.'), { code: NEWER_VERSION });
    const mine: Mark = ungraded(qid) ? { score: null, comment: mark.comment, ...(mark.given && (mark.comment.trim() || mark.fields) ? { given: true as const } : {}), ...(mark.fields ? { fields: mark.fields } : {}) } : { ...mark }, there = now.marks[qid] ?? null;
    Object.assign(mine, byMe());
    const both = was === undefined ? { mark: mine, clash: false } : mergeMark(was, mine, there);
    if (both.clash) { theirs = there; return null; }
    return { ...now, marks: { ...now.marks, [qid]: both.mark } };
  });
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
