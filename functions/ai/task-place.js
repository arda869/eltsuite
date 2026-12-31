// A task made where the teacher is, in the lesson itself (src/ai/inPlace). It has to come quickly, so only what is
// needed is read, and it asks for no picture or recording that would have to be prepared first.
import { fixedText } from './cached-text.js';

export const WITHOUT_MEDIA = '\nWITHOUT PICTURES OR RECORDINGS: The teacher sees this task being written and uses it at once. mediaPlan must be []. Never ask learners to listen to a recording or look at a picture that is not already in the task. Put any text learners need in the task itself.\nPLACE: sourceTasks are the tasks around this one, in the order of the lesson. It follows on from the ones before it and leads to the ones after it. Do not repeat what any of them does.';
fixedText(WITHOUT_MEDIA);

/** The three tasks before a place in the lesson and the two after it, as learners see them. The one at that place is empty. */
export function nearTasks(tasks, at) {
  const index = tasks.findIndex(t => t.id === at), i = index < 0 ? tasks.length : index;
  return [...tasks.slice(Math.max(0, i - 3), i), ...tasks.slice(i + 1, i + 3)].map(({ id, title, instructions, content }, n) => ({ id, title, instructions, content, where: n < Math.min(3, i) ? 'before' : 'after' }));
}
const kinds = ['media', 'inlineMedia', 'picture'];
export const usesMedia = node => !!node && (kinds.includes(node.type) || (node.content ?? []).some(usesMedia));
