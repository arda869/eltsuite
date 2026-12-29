import { collection, getDocs, query, where } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from './firebase';
import { taskStep } from './lessonUndo';
import { replaceInTask, type Find, type FindTask, type Spot } from './lessonFind';
import { mergeKey } from './questions';
import { listenForRemarks } from './remarked';
import { readKnown, saveTogether, type Known } from './saveTogether';
import { cachedKey, fileLessonOf, loadKey } from './tasks';
import type { Words } from './taskMerge';

/** A task's content with its answers in it, as the editor has it. */
export const wholeContent = async (classId: string, itemId: string, t: { id: string; content: JSONContent }): Promise<JSONContent> => mergeKey(t.content, cachedKey(classId, itemId, t.id) ?? await loadKey(classId, itemId, t.id));

type Row = { id: string; title: string; instructions?: string; instrDoc?: JSONContent | null; content?: JSONContent | null; kind?: string };
/** Every task's words, the open one as it is on the screen. `missed`: some couldn't be read. */
export async function wholeLesson(classId: string, itemId: string, tasks: Row[], open: { id: string; words: Words } | null): Promise<{ list: FindTask[]; missed: boolean }> {
  let missed = false;
  const list = await Promise.all(tasks.map(async (t): Promise<FindTask> => {
    if (open?.id === t.id) return open;
    let content: JSONContent = { type: 'doc', content: [] };
    if (t.content && t.kind !== 'section') try { content = await wholeContent(classId, itemId, { id: t.id, content: t.content }); } catch { missed = true; }
    return { id: t.id, words: { title: t.title ?? '', instructions: t.instructions ?? '', instrDoc: t.instrDoc ?? null, content } };
  }));
  return { list, missed };
}

/** The tasks of a lesson learners have already answered. */
export async function answeredTasks(classId: string, itemId: string): Promise<Set<string>> {
  if (fileLessonOf(classId)) return new Set();
  const s = await getDocs(query(collection(db, 'classes', classId, 'answers'), where('itemId', '==', itemId)));
  return new Set(s.docs.filter((d) => Object.keys(d.data().responses ?? {}).length || d.data().checked).map((d) => d.data().taskId as string));
}

export type Replaced = { done: number; /** Left as they were: a question would have lost its answer. */ kept: number; /** Tasks changed. */ tasks: string[]; /** Tasks with right answers that changed. */ keys: string[]; /** It stopped before the end. */ stopped: boolean; back?: () => Promise<void> };
/** Replaces in the tasks given, one save each, and one step for Undo. Each task is read as it is now, so a colleague's
 *  changes stay; learners' work is marked again where a right answer changed, as after any other edit. */
export async function replaceInLesson(l: { classId: string; itemId: string; by: string; norm: (c: JSONContent) => JSONContent; /** Around Undo: what is being written is saved first, and the open task is read again. */ before: () => Promise<boolean>; after: () => void }, f: Find, to: string, spots: Spot[], all: boolean): Promise<Replaced> {
  const out: Replaced = { done: 0, kept: 0, tasks: [], keys: [], stopped: false };
  const steps: { id: string; was: Words; now: Known }[] = [];
  for (const id of [...new Set(spots.map((s) => s.taskId))]) {
    try {
      const known = await readKnown(l.classId, l.itemId, id);
      if (!known) continue;
      const r = replaceInTask({ id, words: known.words }, f, to, all ? undefined : spots);
      out.kept += r.kept;
      if (!r.done) continue;
      const saved = await saveTogether(l.classId, l.itemId, id, r.words, known, l.by, l.norm, true);
      if (saved.clash) throw new Error('changed meanwhile');
      out.done += r.done; out.tasks.push(id); steps.push({ id, was: known.words, now: saved.known });
      if (saved.keyChanged) { out.keys.push(id); listenForRemarks(l.classId, l.itemId, id); }
    } catch (e) { console.error(e); out.stopped = true; break; }
  }
  if (steps.length) out.back = taskStep(l.classId, l.itemId, `Undo replacing ${out.done === 1 ? '1 match' : `${out.done} matches`}`, async () => {
    if (!(await l.before())) throw new Error('unsaved');
    // Back to the words before, with anything written since still there.
    for (const s of [...steps]) {
      const saved = await saveTogether(l.classId, l.itemId, s.id, s.was, s.now, l.by, l.norm, true);
      if (saved.clash) throw new Error('changed meanwhile');
      if (saved.keyChanged) listenForRemarks(l.classId, l.itemId, s.id);
      steps.splice(steps.indexOf(s), 1);
    }
    l.after();
  });
  return out;
}
/** What was done, for the Find window. */
export function replacedSaid(r: Replaced, answered: number): string {
  const n = (k: number) => (k === 1 ? '1 match' : `${k} matches`);
  return [
    r.done ? `${n(r.done)} replaced${r.tasks.length > 1 ? ` in ${r.tasks.length} tasks` : ''}. You can undo this.` : r.stopped ? '' : 'Nothing was replaced.',
    r.kept ? r.kept === 1 ? '1 match wasn’t changed, because the question would have no answer.' : `${r.kept} matches weren’t changed, because the questions would have no answers.` : '',
    answered ? `Learners have already answered ${answered === 1 ? '1 task' : `${answered} tasks`} whose right answers changed. The learners’ work is marked again.` : '',
    r.stopped ? `We couldn’t change ${r.done ? 'the rest' : 'the lesson'}. Check your connection and try again. Nothing was lost.` : '',
  ].filter(Boolean).join(' ');
}
