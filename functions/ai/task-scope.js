// What is one task, and what is a part of one. The same rule for making tasks and for importing them, in our own words,
// and the plain code that joins two tasks or starts a new one at a part (the teacher does that in the import
// window; no AI). It has no dependencies, because the browser uses it as well.
import { fixedText } from './cached-text.js';

/** The most tasks made in one go, and the most brought into a lesson in one go (a whole lesson has its own import). */
export const MOST_MADE = 4, MOST_IMPORTED = 6;

export const TASK_AND_PARTS = `WHAT IS A TASK AND WHAT IS A PART
A task has one aim (understand a text, notice and practise one language point, learn or practise a set of words, work on a sound, prepare and speak, plan and write) and usually one thing it works on: a text, a recording, a picture or a set of words.
Its parts are the steps learners take towards that same aim with that same thing: get ready or predict, get the main idea, find details, compare, say what they think. A part is one learner action with one short instruction, in its own subTask. Usually two to five parts, up to seven for writing step by step. A task with one action has no parts.
A new task starts when the aim or the skill changes, even if the topic or the text stays the same: work on grammar in sentences from a reading is a new task. It also starts when a new text or recording begins a new cycle. Checking answers, comparing in pairs, listening again or a quick opinion about the text just read is not a new task.
Never separate a text or recording from the questions about it. A task usually takes 8 to 20 minutes, and a set of short practice questions has about 5 to 10. If a task would pass seven parts, look for where the aim changes and start a new task there.`;
export const MAKING_TASKS = `
HOW MANY TASKS: input.howMany is the number of tasks to return. When it is null, return one task, unless the request asks for more or cannot be done with one aim; then use the rule above, and never more than four. Do not add a task to be thorough. Each task is complete in itself and has its own title, and they are in the order they are taught. Give a text or recording only to the task that works on it; a later task that needs a sentence from it repeats that sentence.`;
export const IMPORTING_TASKS = `
HOW MANY TASKS: the source decides. Keep its own numbering: each numbered or headed exercise is a task, and its lettered steps are its parts, in the same order, with nothing left out. Only when the source has no such marks, use the rule above.`;
fixedText(TASK_AND_PARTS, MAKING_TASKS, IMPORTING_TASKS);

// ------------------------------------------------------------------ joining and splitting

const list = v => (Array.isArray(v) ? v : []);
const words = v => (typeof v === 'string' ? v.trim() : '');
const inBody = ['structures', 'blocks', 'definitions', 'visuals', 'questions', 'inlineElements'];
const bodyOf = task => ({ input: task.input ?? '', ...Object.fromEntries(inBody.filter(name => name in task).map(name => [name, list(task[name])])) });
const emptyBody = task => ({ input: '', ...Object.fromEntries(inBody.filter(name => name in task).map(name => [name, []])) });
const says = task => !!words(task.input) || inBody.some(name => list(task[name]).length);
const lines = (...texts) => [...new Set(texts.map(words).filter(Boolean))].join('\n\n');
const PARTS = 12;

/** A task’s steps, each with its own instruction. What the task has above its parts, its instruction for all of them too, goes with the first of them. */
function partsOf(task) {
  const parts = list(task.subTasks);
  if (!parts.length) return [{ ...bodyOf(task), instructions: words(task.instructions) || words(task.title) }];
  const lead = words(task.instructions), all = lead && lead !== words(parts[0].instructions);
  if (!says(task) && !all) return parts;
  const above = bodyOf(task), [first, ...rest] = parts;
  const both = { ...first, ...(all ? { instructions: `${lead} ${words(first.instructions)}`.trim() } : {}), input: lines(above.input, first.input) };
  for (const name of inBody) if (name in first || name in above) both[name] = [...list(above[name]), ...list(first[name])];
  // Written text comes before blocks only when there are none: a block takes its place on the page.
  if (both.blocks?.length && words(both.input)) both.blocks = [...asBlocks(above), ...asBlocks(first)], both.input = '';
  return [both, ...rest];
}
const asBlocks = body => list(body.blocks).length ? list(body.blocks) : words(body.input) ? [{ kind: 'paragraph', title: '', text: words(body.input), items: [] }] : [];

/** Whether these two can be one task. */
export const canJoin = (first, second) => !!first && !!second && list(first.roles).length + list(second.roles).length === 0 && joinedParts(first, second) <= PARTS
  && list(first.mediaPlan).length + list(second.mediaPlan).length <= 2;
const joinedParts = (a, b) => Math.max(1, list(a.subTasks).length) + Math.max(1, list(b.subTasks).length);

/** Two tasks as one: the steps of the second follow the steps of the first. Every word and answer of both is kept. */
export function joinTasks(first, second) {
  if (!canJoin(first, second)) throw Error('These two tasks can’t be one task.');
  // A text above the first task’s parts stays above them, for all of its steps.
  const above = list(first.subTasks).length ? bodyOf(first) : emptyBody(first);
  return { ...first, ...above, instructions: list(first.subTasks).length ? words(first.instructions) : '', subTasks: [...(list(first.subTasks).length ? first.subTasks : partsOf(first)), ...partsOf(second)],
    format: first.format === 'listening' || second.format !== 'listening' ? first.format : 'listening',
    minutes: Math.min(180, (first.minutes ?? 1) + (second.minutes ?? 1)), mediaPlan: [...list(first.mediaPlan), ...list(second.mediaPlan)], versions: [],
    teacherOnlyInput: lines(first.teacherOnlyInput, second.teacherOnlyInput).slice(0, 2500), teacherNotes: lines(first.teacherNotes, second.teacherNotes).slice(0, 5000) || 'None.',
    support: lines(first.support, second.support).slice(0, 2500), challenge: lines(first.challenge, second.challenge).slice(0, 2500) };
}

/** Whether a new task can start at this part: there has to be something before it. */
export const canSplit = (task, part) => Number.isInteger(part) && part > 0 && part < list(task?.subTasks).length;

/** A new task from this part on, so nothing changes its place: `[the steps before it, the new task]`. */
export function splitTask(task, part) {
  if (!canSplit(task, part)) throw Error('A new task can’t start here.');
  const parts = list(task.subTasks), all = task.minutes ?? parts.length, share = Math.min(all - 1, Math.round(all * (parts.length - part) / parts.length)) || 1;
  // One step alone is not a part any more, unless the task has a text or a picture above it.
  const steps = (rest, above) => rest.length === 1 && !above ? { ...emptyBody(task), ...rest[0], subTasks: [] } : { subTasks: rest };
  const later = parts.slice(part);
  return [{ ...task, ...steps(parts.slice(0, part), says(task) || !!words(task.instructions)), versions: [], minutes: Math.max(1, all - share) },
    { ...task, ...emptyBody(task), instructions: '', ...steps(later, false), title: titleOf(later[0].instructions, task.title), format: formatOf(later[0]), minutes: share,
      mediaPlan: [], roles: [], versions: [], teacherOnlyInput: '', teacherNotes: 'None.', support: '', challenge: '' }];
}
const titleOf = (instruction, was) => { const first = words(instruction).split(/(?<=[.?!])\s/)[0].replace(/[.!]$/, ''); return first && first.length <= 60 ? first : words(was) || 'Task'; };
const formatOf = part => {
  const kinds = [...list(part.inlineElements).map(e => e.kind), ...list(part.questions).map(q => q.format)];
  const has = (...names) => names.some(name => kinds.includes(name));
  return has('writing') ? 'writing' : has('match', 'matching') ? 'matching' : has('order', 'ordering', 'pq-sentences', 'sentences') ? 'ordering' : has('radio', 'dropdown', 'multi', 'truefalse', 'notgiven', 'choice') ? 'choice'
    : has('gap', 'drop', 'wordform', 'lettergap', 'shortAnswer') ? 'gap' : has('pq-speaking', 'speaking', 'discussion') ? 'speaking' : 'reading';
};

/** The same, in a list of tasks. Every task keeps the name (stageId) its check was recorded under; a new one gets its own. */
export function joinInList(tasks, at) {
  if (at < 1 || at >= tasks.length) throw Error('There is no task before this one.');
  return [...tasks.slice(0, at - 1), joinTasks(tasks[at - 1], tasks[at]), ...tasks.slice(at + 1)];
}
export function splitInList(tasks, at, part) {
  if (!tasks[at]) throw Error('There is no task here.');
  const [first, own] = splitTask(tasks[at], part), names = new Set(tasks.map(t => t.stageId));
  let n = 1; while (names.has(`${first.stageId}-${n}`)) n++;
  return [...tasks.slice(0, at), first, { ...own, stageId: `${first.stageId}-${n}` }, ...tasks.slice(at + 1)];
}

/** What the teacher did in the import window, done again on the server to the tasks that were checked: `{ join: 1 }` joins
 *  the second task with the one before it, `{ split: [0, 2] }` starts a new task at the third part of the first. */
export function regroup(tasks, moves) {
  if (!Array.isArray(moves) || moves.length > 60) throw Error('Those tasks can’t be put together like that.');
  return moves.reduce((now, move) => move && Number.isInteger(move.join) ? joinInList(now, move.join) : splitInList(now, move?.split?.[0], move?.split?.[1]), tasks);
}
