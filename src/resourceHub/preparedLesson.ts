import type { JSONContent } from '@tiptap/react';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { INTERACTION_PATTERNS, interactionList, interactionText } from '../components/MultiSelect';
import { db } from '../lib/firebase';
import { storedModeOf, type LessonMode } from '../lib/lessonMode';
import type { LessonStyle } from '../lib/lessonStyle';
import { newSharedDoc, renameDoc } from '../lib/sharedDocs';
import { FILE_LESSON, loadNoteDoc, saveNotes, type PaperLook } from '../lib/tasks';
import type { ImportedTask } from '../lib/textformat';
import { appendTasksFromImport } from '../lib/transfer';
import { HUB_COLLECTION_IDS, isHubCollection, type HubCollectionId } from './catalog';
import { createResourceDraft, type HubResourceDraft } from './hubEditorData';

/* A prepared lesson: one .json file that holds a whole lesson and its Resource Hub details, written
 * away from the lesson editor (resource-hub/prepared/ in the repository). A super admin loads it in
 * Resource Hub → Publishing. Loading makes the lesson in their My Files and a Hub draft linked to it,
 * exactly as making the lesson and linking it by hand would. Nothing is published: the super admin
 * reads it through and presses Publish. Files listed in resource-hub/publish.json are loaded and
 * published by the release instead, with this same code (scripts/hub-publish.mjs). */

export const PREPARED_LESSON_FORMAT = 'elt-suite-prepared-lesson';
export const PREPARED_LESSON_VERSION = 1;

/** One task, as the lesson editor keeps it. */
export type PreparedTask = {
  title: string;
  /** The instruction above the task. */
  instructions?: string;
  /** The task itself: editor content, with the lesson editor's own elements. */
  content: JSONContent;
  /** The teacher's notes for this task (the Notes pane): headings, lists and plain text. */
  notes?: JSONContent;
  /** Tasks that share a name here are versions of one task (Learner A and Learner B). */
  versionGroup?: string;
  /** The version's name: a letter (A, B) or words (Easier, Standard). */
  version?: string;
  /** How it prints: gap length, writing lines, a paper break. */
  print?: PaperLook;
  layout?: 'single' | 'two' | 'two-wide' | 'media';
};
/** The details teachers find it by, as Details for the Resource Hub in Publishing holds them. */
export type PreparedHubDetails = Pick<HubResourceDraft, 'collectionId' | 'title' | 'summary' | 'focus' | 'level' | 'minutes' | 'interaction' | 'prep' | 'mode' | 'energy'>
  & Partial<Pick<HubResourceDraft, 'resourceType' | 'number' | 'aim' | 'description' | 'leadIn' | 'lessonStyle'>>;
export type PreparedLesson = {
  format: typeof PREPARED_LESSON_FORMAT;
  version: typeof PREPARED_LESSON_VERSION;
  lesson: { title: string; mode?: LessonMode; lessonStyle?: LessonStyle; tasks: PreparedTask[] };
  hub: PreparedHubDetails;
};

const PREPS = ['No prep', 'Print', 'Print and cut'];
const MODES = ['Face-to-face and online', 'Face-to-face only', 'Online only'];
const isLessonStyle = (value: unknown): value is LessonStyle => value === 'adult' || value === 'young' || value === 'exam';
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const optionalText = (value: unknown) => value === undefined || typeof value === 'string';
const list = (values: string[]) => values.map(value => `“${value}”`).join(', ');

/** What is wrong with an editor document, or nothing. Every node needs a type; text needs words. */
function contentProblem(value: unknown): string {
  if (!isObject(value) || value.type !== 'doc' || !Array.isArray(value.content)) return 'is not editor content (it should start with type “doc”)';
  const bad = (node: unknown): boolean => !isObject(node) || typeof node.type !== 'string' || !node.type
    || (node.type === 'text' && typeof node.text !== 'string')
    || (node.content !== undefined && (!Array.isArray(node.content) || node.content.some(bad)));
  return value.content.some(bad) ? 'has a part with no type' : '';
}

/** Reads a prepared lesson. Throws, saying what is wrong with the file, before anything is made. */
export function parsePreparedLesson(text: string): PreparedLesson {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('It isn’t a JSON file we can read.'); }
  if (!isObject(data) || data.format !== PREPARED_LESSON_FORMAT) throw new Error('It isn’t a prepared lesson.');
  if (data.version !== PREPARED_LESSON_VERSION) throw new Error(`It is version ${String(data.version)} of the prepared lesson format. This page reads version ${PREPARED_LESSON_VERSION}.`);
  const problems: string[] = [];
  const lesson = isObject(data.lesson) ? data.lesson : {};
  const hub = isObject(data.hub) ? data.hub : {};
  if (!isObject(data.lesson)) problems.push('The lesson is missing.');
  else {
    if (!isText(lesson.title)) problems.push('The lesson has no title.');
    if (lesson.mode !== undefined && !storedModeOf(lesson)) problems.push('The lesson’s mode should be “online”, “devices” or “printouts”.');
    if (lesson.lessonStyle !== undefined && !isLessonStyle(lesson.lessonStyle)) problems.push('The lesson’s style isn’t one we have.');
    const tasks = Array.isArray(lesson.tasks) ? lesson.tasks as unknown[] : [];
    if (!tasks.length) problems.push('The lesson has no tasks.');
    if (tasks.length > 20) problems.push('The lesson has more than 20 tasks.');
    tasks.forEach((task, index) => {
      const name = `Task ${index + 1}`;
      if (!isObject(task)) { problems.push(`${name} isn’t a task.`); return; }
      if (!isText(task.title)) problems.push(`${name} has no title.`);
      if (!optionalText(task.instructions)) problems.push(`${name}’s instructions should be text.`);
      const content = contentProblem(task.content);
      if (content) problems.push(`${name}’s content ${content}.`);
      const notes = task.notes === undefined ? '' : contentProblem(task.notes);
      if (notes) problems.push(`${name}’s notes ${notes.replace('editor content', 'notes')}.`);
      if ((task.versionGroup === undefined) !== (task.version === undefined) || (task.versionGroup !== undefined && (!isText(task.versionGroup) || !isText(task.version)))) problems.push(`${name} needs both a version group and a version name, or neither.`);
    });
    const groups = new Map<string, string[]>();
    tasks.forEach(task => { if (isObject(task) && isText(task.versionGroup) && isText(task.version)) groups.set(task.versionGroup, [...(groups.get(task.versionGroup) ?? []), task.version.trim().toLowerCase()]); });
    for (const [group, names] of groups) if (names.length < 2 || new Set(names).size !== names.length) problems.push(`The version group “${group}” needs at least two tasks with different version names.`);
  }
  if (!isObject(data.hub)) problems.push('The Resource Hub details are missing.');
  else {
    if (!isHubCollection(hub.collectionId)) problems.push(`The collection should be one of ${list(HUB_COLLECTION_IDS)}.`);
    if (hub.resourceType !== undefined && hub.resourceType !== 'activity' && hub.resourceType !== 'lesson') problems.push('The kind should be “activity” or “lesson”.');
    if (hub.resourceType !== 'lesson' && !(typeof hub.number === 'string' && /^\d{1,3}$/.test(hub.number) && Number(hub.number) >= 1)) problems.push('The activity number should be from 001 to 999.');
    for (const [key, label] of [['title', 'title'], ['summary', 'short summary'], ['focus', 'language focus'], ['level', 'level']] as const) if (!isText(hub[key])) problems.push(`The Resource Hub details have no ${label}.`);
    for (const key of ['aim', 'description', 'leadIn'] as const) if (!optionalText(hub[key])) problems.push(`The Resource Hub detail “${key}” should be text.`);
    if (typeof hub.minutes !== 'number' || !Number.isFinite(hub.minutes) || hub.minutes < 1 || hub.minutes > 240) problems.push('The time should be from 1 to 240 minutes.');
    if (!isText(hub.interaction) || interactionList(hub.interaction).some(value => !INTERACTION_PATTERNS.includes(value))) problems.push(`The interaction should be from ${list(INTERACTION_PATTERNS)}.`);
    if (!PREPS.includes(hub.prep as string)) problems.push(`The preparation should be one of ${list(PREPS)}.`);
    if (!MODES.includes(hub.mode as string)) problems.push(`“Teaching mode” should be one of ${list(MODES)}.`);
    if (![1, 2, 3].includes(hub.energy as number)) problems.push('The energy should be 1 (calm), 2 (moving) or 3 (lively).');
    if (hub.lessonStyle !== undefined && !isLessonStyle(hub.lessonStyle)) problems.push('The Resource Hub style isn’t one we have.');
  }
  if (problems.length) throw new Error(problems.join(' '));
  return data as unknown as PreparedLesson;
}

/** A note's plain words, a line for each paragraph, as the Notes pane keeps beside its document. */
const noteText = (node: JSONContent): string => node.type === 'text' ? node.text ?? '' : node.type === 'hardBreak' ? '\n'
  : (node.content ?? []).map(noteText).join(node.content?.some(child => child.type === 'text' || child.type === 'hardBreak') ? '' : '\n');

const styleOf = ({ lesson, hub }: PreparedLesson): LessonStyle | undefined => { const style = lesson.lessonStyle ?? hub.lessonStyle; return style && style !== 'adult' ? style : undefined; };

/** Writes the prepared tasks and their notes into a lesson file. Gives the tasks' ids, in order. */
async function writePreparedTasks(fileId: string, { lesson }: PreparedLesson): Promise<string[]> {
  const tasks: ImportedTask[] = lesson.tasks.map((task, index) => ({
    line: index + 1, kind: 'task', title: task.title.trim(), instructions: task.instructions ?? '', content: task.content, hidden: false, locked: false,
    ...(task.versionGroup ? { family: task.versionGroup, variant: task.version!.trim() } : {}),
    ...(task.print ? { print: task.print } : {}),
    ...(task.layout ? { layout: task.layout } : {}),
  }));
  const ids = await appendTasksFromImport(FILE_LESSON + fileId, '', tasks, 0);
  for (const [index, task] of lesson.tasks.entries()) if (task.notes) await saveNotes(FILE_LESSON + fileId, '', ids[index], noteText(task.notes).trim(), task.notes);
  return ids;
}

type HubDetails = PreparedHubDetails & Pick<HubResourceDraft, 'resourceType' | 'number'>;
/** The draft's Hub details, as the file gives them. */
function hubDetailsOf(prepared: PreparedLesson): HubDetails {
  const { hub } = prepared, style = styleOf(prepared), type = hub.resourceType ?? 'activity';
  return {
    collectionId: hub.collectionId as HubCollectionId, resourceType: type, number: type === 'lesson' ? '' : hub.number!.trim().padStart(3, '0'),
    title: hub.title.trim(), summary: hub.summary.trim(), focus: hub.focus.trim(), level: hub.level.trim(), minutes: hub.minutes,
    interaction: interactionText(interactionList(hub.interaction)), prep: hub.prep, mode: hub.mode, energy: hub.energy,
    ...(hub.aim?.trim() ? { aim: hub.aim.trim() } : {}),
    ...(hub.description?.trim() ? { description: hub.description.trim() } : {}),
    ...(hub.leadIn?.trim() ? { leadIn: hub.leadIn.trim() } : {}),
    ...(style ? { lessonStyle: style } : {}),
  };
}

/** Makes the lesson in the super admin's My Files and a Resource Hub draft linked to it. Not published. */
export async function loadPreparedLesson(prepared: PreparedLesson, owner: { uid: string; name: string }): Promise<HubResourceDraft> {
  const { lesson } = prepared;
  const fileId = await newSharedDoc(owner, 'lesson', lesson.title.trim(), '', { standaloneLesson: true, mode: storedModeOf(lesson) ?? 'online' });
  const style = styleOf(prepared);
  if (style) await updateDoc(doc(db, 'sharedDocs', fileId), { lessonStyle: style });
  await writePreparedTasks(fileId, prepared);
  const { collectionId, ...details } = hubDetailsOf(prepared);
  return createResourceDraft(owner.uid, collectionId, { ...details, sourceFile: fileId, sections: [] });
}

/** Puts a changed prepared lesson into the lesson and draft made from it before, for the release
 * (scripts/hub-publish.mjs), which first checks that nobody has edited either by hand and gives the
 * tasks the ids they had. Gives the draft with the file's details: nothing is published here. */
export async function reloadPreparedLesson(prepared: PreparedLesson, draft: HubResourceDraft): Promise<HubResourceDraft> {
  const { lesson } = prepared, fileId = draft.sourceFile!, ref = doc(db, 'sharedDocs', fileId);
  const title = lesson.title.trim();
  if ((await getDoc(ref)).get('title') !== title) await renameDoc(fileId, title);
  await updateDoc(ref, { mode: storedModeOf(lesson) ?? 'online', lessonStyle: styleOf(prepared) ?? 'adult', updatedAt: serverTimestamp() });
  const ids = await writePreparedTasks(fileId, prepared);
  for (const [index, task] of lesson.tasks.entries()) if (!task.notes && (await loadNoteDoc(FILE_LESSON + fileId, '', ids[index])).text) await saveNotes(FILE_LESSON + fileId, '', ids[index], '', null);
  const { aim: _aim, description: _description, leadIn: _leadIn, lessonStyle: _style, ...kept } = draft;
  return { ...kept, ...hubDetailsOf(prepared) };
}
