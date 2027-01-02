import { newInteraction } from './interactionChoice';
import { atOnce, named, steps } from './atOnce';
import { inWords } from '../../functions/emoji/teaching.js';
import { densityOf } from './density';
import type { Density } from './worksheet';
import {ownClassIds} from './clip';
import {rehomeActivityPictures} from '../communicative/privatePictures';
import { collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { activityContentRef, allOrNone, fileLessonOf, keyRef, hasUnresolvedActivities, loadKey, loadNoteDoc, mergeKey, notesRef, splitKey, tasksCol, type Task } from './tasks';
import { ownDocuments } from './ownDocuments';
import { exportLesson, type ExportTask, type ImportedTask } from './textformat';

// Reads a lesson with answers and notes, ready for text export.
export async function gatherLesson(classId: string, itemId: string): Promise<{ title: string; tasks: ExportTask[]; density: Density; /** A test's time limit. */ minutes: number | null }> {
  const file = fileLessonOf(classId);
  const [item, snap] = await Promise.all([getDoc(file ? doc(db, 'sharedDocs', file) : doc(db, 'classes', classId, 'items', itemId)), getDocs(query(tasksCol(classId, itemId), orderBy('order')))]);
  const tasks = await atOnce(snap.docs, async (d): Promise<ExportTask> => {
    const t = { id: d.id, ...(d.data() as Omit<Task, 'id'>) };
    const [key, { text: notes, doc: notesDoc }, kept] = await Promise.all([loadKey(classId, itemId, t.id), loadNoteDoc(classId, itemId, t.id).catch(() => ({ text: '', doc: null })), t.restricted ? getDoc(doc(d.ref, 'private', 'body')) : null]);
    const body = t.restricted ? kept?.data()?.content : t.content;
    if (t.restricted && !body) throw new Error('We couldn’t load the activity.');
    const content=mergeKey(body ?? {type:'doc'},key);
    if(hasUnresolvedActivities(content)) throw new Error('We couldn’t load the activity cards. Open the lesson again.');
    return { id: t.id, ...(t.fromHub ? { fromHub: true } : {}), family: t.family, variant: t.variant, print: t.print ?? null, ylIcon: t.ylIcon, title: t.title, instructions: t.instructions, instrDoc: t.instrDoc ?? null, hidden: t.hidden, locked: t.locked, layout: t.layout, kind: t.kind, exam: t.exam ?? null, notes, ...(notesDoc ? { notesDoc } : {}), content };
  });
  return { title: (item.data()?.title as string) ?? 'Lesson', tasks, density: densityOf(item.data()), minutes: item.data()?.type === 'exam' ? item.data()?.exam?.minutes ?? null : null };
}

export async function lessonText(classId: string, itemId: string, withNotes: boolean) {
  const { title, tasks } = await gatherLesson(classId, itemId);
  return { title, text: exportLesson(title, tasks, withNotes) };
}

export async function classText(classId: string, className: string, withNotes: boolean) {
  const items = await getDocs(collection(db, 'classes', classId, 'items'));
  const parts = await atOnce(items.docs.sort((a, b) => (a.data().order ?? 0) - (b.data().order ?? 0)), async (it) => (await lessonText(classId, it.id, withNotes)).text, 4);
  return `<!-- ${className} -->\n\n` + parts.join('\n\n');
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([inWords(text)], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.md';
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Creates a new lesson from imported tasks. It is hidden unless `more` says otherwise.
export async function createLessonFromImport(classId: string, topicId: string | null, title: string, tasks: ImportedTask[], more: Partial<Pick<import('./classes').Item, 'hidden' | 'schedule' | 'type' | 'tool' | 'game' | 'due'>> = {}, at?: (part: number) => void) {
  const items = await getDocs(collection(db, 'classes', classId, 'items'));
  const order = items.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  const itemRef = doc(collection(db, 'classes', classId, 'items'));
  const own = await withOwnDocuments(tasks);
  // The lesson itself is written last: until every task is in, it isn't in the class at all.
  const ids = await appendTasksFromImport(classId, itemRef.id, own, 0, at);
  const b0 = writeBatch(db);
  b0.set(itemRef, { topicId, type: 'lesson', title: title || 'Imported lesson', order, hidden: true, locked: false, taskCount: visibleTaskCount(tasks), createdAt: serverTimestamp(), ...more });
  await allOrNone(classId, itemRef.id, ids, () => b0.commit());
  return itemRef.id;
}

export async function withOwnDocuments(tasks: ImportedTask[]): Promise<ImportedTask[]> {
  const contents = await ownDocuments(tasks.map((t) => t.content));
  return tasks.map((t, i) => ({ ...t, content: contents[i] }));
}

/** Copies a complete version family together. Unassigned companions stay in private bodies until the teacher sets distribution in Classes. */
export async function appendTasksFromImport(classId: string, itemId: string, tasks: ImportedTask[], startOrder: number, at?: (part: number) => void) {
  const file = !!fileLessonOf(classId); // a lesson file keeps answers in its content and has no private parts
  if (!file) tasks=await Promise.all(tasks.map(async task=>({...task,content:await rehomeActivityPictures(ownClassIds(task.content),classId)})));
  const refs = tasks.map(() => doc(tasksCol(classId, itemId)));
  const grouped = new Map<string, number[]>(), step = steps(tasks.length + 1, at);
  tasks.forEach((task, index) => { if (task.family) grouped.set(task.family, [...(grouped.get(task.family) ?? []), index]); });
  await allOrNone(classId, itemId, refs.map((r) => r.id), () => atOnce(tasks, async (t, index) => {
    const ref = refs[index];
    const family = t.family ? grouped.get(t.family) ?? [] : [];
    const mainIndex = family[0];
    const isVersion = family.length > 1;
    const isOtherVersion = isVersion && mainIndex !== index;
    const { content, key, activities } = file ? { content: t.content, key: {}, activities: {} } : splitKey(t.content);
    const b = writeBatch(db);
    b.set(ref, {
      kind: t.kind === 'section' ? 'section' : 'task',
      title: t.title || 'Untitled task',
      instructions: t.instructions ?? '',
      ...(t.instrDoc ? { instrDoc: t.instrDoc } : {}),
      ...(t.print ? { print: t.print } : {}),
      content: isOtherVersion && !file ? null : content,
      order: startOrder + index,
      hidden: !!t.hidden,
      locked: !!t.locked,
      ...(isVersion ? { family: refs[mainIndex].id, variant: t.variant || String.fromCharCode(65 + family.indexOf(index)) } : {}),
      // Nobody has chosen who gets which version yet: everyone has the first, and partners get different ones in groups.
      ...(isVersion && !isOtherVersion ? { variants: family.slice(1).map(position => refs[position].id) } : {}),
      ...(isOtherVersion && !file ? { restricted: true, allowed: [] } : {}),
      ...(t.layout && t.layout !== 'single' ? { layout: t.layout } : {}),
      ...(t.anchor ? { anchor: t.anchor } : {}),
      ...(t.identity ? { identity: t.identity } : {}),
      ...(t.fromHub ? { fromHub: true } : {}),
      ...(isOtherVersion ? {} : newInteraction(t)),
      createdAt: serverTimestamp(),
    });
    if (!file) {
      b.set(keyRef(classId, itemId, ref.id), key);
      b.set(activityContentRef(classId, itemId, ref.id), { nodes: activities });
      if (isOtherVersion) b.set(doc(ref, 'private', 'body'), { content });
    }
    if (t.notes) b.set(notesRef(classId, itemId, ref.id), { text: t.notes, ...(t.notesDoc ? { doc: t.notesDoc } : {}), updatedAt: serverTimestamp() });
    step(await (at ? named(t.title, b.commit()) : b.commit()));
  }));
  return refs.map(ref => ref.id);
}

export function visibleTaskCount(tasks: ImportedTask[]) {
  const seen = new Set<string>();
  return tasks.filter(task => {
    if (task.kind === 'section' || task.hidden) return false;
    if (!task.family) return true;
    if (seen.has(task.family)) return false;
    seen.add(task.family);
    return true;
  }).length;
}
