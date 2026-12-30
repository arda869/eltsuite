import { ask } from './ask';
import type { Item } from './classes';
import { GROUP_ONE, groupOf, isAlone, isMaterial, kindNoun, toolOf } from './itemKind';
import { hasNotes } from './privateNotes';

/** Asks before a lesson (or a practice, exam or set of cards) is deleted, the same from the class and from the lesson. The
 *  server takes everything that goes with it (functions/learning/lesson-deleted.js), every teacher's notes too. Only your
 *  own can be named here: a colleague's are theirs to know about. */
export async function askDelete(classId: string, item: Pick<Item, 'id' | 'title' | 'type' | 'tool'>, uid?: string) {
  if (isMaterial(item)) {
    const tool = toolOf(item);
    const what = tool === 'ask' ? 'Your learners’ answers will be deleted too.' : tool === 'survey' ? 'Learners won’t see it here any more. The survey and its answers stay in Surveys, and you close it there.' : tool === 'note' ? '' : tool === 'link' ? 'Learners won’t see the link any more.' : 'Learners can’t open it any more. Yours stays in My Files.';
    return ask(`Delete “${item.title}”? ${what ? what + ' ' : ''}You can’t undo this.`, { ok: `Delete ${kindNoun(item)}` });
  }
  const cards = item.type === 'flashcards', notes = uid ? await hasNotes(classId, item.id, uid) : false;
  const mine = notes === true ? 'your notes to yourself' : notes === null ? 'any notes to yourself' : '';
  const game = toolOf(item) === 'minigame';
  const goes = game ? `Your learners’ scores${mine ? ` and ${mine}` : ''}` : cards ? (mine ? `Your learners’ work on these cards and ${mine}` : 'Your learners’ work on these cards') : toolOf(item) === 'doc' ? `What your learners handed in${mine ? ` and ${mine}` : ''}` : `${toolOf(item) ? 'The task' : 'The tasks'}${mine ? `, your learners’ answers and ${mine}` : ' and your learners’ answers'}`;
  return ask(`Delete “${item.title}”? ${goes} will be deleted too.${toolOf(item) === 'doc' ? ' Your own document stays in My Files, and these learners can’t open it any more.' : ''} You can’t undo this.`, { ok: item.type === 'lesson' ? 'Delete lesson' : `Delete ${isAlone(item) ? kindNoun(item) : GROUP_ONE[groupOf(item.type)].toLowerCase()}` });
}
