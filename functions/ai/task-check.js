import { placeOf } from './feedback-check.js';

// The task comes first, whatever learners get back: is it long enough, and is each thing it asks for there? Words are
// counted here and never by AI. The teacher sees the whole check; the learner gets one plain sentence, or nothing.

export const countWords = t => String(t ?? '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
/** Under four fifths of what was asked is well short: it is never marked as if it were complete. */
export const SHORT = 0.8;
export function lengthOf(text, min) {
  const words = countWords(text), least = Math.max(0, Math.round(Number(min) || 0));
  return { words, min: least, state: !least || words >= least ? 'ok' : words < least * SHORT ? 'short' : 'under' };
}
/** How much a learner said, for a conversation of this many seconds. A person taking half of it says about 40 words a minute. */
export const talkLength = (turns, seconds) => lengthOf(turns.filter(t => t.role === 'learner').map(t => t.text).join(' '), Math.round((Number(seconds) || 0) / 60) * 12);

const s = (max, description) => ({ type: 'string', maxLength: max, description });
const obj = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
export const taskSchema = obj({
  parts: { type: 'array', maxItems: 8, items: obj({ asks: s(120, 'One thing the task asks for, in a few words.'), done: { type: 'string', enum: ['yes', 'partly', 'no'] }, quote: s(240, 'The learner’s own words that do it, word for word; empty when nothing does.') }) },
  tip: s(200, 'One plain sentence to the learner about the most important part that is missing or thin. Empty when every part is there.'),
});
export const taskInstructions = 'First check the task, before anything else, in task: list each thing it asks the learner to do as a part. When it asks for an opinion, a choice or a question, that is a part of its own. Say whether each is there, with the learner’s words that do it. Judge what is there, not how correct it is. The length has been counted for you in length: never count words yourself or say a number of words.';

const words = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** The check as it is kept. A part said to be there with nothing in the text to show for it is left for the teacher to look at. */
export function checkTask(value, find, length) {
  const parts = (Array.isArray(value?.parts) ? value.parts : []).slice(0, 8).map(p => {
    const asks = words(p?.asks, 120), quote = p?.done === 'no' ? '' : find(words(p?.quote, 240));
    return { asks, done: p?.done === 'no' ? 'no' : !quote ? 'look' : p.done === 'partly' ? 'partly' : 'yes', quote };
  }).filter(p => p.asks);
  const lacks = parts.some(p => p.done === 'no' || p.done === 'partly');
  return { parts, tip: lacks ? words(value?.tip, 200) : '', length };
}
/** The one sentence for the learner: first that it is short, then the part that is missing. */
export function taskTip(task, talk = false) {
  if (!task) return '';
  const { words: n, min, state } = task.length ?? {};
  if (state === 'short') return talk ? 'This was a short conversation. Say more in each answer next time.' : `Write more next time. The task asks for at least ${min} words, and you wrote ${n}.`;
  return task.tip || (state === 'under' && !talk ? `Write a little more next time. The task asks for at least ${min} words, and you wrote ${n}.` : '');
}
/** What to say beside a suggested mark when the text is well short; '' when it isn't. */
export const shortNote = (task, talk = false) => (task?.length?.state !== 'short' ? '' : talk ? `The learner said only ${task.length.words} words, so this isn’t marked as a complete conversation.` : `This has ${task.length.words} of the ${task.length.min} words asked for, so it isn’t marked as a complete text.`);
/** The most a criterion about the task itself can be given for a text that is well short: no more than its share of the length. */
export const shortCap = (max, task) => (task?.length?.state === 'short' ? Math.floor(max * task.length.words / task.length.min) : max);
export const findIn = texts => q => { for (const t of texts) { const at = q && placeOf(t, q); if (at) return at.quote; } return ''; };
