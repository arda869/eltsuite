// The writing in a class that waits to be marked, as a list a teacher can go through.
import type { Item } from './classes';
import type { Learner } from './learners';
import type { AnswerDoc } from './tasks';
import { answerNeeds, EXAM_MARKER } from './needs';

export type Piece = { item: Item; learner: Learner; taskId: string; answer: AnswerDoc; again: boolean };

/** What can be marked in this window: writing to read and corrections sent back, in the order of the lessons. */
export function piecesToMark(answers: AnswerDoc[], items: Item[], learners: Learner[]): Piece[] {
  const itemOf = new Map(items.map((i) => [i.id, i])), who = new Map(learners.map((l) => [l.authUid, l]));
  return answers.flatMap((answer) => {
    const item = itemOf.get(answer.itemId), learner = who.get(answer.learnerUid);
    if (!item || !learner || answer.taskId === EXAM_MARKER) return [];
    const need = answerNeeds(answer, item);
    return need.mark || need.corrections ? [{ item, learner, taskId: answer.taskId, answer, again: !need.mark }] : [];
  }).sort((a, b) => a.item.order - b.item.order || a.taskId.localeCompare(b.taskId) || a.learner.displayName.localeCompare(b.learner.displayName));
}

export const pieceId = (p: Pick<Piece, 'learner' | 'taskId'>) => `${p.taskId}_${p.learner.authUid}`;
