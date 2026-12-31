import { collection, getDocs, query, where } from 'firebase/firestore';
import { ask } from './ask';
import type { Item } from './classes';
import { timeLeft, type ExamRun } from './exam';
import { db } from './firebase';
import { examWord } from './itemKind';
import type { Task } from './tasks';

export type Writing = { title: string; names: string[]; timed: boolean; word?: 'test' | 'exam' };

/** Who is writing a test or an exam in these lessons now. `examsIn` gives the exam tasks of one lesson. */
export async function writingNow(items: Item[], runs: ExamRun[], examsIn: (itemId: string) => Promise<Task[]>, now?: number): Promise<Writing[]> {
  const out: Writing[] = [], tasks = runs.some((r) => r.scope.startsWith('t_'));
  const add = (scope: string, title: string, minutes: number | null, word: 'test' | 'exam') => {
    const mine = runs.filter((r) => r.scope === scope && !r.submittedMs && timeLeft(r, minutes, now) !== 0);
    if (mine.length) out.push({ title, names: mine.map((r) => r.name ?? ''), timed: !!minutes, word });
  };
  for (const i of items) {
    if (i.type === 'exam') add('i_' + i.id, i.title, i.exam?.minutes ?? null, examWord(i));
    else if (tasks) for (const t of await examsIn(i.id)) add('t_' + t.id, t.title || i.title, t.exam?.minutes ?? null, 'exam');
  }
  return out;
}
export function closingWords(w: Writing[], what: 'Lock' | 'Hide') {
  const n = w.reduce((sum, x) => sum + x.names.length, 0), one = n === 1, timed = w.some((x) => x.timed), untimed = w.some((x) => !x.timed), word = w.every((x) => x.word === 'test') ? 'test' : 'exam';
  return `${one ? w[0].names[0] || 'A learner' : `${n} learners`} ${one ? 'is' : 'are'} writing ${w.length === 1 ? `the ${word} “${w[0].title}”` : `${word}s`} now. ${what} it anyway? They can’t continue while it’s closed. Their answers are saved.${timed ? ` Their time keeps running. When it ends, their ${word} is handed in.` : ''}${untimed ? ` ${timed ? 'Without a time limit, they' : 'They'} can continue when you open it again.` : ''}`;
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
/** The same for tasks of one lesson: exams of their own, or parts of an exam lesson. Deleting them can't be put right by
 *  Undo alone either: the minutes learners lose are gone, and an exam handed in meanwhile is marked without them. */
export async function mayCloseTasks(classId: string, item: Item, tasks: Task[], what: 'Lock' | 'Hide' | 'Delete'): Promise<boolean> {
  const parts = tasks.filter((t) => t.kind !== 'section' && (item.type === 'exam' || t.exam));
  if (!parts.length) return true;
  try {
    const runs = (await getDocs(query(collection(db, 'classes', classId, 'examRuns'), where('submittedMs', '==', null)))).docs.map((d) => d.data() as ExamRun);
    const w = await writingNow([item], runs, async () => parts);
    if (!w.length) return true;
    const names = w.flatMap((x) => x.names), one = names.length === 1, who = `${one ? names[0] || 'A learner' : `${names.length} learners`} ${one ? 'is' : 'are'} writing`, several = parts.length > 1;
    const words = what === 'Delete' ? `${who} ${item.type === 'exam' ? `this ${examWord(item)}` : w.length === 1 ? `the exam “${w[0].title}”` : 'exams'} now. Delete ${several ? 'these tasks' : 'this task'} anyway? Undo restores their answers, but not the time they lose. ${examWord(item) === 'test' ? 'A test' : 'An exam'} handed in before then is marked without ${several ? 'those tasks' : 'that task'}.`
      : item.type !== 'exam' ? closingWords(w, what) : `${who} this ${examWord(item)} now. ${what} ${several ? 'these tasks' : 'this task'} anyway? They can’t continue while ${several ? 'the tasks are' : 'the task is'} closed. Their answers are saved.`;
    return ask(words, { ok: `${what} ${several ? 'them' : 'it'}`, danger: true });
  } catch { return true; }
}
