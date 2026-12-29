import { ask } from './ask';
import type { Item } from './classes';
import { GROUP_ONE, groupOf } from './itemKind';
import { hasNotes } from './privateNotes';

/** Asks before a lesson (or a practice, exam or set of cards) is deleted, the same from the class and from the lesson. The
 *  server takes everything that goes with it (functions/learning/lesson-deleted.js), every teacher's notes too. Only your
 *  own can be named here: a colleague's are theirs to know about. */
export async function askDelete(classId: string, item: Pick<Item, 'id' | 'title' | 'type'>, uid?: string) {
  const cards = item.type === 'flashcards', notes = uid ? await hasNotes(classId, item.id, uid) : false;
  const mine = notes === true ? 'your notes to yourself' : notes === null ? 'any notes to yourself' : '';
  const goes = cards ? (mine ? `Your learners’ work on these cards and ${mine}` : 'Your learners’ work on these cards') : mine ? `The tasks, your learners’ answers and ${mine}` : 'The tasks and your learners’ answers';
  return ask(`Delete “${item.title}”? ${goes} will be deleted too. You can’t undo this.`, { ok: item.type === 'lesson' ? 'Delete lesson' : `Delete ${GROUP_ONE[groupOf(item.type)].toLowerCase()}` });
}
