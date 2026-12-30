import { ask } from './ask';
import type { Item } from './classes';
import { GROUP_ONE, groupOf, isAlone, kindNoun, toolOf } from './itemKind';
import { hasNotes } from './privateNotes';

/** Asks before a lesson (or a practice, exam or set of cards) is deleted, the same from the class and from the lesson. The
 *  server takes everything that goes with it (functions/learning/lesson-deleted.js), every teacher's notes too. Only your
 *  own can be named here: a colleague's are theirs to know about. */
export async function askDelete(classId: string, item: Pick<Item, 'id' | 'title' | 'type' | 'tool'>, uid?: string) {
  const cards = item.type === 'flashcards', notes = uid ? await hasNotes(classId, item.id, uid) : false;
  const mine = notes === true ? 'your notes to yourself' : notes === null ? 'any notes to yourself' : '';
  const game = toolOf(item) === 'minigame';
  const goes = game ? `Your learners’ scores${mine ? ` and ${mine}` : ''}` : cards ? (mine ? `Your learners’ work on these cards and ${mine}` : 'Your learners’ work on these cards') : `${toolOf(item) ? 'The task' : 'The tasks'}${mine ? `, your learners’ answers and ${mine}` : ' and your learners’ answers'}`;
  return ask(`Delete “${item.title}”? ${goes} will be deleted too. You can’t undo this.`, { ok: item.type === 'lesson' ? 'Delete lesson' : `Delete ${isAlone(item) ? kindNoun(item) : GROUP_ONE[groupOf(item.type)].toLowerCase()}` });
}
