// The writing in a class that waits to be marked, as a list a teacher can go through.
import type { Item } from './classes';
import type { Learner } from './learners';
import type { AnswerDoc } from './tasks';
import { shortName } from './shortNames';
import { answerNeeds, EXAM_MARKER, groupKey, groupWork } from './needs';

/** `group`: work a group handed in together. It is marked once, for all of them. */
export type Piece = { item: Item; learner: Learner; taskId: string; answer: AnswerDoc; again: boolean; group?: Group };
export type Group = { name: string; people: Learner[] };

/** The group whose work this is, when more than one learner has it. */
export function groupOf(answers: AnswerDoc[], answer: AnswerDoc, learners: Learner[]): Group | undefined {
  const uids = groupWork(answers, answer).map((a) => a.learnerUid), people = learners.filter((l) => l.authUid && uids.includes(l.authUid)).sort((a, b) => a.displayName.localeCompare(b.displayName));
  return people.length > 1 ? { name: answer.shared?.name || 'Group', people } : undefined;
}
export const namesOf = (g: Group) => { const all = g.people.map((l) => l.displayName); return all.map((n) => shortName(n, all)).join(', '); };
export const pieceName = (p: Pick<Piece, 'learner' | 'group'>) => p.group?.name ?? p.learner.displayName;

/** What can be marked in this window: writing to read and corrections sent back, in the order of the lessons. */
export function piecesToMark(answers: AnswerDoc[], items: Item[], learners: Learner[]): Piece[] {
  const itemOf = new Map(items.map((i) => [i.id, i])), who = new Map(learners.map((l) => [l.authUid, l]));
  const taken = new Set<string>();
  return answers.flatMap((answer) => {
    const item = itemOf.get(answer.itemId), learner = who.get(answer.learnerUid);
    if (!item || !learner || answer.taskId === EXAM_MARKER) return [];
    const need = answerNeeds(answer, item);
    if (!need.mark && !need.corrections) return [];
    const group = need.mark ? groupOf(answers, answer, learners) : undefined, key = group && groupKey(answer);
    if (key) { if (taken.has(key)) return []; taken.add(key); }
    return [{ item, learner, taskId: answer.taskId, answer, again: !need.mark, ...(group ? { group } : {}) }];
  }).sort((a, b) => a.item.order - b.item.order || a.taskId.localeCompare(b.taskId) || pieceName(a).localeCompare(pieceName(b), undefined, { numeric: true }));
}

/** What a learner has handed in or written in one lesson, to read: the oldest first. */
export const answersToRead = (answers: AnswerDoc[], item: Item, learner: Learner): Piece[] =>
  answers.filter((a) => a.itemId === item.id && a.learnerUid === learner.authUid && a.taskId !== EXAM_MARKER && !a.survey && (a.checked || Object.keys(a.responses ?? {}).length > 0))
    .sort((a, b) => (a.submittedAt ?? 0) - (b.submittedAt ?? 0) || a.taskId.localeCompare(b.taskId)).map((answer) => ({ item, learner, taskId: answer.taskId, answer, again: false }));
export const pieceId = (p: Pick<Piece, 'learner' | 'taskId'>) => `${p.taskId}_${p.learner.authUid}`;
/** Pieces in the order of the lesson's tasks. One whose task isn't in the lesson any more comes last. */
export function inOrder<T extends Pick<Piece, 'taskId'>>(list: T[], taskIds: string[]): T[] {
  const at = (p: T) => { const i = taskIds.indexOf(p.taskId); return i < 0 ? taskIds.length : i; };
  return [...list].sort((a, b) => at(a) - at(b));
}
