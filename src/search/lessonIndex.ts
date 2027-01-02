import { useCallback, useEffect, useRef } from 'react';
import { doc, getDoc, getDocs, orderBy, query, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bodyRef, fileLessonOf, lessonBase, tasksCol, type Task } from '../lib/tasks';
import { kvGet, kvSet } from './kv';
import { lessonWords, sameWords, type TaskWords } from './lessonWords';

// The words of each lesson are kept beside its plan (private/words), where only its teachers may look: a learner may open
// neither a class lesson's private part nor a lesson file's. `searchAt` on the lesson says when they last changed, so a
// browser fetches them again only then. They are written by the lesson's page as it is edited. A lesson made before this
// gets them when it is next opened, or from Search itself, a few a day (fillSome).

type Place = { classId: string; itemId: string };
const wordsRef = ({ classId, itemId }: Place) => doc(db, ...lessonBase(classId, itemId), 'private', 'words');
const lessonRef = ({ classId, itemId }: Place) => { const file = fileLessonOf(classId); return file ? doc(db, 'sharedDocs', file) : doc(db, 'classes', classId, 'items', itemId); };

export async function writeWords(at: Place, tasks: TaskWords[]) {
  // A lesson with nothing in it keeps nothing, so an empty file made a moment ago still goes by itself (tidyFile).
  // One write, so a lesson that has just been deleted, here or by somebody else, leaves no words behind.
  const both = writeBatch(db), now = Date.now();
  if (tasks.length) both.set(wordsRef(at), { tasks, at: now }); else both.delete(wordsRef(at));
  both.update(lessonRef(at), { searchAt: now });
  await both.commit();
}

const SETTLED = 4000, APART = 60_000;
/** On the lesson's page. Gives back what to call when a change is saved. `indexed`: when its words were last kept, 0 for
 *  never, undefined while that isn't known. */
export function useLessonWords(at: Place, tasks: Task[], ready: boolean, mayWrite: boolean, indexed: number | undefined): () => void {
  const now = useRef({ tasks, ready }), kept = useRef<TaskWords[] | null>(null), changed = useRef(() => {});
  now.current = { tasks, ready: ready && !tasks.some((t) => t.restricted && !t.content) };
  const { classId, itemId } = at;
  useEffect(() => { kept.current = null; }, [classId, itemId]);
  useEffect(() => {
    if (!classId || !itemId || !mayWrite) return;
    let timer = 0, last = 0, due = false;
    const save = () => {
      window.clearTimeout(timer); timer = 0;
      if (!due || !now.current.ready) return;
      due = false; last = Date.now();
      const words = lessonWords(now.current.tasks);
      if (sameWords(kept.current, words)) return;
      kept.current = words;
      void writeWords({ classId, itemId }, words).catch(() => { kept.current = null; });
    };
    changed.current = () => { due = true; window.clearTimeout(timer); timer = window.setTimeout(save, Math.max(SETTLED, last + APART - Date.now())); };
    window.addEventListener('pagehide', save);
    return () => { window.removeEventListener('pagehide', save); save(); changed.current = () => {}; };
  }, [classId, itemId, mayWrite]);
  // One from before this, now that it is here anyway: nothing more is read for it.
  useEffect(() => { if (ready && mayWrite && indexed === 0 && !kept.current && lessonWords(now.current.tasks).length) changed.current(); }, [ready, mayWrite, indexed, classId, itemId]);
  return useCallback(() => changed.current(), []);
}

// ------------------------------------------------------------------ for Search
/** A lesson Search knows. `said`: its `searchAt`. `at`: when it was last changed, as far as anybody knows. */
export type Lesson = Place & { key: string; said: number; at: number };
type Kept = { u: number; tasks: TaskWords[] };
const keyOf = (l: Lesson) => `l:${l.classId}:${l.itemId}`;
const mark = (l: Lesson) => l.said || -l.at; // below nothing: read from the lesson itself

/** Its words: from this browser, or one read when they are new. null: nobody has written them yet. */
export async function wordsOfLesson(l: Lesson): Promise<TaskWords[] | null> {
  const had = await kvGet<Kept>(keyOf(l));
  if (had?.u === mark(l)) return had.tasks;
  if (!l.said) return null;
  const s = await getDoc(wordsRef(l));
  // Said to be there and isn't: a copy of a lesson, or its words are gone. It is filled in like an older one.
  if (!s.exists()) return null;
  const tasks = (s.get('tasks') ?? []) as TaskWords[];
  void kvSet(keyOf(l), { u: mark(l), tasks } satisfies Kept);
  return tasks;
}

/** At most this many older lessons a day on one device, at one read for each of their tasks. */
export const FILL_A_DAY = 20;
/** Writes the words of lessons that have none, the newest first, one at a time. Each is given to `got` as it comes. */
export async function fillSome(uid: string, lessons: Lesson[], got: (l: Lesson, tasks: TaskWords[]) => void, going: () => boolean) {
  const key = `lw:${uid}`, today = new Date().toDateString(), was = await kvGet<{ day: string; n: number }>(key);
  let n = was?.day === today ? was.n : 0;
  for (const l of [...lessons].sort((a, b) => b.at - a.at)) {
    if (n >= FILL_A_DAY || !going()) return;
    await kvSet(key, { day: today, n: ++n });
    try {
      const rows = (await getDocs(query(tasksCol(l.classId, l.itemId), orderBy('order')))).docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }));
      for (const t of rows) if (t.restricted) t.content = (await getDoc(bodyRef(l.classId, l.itemId, t.id))).data()?.content ?? null;
      const tasks = lessonWords(rows);
      got(l, tasks);
      // Somebody who can only look at a lesson doesn't write in it: its words stay in this browser.
      await kvSet(keyOf(l), { u: mark(l), tasks } satisfies Kept);
      if (tasks.length) await writeWords(l, tasks).catch(() => {});
    } catch { /* this one another day */ }
    await new Promise((r) => window.setTimeout(r, 300));
  }
}
