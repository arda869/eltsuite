import { showUndo } from '../components/UndoToast';
import { ask, tell } from './ask';
import { updateItem, updateTopic, type ClassDoc, type Item, type Topic } from './classes';
import { mayClose } from './closingExam';
import { hideNames } from './sessions';

// Showing a lesson to learners, and hiding it again: the class's list and the lesson's own bar do it the same way.

export async function setSeen(c: Pick<ClassDoc, 'id' | 'name'>, item: Item, hidden: boolean) {
  if (hidden && !(await mayClose(c.id, [item], 'Hide'))) return;
  const put = async (h: boolean) => { await updateItem(c.id, item.id, { hidden: h }); if (h) await hideNames(c, item).catch((e) => console.error(e)); };
  await put(hidden).then(() => showUndo(`“${item.title}” is ${hidden ? 'hidden from learners' : 'shown to learners'}.`, () => put(!hidden)),
    () => void tell(`We couldn’t ${hidden ? 'hide' : 'show'} “${item.title}”. Check your connection and try again.`));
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
