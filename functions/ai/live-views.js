// How a job's reply becomes the page a teacher watches. A view names every part it shows, so nothing else in
// a reply (reasons, teacher-only scripts, answers, ids, our own working fields) can reach the page by accident.
//
// A page: { title, parts: [{ title, meta, instructions, content, key }] }. `content` is editor content, so the
// browser draws it with the same renderer as the finished task.
import { nativeTask, activityMainInstruction } from './activities.js';
import { IMPORT_TYPE_BY_KIND, defaultSchemaValue } from './import-types.js';
import { mergeKey } from './import-question-core.js';
import { checkedKey, taskQuestions } from './task-keys.js';

const text = (value, most = 12000) => typeof value === 'string' ? value.slice(0, most) : '';
const list = value => Array.isArray(value) ? value.filter(v => v !== undefined && v !== null) : [];
const under = (open, ...path) => !!open && path.every((step, i) => open[i] === step);

/** Only these names leave the server, whatever a view returns. */
export function cleanDraft(draft) {
  if (!draft || typeof draft !== 'object') return null;
  const parts = list(draft.parts).slice(0, 60).map(part => ({
    title: text(part.title, 300), ...(part.meta ? { meta: text(part.meta, 200) } : {}),
    ...(part.instructions ? { instructions: text(part.instructions, 3000) } : {}),
    ...(part.content ? { content: part.content } : {}), ...(part.key ? { key: part.key } : {}),
  }));
  return { title: text(draft.title, 300), ...(draft.look ? { look: text(draft.look, 20) } : {}), parts };
}

// ------------------------------------------------------------------ tasks

// A question that is still being written appears only when the part already there reads naturally.
const EARLY = ['gap', 'discussion', 'writing', 'shortAnswer', 'choice'];
function question(q, writing) {
  if (!q || !q.format || typeof q.prompt !== 'string' || !q.prompt) return null;
  if (writing && !EARLY.includes(q.format)) return null;
  // Gaps and choices are drawn from the sentence and options; the answer itself is never on the page.
  const prompt = writing && q.format === 'gap' ? q.prompt.replace(/_{1,2}$/, '') : q.prompt;
  return { format: q.format, acceptedAnswers: [], prompt, options: list(q.options).filter(o => typeof o === 'string' && o), answer: text(q.answer), explanation: '' };
}
// Kinds whose text can be read before it is finished.
const PROSE = ['text', 'boxedText', 'heading', 'quote'];
function element(e, writing) {
  const type = e && IMPORT_TYPE_BY_KIND.get(e.kind);
  if (!type || writing && !(PROSE.includes(e.kind) && text(e.data?.text))) return null;
  return { kind: e.kind, prompt: text(e.prompt), reason: '', feedback: '', example: e.example === true, needs: [], data: { ...defaultSchemaValue(type.dataSchema), ...e.data } };
}
function body(b, open) {
  const isOpen = (name, i) => under(open, name, i);
  const blocks = list(b.blocks).filter(x => x.kind && (text(x.text).trim() || list(x.items).some(Boolean))).map(x => {
    const items = list(x.items).filter(item => typeof item === 'string' && item);
    // A dialogue is drawn once two people have spoken.
    if (x.kind === 'dialogue') { const turns = items.filter(line => /^([^:\n]{1,60}):\s*(\S[\s\S]*)$/.test(line)); return turns.length > 1 ? { kind: x.kind, title: text(x.title), text: '', items: turns } : null; }
    return { kind: x.kind, title: text(x.title), text: text(x.text), items };
  }).filter(Boolean).filter(x => !['numberedList', 'bulletList'].includes(x.kind) || x.items.length);
  return {
    input: text(b.input), blocks, definitions: [], roles: [],
    structures: list(b.structures).filter((x, i) => !isOpen('structures', i) && list(x.items).length > 1),
    visuals: list(b.visuals).map((x, i) => ({ title: text(x.title), headers: list(x.headers), rows: list(x.rows).filter((row, r) => !(isOpen('visuals', i) && open[2] === 'rows' && open[3] === r) && list(row).length === list(x.headers).length) })).filter(x => x.headers.length && x.rows.length),
    questions: list(b.questions).map((q, i) => question(q, isOpen('questions', i))).filter(Boolean),
    inlineElements: list(b.inlineElements).map((e, i) => element(e, isOpen('inlineElements', i))).filter(Boolean),
  };
}
const drawn = node => ({ ...node, ...(node.content ? { content: node.content.map(drawn) } : {}) });

/** One task as far as it has been written. `open` is the path inside it that is being written now. */
export function taskPart(task, open = null, index = 0) {
  if (!task || typeof task !== 'object') return null;
  const subTasks = list(task.subTasks).map((part, i) => ({ instructions: text(part.instructions), ...body(part, under(open, 'subTasks', i) ? open.slice(2) : null) })).filter(part => part.instructions || part.input || part.blocks.length || part.questions.length);
  const safe = { title: text(task.title), format: text(task.format) || 'reading', stageId: '', minutes: 0, layout: task.layout, imageLayout: task.imageLayout, instructions: text(task.instructions), teacherNotes: '', teacherOnlyInput: '', support: '', challenge: '', preparedMedia: list(task.preparedMedia), ...body(task, open), subTasks };
  let native;
  const build = value => { const made = nativeTask(value, index); return mergeKey(made.content, Object.fromEntries(Object.entries(made.activities ?? {}).map(([id, node]) => [id, { kind: 'activity', node }]))); };
  // If one new part can't be drawn yet, the rest of the page still is.
  try { native = build(safe); } catch { native = build({ ...safe, structures: [], visuals: [], inlineElements: [], questions: [], subTasks: subTasks.map(part => ({ ...part, structures: [], visuals: [], inlineElements: [], questions: [] })) }); }
  return { title: safe.title, ...(Number.isInteger(task.minutes) && task.minutes > 0 ? { meta: `${task.minutes} ${task.minutes === 1 ? 'minute' : 'minutes'}` } : {}), instructions: activityMainInstruction(safe), content: drawn(native) };
}
/** The jobs that make tasks: { tasks: [...] }. */
export const tasksView = ({ lesson = false, kept = [] } = {}) => (value, open) => {
  const tasks = list(value.tasks);
  if (!tasks.some(task => text(task.title))) return null;
  const parts = tasks.map((task, i) => taskPart(task, under(open, 'tasks', i) ? open.slice(2) : null, i)).filter(Boolean);
  // Pictures and recordings that stay with the task stand where they will in the finished one.
  if (kept.length && parts[0]) parts[0] = { ...parts[0], content: { ...parts[0].content, content: [...kept, ...parts[0].content.content] } };
  return { title: lesson ? text(value.title) : '', parts, note: progressNote(open?.[0] === 'tasks' ? open[2] : '', tasks) };
};
// What is being written now, when it is something the page itself doesn’t show.
const BACKSTAGE = { teacherNotes: 'Adding your teacher’s notes.', mediaPlan: 'Choosing the pictures and sound.', support: 'Thinking about learners who need more help.', challenge: 'Adding something extra for fast finishers.', versions: 'Writing the other versions.' };
const progressNote = (field, tasks) => field === 'mediaPlan' && !list(tasks.at(-1)?.mediaPlan).length ? '' : BACKSTAGE[field] ?? '';

/** Two ideas to choose from: a title and why. */
export function ideasView(value) {
  const ideas = list(value.ideas).filter(idea => text(idea.title));
  return ideas.length ? { title: '', parts: ideas.map(idea => ({ title: text(idea.title), content: paragraphs(text(idea.reason)) })) } : null;
}
export const paragraphs = value => ({ type: 'doc', content: text(value, 60000).split('\n').filter(line => line.trim()).map(line => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })) });

/** An edit: the teacher’s own task, with each change made to it as soon as that change is complete. */
export const editView = task => Object.assign((value, open) => {
  const next = structuredClone({ title: task.title, instructions: task.instructions, content: task.content });
  list(value.changes).forEach((change, i) => {
    if (under(open, 'changes', i) || typeof change.after !== 'string' || !/^(title|instructions|content)(\/|$)/.test(change.path ?? '')) return;
    const steps = change.path.split('/'); let at = next;
    for (const step of steps.slice(0, -1)) { if (!at || typeof at !== 'object' || !Object.hasOwn(at, step)) return; at = at[step]; }
    if (at && at[steps.at(-1)] === change.before) at[steps.at(-1)] = change.after;
  });
  return { title: '', parts: [savedPart(next)], note: open?.[0] === 'answers' ? 'Checking the answers still fit.' : '' };
}, { edits: true });

/** Missing answers, filled in on the teacher’s own tasks. */
export const answersView = scope => (value, open) => {
  const entries = list(value.entries).filter((entry, i) => !under(open, 'entries', i));
  const parts = scope.map(task => {
    const questions = taskQuestions(task.content), key = {};
    for (const entry of entries) if (entry.taskId === task.id && questions.has(entry.questionId)) try { key[entry.questionId] = checkedKey(questions.get(entry.questionId), JSON.parse(entry.answerJson)); } catch { /* checked again when the job ends */ }
    return { ...savedPart(task), key };
  }).filter(part => Object.keys(part.key).length);
  return parts.length ? { title: '', parts } : null;
};

/** A saved task as a page, with its answers hidden: where an edit starts from. */
export const savedPart = task => ({ title: text(task.title), instructions: text(task.instructions), content: task.content });
