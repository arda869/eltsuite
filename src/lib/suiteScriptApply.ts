import type { JSONContent } from '@tiptap/react';
import { doc, getDocFromServer, runTransaction, serverTimestamp, writeBatch, type DocumentData, type DocumentReference } from 'firebase/firestore';
import { rehomeActivityPictures } from '../communicative/privatePictures';
import { bodyRef } from './privateBodyRef';
import { db } from './firebase';
import { freshIds } from './clip';
import { splitKey } from './questions';
import { activityContentRef, keyRef, notesRef, taskRef, tasksCol } from './tasks';
import { resolveSuiteScriptContent } from './suiteScriptResolve';
import { suiteScriptVersionSets, type SuiteScriptActivityDraft, type SuiteScriptBundle, type SuiteScriptTaskDraft } from './suiteScriptBundle';

const docOf = (nodes: JSONContent[]): JSONContent => ({ type: 'doc', content: nodes.length ? nodes : [{ type: 'paragraph' }] });
const textOf = (nodes: JSONContent[]): string => nodes.map(node => {
  const walk = (item: JSONContent): string => item.type === 'text' ? item.text ?? '' : (item.content ?? []).map(walk).join(item.type === 'paragraph' ? '' : ' ');
  return walk(node);
}).join('\n');

export type PreparedSuiteScriptTask = {
  title: string;
  kind: 'task' | 'section';
  layout?: SuiteScriptTaskDraft['layout'];
  afterCheck?: SuiteScriptTaskDraft['afterCheck'];
  showScore?: boolean;
  hidden?: boolean;
  locked?: boolean;
  colScroll?: SuiteScriptTaskDraft['colScroll'];
  paper?: SuiteScriptTaskDraft['paper'];
  anchor?: string;
  identity?: SuiteScriptTaskDraft['identity'];
  audience?: SuiteScriptTaskDraft['audience'];
  version?: SuiteScriptTaskDraft['version'];
  instructions: JSONContent;
  content: JSONContent;
  notes: JSONContent;
  paperInstructions: JSONContent;
};

// The actual destination editor supplies its schema. No structural draft can
// be persisted if its nodes are unsupported there or if any asset fails to
// resolve for the destination's audience.
export async function prepareSuiteScriptBundleForClass(bundle: SuiteScriptBundle, classId: string, validate: (doc: JSONContent) => void): Promise<PreparedSuiteScriptTask[]> {
  const tasks = bundle.kind === 'task' ? [bundle.task] : bundle.activity.tasks;
  if (!classId || tasks.length < 1 || tasks.length > 100) throw new Error('Choose a class and 1–100 tasks.');
  const prepared: PreparedSuiteScriptTask[] = [];
  for (const [index, task] of tasks.entries()) {
    const sections = await Promise.all((['instructions', 'content', 'teacherNotes', 'paperInstructions'] as const).map(async key => {
      const result = await resolveSuiteScriptContent(task[key], { mode: 'class', classId });
      if (result.warnings.length) throw new Error(`Task ${index + 1}, ${key}: ${result.warnings.join(' ')}`);
      const normalized = docOf(result.content.map(freshIds));
      validate(normalized);
      return normalized;
    }));
    prepared.push({ title: task.title, ...(task.version ? { version: task.version } : {}), kind: task.kind, layout: task.layout, afterCheck: task.afterCheck, showScore: task.showScore, hidden: task.hidden, locked: task.locked, colScroll: task.colScroll, paper: task.paper, anchor: task.anchor, identity: task.identity, audience: task.audience, instructions: sections[0], content: sections[1], notes: sections[2], paperInstructions: sections[3] });
  }
  return prepared;
}

export async function projectSuiteScriptClassTask(task: PreparedSuiteScriptTask, classId: string) {
  const content = await rehomeActivityPictures(task.content, classId);
  const split = splitKey(content);
  const paper = task.paperInstructions;
  return {
    publicTask: {
      kind: task.kind,
      title: task.title,
      instructions: textOf(task.instructions.content ?? []),
      instrDoc: task.instructions,
      content: split.content,
      hidden: task.hidden ?? false,
      locked: task.locked ?? false,
      ...(task.layout === undefined ? {} : { layout: task.layout }),
      ...(task.afterCheck === undefined ? {} : { afterCheck: task.afterCheck }),
      ...(task.showScore === undefined ? {} : { showScore: task.showScore }),
      ...(task.colScroll === undefined ? {} : { colScroll: task.colScroll }),
      ...(task.anchor === undefined ? {} : { anchor: task.anchor }),
      ...(task.identity === undefined ? {} : { identity: task.identity }),
      ...(task.audience === undefined ? {} : { audience: task.audience }),
      print: { ...task.paper, instr: textOf(paper.content ?? []), instrDoc: paper },
    },
    key: split.key,
    activities: { nodes: split.activities },
    notes: { text: textOf(task.notes.content ?? []), doc: task.notes, updatedAt: serverTimestamp() },
  };
}

// A selected-version edit may change its text and task display settings, but
// Version routing stays attached to the original row. A version's audience is
// controlled by its main task, so editing Learner B cannot silently change it.
export function selectedSuiteScriptTaskPatch(current: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> {
  const patch = { ...incoming };
  for (const key of ['family', 'variant', 'variants', 'dist', 'allowed']) {
    delete patch[key];
  }
  const versioned = Boolean(current.family) || (Array.isArray(current.variants) && current.variants.length > 0);
  if (versioned && incoming.identity !== undefined && JSON.stringify(incoming.identity) !== JSON.stringify(current.identity)) throw new Error('Change the shared activity type from the activity type control, then reopen SuiteScript. Your script is still here.');
  if (versioned) {
    delete patch.identity;
    if (current.family) delete patch.audience;
  }
  return { ...patch, updatedAt: serverTimestamp() };
}

// Versions written one after another in a script become one linked set, as Add a version makes
// them (lib/groups.ts makeVariant): every version shares the main task's place, the main task
// lists the others in order and each one names its family and label. Who sees which version is
// chosen afterwards in the task's version settings, as for any new version.
type Placement = { order: number; main?: number; set?: number[] };
export function placeSuiteScriptVersions(tasks: PreparedSuiteScriptTask[], start: number): Placement[] {
  const sets = suiteScriptVersionSets(tasks);
  const mainOf = new Map<number, number[]>();
  for (const set of sets) if (set.length > 1) set.forEach(index => mainOf.set(index, set));
  const out: Placement[] = [];
  let order = start;
  tasks.forEach((_, index) => {
    const set = mainOf.get(index);
    if (set && set[0] !== index) { out.push({ order: out[set[0]].order, main: set[0] }); return; }
    out.push({ order: order++, ...(set ? { main: index, set } : {}) });
  });
  return out;
}
function versionFields(tasks: PreparedSuiteScriptTask[], placed: Placement[], ids: string[], index: number): Record<string, unknown> {
  const p = placed[index];
  if (p.main === undefined) return {};
  const main = ids[p.main];
  return p.set
    ? { family: main, variant: tasks[index].version, variants: p.set.slice(1).map(i => ids[i]) }
    : { family: main, variant: tasks[index].version };
}
// A script's version label must match the version it replaces: editing Learner B never turns it into A.
function sameVersion(current: Record<string, unknown>, prepared: PreparedSuiteScriptTask, which = 'This task'): void {
  if (!prepared.version) return;
  const label = typeof current.variant === 'string' ? current.variant : '';
  if (label !== prepared.version) throw new Error(`${which} is ${label ? `version ${label}` : 'not a version'}, but the script says version ${prepared.version}. Open that version, or remove version from the script. Your script is still here.`);
}

// Explicit structural insertion: one Firestore batch creates every task and
// its separate private key, private activity definitions and teacher notes.
// A cursor inside a smaller rich-text block cannot turn this into field paste.
export async function insertSuiteScriptTasksInClass(classId: string, itemId: string, order: number, tasks: PreparedSuiteScriptTask[]): Promise<string[]> {
  if (!classId || !itemId || !Number.isFinite(order) || tasks.length < 1 || tasks.length > 100) throw new Error('Choose a lesson and 1–100 tasks.');
  const rows = await Promise.all(tasks.map(task => projectSuiteScriptClassTask(task, classId)));
  const batch = writeBatch(db);
  const refs = rows.map(() => doc(tasksCol(classId, itemId)));
  const ids = refs.map(ref => ref.id);
  const placed = placeSuiteScriptVersions(tasks, order);
  rows.forEach((row, index) => {
    const ref = refs[index];
    batch.set(ref, { ...row.publicTask, ...versionFields(tasks, placed, ids, index), order: placed[index].order, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(keyRef(classId, itemId, ref.id), row.key);
    batch.set(activityContentRef(classId, itemId, ref.id), row.activities);
    batch.set(notesRef(classId, itemId, ref.id), row.notes);
  });
  await batch.commit();
  return ids;
}

// Whole-activity import creates a real lesson and all its tasks in one batch.
// The additional SuiteScript metadata keeps level/aim/summary/focus/duration
// available for later export without changing the existing class lesson UI.
export async function createSuiteScriptActivityLessonInClass(classId: string, topicId: string | null, order: number, activity: SuiteScriptActivityDraft, tasks: PreparedSuiteScriptTask[]): Promise<{ itemId: string; taskIds: string[] }> {
  if (!classId || !Number.isFinite(order) || tasks.length < 1 || tasks.length > 100 || tasks.length !== activity.tasks.length) throw new Error('Choose a class and prepare every task before creating the lesson.');
  const rows = await Promise.all(tasks.map(task => projectSuiteScriptClassTask(task, classId)));
  const batch = writeBatch(db);
  const item = doc(db, 'classes', classId, 'items', crypto.randomUUID());
  batch.set(item, { topicId, type: 'lesson', title: activity.title, order, hidden: false, locked: false,
    suiteScriptMeta: { level: activity.level ?? '', aim: activity.aim ?? '', minutes: activity.minutes ?? null, summary: activity.summary ?? '', focus: activity.focus ?? '' },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const refs = rows.map(() => doc(tasksCol(classId, item.id)));
  const taskIds = refs.map(ref => ref.id);
  const placed = placeSuiteScriptVersions(tasks, 0);
  rows.forEach((row, index) => {
    const ref = refs[index];
    batch.set(ref, { ...row.publicTask, ...versionFields(tasks, placed, taskIds, index), order: placed[index].order, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(keyRef(classId, item.id, ref.id), row.key);
    batch.set(activityContentRef(classId, item.id, ref.id), row.activities);
    batch.set(notesRef(classId, item.id, ref.id), row.notes);
  });
  await batch.commit();
  return { itemId: item.id, taskIds };
}

export type SuiteScriptSaveReceipt = { tasks: { taskId: string; task: number; notes: number }[]; item?: number };
// Compare the whole written document, apart from its server timestamp. Reading a
// newer collaborator write must never silently advance this editor's precondition.
export function suiteScriptSnapshotMatches(actual: Record<string, unknown>, expected: Record<string, unknown>): boolean {
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, canonical(child)]))
    : value;
  const withoutStamp = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'updatedAt'));
  return JSON.stringify(canonical(withoutStamp(actual))) === JSON.stringify(canonical(withoutStamp(expected)));
}
async function writtenStamp(ref: DocumentReference, expected: Record<string, unknown>): Promise<number> {
  const snapshot = await getDocFromServer(ref);
  if (!snapshot.exists() || snapshot.metadata.hasPendingWrites || !suiteScriptSnapshotMatches(snapshot.data(), expected)) throw new Error('This task changed again while SuiteScript was saving. Your saved version is safe. Reopen SuiteScript to check the latest change.');
  return snapshot.get('updatedAt')?.toMillis?.() ?? 0;
}

// Replacing the selected Learner A/B task updates precisely that task ID. It
// retains its family/variant/audience metadata and refuses a stale editor.
export async function replaceSelectedSuiteScriptTask(classId: string, itemId: string, taskId: string, expectedTaskUpdatedAt: number, expectedNotesUpdatedAt: number, prepared: PreparedSuiteScriptTask): Promise<SuiteScriptSaveReceipt> {
  if (!classId || !itemId || !taskId || !Number.isFinite(expectedTaskUpdatedAt) || !Number.isFinite(expectedNotesUpdatedAt)) throw new Error('Open the selected task again before applying SuiteScript.');
  const row = await projectSuiteScriptClassTask(prepared, classId);
  const ref = taskRef(classId, itemId, taskId);
  const note = notesRef(classId, itemId, taskId);
  const expected = await runTransaction(db, async tx => {
    const [current, currentNotes] = await Promise.all([tx.get(ref), tx.get(note)]);
    if (!current.exists()) throw new Error('The selected task was removed. Keep your draft and reopen the lesson.');
    const stamp = current.get('updatedAt')?.toMillis?.() ?? 0;
    const noteStamp = currentNotes.exists() ? currentNotes.get('updatedAt')?.toMillis?.() ?? 0 : 0;
    if (stamp !== expectedTaskUpdatedAt || noteStamp !== expectedNotesUpdatedAt) throw new Error('This task changed while SuiteScript was open. Keep your draft and reopen the task.');
    sameVersion(current.data() as Record<string, unknown>, prepared);
    const restricted = current.get('restricted') === true;
    const patch = selectedSuiteScriptTaskPatch(current.data() as Record<string, unknown>, restricted ? { ...row.publicTask, content: null } : row.publicTask);
    tx.update(ref, patch as DocumentData);
    if (restricted) tx.set(bodyRef(classId, itemId, taskId), { content: row.publicTask.content });
    tx.set(keyRef(classId, itemId, taskId), row.key);
    tx.set(activityContentRef(classId, itemId, taskId), row.activities);
    tx.set(note, row.notes);
    return { ...current.data(), ...patch };
  });
  const [task, notes] = await Promise.all([writtenStamp(ref, expected), writtenStamp(note, row.notes)]);
  return { tasks: [{ taskId, task, notes }] };
}

// A whole-activity draft can replace several selected tasks in one version
// scope. The caller must supply the exact destination task IDs; SuiteScript
// itself contains no A/B routing tags. Other siblings are never written.
export async function replaceSelectedSuiteScriptActivityTasks(classId: string, itemId: string, targets: { taskId: string; expectedTaskUpdatedAt: number; expectedNotesUpdatedAt: number; prepared: PreparedSuiteScriptTask }[], activity?: { expectedItemUpdatedAt: number; draft: SuiteScriptActivityDraft }): Promise<SuiteScriptSaveReceipt> {
  if (!classId || !itemId || targets.length < 1 || targets.length > 100 || new Set(targets.map(target => target.taskId)).size !== targets.length
    || targets.some(target => !target.taskId || !Number.isFinite(target.expectedTaskUpdatedAt) || !Number.isFinite(target.expectedNotesUpdatedAt))) {
    throw new Error('Choose one existing destination task for each activity task.');
  }
  const rows = await Promise.all(targets.map(target => projectSuiteScriptClassTask(target.prepared, classId)));
  const refs = targets.map(target => ({ task: taskRef(classId, itemId, target.taskId), notes: notesRef(classId, itemId, target.taskId) }));
  const item = doc(db, 'classes', classId, 'items', itemId);
  const expected = await runTransaction(db, async tx => {
    const lesson = await tx.get(item);
    const snapshots = await Promise.all(refs.map(async ref => ({ task: await tx.get(ref.task), notes: await tx.get(ref.notes) })));
    if (activity) {
      if (!lesson.exists() || lesson.get('type') !== 'lesson') throw new Error('This lesson is no longer available. Keep your draft and reopen it.');
      const itemAt = lesson.get('updatedAt')?.toMillis?.() ?? 0;
      if (itemAt !== activity.expectedItemUpdatedAt) throw new Error('The lesson details changed while SuiteScript was open. Keep your draft and reopen it.');
    }
    for (const [index, snapshotsForTask] of snapshots.entries()) {
      if (!snapshotsForTask.task.exists()) throw new Error(`Destination task ${index + 1} was removed. Keep your draft and reopen the lesson.`);
      const taskAt = snapshotsForTask.task.get('updatedAt')?.toMillis?.() ?? 0;
      const notesAt = snapshotsForTask.notes.exists() ? snapshotsForTask.notes.get('updatedAt')?.toMillis?.() ?? 0 : 0;
      if (taskAt !== targets[index].expectedTaskUpdatedAt || notesAt !== targets[index].expectedNotesUpdatedAt)
        throw new Error(`Destination task ${index + 1} changed while SuiteScript was open. Keep your draft and reopen it.`);
      sameVersion(snapshotsForTask.task.data() as Record<string, unknown>, targets[index].prepared, `Destination task ${index + 1}`);
    }
    const writtenTasks: Record<string, unknown>[] = [];
    refs.forEach((ref, index) => {
      const row = rows[index];
      const restricted = snapshots[index].task.get('restricted') === true;
      const patch = selectedSuiteScriptTaskPatch(snapshots[index].task.data() as Record<string, unknown>, restricted ? { ...row.publicTask, content: null } : row.publicTask);
      tx.update(ref.task, patch as DocumentData);
      writtenTasks.push({ ...snapshots[index].task.data(), ...patch });
      if (restricted) tx.set(bodyRef(classId, itemId, targets[index].taskId), { content: row.publicTask.content });
      tx.set(keyRef(classId, itemId, targets[index].taskId), row.key);
      tx.set(activityContentRef(classId, itemId, targets[index].taskId), row.activities);
      tx.set(ref.notes, row.notes);
    });
    const itemPatch = activity ? { title: activity.draft.title, suiteScriptMeta: {
      level: activity.draft.level ?? '', aim: activity.draft.aim ?? '', minutes: activity.draft.minutes ?? null,
      summary: activity.draft.summary ?? '', focus: activity.draft.focus ?? '',
    }, updatedAt: serverTimestamp() } : null;
    if (itemPatch) tx.update(item, itemPatch);
    return { tasks: writtenTasks, item: itemPatch ? { ...lesson.data(), ...itemPatch } : null };
  });
  const tasks = await Promise.all(refs.map(async (ref, index) => {
    const [task, notes] = await Promise.all([writtenStamp(ref.task, expected.tasks[index]), writtenStamp(ref.notes, rows[index].notes)]);
    return { taskId: targets[index].taskId, task, notes };
  }));
  return { tasks, ...(expected.item ? { item: await writtenStamp(item, expected.item) } : {}) };
}
