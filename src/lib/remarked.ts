import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import { showToast } from '../components/Window';
import { db } from './firebase';
import { fileLessonOf } from './tasks';
import { tr } from './terms';

// A teacher put a right answer right after learners had checked. The server marks their work again once the changes stop
// (functions/learning/remark.js) and leaves word beside the lesson. The teacher who made the change hears it once,
// wherever in ELT Suite they are by then. If no score changed there is no word, and nothing is said.

type Note = { changed: number; exam?: 'private' | 'released' | null; at?: Timestamp | null };
const LISTEN = 60_000;
let open: { at: string; tasks: Set<string>; off: () => void; until: number } | null = null;

export function remarkedSaid({ changed, exam }: Pick<Note, 'changed' | 'exam'>): string {
  const what = tr(changed === 1 ? '1 learner’s score changed.' : `${changed} learners’ scores changed.`);
  const them = changed === 1 ? 'They' : tr('Learners');
  return exam === 'released' ? `${what} You’ve released the results, so they can see the new ${changed === 1 ? 'score' : 'scores'}.`
    : exam === 'private' ? `${what} ${them} see ${changed === 1 ? 'it' : 'them'} when you release the results.` : what;
}

/** This page has just saved a task with other right answers. */
export function listenForRemarks(classId: string, itemId: string, taskId: string) {
  if (fileLessonOf(classId)) return;
  const at = `${classId}/${itemId}`;
  if (open?.at !== at) {
    open?.off();
    const heard = new Map<string, number>();
    let first = true;
    const off = onSnapshot(doc(db, 'classes', classId, 'items', itemId, 'private', 'remarked'), (s) => {
      for (const [id, note] of Object.entries((s.data()?.tasks ?? {}) as Record<string, Note>)) {
        const when = note.at?.toMillis?.() ?? 0, new_ = when > (heard.get(id) ?? 0);
        heard.set(id, when);
        if (new_ && !first && note.changed && open?.tasks.has(id)) showToast(remarkedSaid(note));
      }
      first = false;
    }, () => {});
    open = { at, tasks: new Set(), off, until: 0 };
  }
  const now = open!;
  now.tasks.add(taskId);
  window.clearTimeout(now.until);
  now.until = window.setTimeout(() => { now.off(); if (open === now) open = null; }, LISTEN);
}
