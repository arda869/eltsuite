import type { JSONContent } from '@tiptap/react';
import { askAiYes } from '../lib/aiYes';
import { liveCallable, LiveStopped, type LiveRun } from '../ai/live/run';
import type { TaskPage } from '../ai/inPlace/pages';
import type { Again, InPlaceWork, Proposed } from '../ai/inPlace/proposal';
import type { AnswerKey } from '../lib/questions';
import { applyFixes, type Fix } from '../../functions/ai/task-fixes.js';
import { directionOf, SUGGESTION_KINDS, type Suggestion } from '../../functions/ai/suggest-core.js';

// The jobs behind the line under a task and the suggestions in an empty one. Each is the same AI job as in the Tools
// menu (functions/ai/task-tools.js for a class's lesson, file-task-tools.js for one in My Files), asked for in the way
// each of the two is, and handed to src/ai/inPlace to be written in the task itself.

type Mode = 'finish' | 'answers' | 'check' | 'edit' | 'differentiate' | 'next';
type Entry = { questionId: string; reason?: string; key: Record<string, unknown> };
type Result = {
  help?: { from: TaskPage; to: TaskPage; fixes?: Fix[]; remarks?: Proposed['remarks'] };
  activity?: { title: string; instructions: string }; native?: { content: JSONContent; key: AnswerKey; notes: string; activities?: Record<string, JSONContent> };
  title?: string; instructions?: string; content?: JSONContent; key?: AnswerKey; notes?: string;
  entries?: Entry[]; issues?: string[];
};
type Reply = { status?: string; result?: Result; error?: string; applied?: boolean; taskId?: string };
const call = liveCallable<Record<string, unknown>, Reply>('lessonAssistant', { timeout: 420000 });
/** Where the task is. `file`: a lesson in My Files. */
export type Place = { classId: string; itemId: string; taskId: string; file: boolean; /** Saves what is on the screen, so our server reads it. */ save: () => Promise<boolean> };
export type Level = 'easier' | 'harder';

const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const where = (p: Place) => (p.file ? { fileId: p.itemId } : { classId: p.classId, itemId: p.itemId });
const lost = (e: unknown) => ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal'].includes((e as { code?: string })?.code ?? '');

/** Runs the job once, and looks it up when the connection was lost before its reply came. */
async function ask(live: LiveRun, p: Place, mode: Mode, data: Record<string, unknown>): Promise<{ result: Result; ref: string }> {
  // Nothing starts, and nothing is sent, for a teacher who hasn't agreed to use AI and says “Not now”.
  if (!(await askAiYes())) throw new LiveStopped();
  // The first thing they see is their own task being read, while it is saved.
  live.begin();
  if (!(await p.save())) throw new Error('This task has changes that aren’t saved yet. Check your connection and try again.');
  if (live.getSnapshot().state === 'idle') throw new LiveStopped();
  const ref = crypto.randomUUID(), body = p.file
    ? { action: 'fileTaskAiDraft', ...where(p), taskId: p.taskId, requestId: ref, mode, direction: '', variantLabel: 'Supported', ...data }
    : { action: 'taskTools', ...where(p), taskId: p.taskId, requestId: ref, mode, step: 'generate', scope: 'activity', minutes: 10, direction: '', ...data };
  const status = () => call({ action: p.file ? 'fileTaskAiStatus' : 'taskToolsStatus', ...where(p), requestId: ref }).then((r) => r.data);
  let reply: Reply;
  try { reply = (await live.run(call, body)).data; } catch (e) { if (!lost(e)) throw e; await wait(1500); reply = await status().catch(() => { throw e; }); }
  for (let i = 0; reply.status === 'running' && i < 90; i++) { await wait(2500); reply = await status(); }
  if (reply.status === 'failed' || !reply.result) throw new Error(reply.error || 'We couldn’t finish this. Your task is as you left it. Try again.');
  return { result: reply.result, ref };
}
/** The whole task in an answer: a class's lesson and a file each have their own shape for it. */
function pageOf(r: Result): TaskPage {
  if (r.native) return { title: r.activity?.title ?? '', instructions: r.activity?.instructions ?? '', ...r.native };
  if (r.content) return { title: r.title ?? '', instructions: r.instructions ?? '', content: r.content, key: r.key, notes: r.notes };
  throw new Error('We couldn’t finish this. Your task is as you left it. Try again.');
}
const more = (again: Again | null) => (again ? { direction: again.direction, basedOn: again.ref } : {});
const KEEP = { keep: 'Keep the changes', leave: 'Put the old task back' };
type Put = InPlaceWork['put'];

export function finishWork(p: Place, put: Put): InPlaceWork {
  return { ...KEEP, uses: 'taskEdit', doing: 'Finishing this task…', done: 'The rest of the task is written.', nothing: 'This task looks finished already.', words: { read: 'Reading how you started', write: 'Writing the rest' }, put,
    make: async (live, again) => { const { result, ref } = await ask(live, p, 'finish', more(again)); return { from: result.help!.from, to: result.help!.to, ref }; } };
}
export function keyWork(p: Place, now: () => TaskPage, put: Put): InPlaceWork {
  return { ...KEEP, uses: 'taskAnswers', doing: 'Making the answer key…', done: 'Every new answer is marked.', nothing: 'We didn’t find any answers to add.', words: { read: 'Reading the questions', write: 'Answering each question' }, put,
    make: async (live, again) => {
      const from = now(), { result, ref } = await ask(live, p, 'answers', more(again));
      return { from, to: { ...from, key: { ...from.key, ...Object.fromEntries((result.entries ?? []).map((e) => [e.questionId, e.key])) } as AnswerKey }, says: result.issues?.slice(0, 4), ref };
    } };
}
/** `clean`: it was read and there is nothing to correct, so it needn't be offered again for the same words. */
export function checkWork(p: Place, put: Put, clean: () => void): InPlaceWork {
  let base: TaskPage | null = null;
  return { ...KEEP, uses: 'taskEdit', doing: 'Checking this task…', done: 'The changes are marked.', nothing: 'We read this task through and found nothing to change.', words: { read: 'Reading it as a colleague would', write: 'Checking the words and the questions' }, put,
    make: async (live, again) => {
      if (again) { const { result, ref } = await ask(live, p, 'edit', { ...more(again), leave: again.leave }); return { to: { ...pageOf(result), key: pageOf(result).key ?? base?.key }, ref }; }
      const { result, ref } = await ask(live, p, 'check', {}), help = result.help!; base = help.from;
      if (!help.fixes?.length) clean();
      return { from: help.from, to: { ...help.from, ...applyFixes(help.from, help.fixes ?? []) }, fixes: help.fixes, remarks: help.remarks, ref };
    } };
}
const ASKS: Record<Level, string> = {
  easier: 'Make an easier version. Keep the same topic, text and learning aim, and about the same number of questions. Give more support: simpler words, shorter sentences, choices or a word box in place of open answers, and one example.',
  harder: 'Make a harder version. Keep the same topic, text and learning aim, and about the same number of questions. Ask for more: less support, open answers in place of choices, richer words, and one question that asks learners to explain or extend.',
};
const LABEL = { file: { easier: 'Supported', harder: 'Stretch' }, class: { easier: 'Supported', harder: 'Challenge' } } as const;
/** A new version, never a change to the task: keeping it adds it beside the task, as the Tools menu does. */
export function versionWork(p: Place, level: Level, added: (id: string) => void): InPlaceWork {
  return { uses: 'taskMake', whole: true, tag: level === 'easier' ? 'Easier version' : 'Harder version', keep: 'Keep this version', leave: 'Leave this version out', doing: level === 'easier' ? 'Making an easier version…' : 'Making a harder version…', done: 'Your own task stays as it is.', nothing: 'This version is the same as your task.',
    words: { write: level === 'easier' ? 'Writing the easier version' : 'Writing the harder version', check: 'Checking its questions and answers', again: 'Checking its questions and answers' },
    make: async (live, again) => {
      const { result, ref } = await ask(live, p, 'differentiate', { inPlace: true, variantLabel: LABEL[p.file ? 'file' : 'class'][level], ...(again ? { basedOn: again.ref } : {}), direction: [ASKS[level], again?.direction].filter(Boolean).join('\n') });
      return { to: pageOf(result), ref };
    },
    put: async (_, { ref }) => {
      const r = (await call({ action: p.file ? 'fileTaskAiApply' : 'taskToolsApply', ...where(p), requestId: ref })).data;
      if (!r.applied || !r.taskId) return 'We couldn’t add this version. Your task is as you left it. Try again.';
      added(r.taskId);
    } };
}
/** A suggestion that was pressed: the empty task becomes it. */
export function suggestedWork(p: Place, s: Suggestion, put: Put): InPlaceWork {
  return { uses: 'taskMake', whole: true, keep: 'Keep this task', leave: 'Leave it empty', doing: 'Making this task…', done: `${SUGGESTION_KINDS[s.kind]}, ready for you to check.`, nothing: 'There is nothing in this task yet.', words: { read: 'Reading the tasks around it', write: 'Writing the task', check: 'Checking its questions and answers', again: 'Checking its questions and answers' }, put,
    make: async (live, again) => {
      const { result, ref } = await ask(live, p, 'next', { inPlace: true, ...(p.file ? { minutes: 10 } : {}), ...(again ? { basedOn: again.ref } : {}), direction: [directionOf(s), again?.direction].filter(Boolean).join('\n') });
      return { to: pageOf(result), ref };
    } };
}
