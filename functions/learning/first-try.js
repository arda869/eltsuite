// The first try at a task a learner does again. Its score is kept when they start again, with the answers it is from, so
// that a right answer put right later (remark.js) changes it too. Work that was already done again before this was kept
// has no first try, and none is made up for it.
import { isMarkedByHand } from './question-core.js';

/** What to keep of the first try when a checked answer is opened again, or null when it isn't known. */
export function firstTry(answer, questions) {
  if (answer.first) return answer.first;
  if (answer.attempts !== 1) return null;
  const given = { ...(answer.responses ?? {}), ...(answer.checkedResponses ?? {}) };
  const responses = Object.fromEntries(questions.flatMap(q => (!isMarkedByHand(q) && given[q.id] != null ? [[q.id, given[q.id]]] : [])));
  return { score: answer.score ?? 0, total: answer.total ?? 0, responses };
}

/** The first try marked again with the answer key as it is now, or null when its score stays. */
export function firstAgain(first, mark) {
  if (!first?.responses) return null;
  const { score, total } = mark(first.responses);
  return score === first.score && total === first.total ? null : { ...first, score, total };
}
