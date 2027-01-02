import { collection, doc, getDocs, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { normalise, normaliseKeepCase, type AnswerKey } from './questions';
import { keyRef, newSave, taskRef, type AnswerDoc } from './tasks';

// A learner’s answer that is right too: the teacher adds it to the gap’s right answers from Reports or from marking, without
// opening the lesson. The server then marks everyone’s work again, as it does when the answers are changed in the lesson
// (functions/learning/remark.js). It is kept apart (`also`), so the answer key never shows a learner's spelling as right.

/** One gap of one task. The same question can be in several versions of a task. */
export type GapAt = { taskId: string; qid: string };

async function change(classId: string, itemId: string, { taskId, qid }: GapAt, answer: string, next: (answers: string[], read: (s: string) => string) => string[] | null): Promise<boolean> {
  return runTransaction(db, async (tx) => {
    const ref = keyRef(classId, itemId, taskId), entry = ((await tx.get(ref)).data() as AnswerKey | undefined)?.[qid];
    const answers = entry?.kind === 'gap' ? next(entry.answers, entry.cs ? normaliseKeepCase : normalise) : null;
    if (!answers) return false;
    const was = entry?.kind === 'gap' ? entry.also ?? [] : [];
    tx.update(ref, { [`${qid}.answers`]: answers, [`${qid}.also`]: [...was.filter((x) => x !== answer && answers.includes(x)), ...(answers.includes(answer) ? [answer] : [])] });
    // The scores are old ones from this moment, until the server has marked the work again (markingAgain.ts).
    tx.update(doc(db, 'classes', classId, 'items', itemId), { [`remarking.${taskId}`]: { at: serverTimestamp(), asked: true } });
    // A page that has the task open sees that it was saved elsewhere, and keeps both (saveTogether.ts).
    tx.update(taskRef(classId, itemId, taskId), { save: newSave(), updatedAt: serverTimestamp() });
    return true;
  });
}

/** Adds the answer. `learners`: how many wrote it. `undo`: takes it out again. `added`: false when it was there already. */
export async function acceptAnswer(classId: string, itemId: string, places: GapAt[], text: string): Promise<{ added: boolean; learners: number; undo: () => Promise<void> }> {
  const answer = text.trim(), done: GapAt[] = [], who = new Set<string>();
  const undo = async () => { for (const at of done) await change(classId, itemId, at, answer, (answers) => (answers.includes(answer) ? answers.filter((x) => x !== answer) : null)); };
  try {
    for (const at of places) if (await change(classId, itemId, at, answer, (answers, read) => (answers.some((x) => read(x) === read(answer)) ? null : [...answers, answer]))) done.push(at);
  } catch (e) { await undo().catch(() => {}); throw e; }
  for (const { taskId, qid } of done) {
    const wrote = await getDocs(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', taskId))).catch(() => null);
    wrote?.docs.forEach((d) => { const a = d.data() as AnswerDoc; if (normalise(String(a.responses?.[qid] ?? '')) === normalise(answer)) who.add(a.learnerUid); });
  }
  return { added: done.length > 0, learners: who.size, undo };
}
