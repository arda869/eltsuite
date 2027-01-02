import { doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { showUndo } from '../components/UndoToast';
import { ask, tell } from './ask';
import { updateItem, updateTopic, type ClassDoc, type Item, type Topic } from './classes';
import { learnersOpenIt, modeOfItem } from './lessonMode';
import { mayClose } from './closingExam';
import { hideNames } from './sessions';
import { taskRef, tasksCol } from './tasks';

// Showing a lesson to learners, and hiding it again: the class's list and the lesson's own bar do it the same way.

/** A lesson's tasks as learners count them: no headings, and a task's versions are one task. */
const mains = async (classId: string, itemId: string) => (await getDocs(tasksCol(classId, itemId))).docs.filter((d) => d.data().kind !== 'section' && !(d.data().family && d.data().family !== d.id));
/** Shows tasks or hides them, in one write, and counts again what learners see. */
export async function setHidden(classId: string, itemId: string, ids: string[], hidden: boolean) {
  const shown = (await mains(classId, itemId)).filter((d) => (ids.includes(d.id) ? !hidden : !d.data().hidden)).length, b = writeBatch(db);
  ids.forEach((id) => b.update(taskRef(classId, itemId, id), { hidden }));
  b.update(doc(db, 'classes', classId, 'items', itemId), { taskCount: shown });
  await b.commit();
}

export async function setSeen(c: Pick<ClassDoc, 'id' | 'name'>, item: Item, hidden: boolean) {
  if (hidden && !(await mayClose(c.id, [item], 'Hide'))) return;
  const put = async (h: boolean) => { await updateItem(c.id, item.id, { hidden: h }); if (h) await hideNames(c, item).catch((e) => console.error(e)); };
  const back = () => put(!hidden), said = !hidden && !learnersOpenIt(modeOfItem(item)) ? `Learners see the title of “${item.title}”. It’s on paper, so they can’t open it.` : `“${item.title}” is ${hidden ? 'hidden from learners' : 'shown to learners'}.`;
  try { await put(hidden); } catch { return void tell(`We couldn’t ${hidden ? 'hide' : 'show'} “${item.title}”. Check your connection and try again.`); }
  // Showing a lesson doesn't show a task hidden on its own (an import waits like this): say so, and offer it.
  const ids = hidden || item.type === 'material' ? [] : await mains(c.id, item.id).then((all) => all.filter((d) => d.data().hidden).map((d) => d.id), () => [] as string[]), one = ids.length === 1;
  if (!ids.length) return showUndo(said, back);
  const too = () => void setHidden(c.id, item.id, ids, false).then(() => showUndo(one ? 'The task is shown to learners too.' : `The ${ids.length} tasks are shown to learners too.`, () => setHidden(c.id, item.id, ids, true)),
    () => void tell(`We couldn’t show the ${one ? 'task' : 'tasks'}. Check your connection and try again.`));
  showUndo(`${said} ${one ? '1 task in this lesson is' : `${ids.length} tasks in this lesson are`} still hidden.`, back, false, { act: one ? 'Show the task too' : 'Show the tasks too', run: too });
}

/** From the lesson's bar, where a button is easily pressed: an exam and a hidden topic ask first. */
export async function pressSeen(c: Pick<ClassDoc, 'id' | 'name'>, item: Item, topic?: Topic) {
  if (topic?.hidden) {
    if (!(await ask(`This lesson is in the topic “${topic.name}”, which is hidden. Show the topic to learners? They’ll see its other lessons too, unless a lesson is hidden itself.`, { ok: 'Show the topic' }))) return;
    return updateTopic(c.id, topic.id, { hidden: false }).then(() => showUndo(`The topic “${topic.name}” is shown to learners.`, () => updateTopic(c.id, topic.id, { hidden: true })), () => void tell('We couldn’t show the topic. Check your connection and try again.'));
  }
  if (item.hidden && item.type === 'exam' && !(await ask(`Show “${item.title}” to learners? They can open it as soon as you show it.`, { ok: 'Show it' }))) return;
  return setSeen(c, item, !item.hidden);
}
