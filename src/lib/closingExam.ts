import { collection, getDocs, query, where } from 'firebase/firestore';
import { ask } from './ask';
import type { Item } from './classes';
import { timeLeft, type ExamRun } from './exam';
import { db } from './firebase';
import type { Task } from './tasks';

export type Writing = { title: string; names: string[]; timed: boolean };

/** Who is writing an exam in these lessons now. `examsIn` gives the exam tasks of one lesson. */
export async function writingNow(items: Item[], runs: ExamRun[], examsIn: (itemId: string) => Promise<Task[]>, now?: number): Promise<Writing[]> {
  const out: Writing[] = [], tasks = runs.some((r) => r.scope.startsWith('t_'));
  const add = (scope: string, title: string, minutes: number | null) => {
    const mine = runs.filter((r) => r.scope === scope && !r.submittedMs && timeLeft(r, minutes, now) !== 0);
    if (mine.length) out.push({ title, names: mine.map((r) => r.name ?? ''), timed: !!minutes });
  };
  for (const i of items) {
    if (i.type === 'exam') add('i_' + i.id, i.title, i.exam?.minutes ?? null);
    else if (tasks) for (const t of await examsIn(i.id)) add('t_' + t.id, t.title || i.title, t.exam?.minutes ?? null);
  }
  return out;
}
export function closingWords(w: Writing[], what: 'Lock' | 'Hide') {
  const n = w.reduce((sum, x) => sum + x.names.length, 0), one = n === 1, timed = w.some((x) => x.timed), untimed = w.some((x) => !x.timed);
  return `${one ? w[0].names[0] || 'A learner' : `${n} learners`} ${one ? 'is' : 'are'} writing ${w.length === 1 ? `the exam “${w[0].title}”` : 'exams'} now. ${what} it anyway? They can’t go on while it’s closed. What they wrote is saved.${timed ? ' Their time keeps running, and when it ends the exam is handed in.' : ''}${untimed ? ` ${timed ? 'Without a time limit, they' : 'They'} can go on when you open it again.` : ''}`;
}
/** Before a lesson or a topic is closed: true, or the teacher's answer when learners are writing an exam in it now. */
export async function mayClose(classId: string, items: Item[], what: 'Lock' | 'Hide'): Promise<boolean> {
  try {
    const runs = (await getDocs(query(collection(db, 'classes', classId, 'examRuns'), where('submittedMs', '==', null)))).docs.map((d) => d.data() as ExamRun);
    if (!runs.length) return true;
    const w = await writingNow(items, runs, async (id) => (await getDocs(query(collection(db, 'classes', classId, 'items', id, 'tasks')))).docs.map((d) => ({ id: d.id, ...d.data() }) as Task).filter((t) => t.exam));
    return !w.length || ask(closingWords(w, what), { ok: what === 'Lock' ? 'Lock it' : 'Hide it', danger: true });
  } catch { return true; } // no connection: who is writing can't be known, and closing waits for one too
}
/** The same for one task: an exam of its own, or a part of an exam lesson. */
export async function mayCloseTask(classId: string, item: Item, task: Task, what: 'Lock' | 'Hide'): Promise<boolean> {
  if (item.type !== 'exam' && !task.exam) return true;
  try {
    const runs = (await getDocs(query(collection(db, 'classes', classId, 'examRuns'), where('submittedMs', '==', null)))).docs.map((d) => d.data() as ExamRun);
    const w = await writingNow([item], runs, async () => [task]);
    if (!w.length) return true;
    const words = item.type !== 'exam' ? closingWords(w, what) : `${w[0].names.length === 1 ? w[0].names[0] || 'A learner' : `${w[0].names.length} learners`} ${w[0].names.length === 1 ? 'is' : 'are'} writing this exam now. ${what} this task anyway? They can’t go on with it while it’s closed. What they wrote is saved.`;
    return ask(words, { ok: what === 'Lock' ? 'Lock it' : 'Hide it', danger: true });
  } catch { return true; }
}
