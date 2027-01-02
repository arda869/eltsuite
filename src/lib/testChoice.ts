import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { showUndo } from '../components/UndoToast';
import { ask, tell } from './ask';
import { updateItem, type Item } from './classes';
import { db } from './firebase';
import { examWord, isTest, newTest, NEW_SELF_PRACTICE } from './itemKind';
import { tr } from './terms';

// Test, under Checking in self-practice: one try, Start, a timer when there is a time limit, Hand in, and answers and
// marks kept back until the teacher releases them. It is stored as the older exams are (itemKind.ts), so every rule that
// protects an exam protects a test. It is chosen before learners begin, and stays once one of them has started.

const any = async (path: string, field: string, value: string, classId: string) =>
  !(await getDocs(query(collection(db, 'classes', classId, path), where(field, '==', value), limit(1)))).empty;
const begun = (classId: string, itemId: string) => any('examRuns', 'scope', `i_${itemId}`, classId);

/** Makes self-practice a test. Work done with the answers showing can't become a test's, so not once there is any. */
export async function makeTest(classId: string, item: Item): Promise<void> {
  if (await any('answers', 'itemId', item.id, classId))
    return void (await tell(tr(`Learners have already answered “${item.title}”, so it can’t become a test. Make a copy of it in Classes and turn on Test there. Their answers stay here.`)));
  await updateItem(classId, item.id, newTest());
}

/** Before a test becomes something else: true when nobody has started it. */
export async function mayStopTest(classId: string, item: Item): Promise<boolean> {
  if (!(await begun(classId, item.id))) return true;
  await tell(tr(`Learners have started “${item.title}”, so it stays a test. To use its tasks another way, make a copy.`));
  return false;
}
/** Before a task goes into a test somebody has started: a plain question, as it isn't the same test for everyone then. */
export async function mayAddTask(classId: string, itemId: string, known?: Item | null): Promise<boolean> {
  try {
    const item = known ?? ((await getDoc(doc(db, 'classes', classId, 'items', itemId))).data() as Item | undefined);
    if (item?.type !== 'exam' || !(await begun(classId, itemId))) return true;
    const word = examWord(item);
    return await ask(tr(`Learners have started “${item.title}”. If you add a task, it isn’t the same ${word} for everyone: learners who have handed it in don’t get the new task. Add it anyway?`), { ok: `Add it to the ${word}`, danger: true });
  } catch { return true; } // no connection: nothing can be added without one either
}
/** Off again: self-practice, as it was. */
export async function stopTest(classId: string, item: Item): Promise<void> {
  if (!isTest(item) || !(await mayStopTest(classId, item))) return;
  await updateItem(classId, item.id, { type: NEW_SELF_PRACTICE, exam: null, examReleased: false });
  if (item.exam?.minutes) showUndo(`“${item.title}” isn’t a test now.`, () => updateItem(classId, item.id, newTest(item.exam!.minutes)));
}
