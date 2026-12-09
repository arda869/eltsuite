import { checkedKey, hasAnswer, taskQuestions } from './task-keys.js';

// An explicit review can narrow a generated draft, never expand it or replace an existing answer.
export function reviewedTaskAnswers(entries, review, tasks) {
  if (review === undefined) return entries;
  if (!Array.isArray(review) || !review.length || review.length > 100) throw Error('Choose at least one suggested answer to add.');
  const allowed = new Map(entries.map(entry => [entry.taskId + '/' + entry.questionId,entry]));
  const originals = new Map(tasks.map(task => [task.id,{task,questions:taskQuestions(task.content)}]));
  const seen = new Set();
  return review.map(entry => {
    if (!entry || typeof entry.taskId !== 'string' || typeof entry.questionId !== 'string') throw Error('Choose an answer from this draft.');
    const id = entry.taskId + '/' + entry.questionId;
    if (!allowed.has(id) || seen.has(id)) throw Error('An answer is duplicated or is not part of this draft.');
    seen.add(id);
    const source = originals.get(entry.taskId), question = source?.questions.get(entry.questionId);
    if (!question || hasAnswer(source.task.key?.[entry.questionId])) throw Error('That answer already exists or its question is unavailable.');
    return {...allowed.get(id),key:checkedKey(question,entry.key)};
  });
}

export function taskInsertionOrder(sequence, afterTaskId) {
  const ordered = [...sequence].sort((a,b) => a.order - b.order);
  if (!afterTaskId) return (ordered.at(-1)?.order ?? -1) + 1;
  const index = ordered.findIndex(task => task.id === afterTaskId);
  if (index < 0) throw Error('The selected task is no longer in this lesson. Choose a new position.');
  const here = ordered[index], next = ordered.slice(index+1).find(task => task.order > here.order);
  return next ? (here.order + next.order) / 2 : here.order + 1;
}

export function sameReviewedTask(left,right) {
  const normal = value => Array.isArray(value) ? value.map(normal) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key,normal(value[key])])) : value;
  return JSON.stringify(normal(left)) === JSON.stringify(normal(right));
}
