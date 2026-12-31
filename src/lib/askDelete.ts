import { getDoc } from 'firebase/firestore';
import { DELETE_AFTER_DAYS } from './deletion';
import { ask, tell } from './ask';
import type { Item } from './classes';
import { GROUP_ONE, groupOf, isAlone, isMaterial, kindNoun, toolOf } from './itemKind';
import { isLive, liveRef, type LiveState } from './live';
import { hasNotes } from './privateNotes';

/** Asks before a lesson (or a practice, exam or set of cards) is deleted, the same from the class and from the lesson. The
 *  server takes everything that goes with it (functions/learning/lesson-bin.js), every teacher's notes too. Only your
 *  own can be named here: a colleague's are theirs to know about. A lesson being taught stays: learners are in it. */
export async function askDelete(classId: string, item: Pick<Item, 'id' | 'title' | 'type' | 'tool' | 'exam'>, uid?: string) {
  const live = await getDoc(liveRef(classId)).then((s) => s.data() as LiveState | undefined, () => undefined);
  if (isLive(live) && live?.itemId === item.id) {
    await tell(`“${item.title}” is being taught now, so you can’t delete the lesson yet. Open the lesson and press End the lesson. Then you can delete the lesson.`);
    return false;
  }
  const thing = item.type === 'lesson' ? 'lesson' : isMaterial(item) || isAlone(item) ? kindNoun(item) : GROUP_ONE[groupOf(item)].toLowerCase();
  const kept = `You can restore the ${thing} for ${DELETE_AFTER_DAYS} days, from Recently deleted in this class. After that, we delete the ${thing} for good.`;
  if (isMaterial(item)) {
    const tool = toolOf(item);
    const what = tool === 'ask' ? 'Your learners’ answers will be deleted too.' : tool === 'survey' ? 'Learners can’t answer it from here any more. The survey and the answers it has stay in Surveys.' : tool === 'note' ? '' : tool === 'link' ? 'Learners won’t see the link any more.' : 'Learners can’t open it any more. Yours stays in My Files.';
    return ask(`Delete “${item.title}”? ${what ? what + ' ' : ''}${kept}`, { ok: `Delete ${thing}` });
  }
  const cards = item.type === 'flashcards', notes = uid ? await hasNotes(classId, item.id, uid) : false;
  const mine = notes === true ? 'your notes to yourself' : notes === null ? 'any notes to yourself' : '';
  const game = toolOf(item) === 'minigame';
  const goes = game ? `Your learners’ scores${mine ? ` and ${mine}` : ''}` : cards ? (mine ? `Your learners’ work on these cards and ${mine}` : 'Your learners’ work on these cards') : toolOf(item) === 'doc' ? `What your learners handed in${mine ? ` and ${mine}` : ''}` : `${toolOf(item) ? 'The task' : 'The tasks'}${mine ? `, your learners’ answers and ${mine}` : ' and your learners’ answers'}`;
  return ask(`Delete “${item.title}”? ${goes} will be deleted too.${toolOf(item) === 'doc' ? ' Your own document stays in My Files, and these learners can’t open it any more.' : ''} ${kept}`, { ok: `Delete ${thing}` });
}
